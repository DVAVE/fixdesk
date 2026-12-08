-- =============================================================================
-- FixDesk Phase 5B (part 3): email customers when their repair changes stage
-- =============================================================================
-- Outbox pattern:
--
--   1. Every status change (repair_status_history insert, including the first
--      "received" entry at intake) queues one email_notifications row per
--      customer account that follows the repair and has email updates on.
--      This happens in the same transaction as the status change, so a
--      change is never committed without its emails being queued.
--   2. The app delivers queued emails (lib/email) through Resend, right after
--      the change and from a protected retry endpoint. Delivery uses the
--      secret key: claim_email_notifications() / finish_email_notification()
--      are callable by service_role only.
--   3. Failures are retried with back-off (1, 4, 16, 64 minutes; 5 attempts).
--      Permanent failures (e.g. Resend refusing the recipient) stop at once.
--
-- Only customer-safe content is ever emailed: shop name and phone, repair
-- reference, device and the customer-facing status. Never internal notes or
-- the shop's status-change note.
--
-- The shop can see the delivery state of emails for its repairs (no email
-- addresses: the recipient is shown by name from the followers list).
-- =============================================================================

create type public.email_notification_status as enum
  ('pending', 'sending', 'sent', 'failed', 'skipped');

create table public.email_notifications (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null,
  repair_job_id       uuid not null,
  status_history_id   uuid not null references public.repair_status_history (id) on delete cascade,
  user_id             uuid not null references public.customer_accounts (user_id) on delete cascade,
  to_status           public.repair_status not null,
  status              public.email_notification_status not null default 'pending',
  attempts            smallint not null default 0 check (attempts between 0 and 10),
  next_attempt_at     timestamptz not null default now(),
  claimed_at          timestamptz,
  sent_at             timestamptz,
  provider_message_id text check (char_length(provider_message_id) <= 100),
  -- Short machine-readable reason (e.g. "resend_403_validation_error",
  -- "superseded", "opted_out"); never contains email addresses.
  last_error          text check (char_length(last_error) <= 200),
  created_at          timestamptz not null default now(),
  constraint email_notifications_once unique (status_history_id, user_id),
  constraint email_notifications_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade
);

create index email_notifications_due_idx
  on public.email_notifications (next_attempt_at)
  where status in ('pending', 'sending', 'failed');
create index email_notifications_job_idx
  on public.email_notifications (repair_job_id, user_id, created_at);
create index email_notifications_user_idx on public.email_notifications (user_id);

revoke all on table public.email_notifications from anon, authenticated;
grant select (id, repair_job_id, business_id, user_id, to_status, status, attempts,
              sent_at, last_error, created_at)
  on table public.email_notifications to authenticated;

alter table public.email_notifications enable row level security;

create policy "email_notifications: shop reads its own" on public.email_notifications
  for select to authenticated
  using (private.is_business_member(business_id));

