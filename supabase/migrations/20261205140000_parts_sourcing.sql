-- =============================================================================
-- FixDesk Phase 4: parts sourcing
-- =============================================================================
-- Parts categories, supplier categories and operating area, parts requests,
-- request recipients and supplier quotations.
--
-- Access model
--   * Parts categories are platform reference data: every signed-in user can
--     read them; nobody can change them through the API (new categories are
--     added by migration).
--   * A repair business sees only its own parts requests, recipients and the
--     quotations received for them.
--   * A supplier sees a parts request only when it is a recipient of that
--     request, and sees only its OWN quotations. Quotes can only exist for
--     a recipient: supplier_quotes has a foreign key to
--     parts_request_recipients.
--   * Requests carry the part and device model only. They never include the
--     repair's customer details; the link to the repair job is a bare ID
--     that suppliers cannot resolve (repair_jobs RLS).
--   * A business can read the profile of suppliers it has sent requests to,
--     and a supplier can read the profile of businesses that sent it
--     requests, so each side can contact the other.
--
-- Writes
--   * Requests, recipients and quotations have NO insert/update/delete
--     grants. Every change goes through the functions at the end of this
--     file. They derive the caller's organisation from auth.uid(), lock the
--     parts request row (requests first, quotes second, everywhere, so they
--     cannot deadlock), validate the state change and write an audit log.
--   * Accepting a quotation requires the quotation's revision number as the
--     business saw it. If the supplier revised or withdrew it in the
--     meantime, the call fails (QUOTE_CHANGED / QUOTE_NOT_AVAILABLE), so the
--     business never accepts a price it did not see.
--
-- Errors raised with SQLSTATE P0001 use stable message codes that the app
-- maps to friendly messages (lib/supabase/errors.ts).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.parts_request_status as enum ('open', 'accepted', 'cancelled');

create type public.supplier_quote_status as enum (
  'submitted',     -- active offer; may be revised or withdrawn
  'withdrawn',     -- withdrawn by the supplier; may be resubmitted while open
  'accepted',      -- chosen by the business (at most one per request)
  'not_selected'   -- another quotation was accepted
);

create type public.part_condition as enum (
  'new_original',    -- new, original manufacturer part
  'new_compatible',  -- new, compatible / aftermarket part
  'refurbished',
  'used'
);

-- -----------------------------------------------------------------------------
-- Parts categories (reference data)
-- -----------------------------------------------------------------------------
create table public.parts_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z][a-z0-9_]{1,40}$'),
  name        text not null unique check (char_length(btrim(name)) between 2 and 80),
  description text check (description is null or char_length(description) <= 200),
  sort_order  smallint not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

insert into public.parts_categories (slug, name, description, sort_order) values
  ('screens',    'Screens and displays',        'LCD/OLED screens, digitisers and complete display assemblies', 10),
  ('batteries',  'Batteries',                   'Phone, tablet and laptop batteries', 20),
  ('charging',   'Charging ports and flex cables', 'Charging ports, sub-boards and flex cables', 30),
  ('cameras',    'Cameras',                     'Front and rear camera modules and lenses', 40),
  ('audio',      'Speakers and microphones',    'Loudspeakers, earpieces and microphones', 50),
  ('housings',   'Housings and back covers',    'Back glass, frames, housings and buttons', 60),
  ('boards',     'Motherboards and ICs',        'Logic boards, charging ICs and other chips', 70),
  ('keyboards',  'Keyboards and trackpads',     'Laptop keyboards, trackpads and palm rests', 80),
  ('storage',    'Storage drives',              'SSDs, hard drives and memory cards', 90),
  ('memory',     'Memory (RAM)',                'Laptop and desktop memory modules', 100),
  ('power',      'Chargers and power supplies', 'Chargers, adapters, cables and desktop power supplies', 110),
  ('cooling',    'Fans and cooling',            'Laptop fans, heat sinks and thermal parts', 120),
  ('tools',      'Tools and consumables',       'Repair tools, adhesives and solder', 130),
  ('other',      'Other parts',                 'Anything not covered by another category', 1000);

-- -----------------------------------------------------------------------------
-- Supplier operating area and categories
-- -----------------------------------------------------------------------------
-- suppliers.city (Phase 2) is the supplier's base. This flag says whether it
-- also delivers to other towns.
alter table public.suppliers
  add column delivers_nationwide boolean not null default false;

grant update (delivers_nationwide) on table public.suppliers to authenticated;

create table public.supplier_parts_categories (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  category_id uuid not null references public.parts_categories (id) on delete restrict,
  created_at  timestamptz not null default now(),
  primary key (supplier_id, category_id)
);

