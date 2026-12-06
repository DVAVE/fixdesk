-- =============================================================================
-- FixDesk Phase 5: customer tracking links and payments
-- =============================================================================
-- Tracking links
--   * A business creates a link for a repair and sends it to the customer.
--     The link contains a 256-bit random token. Only its SHA-256 hash is
--     stored, so the token cannot be recovered from the database: the
--     business sees the link once, at creation.
--   * One active link per repair. Creating a new link revokes the old one;
--     links can also be revoked on their own.
--   * Links expire 90 days after creation, or 14 days after the repair is
--     collected or cancelled, whichever comes first.
--   * The public tracking page calls public.get_repair_tracking(token), the
--     only function anonymous visitors can call. It returns customer-safe
--     fields only: never customer details, the diagnosis, internal notes,
--     internal photos, staff names or payment notes.
--
-- Payments
--   * Deposits, payments and refunds are recorded against a repair in the
--     repair's currency. Records are never edited or deleted; mistakes are
--     voided (owners only) with a reason, which keeps a full money trail.
--   * Balances are calculated from payment records (public.repair_balances),
--     never stored.
--   * public.record_payment() locks the repair row, so concurrent payments
--     for one repair are checked one at a time:
--       - total paid can never exceed the estimate (when one is set);
--       - a refund can never exceed what has been paid;
--       - no deposits or payments on cancelled repairs;
--       - a transaction reference (e.g. an EcoCash ID) is recorded once per
--         payment method;
--       - resubmitting the same form (same payment_key) records it once.
--   * A repair's currency cannot change once it has payments, and its
--     estimate cannot drop below the amount already paid.
--
-- Errors raised with SQLSTATE P0001 use stable message codes that the app
-- maps to friendly messages (lib/supabase/errors.ts).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.payment_kind as enum ('deposit', 'payment', 'refund');

create type public.payment_method as enum (
  'cash', 'ecocash', 'onemoney', 'innbucks', 'zipit', 'card', 'bank_transfer', 'other'
);

-- -----------------------------------------------------------------------------
-- Tracking links
-- -----------------------------------------------------------------------------
create table public.tracking_links (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  repair_job_id  uuid not null,
  -- Hex SHA-256 of the token. The token itself is never stored.
  token_hash     text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at     timestamptz not null,
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles (id) on delete set null,
  view_count     integer not null default 0 check (view_count >= 0),
  last_viewed_at timestamptz,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint tracking_links_token_hash_key unique (token_hash),
  constraint tracking_links_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade,
  constraint tracking_links_expiry_check check (expires_at > created_at)
);

-- At most one unrevoked link per repair.
create unique index tracking_links_one_active_idx
  on public.tracking_links (repair_job_id) where revoked_at is null;
create index tracking_links_job_idx
  on public.tracking_links (repair_job_id, business_id, created_at desc);
create index tracking_links_created_by_idx on public.tracking_links (created_by);
create index tracking_links_revoked_by_idx on public.tracking_links (revoked_by);

-- -----------------------------------------------------------------------------
-- Payments
-- -----------------------------------------------------------------------------
create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  repair_job_id uuid not null,
  kind          public.payment_kind not null,
  method        public.payment_method not null,
  amount        numeric(12, 2) not null check (amount > 0),
  -- Always the repair's currency at the time of payment.
  currency      public.currency_code not null,
  -- Transaction ID from EcoCash, a card slip, a bank transfer, etc.
  reference     text check (reference is null or char_length(reference) between 1 and 60),
  notes         text check (notes is null or char_length(notes) <= 500),
  -- Client-generated idempotency key: one per payment form submission.
  payment_key   uuid not null,
  recorded_by   uuid references public.profiles (id) on delete set null,
  recorded_at   timestamptz not null default now(),
  voided_at     timestamptz,
  voided_by     uuid references public.profiles (id) on delete set null,
  void_reason   text check (void_reason is null or char_length(btrim(void_reason)) between 3 and 300),
  constraint payments_business_payment_key_key unique (business_id, payment_key),
  -- Money records outlive nothing they belong to: a repair with payments
  -- cannot be deleted on its own (repairs have no delete grant anyway).
  constraint payments_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete no action,
  constraint payments_void_check check ((voided_at is null) = (void_reason is null))
);

-- The same transaction reference cannot be recorded twice for one method,
-- unless the earlier record was voided.
create unique index payments_reference_key
  on public.payments (business_id, method, lower(reference))
  where reference is not null and voided_at is null;