-- -----------------------------------------------------------------------------
-- Who follows a repair: accounts that saved it, plus accounts whose verified
-- email matches the customer's email on record (same rule as My repairs).
-- -----------------------------------------------------------------------------
create function private.repair_follower_ids(p_repair_job_id uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select l.user_id
  from public.customer_repair_links l
  where l.repair_job_id = p_repair_job_id
  union
  select ca.user_id
  from public.repair_jobs j
  join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
  join auth.users u on lower(u.email) = lower(c.email) and u.email_confirmed_at is not null
  join public.customer_accounts ca on ca.user_id = u.id
  where j.id = p_repair_job_id and c.email is not null;
$$;

revoke all on function private.repair_follower_ids(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Queue emails on every status change
-- -----------------------------------------------------------------------------
create function private.enqueue_status_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_notifications
    (business_id, repair_job_id, status_history_id, user_id, to_status)
  select new.business_id, new.repair_job_id, new.id, f.user_id, new.to_status
  from private.repair_follower_ids(new.repair_job_id) f
  join public.customer_accounts ca on ca.user_id = f.user_id
  where ca.email_updates
  on conflict on constraint email_notifications_once do nothing;
  return null;
end;
$$;

revoke all on function private.enqueue_status_emails() from public, anon, authenticated;

create trigger enqueue_status_emails
after insert on public.repair_status_history
for each row execute function private.enqueue_status_emails();

-- -----------------------------------------------------------------------------
-- Delivery (service_role only)
-- -----------------------------------------------------------------------------

-- Claims up to p_limit due emails (optionally for one repair) and returns
-- what is needed to send them. Before claiming it:
--   * returns emails stuck in "sending" for 10+ minutes to "failed";
--   * skips emails replaced by a newer one for the same person and repair
--     (only the latest stage is emailed after quick successive changes);
--   * skips emails whose recipient no longer follows the repair, turned
--     email updates off, or no longer has a verified email address.
create function public.claim_email_notifications(
  p_limit         integer default 10,
  p_repair_job_id uuid default null
)
returns table (
  notification_id uuid,
  recipient_email text,
  recipient_name  text,
  business_name   text,
  business_phone  text,
  repair_job_id   uuid,
  reference       text,
  device_brand    text,
  device_model    text,
  to_status       public.repair_status
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 50);
begin
  update public.email_notifications n
  set status = 'failed', last_error = 'delivery_timeout',
      next_attempt_at = now()
  where n.status = 'sending' and n.claimed_at < now() - interval '10 minutes'
    and (p_repair_job_id is null or n.repair_job_id = p_repair_job_id);

  update public.email_notifications n
  set status = 'skipped', last_error = 'superseded'
  where n.status in ('pending', 'failed')
    and (p_repair_job_id is null or n.repair_job_id = p_repair_job_id)
    and exists (
      select 1 from public.email_notifications newer
      where newer.user_id = n.user_id and newer.repair_job_id = n.repair_job_id
        and newer.created_at > n.created_at);

  update public.email_notifications n
  set status = 'skipped',
      last_error = case
        when not ca.email_updates then 'opted_out'
        when not exists (select 1 from auth.users u
                         where u.id = n.user_id and u.email_confirmed_at is not null)
          then 'no_verified_email'
        else 'not_following' end
  from public.customer_accounts ca
  where ca.user_id = n.user_id
    and n.status in ('pending', 'failed')
    and (p_repair_job_id is null or n.repair_job_id = p_repair_job_id)
    and (not ca.email_updates
         or not exists (select 1 from auth.users u
                        where u.id = n.user_id and u.email_confirmed_at is not null)
         or not exists (select 1 from private.customer_repair_access(n.user_id) a
                        where a.repair_job_id = n.repair_job_id));

  return query
    with due as (
      select n.id
      from public.email_notifications n
      where n.status in ('pending', 'failed')
        and n.attempts < 5
        and n.next_attempt_at <= now()
        and (p_repair_job_id is null or n.repair_job_id = p_repair_job_id)
      order by n.created_at
      limit v_limit
      for update skip locked
    ),
    claimed as (
      update public.email_notifications n
      set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
      from due
      where n.id = due.id
      returning n.id, n.user_id, n.repair_job_id, n.business_id, n.to_status
    )
    select c.id, u.email::text, p.full_name, b.name, b.phone, j.id, j.reference,
           d.brand, d.model, c.to_status
    from claimed c
    join auth.users u on u.id = c.user_id and u.email_confirmed_at is not null
    join public.profiles p on p.id = c.user_id
    join public.repair_jobs j on j.id = c.repair_job_id and j.business_id = c.business_id
    join public.devices d on d.id = j.device_id and d.business_id = j.business_id
    join public.businesses b on b.id = c.business_id;
end;
$$;

-- Records the outcome of one delivery attempt. Failed emails are retried
-- after 1, 4, 16 and 64 minutes unless p_permanent; after 5 attempts they
-- stay failed. Only rows in "sending" are changed.
create function public.finish_email_notification(
  p_notification_id     uuid,
  p_sent                boolean,
  p_provider_message_id text default null,
  p_error               text default null,
  p_permanent           boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_sent then
    update public.email_notifications
    set status = 'sent', sent_at = now(), last_error = null,
        provider_message_id = left(p_provider_message_id, 100)
    where id = p_notification_id and status = 'sending';
  else
    update public.email_notifications
    set status = 'failed',
        last_error = left(coalesce(p_error, 'unknown_error'), 200),
        attempts = case when p_permanent then 5 else attempts end,
        next_attempt_at = now() + interval '1 minute' * power(4, greatest(attempts - 1, 0))
    where id = p_notification_id and status = 'sending';
  end if;
end;
$$;

revoke all on function
  public.claim_email_notifications(integer, uuid),
  public.finish_email_notification(uuid, boolean, text, text, boolean)
from public, anon, authenticated;

grant execute on function
  public.claim_email_notifications(integer, uuid),
  public.finish_email_notification(uuid, boolean, text, text, boolean)
to service_role;