create index supplier_parts_categories_category_idx
  on public.supplier_parts_categories (category_id);

-- -----------------------------------------------------------------------------
-- Parts requests
-- -----------------------------------------------------------------------------
create table public.parts_requests (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null,
  -- Assigned by create_parts_request() from private.parts_request_counters.
  reference           text not null,
  -- Optional link to the repair that needs the part (same business only).
  repair_job_id       uuid,
  category_id         uuid not null,
  part_name           text not null check (char_length(btrim(part_name)) between 2 and 120),
  device_make         text check (device_make is null or char_length(btrim(device_make)) between 1 and 60),
  device_model        text check (device_model is null or char_length(btrim(device_model)) between 1 and 80),
  description         text check (description is null or char_length(description) <= 1000),
  quantity            smallint not null default 1 check (quantity between 1 and 100),
  -- null means any condition is acceptable.
  preferred_condition public.part_condition,
  needed_by           date,
  status              public.parts_request_status not null default 'open',
  -- Client-generated idempotency key for the request form.
  request_key         uuid not null,
  accepted_at         timestamptz,
  cancelled_at        timestamptz,
  created_by          uuid default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint parts_requests_business_id_fkey foreign key (business_id)
    references public.businesses (id) on delete cascade,
  constraint parts_requests_category_id_fkey foreign key (category_id)
    references public.parts_categories (id) on delete restrict,
  constraint parts_requests_created_by_fkey foreign key (created_by)
    references public.profiles (id) on delete set null,
  constraint parts_requests_business_reference_key unique (business_id, reference),
  constraint parts_requests_business_request_key unique (business_id, request_key),
  constraint parts_requests_id_business_key unique (id, business_id),
  -- NO ACTION (not RESTRICT): checked at the end of the statement, so
  -- deleting a business can cascade through both tables.
  constraint parts_requests_repair_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete no action,
  check ((status = 'accepted') = (accepted_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null))
);

create index parts_requests_business_created_idx on public.parts_requests (business_id, created_at desc);
create index parts_requests_business_status_idx on public.parts_requests (business_id, status);
create index parts_requests_repair_job_idx on public.parts_requests (repair_job_id, business_id);
create index parts_requests_category_idx on public.parts_requests (category_id);
create index parts_requests_created_by_idx on public.parts_requests (created_by);

create trigger parts_requests_set_updated_at
  before update on public.parts_requests
  for each row execute function private.set_updated_at();

create table private.parts_request_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_value  bigint not null check (last_value > 0)
);

-- -----------------------------------------------------------------------------
-- Recipients: the suppliers a request was sent to
-- -----------------------------------------------------------------------------
create table public.parts_request_recipients (
  id                uuid primary key default gen_random_uuid(),
  parts_request_id  uuid not null,
  business_id       uuid not null,
  supplier_id       uuid not null,
  created_at        timestamptz not null default now(),
  constraint parts_request_recipients_request_fkey foreign key (parts_request_id, business_id)
    references public.parts_requests (id, business_id) on delete cascade,
  constraint parts_request_recipients_business_id_fkey foreign key (business_id)
    references public.businesses (id) on delete cascade,
  constraint parts_request_recipients_supplier_id_fkey foreign key (supplier_id)
    references public.suppliers (id) on delete cascade,
  constraint parts_request_recipients_request_supplier_key unique (parts_request_id, supplier_id),
  -- Target of the supplier_quotes foreign key below.
  constraint parts_request_recipients_quote_target_key
    unique (parts_request_id, supplier_id, business_id)
);

create index parts_request_recipients_supplier_idx
  on public.parts_request_recipients (supplier_id, created_at desc);
create index parts_request_recipients_business_idx
  on public.parts_request_recipients (business_id);

