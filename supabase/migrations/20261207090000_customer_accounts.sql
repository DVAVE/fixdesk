-- =============================================================================
-- FixDesk Phase 5B (part 1): customer accounts
-- =============================================================================
-- A third kind of account, next to repair businesses and parts suppliers:
-- the people who bring devices in. A customer account sees "My repairs":
--
--   * repairs it SAVED by opening the shop's tracking link while logged in
--     (holding an active link proves the repair is theirs); and
--   * repairs whose customer record (entered by the shop) carries the same
--     email address the account has VERIFIED.
--
-- Customers never get table access to repair data. Everything they see comes
-- from security-definer functions that return the same customer-safe view
-- as the public tracking page (private.repair_customer_view): no internal
-- notes, diagnosis, staff names, payment references or other customers.
--
-- One account = one role: a customer account cannot also own or join a
-- business or supplier, and vice versa.
--
-- The shop can see which customer accounts follow a repair and remove a
-- saved one (for example when a link was sent to the wrong person).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.customer_accounts (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  -- Email when a followed repair changes stage (Phase 5B part 3).
  email_updates boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.customer_repair_links (
  user_id       uuid not null references public.customer_accounts (user_id) on delete cascade,
  repair_job_id uuid not null,
  business_id   uuid not null,
  created_at    timestamptz not null default now(),
  primary key (user_id, repair_job_id),
  constraint customer_repair_links_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade
);

create index customer_repair_links_job_idx
  on public.customer_repair_links (repair_job_id, business_id);

-- Matching repairs to accounts by email.
create index customers_email_lower_idx
  on public.customers (lower(email)) where email is not null;

revoke all on table public.customer_accounts, public.customer_repair_links
from anon, authenticated;
grant select on table public.customer_accounts, public.customer_repair_links to authenticated;
grant update (email_updates) on table public.customer_accounts to authenticated;

alter table public.customer_accounts     enable row level security;
alter table public.customer_repair_links enable row level security;

create policy "customer_accounts: read own" on public.customer_accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "customer_accounts: update own" on public.customer_accounts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "customer_repair_links: own or the shop's" on public.customer_repair_links
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_business_member(business_id));

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Repairs a customer account may see, and how it is linked: 'saved' (via a
-- tracking link, removable) wins over 'email' (shop-recorded email matches
-- the account's verified email).
create function private.customer_repair_access(p_user_id uuid)
returns table (repair_job_id uuid, business_id uuid, linked_via text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (a.repair_job_id) a.repair_job_id, a.business_id, a.linked_via
  from (
    select l.repair_job_id, l.business_id, 'saved'::text as linked_via
    from public.customer_repair_links l
    where l.user_id = p_user_id
    union all
    select j.id, j.business_id, 'email'::text
    from public.repair_jobs j
    join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
    where c.email is not null
      and lower(c.email) = (
        select lower(u.email) from auth.users u
        where u.id = p_user_id and u.email_confirmed_at is not null)
  ) a
  where exists (select 1 from public.customer_accounts ca where ca.user_id = p_user_id)
  order by a.repair_job_id, a.linked_via desc;  -- 'saved' sorts after 'email'
$$;

-- The customer-safe view of one repair, shared by the public tracking page
-- and customer accounts. Never includes customer details, serial number,
-- intake condition, diagnosis, internal notes or photos, status-change
-- notes, staff names, payment references or notes, voided payments.
create function private.repair_customer_view(p_repair_job_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_job record;
begin
  select j.id, j.business_id, j.reference, j.status, j.reported_fault,
         j.estimate_amount, j.currency, j.promised_at, j.received_at,
         j.completed_at, j.collected_at,
         d.device_type, d.brand, d.model,
         b.name as business_name, b.phone as business_phone,
         b.city as business_city, b.address as business_address
  into v_job
  from public.repair_jobs j
  join public.devices d on d.id = j.device_id and d.business_id = j.business_id
  join public.businesses b on b.id = j.business_id
  where j.id = p_repair_job_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'business', jsonb_build_object(
      'name', v_job.business_name, 'phone', v_job.business_phone,
      'city', v_job.business_city, 'address', v_job.business_address),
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

revoke all on function
  private.customer_repair_access(uuid),
  private.repair_customer_view(uuid)
from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Public tracking page: now built on the shared view.
-- -----------------------------------------------------------------------------
-- Same contract as before (state ok / expired / revoked / not_found). Views
-- are counted as visits: a page that refreshes itself every few seconds
-- counts once per 30 minutes, not on every refresh.
create or replace function public.get_repair_tracking(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link     record;
  v_business jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('state', 'not_found');
  end if;

  select l.id, l.business_id, l.repair_job_id, l.expires_at, l.revoked_at into v_link
  from public.tracking_links l
  where l.token_hash = private.tracking_token_hash(p_token);

  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;

  if v_link.revoked_at is not null or v_link.expires_at <= now() then
    select jsonb_build_object(
             'name', b.name, 'phone', b.phone, 'city', b.city, 'address', b.address)
    into v_business
    from public.businesses b
    where b.id = v_link.business_id;
    return jsonb_build_object(
      'state', case when v_link.revoked_at is not null then 'revoked' else 'expired' end,
      'business', v_business);
  end if;

  update public.tracking_links
  set view_count = view_count + 1, last_viewed_at = now()
  where id = v_link.id
    and (last_viewed_at is null or last_viewed_at < now() - interval '30 minutes');

  return jsonb_build_object('state', 'ok', 'expires_at', v_link.expires_at)
         || private.repair_customer_view(v_link.repair_job_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Registration: one role per account
-- -----------------------------------------------------------------------------
create or replace function public.register_business(
  p_name    text,
  p_phone   text,
  p_city    text,
  p_address text default null,
  p_email   text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if exists (select 1 from public.business_members where user_id = v_user_id)
     or exists (select 1 from public.supplier_members where user_id = v_user_id)
     or exists (select 1 from public.customer_accounts where user_id = v_user_id) then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  insert into public.businesses (name, phone, city, address, email, created_by)
  values (btrim(p_name), btrim(p_phone), btrim(p_city),
          nullif(btrim(coalesce(p_address, '')), ''),
          nullif(lower(btrim(coalesce(p_email, ''))), ''),
          v_user_id)
  returning id into v_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (v_business_id, v_user_id, 'owner');

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id)
  values (v_user_id, v_business_id, 'business.registered', 'business', v_business_id);

  return v_business_id;
end;
$$;

create or replace function public.register_supplier(
  p_name           text,
  p_phone          text,
  p_city           text,
  p_address        text default null,
  p_email          text default null,
  p_contact_person text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_supplier_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if exists (select 1 from public.business_members where user_id = v_user_id)
     or exists (select 1 from public.supplier_members where user_id = v_user_id)
     or exists (select 1 from public.customer_accounts where user_id = v_user_id) then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  insert into public.suppliers (name, phone, city, address, email, contact_person, created_by)
  values (btrim(p_name), btrim(p_phone), btrim(p_city),
          nullif(btrim(coalesce(p_address, '')), ''),
          nullif(lower(btrim(coalesce(p_email, ''))), ''),
          nullif(btrim(coalesce(p_contact_person, '')), ''),
          v_user_id)
  returning id into v_supplier_id;

  insert into public.supplier_members (supplier_id, user_id, role)
  values (v_supplier_id, v_user_id, 'owner');

  insert into public.audit_logs (actor_id, supplier_id, action, entity_type, entity_id)
  values (v_user_id, v_supplier_id, 'supplier.registered', 'supplier', v_supplier_id);

  return v_supplier_id;
end;
$$;

-- Errors: NOT_AUTHENTICATED, ALREADY_REGISTERED (P0001). Registering twice
-- as a customer does nothing.
create function public.register_customer_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if exists (select 1 from public.business_members where user_id = v_user_id)
     or exists (select 1 from public.supplier_members where user_id = v_user_id) then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.customer_accounts where user_id = v_user_id) then
    return;
  end if;

  insert into public.customer_accounts (user_id) values (v_user_id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (v_user_id, 'customer.registered', 'customer_account', v_user_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Customer: my repairs
-- -----------------------------------------------------------------------------
-- Errors: NOT_AUTHENTICATED, NO_CUSTOMER_ACCOUNT (P0001).
create function public.list_my_repairs()
returns table (
  repair_job_id uuid,
  reference     text,
  status        public.repair_status,
  business_name text,
  device_type   public.device_type,
  device_brand  text,
  device_model  text,
  currency      public.currency_code,
  balance_due   text,
  received_at   timestamptz,
  updated_at    timestamptz,
  linked_via    text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.customer_accounts ca where ca.user_id = v_user_id) then
    raise exception 'NO_CUSTOMER_ACCOUNT' using errcode = 'P0001';
  end if;

  return query
    select j.id, j.reference, j.status, b.name, d.device_type, d.brand, d.model,
           j.currency, rb.balance_due::text, j.received_at, j.updated_at, acc.linked_via
    from private.customer_repair_access(v_user_id) acc
    join public.repair_jobs j on j.id = acc.repair_job_id
    join public.businesses b on b.id = j.business_id
    join public.devices d on d.id = j.device_id and d.business_id = j.business_id
    left join public.repair_balances rb on rb.repair_job_id = j.id
    order by (j.status in ('collected', 'cancelled')), j.received_at desc;
end;
$$;

-- The customer-safe view of one of my repairs, plus how it is linked.
-- Errors: NOT_AUTHENTICATED, NO_CUSTOMER_ACCOUNT, NOT_FOUND (P0001).
create function public.get_my_repair(p_repair_job_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := (select auth.uid());
  v_linked_via text;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.customer_accounts ca where ca.user_id = v_user_id) then
    raise exception 'NO_CUSTOMER_ACCOUNT' using errcode = 'P0001';
  end if;

  select acc.linked_via into v_linked_via
  from private.customer_repair_access(v_user_id) acc
  where acc.repair_job_id = p_repair_job_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  return jsonb_build_object('state', 'ok', 'linked_via', v_linked_via)
         || private.repair_customer_view(p_repair_job_id);
end;
$$;

-- Saves the repair behind an ACTIVE tracking link to my account.
-- Saving twice does nothing. Returns the repair id.
-- Errors: NOT_AUTHENTICATED, NO_CUSTOMER_ACCOUNT, NOT_FOUND (unknown or
--         malformed token), LINK_NOT_ACTIVE (revoked or expired) (P0001).
create function public.save_repair_from_link(p_token text)
returns uuid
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
  if not exists (select 1 from public.customer_accounts ca where ca.user_id = v_user_id) then
    raise exception 'NO_CUSTOMER_ACCOUNT' using errcode = 'P0001';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select l.id, l.business_id, l.repair_job_id, l.expires_at, l.revoked_at into v_link
  from public.tracking_links l
  where l.token_hash = private.tracking_token_hash(p_token);
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_link.revoked_at is not null or v_link.expires_at <= now() then
    raise exception 'LINK_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  insert into public.customer_repair_links (user_id, repair_job_id, business_id)
  values (v_user_id, v_link.repair_job_id, v_link.business_id)
  on conflict (user_id, repair_job_id) do nothing;

  if found then
    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_link.business_id, 'customer.repair_saved', 'repair_job',
            v_link.repair_job_id, jsonb_build_object('tracking_link_id', v_link.id));
  end if;

  return v_link.repair_job_id;
end;
$$;

-- Removes a SAVED repair from my account (email-linked repairs cannot be
-- removed this way). Removing one that is not saved does nothing.
create function public.remove_my_repair(p_repair_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  delete from public.customer_repair_links
  where user_id = v_user_id and repair_job_id = p_repair_job_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Shop: who follows this repair
-- -----------------------------------------------------------------------------
-- Customer accounts that can see a repair (names only, no email addresses).
-- Errors: NOT_AUTHENTICATED, NOT_FOUND (P0001).
create function public.list_repair_followers(p_repair_job_id uuid)
returns table (user_id uuid, full_name text, linked_via text, linked_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_business_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select j.business_id into v_business_id
  from public.repair_jobs j where j.id = p_repair_job_id;
  if not found or not private.is_business_member(v_business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  return query
    select l.user_id, p.full_name, 'saved'::text, l.created_at
    from public.customer_repair_links l
    join public.profiles p on p.id = l.user_id
    where l.repair_job_id = p_repair_job_id
    union all
    select ca.user_id, p.full_name, 'email'::text, ca.created_at
    from public.repair_jobs j
    join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
    join auth.users u on lower(u.email) = lower(c.email) and u.email_confirmed_at is not null
    join public.customer_accounts ca on ca.user_id = u.id
    join public.profiles p on p.id = ca.user_id
    where j.id = p_repair_job_id
      and c.email is not null
      and not exists (select 1 from public.customer_repair_links l2
                      where l2.user_id = ca.user_id and l2.repair_job_id = j.id);
end;
$$;

-- Stops a customer account from seeing a repair it saved via a link.
-- Errors: NOT_AUTHENTICATED, NOT_FOUND (P0001).
create function public.remove_repair_follower(p_repair_job_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select j.business_id into v_business_id
  from public.repair_jobs j where j.id = p_repair_job_id;
  if not found or not private.is_business_member(v_business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  delete from public.customer_repair_links
  where repair_job_id = p_repair_job_id and user_id = p_user_id;

  if found then
    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_business_id, 'customer.repair_removed', 'repair_job', p_repair_job_id,
            jsonb_build_object('customer_user_id', p_user_id));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on function
  public.register_customer_account(),
  public.list_my_repairs(),
  public.get_my_repair(uuid),
  public.save_repair_from_link(text),
  public.remove_my_repair(uuid),
  public.list_repair_followers(uuid),
  public.remove_repair_follower(uuid, uuid)
from public, anon;

grant execute on function
  public.register_customer_account(),
  public.list_my_repairs(),
  public.get_my_repair(uuid),
  public.save_repair_from_link(text),
  public.remove_my_repair(uuid),
  public.list_repair_followers(uuid),
  public.remove_repair_follower(uuid, uuid)
to authenticated;