create index payments_job_idx on public.payments (repair_job_id, business_id, recorded_at);
create index payments_business_recorded_idx on public.payments (business_id, recorded_at desc);
create index payments_recorded_by_idx on public.payments (recorded_by);
create index payments_voided_by_idx on public.payments (voided_by);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Deposits and payments minus refunds, ignoring voided records.
create function private.repair_net_paid(p_repair_job_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when p.kind = 'refund' then -p.amount else p.amount end), 0)
  from public.payments p
  where p.repair_job_id = p_repair_job_id
    and p.voided_at is null;
$$;

-- Hex SHA-256 of a tracking token.
create function private.tracking_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- Keeps estimates and currencies consistent with recorded payments.
create function private.guard_repair_money()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency
     and exists (select 1 from public.payments p
                 where p.repair_job_id = new.id and p.voided_at is null) then
    raise exception 'CURRENCY_LOCKED' using errcode = 'P0001';
  end if;
  if new.estimate_amount is not null
     and new.estimate_amount < private.repair_net_paid(new.id) then
    raise exception 'ESTIMATE_BELOW_PAID' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger repair_jobs_guard_money
  before update of estimate_amount, currency on public.repair_jobs
  for each row
  when (old.estimate_amount is distinct from new.estimate_amount
        or old.currency is distinct from new.currency)
  execute function private.guard_repair_money();

-- When a repair is collected or cancelled, its tracking link stays usable
-- for 14 more days (so the customer can still see the final status and
-- payments), then expires.
create function private.shorten_tracking_on_close()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tracking_links
  set expires_at = least(expires_at, now() + interval '14 days')
  where repair_job_id = new.id
    and revoked_at is null;
  return null;
end;
$$;

create trigger repair_jobs_shorten_tracking_on_close
  after update of status on public.repair_jobs
  for each row
  when (new.status in ('collected', 'cancelled') and old.status is distinct from new.status)
  execute function private.shorten_tracking_on_close();