-- -----------------------------------------------------------------------------
-- Supplier quotations (one per supplier per request; revised in place)
-- -----------------------------------------------------------------------------
create table public.supplier_quotes (
  id                 uuid primary key default gen_random_uuid(),
  parts_request_id   uuid not null,
  business_id        uuid not null,
  supplier_id        uuid not null,
  status             public.supplier_quote_status not null default 'submitted',
  unit_price         numeric(12, 2) not null check (unit_price > 0),
  currency           public.currency_code not null default 'USD',
  quantity           smallint not null check (quantity between 1 and 100),
  -- Calculated in the database with exact decimal arithmetic.
  total_price        numeric(14, 2) generated always as (unit_price * quantity) stored,
  part_condition     public.part_condition not null,
  -- 0 = in stock, ready today.
  available_in_days  smallint not null default 0 check (available_in_days between 0 and 90),
  warranty_days      smallint check (warranty_days is null or warranty_days between 0 and 730),
  notes              text check (notes is null or char_length(notes) <= 1000),
  -- Incremented on every change; accept_supplier_quote() checks it.
  revision           integer not null default 1 check (revision >= 1),
  submitted_at       timestamptz not null default now(),
  withdrawn_at       timestamptz,
  accepted_at        timestamptz,
  created_by         uuid default auth.uid(),
  updated_by         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- A quotation can only exist for a supplier the request was sent to, and
  -- it carries the same business_id as the request.
  constraint supplier_quotes_recipient_fkey foreign key (parts_request_id, supplier_id, business_id)
    references public.parts_request_recipients (parts_request_id, supplier_id, business_id)
    on delete cascade,
  constraint supplier_quotes_supplier_id_fkey foreign key (supplier_id)
    references public.suppliers (id) on delete cascade,
  constraint supplier_quotes_created_by_fkey foreign key (created_by)
    references public.profiles (id) on delete set null,
  constraint supplier_quotes_updated_by_fkey foreign key (updated_by)
    references public.profiles (id) on delete set null,
  constraint supplier_quotes_request_supplier_key unique (parts_request_id, supplier_id),
  check ((status = 'withdrawn') = (withdrawn_at is not null)),
  check ((status = 'accepted') = (accepted_at is not null))
);

-- At most one accepted quotation per request.
create unique index supplier_quotes_one_accepted_idx
  on public.supplier_quotes (parts_request_id) where status = 'accepted';
create index supplier_quotes_supplier_idx on public.supplier_quotes (supplier_id, updated_at desc);
create index supplier_quotes_business_request_idx on public.supplier_quotes (business_id, parts_request_id);
create index supplier_quotes_created_by_idx on public.supplier_quotes (created_by);
create index supplier_quotes_updated_by_idx on public.supplier_quotes (updated_by);

create trigger supplier_quotes_set_updated_at
  before update on public.supplier_quotes
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Access helpers (private schema; SECURITY DEFINER so policies do not
-- recurse; they only answer questions about the calling user)
-- -----------------------------------------------------------------------------