-- -----------------------------------------------------------------------------
-- Views (security_invoker: the caller's RLS applies to every table)
-- -----------------------------------------------------------------------------

-- One row per repair. balance_due is null when there is no estimate yet.
create view public.repair_balances
with (security_invoker = true)
as
select
  j.id          as repair_job_id,
  j.business_id,
  j.currency,
  j.estimate_amount,
  coalesce(t.total_paid, 0)                                 as total_paid,
  coalesce(t.total_refunded, 0)                             as total_refunded,
  coalesce(t.total_paid, 0) - coalesce(t.total_refunded, 0) as net_paid,
  j.estimate_amount - (coalesce(t.total_paid, 0) - coalesce(t.total_refunded, 0)) as balance_due,
  coalesce(t.payment_count, 0)                              as payment_count
from public.repair_jobs j
left join lateral (
  select
    sum(p.amount) filter (where p.kind <> 'refund') as total_paid,
    sum(p.amount) filter (where p.kind = 'refund')  as total_refunded,
    count(*)                                        as payment_count
  from public.payments p
  where p.repair_job_id = j.id
    and p.business_id = j.business_id
    and p.voided_at is null
) t on true;

create view public.payment_list
with (security_invoker = true)
as
select
  p.id,
  p.business_id,
  p.repair_job_id,
  j.reference   as repair_reference,
  c.full_name   as customer_name,
  p.kind,
  p.method,
  p.amount,
  p.currency,
  p.reference,
  p.recorded_at,
  p.voided_at,
  p.void_reason,
  rp.full_name  as recorded_by_name
from public.payments p
join public.repair_jobs j on j.id = p.repair_job_id and j.business_id = p.business_id
join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
left join public.profiles rp on rp.id = p.recorded_by;

-- -----------------------------------------------------------------------------
-- Privileges (defence in depth on top of RLS)
-- -----------------------------------------------------------------------------
revoke all on table
  public.tracking_links, public.payments, public.repair_balances, public.payment_list
from anon, authenticated;

-- Every column except token_hash. All writes go through the functions below.
grant select (id, business_id, repair_job_id, expires_at, revoked_at, revoked_by,
              view_count, last_viewed_at, created_by, created_at)
  on table public.tracking_links to authenticated;
grant select on table public.payments, public.repair_balances, public.payment_list
  to authenticated;

revoke all on function
  private.repair_net_paid(uuid),
  private.tracking_token_hash(text),
  private.guard_repair_money(),
  private.shorten_tracking_on_close()
from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.tracking_links enable row level security;
alter table public.payments       enable row level security;

create policy "tracking_links: members read" on public.tracking_links
  for select to authenticated using (private.is_business_member(business_id));

create policy "payments: members read" on public.payments
  for select to authenticated using (private.is_business_member(business_id));

-- -----------------------------------------------------------------------------
-- Tracking link management
-- -----------------------------------------------------------------------------
-- Returns the token once; it cannot be retrieved later.
--
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, REPAIR_CLOSED (closed more than
--         14 days ago) (P0001).
create function public.create_tracking_link(p_repair_job_id uuid)
returns table (tracking_link_id uuid, tracking_token text, link_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id   uuid := (select auth.uid());
  v_job       record;
  v_closed_at timestamptz;
  v_expires   timestamptz := now() + interval '90 days';
  v_token     text;
  v_id        uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  -- Locking the repair serialises link creation for it.
  select j.id, j.business_id, j.status, j.collected_at, j.updated_at into v_job
  from public.repair_jobs j
  where j.id = p_repair_job_id
  for update;

  if not found or not private.is_business_member(v_job.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_job.status in ('collected', 'cancelled') then
    v_closed_at := coalesce(
      v_job.collected_at,
      (select max(h.created_at) from public.repair_status_history h
       where h.repair_job_id = v_job.id and h.to_status = v_job.status),
      v_job.updated_at);
    v_expires := least(v_expires, v_closed_at + interval '14 days');
    if v_expires <= now() then
      raise exception 'REPAIR_CLOSED' using errcode = 'P0001';
    end if;
  end if;

  update public.tracking_links
  set revoked_at = now(), revoked_by = v_user_id
  where repair_job_id = v_job.id
    and revoked_at is null;

  -- 32 random bytes as base64url without padding: 43 URL-safe characters.
  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');

  insert into public.tracking_links (business_id, repair_job_id, token_hash, expires_at, created_by)
  values (v_job.business_id, v_job.id, private.tracking_token_hash(v_token), v_expires, v_user_id)
  returning id into v_id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_job.business_id, 'tracking_link.created', 'tracking_link', v_id,
          jsonb_build_object('repair_job_id', v_job.id, 'expires_at', v_expires));

  tracking_link_id := v_id;
  tracking_token := v_token;
  link_expires_at := v_expires;
  return next;
end;
$$;

-- Turns a link off. Revoking an already revoked link does nothing.
--
-- Errors: NOT_AUTHENTICATED, NOT_FOUND (P0001).
create function public.revoke_tracking_link(p_tracking_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_link    record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select l.id, l.business_id, l.repair_job_id, l.revoked_at into v_link
  from public.tracking_links l
  where l.id = p_tracking_link_id
  for update;

  if not found or not private.is_business_member(v_link.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_link.revoked_at is not null then
    return;
  end if;

  update public.tracking_links
  set revoked_at = now(), revoked_by = v_user_id
  where id = v_link.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_link.business_id, 'tracking_link.revoked', 'tracking_link', v_link.id,
          jsonb_build_object('repair_job_id', v_link.repair_job_id));
end;
$$;

-- -----------------------------------------------------------------------------
-- Public tracking page
-- -----------------------------------------------------------------------------
-- Callable by anyone (anon). Returns jsonb with "state":
--   not_found  unknown or malformed token (nothing else is returned)
--   revoked    link turned off; returns the business's contact details only
--   expired    link expired; returns the business's contact details only
--   ok         link active; returns customer-safe repair details
--
-- Never returns: customer name/phone/email, serial number, intake condition,
-- diagnosis, internal notes or photos, status-change notes, staff names,
-- payment references or notes, voided payments.
create function public.get_repair_tracking(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link     record;
  v_job      record;
  v_business jsonb;
begin
  -- Tokens are exactly 43 base64url characters; reject anything else
  -- before touching the table.
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('state', 'not_found');
  end if;

  select l.id, l.business_id, l.repair_job_id, l.expires_at, l.revoked_at into v_link
  from public.tracking_links l
  where l.token_hash = private.tracking_token_hash(p_token);

  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;

  select jsonb_build_object(
           'name', b.name, 'phone', b.phone, 'city', b.city, 'address', b.address)
  into v_business
  from public.businesses b
  where b.id = v_link.business_id;

  if v_link.revoked_at is not null then
    return jsonb_build_object('state', 'revoked', 'business', v_business);
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('state', 'expired', 'business', v_business);
  end if;

  update public.tracking_links
  set view_count = view_count + 1, last_viewed_at = now()
  where id = v_link.id;

  select j.id, j.business_id, j.reference, j.status, j.reported_fault,
         j.estimate_amount, j.currency, j.promised_at, j.received_at,
         j.completed_at, j.collected_at,
         d.device_type, d.brand, d.model
  into v_job
  from public.repair_jobs j
  join public.devices d on d.id = j.device_id and d.business_id = j.business_id
  where j.id = v_link.repair_job_id and j.business_id = v_link.business_id;

  return jsonb_build_object(
    'state', 'ok',
    'expires_at', v_link.expires_at,
    'business', v_business,
    'repair', jsonb_build_object(
      'reference', v_job.reference,
      'status', v_job.status,
      'reported_fault', v_job.reported_fault,
      'device_type', v_job.device_type,
      'device_brand', v_job.brand,
      'device_model', v_job.model,
      'estimate_amount', v_job.estimate_amount::text,
      'currency', v_job.currency,
      'promised_at', v_job.promised_at,
      'received_at', v_job.received_at,
      'completed_at', v_job.completed_at,
      'collected_at', v_job.collected_at),
    'balance', (
      select jsonb_build_object(
        'net_paid', rb.net_paid::text,
        'balance_due', rb.balance_due::text)
      from public.repair_balances rb
      where rb.repair_job_id = v_job.id),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', p.kind, 'method', p.method,
               'amount', p.amount::text, 'recorded_at', p.recorded_at)
             order by p.recorded_at)
      from public.payments p
      where p.repair_job_id = v_job.id and p.business_id = v_job.business_id
        and p.voided_at is null), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at)
             order by h.created_at)
      from public.repair_status_history h
      where h.repair_job_id = v_job.id and h.business_id = v_job.business_id), '[]'::jsonb),
    'updates', coalesce((
      select jsonb_agg(jsonb_build_object('body', n.body, 'at', n.created_at)
             order by n.created_at desc)
      from (select n2.body, n2.created_at
            from public.repair_notes n2
            where n2.repair_job_id = v_job.id and n2.business_id = v_job.business_id
              and n2.visibility = 'customer'
            order by n2.created_at desc
            limit 50) n), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'storage_path', a.storage_path, 'caption', a.caption,
               'at', a.created_at)
             order by a.created_at)
      from public.repair_attachments a
      where a.repair_job_id = v_job.id and a.business_id = v_job.business_id
        and a.visibility = 'customer'), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Payments
-- -----------------------------------------------------------------------------
-- Records a deposit, payment or refund in the repair's currency.
-- Resubmitting with the same p_payment_key returns the first record.
--
-- Errors: NOT_AUTHENTICATED, INVALID_INPUT, NOT_FOUND, REPAIR_CANCELLED,
--         PAYMENT_EXCEEDS_BALANCE, REFUND_EXCEEDS_PAID,
--         DUPLICATE_PAYMENT_REFERENCE (P0001).
create function public.record_payment(
  p_repair_job_id uuid,
  p_payment_key   uuid,
  p_kind          public.payment_kind,
  p_method        public.payment_method,
  p_amount        numeric,
  p_reference     text default null,
  p_notes         text default null
)
returns table (payment_id uuid, already_existed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id   uuid := (select auth.uid());
  v_job       record;
  v_existing  uuid;
  v_net_paid  numeric;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_notes     text := nullif(btrim(coalesce(p_notes, '')), '');
  v_id        uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  if p_payment_key is null or p_kind is null or p_method is null or p_amount is null
     or p_amount <= 0 or p_amount >= 10000000000
     -- Reject fractions of a cent instead of letting numeric(12,2) round them.
     or p_amount <> round(p_amount, 2)
     or char_length(v_reference) > 60 or char_length(v_notes) > 500 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  -- The repair row lock serialises all payment changes for this repair, so
  -- the balance checks below cannot race.
  select j.id, j.business_id, j.status, j.estimate_amount, j.currency into v_job
  from public.repair_jobs j
  where j.id = p_repair_job_id
  for update;

  if not found or not private.is_business_member(v_job.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select p.id into v_existing
  from public.payments p
  where p.business_id = v_job.business_id and p.payment_key = p_payment_key;
  if found then
    payment_id := v_existing;
    already_existed := true;
    return next;
    return;
  end if;

  if p_kind <> 'refund' and v_job.status = 'cancelled' then
    raise exception 'REPAIR_CANCELLED' using errcode = 'P0001';
  end if;

  v_net_paid := private.repair_net_paid(v_job.id);
  if p_kind = 'refund' then
    if p_amount > v_net_paid then
      raise exception 'REFUND_EXCEEDS_PAID' using errcode = 'P0001';
    end if;
  elsif v_job.estimate_amount is not null and v_net_paid + p_amount > v_job.estimate_amount then
    raise exception 'PAYMENT_EXCEEDS_BALANCE' using errcode = 'P0001';
  end if;

  if v_reference is not null and exists (
       select 1 from public.payments p
       where p.business_id = v_job.business_id
         and p.method = p_method
         and lower(p.reference) = lower(v_reference)
         and p.voided_at is null) then
    raise exception 'DUPLICATE_PAYMENT_REFERENCE' using errcode = 'P0001';
  end if;

  insert into public.payments (business_id, repair_job_id, kind, method, amount, currency,
                               reference, notes, payment_key, recorded_by)
  values (v_job.business_id, v_job.id, p_kind, p_method, p_amount, v_job.currency,
          v_reference, v_notes, p_payment_key, v_user_id)
  returning id into v_id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_job.business_id, 'payment.recorded', 'payment', v_id,
          jsonb_build_object('repair_job_id', v_job.id, 'kind', p_kind, 'method', p_method,
                             'amount', p_amount, 'currency', v_job.currency));

  payment_id := v_id;
  already_existed := false;
  return next;
end;
$$;

-- Voids a payment record (owners only). The record stays visible, marked
-- void with the reason, and no longer counts towards the balance.
--
-- Errors: NOT_AUTHENTICATED, INVALID_INPUT, NOT_FOUND, NOT_OWNER,
--         PAYMENT_VOIDED, VOID_BREAKS_BALANCE (P0001).
create function public.void_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id  uuid := (select auth.uid());
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_job_id   uuid;
  v_job      record;
  v_payment  record;
  v_net_paid numeric;
  v_after    numeric;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if char_length(v_reason) not between 3 and 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select p.repair_job_id into v_job_id
  from public.payments p
  where p.id = p_payment_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Same lock order as record_payment: repair first, then the payment.
  select j.id, j.business_id, j.estimate_amount into v_job
  from public.repair_jobs j
  where j.id = v_job_id
  for update;

  if not found or not private.is_business_member(v_job.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.is_business_owner(v_job.business_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  select p.id, p.kind, p.amount, p.voided_at into v_payment
  from public.payments p
  where p.id = p_payment_id
  for update;

  if v_payment.voided_at is not null then
    raise exception 'PAYMENT_VOIDED' using errcode = 'P0001';
  end if;

  v_net_paid := private.repair_net_paid(v_job.id);
  v_after := case when v_payment.kind = 'refund'
                  then v_net_paid + v_payment.amount
                  else v_net_paid - v_payment.amount end;
  if v_after < 0 or (v_job.estimate_amount is not null and v_after > v_job.estimate_amount) then
    raise exception 'VOID_BREAKS_BALANCE' using errcode = 'P0001';
  end if;

  update public.payments
  set voided_at = now(), voided_by = v_user_id, void_reason = v_reason
  where id = v_payment.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_job.business_id, 'payment.voided', 'payment', v_payment.id,
          jsonb_build_object('repair_job_id', v_job.id, 'kind', v_payment.kind,
                             'amount', v_payment.amount, 'reason', v_reason));
end;
$$;

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on function
  public.create_tracking_link(uuid),
  public.revoke_tracking_link(uuid),
  public.record_payment(uuid, uuid, public.payment_kind, public.payment_method, numeric, text, text),
  public.void_payment(uuid, text),
  public.get_repair_tracking(text)
from public, anon;

grant execute on function
  public.create_tracking_link(uuid),
  public.revoke_tracking_link(uuid),
  public.record_payment(uuid, uuid, public.payment_kind, public.payment_method, numeric, text, text),
  public.void_payment(uuid, text)
to authenticated;

-- The one function anonymous visitors may call.
grant execute on function public.get_repair_tracking(text) to anon, authenticated;