-- Is the caller a member of a supplier that received this request?
create function private.is_parts_request_recipient(p_parts_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.parts_request_recipients r
    join public.supplier_members m on m.supplier_id = r.supplier_id
    where r.parts_request_id = p_parts_request_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Has the caller's business sent at least one request to this supplier?
create function private.business_has_contacted_supplier(p_supplier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.parts_request_recipients r
    join public.business_members m on m.business_id = r.business_id
    where r.supplier_id = p_supplier_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Has this business sent at least one request to the caller's supplier?
create function private.supplier_has_request_from_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.parts_request_recipients r
    join public.supplier_members m on m.supplier_id = r.supplier_id
    where r.business_id = p_business_id
      and m.user_id = (select auth.uid())
  );
$$;

-- -----------------------------------------------------------------------------
-- List views (security_invoker: RLS of the underlying tables applies)
-- -----------------------------------------------------------------------------

-- Business list of parts requests with recipient and quotation counts.
create view public.parts_request_list
with (security_invoker = true) as
select
  pr.id,
  pr.business_id,
  pr.reference,
  pr.status,
  pr.part_name,
  pr.device_make,
  pr.device_model,
  pr.quantity,
  pr.needed_by,
  pr.created_at,
  pr.category_id,
  c.name as category_name,
  pr.repair_job_id,
  rj.reference as repair_reference,
  (select count(*) from public.parts_request_recipients r
   where r.parts_request_id = pr.id)::integer as recipient_count,
  (select count(*) from public.supplier_quotes q
   where q.parts_request_id = pr.id
     and q.status in ('submitted', 'accepted'))::integer as quote_count
from public.parts_requests pr
join public.parts_categories c on c.id = pr.category_id
left join public.repair_jobs rj
  on rj.id = pr.repair_job_id and rj.business_id = pr.business_id;

-- One row per (request, recipient supplier) with that supplier's quotation.
-- Used by the supplier portal; a supplier only sees its own rows.
create view public.supplier_request_list
with (security_invoker = true) as
select
  r.supplier_id,
  pr.id,
  pr.reference,
  pr.status,
  pr.part_name,
  pr.device_make,
  pr.device_model,
  pr.quantity,
  pr.preferred_condition,
  pr.needed_by,
  pr.category_id,
  c.name as category_name,
  r.created_at as received_at,
  b.name as business_name,
  b.city as business_city,
  q.id as quote_id,
  q.status as quote_status,
  q.total_price as quote_total_price,
  q.currency as quote_currency,
  q.updated_at as quote_updated_at
from public.parts_request_recipients r
join public.parts_requests pr on pr.id = r.parts_request_id
join public.parts_categories c on c.id = pr.category_id
join public.businesses b on b.id = r.business_id
left join public.supplier_quotes q
  on q.parts_request_id = r.parts_request_id and q.supplier_id = r.supplier_id;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on table
  public.parts_categories, public.supplier_parts_categories,
  public.parts_requests, public.parts_request_recipients, public.supplier_quotes,
  public.parts_request_list, public.supplier_request_list
from anon, authenticated;

grant select on table
  public.parts_categories, public.supplier_parts_categories,
  public.parts_requests, public.parts_request_recipients, public.supplier_quotes,
  public.parts_request_list, public.supplier_request_list
to authenticated;

-- Supplier owners manage their categories (through update_supplier_profile).
grant insert (supplier_id, category_id), delete
  on table public.supplier_parts_categories to authenticated;

revoke all on function
  private.is_parts_request_recipient(uuid),
  private.business_has_contacted_supplier(uuid),
  private.supplier_has_request_from_business(uuid)
from public, anon, authenticated;
grant execute on function
  private.is_parts_request_recipient(uuid),
  private.business_has_contacted_supplier(uuid),
  private.supplier_has_request_from_business(uuid)
to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.parts_categories          enable row level security;
alter table public.supplier_parts_categories enable row level security;
alter table public.parts_requests            enable row level security;
alter table public.parts_request_recipients  enable row level security;
alter table public.supplier_quotes           enable row level security;

create policy "parts_categories: signed-in read" on public.parts_categories
  for select to authenticated using (true);

create policy "supplier_parts_categories: members read" on public.supplier_parts_categories
  for select to authenticated using (private.is_supplier_member(supplier_id));
create policy "supplier_parts_categories: owners add" on public.supplier_parts_categories
  for insert to authenticated
  with check (
    private.is_supplier_owner(supplier_id)
    and exists (select 1 from public.parts_categories c
                where c.id = category_id and c.is_active)
  );
create policy "supplier_parts_categories: owners remove" on public.supplier_parts_categories
  for delete to authenticated using (private.is_supplier_owner(supplier_id));

create policy "parts_requests: business members or recipients read" on public.parts_requests
  for select to authenticated
  using (private.is_business_member(business_id)
         or private.is_parts_request_recipient(id));

create policy "parts_request_recipients: business or own supplier read"
  on public.parts_request_recipients
  for select to authenticated
  using (private.is_business_member(business_id)
         or private.is_supplier_member(supplier_id));

-- A supplier never sees another supplier's quotation.
create policy "supplier_quotes: business or own supplier read" on public.supplier_quotes
  for select to authenticated
  using (private.is_business_member(business_id)
         or private.is_supplier_member(supplier_id));

-- Counterpart profiles (contact details for arranging the part).
create policy "suppliers: businesses read suppliers they contacted" on public.suppliers
  for select to authenticated
  using (private.business_has_contacted_supplier(id));

create policy "businesses: suppliers read businesses that sent requests" on public.businesses
  for select to authenticated
  using (private.supplier_has_request_from_business(id));

-- -----------------------------------------------------------------------------
-- Supplier directory for repair businesses
-- -----------------------------------------------------------------------------
-- Returns the suppliers that stock a category (name and location only), so
-- a business can choose who receives its request. Business members only.
--
-- Errors: NOT_AUTHENTICATED, NO_BUSINESS (P0001).
create function public.list_parts_suppliers(p_category_id uuid)
returns table (supplier_id uuid, name text, city text, delivers_nationwide boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.business_members m
                 where m.user_id = (select auth.uid())) then
    raise exception 'NO_BUSINESS' using errcode = 'P0001';
  end if;

  return query
    select s.id, s.name, s.city, s.delivers_nationwide
    from public.suppliers s
    join public.supplier_parts_categories spc on spc.supplier_id = s.id
    join public.parts_categories c on c.id = spc.category_id
    where spc.category_id = p_category_id and c.is_active
    order by s.name, s.id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Supplier profile and categories (one transaction)
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER: the update and the category changes run with the
-- caller's privileges, so RLS (owners only) and column grants apply.
--
-- Errors: NOT_AUTHENTICATED, NO_SUPPLIER, NOT_OWNER, CATEGORY_NOT_FOUND,
--         TOO_MANY_CATEGORIES (P0001); CHECK violations (23514).
create function public.update_supplier_profile(
  p_name                text,
  p_phone               text,
  p_city                text,
  p_delivers_nationwide boolean,
  p_category_ids        uuid[],
  p_address             text default null,
  p_email               text default null,
  p_contact_person      text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_supplier_id uuid;
  v_categories  uuid[];
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select m.supplier_id into v_supplier_id
  from public.supplier_members m
  where m.user_id = v_user_id
  limit 1;
  if v_supplier_id is null then
    raise exception 'NO_SUPPLIER' using errcode = 'P0001';
  end if;
  if not private.is_supplier_owner(v_supplier_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_categories
  from unnest(coalesce(p_category_ids, '{}')) as x
  where x is not null;

  if cardinality(v_categories) > 30 then
    raise exception 'TOO_MANY_CATEGORIES' using errcode = 'P0001';
  end if;
  if (select count(*) from public.parts_categories c
      where c.id = any (v_categories) and c.is_active) <> cardinality(v_categories) then
    raise exception 'CATEGORY_NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.suppliers
  set name = btrim(p_name),
      phone = btrim(p_phone),
      city = btrim(p_city),
      address = nullif(btrim(coalesce(p_address, '')), ''),
      email = nullif(lower(btrim(coalesce(p_email, ''))), ''),
      contact_person = nullif(btrim(coalesce(p_contact_person, '')), ''),
      delivers_nationwide = coalesce(p_delivers_nationwide, false)
  where id = v_supplier_id;

  delete from public.supplier_parts_categories spc
  where spc.supplier_id = v_supplier_id
    and not (spc.category_id = any (v_categories));

  insert into public.supplier_parts_categories (supplier_id, category_id)
  select v_supplier_id, x from unnest(v_categories) as x
  on conflict (supplier_id, category_id) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- Internal: validate a list of recipient suppliers for a category.
-- Returns the de-duplicated list. Raises NO_RECIPIENTS, TOO_MANY_RECIPIENTS
-- or SUPPLIER_NOT_ELIGIBLE.
-- -----------------------------------------------------------------------------
create function private.eligible_recipients(p_category_id uuid, p_supplier_ids uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(distinct x), '{}') into v_ids
  from unnest(coalesce(p_supplier_ids, '{}')) as x
  where x is not null;

  if cardinality(v_ids) = 0 then
    raise exception 'NO_RECIPIENTS' using errcode = 'P0001';
  end if;
  if cardinality(v_ids) > 50 then
    raise exception 'TOO_MANY_RECIPIENTS' using errcode = 'P0001';
  end if;
  if (select count(*) from public.supplier_parts_categories spc
      where spc.category_id = p_category_id
        and spc.supplier_id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'SUPPLIER_NOT_ELIGIBLE' using errcode = 'P0001';
  end if;
  return v_ids;
end;
$$;

-- -----------------------------------------------------------------------------
-- Create a parts request and send it to the chosen suppliers
-- -----------------------------------------------------------------------------
-- Idempotent per p_request_key: a double submit returns the first request.
--
-- Errors: NOT_AUTHENTICATED, NO_BUSINESS, INVALID_INPUT, CATEGORY_NOT_FOUND,
--         REPAIR_NOT_FOUND, REPAIR_CLOSED, NO_RECIPIENTS, TOO_MANY_RECIPIENTS,
--         SUPPLIER_NOT_ELIGIBLE (P0001); CHECK violations (23514).
create function public.create_parts_request(
  p_request_key         uuid,
  p_category_id         uuid,
  p_part_name           text,
  p_supplier_ids        uuid[],
  p_repair_job_id       uuid default null,
  p_device_make         text default null,
  p_device_model        text default null,
  p_description         text default null,
  p_quantity            integer default 1,
  p_preferred_condition public.part_condition default null,
  p_needed_by           date default null
)
returns table (parts_request_id uuid, parts_request_reference text, already_existed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
  v_repair      record;
  v_recipients  uuid[];
  v_next        bigint;
  v_reference   text;
  v_request_id  uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select m.business_id into v_business_id
  from public.business_members m
  where m.user_id = v_user_id
  limit 1;
  if v_business_id is null then
    raise exception 'NO_BUSINESS' using errcode = 'P0001';
  end if;

  if p_request_key is null or p_category_id is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_business_id::text || ':parts:' || p_request_key::text, 0));

  return query
    select pr.id, pr.reference, true
    from public.parts_requests pr
    where pr.business_id = v_business_id and pr.request_key = p_request_key;
  if found then
    return;
  end if;

  if not exists (select 1 from public.parts_categories c
                 where c.id = p_category_id and c.is_active) then
    raise exception 'CATEGORY_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_repair_job_id is not null then
    select j.id, j.status into v_repair
    from public.repair_jobs j
    where j.id = p_repair_job_id and j.business_id = v_business_id;
    if not found then
      raise exception 'REPAIR_NOT_FOUND' using errcode = 'P0001';
    end if;
    if v_repair.status in ('collected', 'cancelled') then
      raise exception 'REPAIR_CLOSED' using errcode = 'P0001';
    end if;
  end if;

  v_recipients := private.eligible_recipients(p_category_id, p_supplier_ids);

  -- Row lock on the business's counter serialises concurrent requests.
  insert into private.parts_request_counters as c (business_id, last_value)
  values (v_business_id, 1)
  on conflict (business_id) do update set last_value = c.last_value + 1
  returning c.last_value into v_next;

  v_reference := 'PR-' || case when v_next < 100000
                               then lpad(v_next::text, 5, '0')
                               else v_next::text end;

  insert into public.parts_requests (
    business_id, reference, repair_job_id, category_id, part_name, device_make,
    device_model, description, quantity, preferred_condition, needed_by,
    request_key, created_by)
  values (
    v_business_id, v_reference, p_repair_job_id, p_category_id, btrim(p_part_name),
    nullif(btrim(coalesce(p_device_make, '')), ''),
    nullif(btrim(coalesce(p_device_model, '')), ''),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_quantity, p_preferred_condition, p_needed_by, p_request_key, v_user_id)
  returning id into v_request_id;

  insert into public.parts_request_recipients (parts_request_id, business_id, supplier_id)
  select v_request_id, v_business_id, x from unnest(v_recipients) as x;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_business_id, 'parts_request.created', 'parts_request', v_request_id,
          jsonb_build_object('recipients', cardinality(v_recipients),
                             'repair_job_id', p_repair_job_id));

  parts_request_id := v_request_id;
  parts_request_reference := v_reference;
  already_existed := false;
  return next;
end;
$$;

-- -----------------------------------------------------------------------------
-- Send an open request to more suppliers
-- -----------------------------------------------------------------------------
-- Suppliers that already received it are skipped. Returns how many were
-- added.
--
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, REQUEST_NOT_OPEN, NO_RECIPIENTS,
--         TOO_MANY_RECIPIENTS, SUPPLIER_NOT_ELIGIBLE (P0001).
create function public.add_parts_request_recipients(
  p_parts_request_id uuid,
  p_supplier_ids     uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := (select auth.uid());
  v_request    record;
  v_recipients uuid[];
  v_added      integer;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select pr.id, pr.business_id, pr.status, pr.category_id into v_request
  from public.parts_requests pr
  where pr.id = p_parts_request_id
  for update;

  if not found or not private.is_business_member(v_request.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_request.status <> 'open' then
    raise exception 'REQUEST_NOT_OPEN' using errcode = 'P0001';
  end if;

  v_recipients := private.eligible_recipients(v_request.category_id, p_supplier_ids);

  -- UNION removes suppliers that already received the request.
  if (select count(*) from (
        select r.supplier_id from public.parts_request_recipients r
        where r.parts_request_id = v_request.id
        union
        select x from unnest(v_recipients) as x) as combined) > 50 then
    raise exception 'TOO_MANY_RECIPIENTS' using errcode = 'P0001';
  end if;

  insert into public.parts_request_recipients (parts_request_id, business_id, supplier_id)
  select v_request.id, v_request.business_id, x from unnest(v_recipients) as x
  on conflict (parts_request_id, supplier_id) do nothing;
  get diagnostics v_added = row_count;

  if v_added > 0 then
    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_request.business_id, 'parts_request.recipients_added',
            'parts_request', v_request.id, jsonb_build_object('added', v_added));
  end if;

  return v_added;
end;
$$;

-- -----------------------------------------------------------------------------
-- Cancel an open request
-- -----------------------------------------------------------------------------
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, REQUEST_NOT_OPEN (P0001).
create function public.cancel_parts_request(p_parts_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_request record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select pr.id, pr.business_id, pr.status into v_request
  from public.parts_requests pr
  where pr.id = p_parts_request_id
  for update;

  if not found or not private.is_business_member(v_request.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_request.status <> 'open' then
    raise exception 'REQUEST_NOT_OPEN' using errcode = 'P0001';
  end if;

  update public.parts_requests
  set status = 'cancelled', cancelled_at = now()
  where id = v_request.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id)
  values (v_user_id, v_request.business_id, 'parts_request.cancelled', 'parts_request', v_request.id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Submit or revise a quotation (supplier)
-- -----------------------------------------------------------------------------
-- Creates the supplier's quotation, or revises it (also after a withdrawal)
-- while the request is open. Every change increments the revision.
--
-- Errors: NOT_AUTHENTICATED, NO_SUPPLIER, NOT_FOUND, REQUEST_NOT_OPEN,
--         QUOTE_CLOSED, INVALID_INPUT (P0001); CHECK violations (23514).
create function public.submit_supplier_quote(
  p_parts_request_id  uuid,
  p_unit_price        numeric,
  p_quantity          integer,
  p_part_condition    public.part_condition,
  p_currency          public.currency_code default 'USD',
  p_available_in_days integer default 0,
  p_warranty_days     integer default null,
  p_notes             text default null
)
returns table (supplier_quote_id uuid, quote_revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_supplier_id uuid;
  v_request     record;
  v_quote       record;
  v_notes       text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select m.supplier_id into v_supplier_id
  from public.supplier_members m
  where m.user_id = v_user_id
  limit 1;
  if v_supplier_id is null then
    raise exception 'NO_SUPPLIER' using errcode = 'P0001';
  end if;

  -- numeric(12,2) would silently round extra decimals; refuse them instead.
  if p_unit_price is null or p_unit_price <> round(p_unit_price, 2) then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  -- FOR SHARE: blocks a concurrent accept/cancel until this commits.
  select pr.id, pr.business_id, pr.status, pr.reference into v_request
  from public.parts_requests pr
  where pr.id = p_parts_request_id
  for share;

  -- "Not sent to you" looks the same as "does not exist".
  if not found or not exists (
      select 1 from public.parts_request_recipients r
      where r.parts_request_id = v_request.id and r.supplier_id = v_supplier_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_request.status <> 'open' then
    raise exception 'REQUEST_NOT_OPEN' using errcode = 'P0001';
  end if;

  -- Serialise concurrent submissions by the same supplier.
  perform pg_advisory_xact_lock(
    hashtextextended(v_request.id::text || ':quote:' || v_supplier_id::text, 0));

  select q.id, q.status, q.revision into v_quote
  from public.supplier_quotes q
  where q.parts_request_id = v_request.id and q.supplier_id = v_supplier_id
  for update;

  if found then
    if v_quote.status in ('accepted', 'not_selected') then
      raise exception 'QUOTE_CLOSED' using errcode = 'P0001';
    end if;

    update public.supplier_quotes
    set status = 'submitted',
        unit_price = p_unit_price,
        currency = coalesce(p_currency, 'USD'),
        quantity = p_quantity,
        part_condition = p_part_condition,
        available_in_days = coalesce(p_available_in_days, 0),
        warranty_days = p_warranty_days,
        notes = v_notes,
        revision = revision + 1,
        submitted_at = now(),
        withdrawn_at = null,
        updated_by = v_user_id
    where id = v_quote.id
    returning id, revision into supplier_quote_id, quote_revision;

    insert into public.audit_logs (actor_id, supplier_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_supplier_id,
            case when v_quote.status = 'withdrawn' then 'supplier_quote.resubmitted'
                 else 'supplier_quote.revised' end,
            'supplier_quote', v_quote.id,
            jsonb_build_object('parts_request_id', v_request.id, 'revision', quote_revision));
  else
    insert into public.supplier_quotes (
      parts_request_id, business_id, supplier_id, unit_price, currency, quantity,
      part_condition, available_in_days, warranty_days, notes, created_by, updated_by)
    values (
      v_request.id, v_request.business_id, v_supplier_id, p_unit_price,
      coalesce(p_currency, 'USD'), p_quantity, p_part_condition,
      coalesce(p_available_in_days, 0), p_warranty_days, v_notes, v_user_id, v_user_id)
    returning id, revision into supplier_quote_id, quote_revision;

    insert into public.audit_logs (actor_id, supplier_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_supplier_id, 'supplier_quote.submitted', 'supplier_quote',
            supplier_quote_id, jsonb_build_object('parts_request_id', v_request.id));
  end if;

  return next;
end;
$$;

-- -----------------------------------------------------------------------------
-- Withdraw a quotation (supplier)
-- -----------------------------------------------------------------------------
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, REQUEST_NOT_OPEN,
--         QUOTE_NOT_SUBMITTED (P0001).
create function public.withdraw_supplier_quote(p_supplier_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := (select auth.uid());
  v_request_id uuid;
  v_request    record;
  v_quote      record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select q.parts_request_id into v_request_id
  from public.supplier_quotes q
  where q.id = p_supplier_quote_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Lock order: request first, then quotation.
  select pr.id, pr.status into v_request
  from public.parts_requests pr
  where pr.id = v_request_id
  for share;

  select q.id, q.supplier_id, q.status into v_quote
  from public.supplier_quotes q
  where q.id = p_supplier_quote_id
  for update;

  if not found or not private.is_supplier_member(v_quote.supplier_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_request.status <> 'open' then
    raise exception 'REQUEST_NOT_OPEN' using errcode = 'P0001';
  end if;
  if v_quote.status <> 'submitted' then
    raise exception 'QUOTE_NOT_SUBMITTED' using errcode = 'P0001';
  end if;

  update public.supplier_quotes
  set status = 'withdrawn',
      withdrawn_at = now(),
      revision = revision + 1,
      updated_by = v_user_id
  where id = v_quote.id;

  insert into public.audit_logs (actor_id, supplier_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_quote.supplier_id, 'supplier_quote.withdrawn', 'supplier_quote',
          v_quote.id, jsonb_build_object('parts_request_id', v_request.id));
end;
$$;

-- -----------------------------------------------------------------------------
-- Accept one quotation (business)
-- -----------------------------------------------------------------------------
-- p_expected_revision is the revision the business was shown. The request
-- becomes 'accepted', the quotation 'accepted' and every other submitted
-- quotation 'not_selected'.
--
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, REQUEST_NOT_OPEN,
--         QUOTE_NOT_AVAILABLE, QUOTE_CHANGED (P0001).
create function public.accept_supplier_quote(
  p_supplier_quote_id uuid,
  p_expected_revision integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := (select auth.uid());
  v_request_id uuid;
  v_request    record;
  v_quote      record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select q.parts_request_id into v_request_id
  from public.supplier_quotes q
  where q.id = p_supplier_quote_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select pr.id, pr.business_id, pr.status into v_request
  from public.parts_requests pr
  where pr.id = v_request_id
  for update;

  if not found or not private.is_business_member(v_request.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_request.status <> 'open' then
    raise exception 'REQUEST_NOT_OPEN' using errcode = 'P0001';
  end if;

  select q.id, q.supplier_id, q.status, q.revision, q.total_price, q.currency into v_quote
  from public.supplier_quotes q
  where q.id = p_supplier_quote_id
  for update;

  if v_quote.status <> 'submitted' then
    raise exception 'QUOTE_NOT_AVAILABLE' using errcode = 'P0001';
  end if;
  if p_expected_revision is null or v_quote.revision <> p_expected_revision then
    raise exception 'QUOTE_CHANGED' using errcode = 'P0001';
  end if;

  update public.supplier_quotes
  set status = 'accepted', accepted_at = now()
  where id = v_quote.id;

  update public.supplier_quotes
  set status = 'not_selected'
  where parts_request_id = v_request.id
    and id <> v_quote.id
    and status = 'submitted';

  update public.parts_requests
  set status = 'accepted', accepted_at = now()
  where id = v_request.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_request.business_id, 'parts_request.quote_accepted', 'parts_request',
          v_request.id,
          jsonb_build_object('supplier_quote_id', v_quote.id,
                             'supplier_id', v_quote.supplier_id,
                             'total_price', v_quote.total_price,
                             'currency', v_quote.currency,
                             'revision', v_quote.revision));
end;
$$;

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on function private.eligible_recipients(uuid, uuid[])
  from public, anon, authenticated;

revoke all on function
  public.list_parts_suppliers(uuid),
  public.update_supplier_profile(text, text, text, boolean, uuid[], text, text, text),
  public.create_parts_request(uuid, uuid, text, uuid[], uuid, text, text, text, integer,
                              public.part_condition, date),
  public.add_parts_request_recipients(uuid, uuid[]),
  public.cancel_parts_request(uuid),
  public.submit_supplier_quote(uuid, numeric, integer, public.part_condition,
                               public.currency_code, integer, integer, text),
  public.withdraw_supplier_quote(uuid),
  public.accept_supplier_quote(uuid, integer)
from public, anon;

grant execute on function
  public.list_parts_suppliers(uuid),
  public.update_supplier_profile(text, text, text, boolean, uuid[], text, text, text),
  public.create_parts_request(uuid, uuid, text, uuid[], uuid, text, text, text, integer,
                              public.part_condition, date),
  public.add_parts_request_recipients(uuid, uuid[]),
  public.cancel_parts_request(uuid),
  public.submit_supplier_quote(uuid, numeric, integer, public.part_condition,
                               public.currency_code, integer, integer, text),
  public.withdraw_supplier_quote(uuid),
  public.accept_supplier_quote(uuid, integer)
to authenticated;
