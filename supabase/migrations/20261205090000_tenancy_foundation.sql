-- =============================================================================
-- FixDesk Phase 2: authentication and tenancy foundation
--
-- Creates: profiles, businesses, business_members, suppliers, supplier_members,
--          audit_logs; RLS on all of them; registration functions.
--
-- Security model
--   * Every table has Row Level Security enabled. Nothing is readable by the
--     `anon` role (signed-out visitors).
--   * Organisations and memberships can ONLY be created through
--     register_business() / register_supplier(). There are no INSERT policies,
--     so a user can never add themselves to someone else's organisation.
--   * Membership checks used inside policies live in the `private` schema,
--     which is not exposed through the Supabase Data API.
--   * SECURITY DEFINER functions set an empty search_path and use fully
--     qualified names to prevent search_path hijacking.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Remove pre-existing prototype tables (found empty on 2026-12-05; approved by
-- the project owner). Refuses to run if any of them contains rows, and does
-- not CASCADE, so nothing else can be dropped implicitly. On a fresh database
-- this block does nothing. `customers` returns properly in Phase 3.
-- -----------------------------------------------------------------------------
do $$
declare
  v_table text;
  v_rows  bigint;
begin
  foreach v_table in array array['customers', 'businesses', 'suppliers'] loop
    if to_regclass(format('public.%I', v_table)) is not null then
      execute format('select count(*) from public.%I', v_table) into v_rows;
      if v_rows > 0 then
        raise exception 'Refusing to drop public.%: it contains % row(s)', v_table, v_rows;
      end if;
      execute format('drop table public.%I', v_table);
    end if;
  end loop;
end;
$$;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'staff');

-- -----------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- -----------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on sign-up
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default ''
              check (char_length(full_name) <= 120),
  -- Phone numbers are stored as text in E.164 format (e.g. +263771234567).
  phone       text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- businesses: repair-business tenants
-- -----------------------------------------------------------------------------
create table public.businesses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 120),
  phone       text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  city        text not null check (char_length(btrim(city)) between 2 and 80),
  address     text check (address is null or char_length(address) <= 200),
  email       text check (email is null or (char_length(email) <= 254
                          and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index businesses_created_by_idx on public.businesses (created_by);

create trigger businesses_set_updated_at
  before update on public.businesses
  for each row execute function private.set_updated_at();

create table public.business_members (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.member_role not null default 'staff',
  created_at   timestamptz not null default now(),
  unique (business_id, user_id)
);

create index business_members_user_id_idx on public.business_members (user_id);

-- -----------------------------------------------------------------------------
-- suppliers: parts-supplier tenants
-- (parts categories and detailed operating areas arrive in Phase 4)
-- -----------------------------------------------------------------------------
create table public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 120),
  phone       text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  city        text not null check (char_length(btrim(city)) between 2 and 80),
  address     text check (address is null or char_length(address) <= 200),
  email       text check (email is null or (char_length(email) <= 254
                          and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  contact_person text check (contact_person is null
                             or char_length(btrim(contact_person)) between 2 and 120),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index suppliers_created_by_idx on public.suppliers (created_by);

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function private.set_updated_at();

create table public.supplier_members (
  id           uuid primary key default gen_random_uuid(),
  supplier_id  uuid not null references public.suppliers (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.member_role not null default 'staff',
  created_at   timestamptz not null default now(),
  unique (supplier_id, user_id)
);

create index supplier_members_user_id_idx on public.supplier_members (user_id);

-- -----------------------------------------------------------------------------
-- audit_logs: append-only record of important actions.
-- Written only by SECURITY DEFINER functions; never directly by clients.
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles (id) on delete set null,
  business_id  uuid references public.businesses (id) on delete set null,
  supplier_id  uuid references public.suppliers (id) on delete set null,
  action       text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type  text not null check (char_length(entity_type) <= 60),
  entity_id    uuid,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  check (num_nonnulls(business_id, supplier_id) <= 1)
);

create index audit_logs_business_idx on public.audit_logs (business_id, created_at desc);
create index audit_logs_supplier_idx on public.audit_logs (supplier_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id);

-- -----------------------------------------------------------------------------
-- Membership helpers (private schema, used by RLS policies)
-- SECURITY DEFINER so policies on the membership tables do not recurse.
-- They only ever answer questions about the *calling* user.
-- -----------------------------------------------------------------------------
create function private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
  );
$$;

create function private.is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

create function private.is_supplier_member(p_supplier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.supplier_members m
    where m.supplier_id = p_supplier_id
      and m.user_id = (select auth.uid())
  );
$$;

create function private.is_supplier_owner(p_supplier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.supplier_members m
    where m.supplier_id = p_supplier_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

-- True when the calling user and p_user_id belong to the same organisation.
create function private.shares_organisation_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members mine
    join public.business_members theirs on theirs.business_id = mine.business_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  ) or exists (
    select 1
    from public.supplier_members mine
    join public.supplier_members theirs on theirs.supplier_id = mine.supplier_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.is_business_member(uuid),
  private.is_business_owner(uuid),
  private.is_supplier_member(uuid),
  private.is_supplier_owner(uuid),
  private.shares_organisation_with(uuid)
to authenticated;

-- -----------------------------------------------------------------------------
-- Create a profile automatically for every new auth user
-- -----------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    -- full_name comes from user-supplied sign-up metadata: trim and cap it.
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120)
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Table privileges (defence in depth on top of RLS)
-- Supabase grants broad default privileges on public tables; narrow them.
-- -----------------------------------------------------------------------------
revoke all on table
  public.profiles, public.businesses, public.business_members,
  public.suppliers, public.supplier_members, public.audit_logs
from anon, authenticated;

grant select on table
  public.profiles, public.businesses, public.business_members,
  public.suppliers, public.supplier_members, public.audit_logs
to authenticated;

-- Only these columns may ever be changed by a signed-in user.
grant update (full_name, phone) on table public.profiles to authenticated;
grant update (name, phone, city, address, email) on table public.businesses to authenticated;
grant update (name, phone, city, address, email, contact_person) on table public.suppliers to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.businesses       enable row level security;
alter table public.business_members enable row level security;
alter table public.suppliers        enable row level security;
alter table public.supplier_members enable row level security;
alter table public.audit_logs       enable row level security;

-- profiles: see yourself and teammates; edit only yourself.
create policy "profiles: read own or teammates"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_organisation_with(id));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- businesses: members read; owners update. No insert/delete policies.
create policy "businesses: members read"
  on public.businesses for select to authenticated
  using (private.is_business_member(id));

create policy "businesses: owners update"
  on public.businesses for update to authenticated
  using (private.is_business_owner(id))
  with check (private.is_business_owner(id));

-- business_members: members see their own organisation's membership list.
create policy "business_members: members read"
  on public.business_members for select to authenticated
  using (private.is_business_member(business_id));

-- suppliers: members read; owners update. No insert/delete policies.
-- (Phase 4 will add limited visibility of supplier names to businesses
--  receiving their quotations.)
create policy "suppliers: members read"
  on public.suppliers for select to authenticated
  using (private.is_supplier_member(id));

create policy "suppliers: owners update"
  on public.suppliers for update to authenticated
  using (private.is_supplier_owner(id))
  with check (private.is_supplier_owner(id));

create policy "supplier_members: members read"
  on public.supplier_members for select to authenticated
  using (private.is_supplier_member(supplier_id));

-- audit_logs: organisation owners may read their organisation's log.
create policy "audit_logs: owners read"
  on public.audit_logs for select to authenticated
  using (
    (business_id is not null and private.is_business_owner(business_id))
    or (supplier_id is not null and private.is_supplier_owner(supplier_id))
  );

-- -----------------------------------------------------------------------------
-- Registration functions (the only way to create an organisation)
--
-- MVP rule: one account belongs to exactly one organisation. The advisory
-- lock serialises concurrent calls for the same user, so a double-submitted
-- form cannot create two organisations.
--
-- Errors raised with SQLSTATE P0001 and a stable message code that the app
-- maps to a user-friendly message:
--   NOT_AUTHENTICATED, ALREADY_REGISTERED
-- Invalid field values fail the table CHECK constraints (SQLSTATE 23514).
-- -----------------------------------------------------------------------------
create function public.register_business(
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
     or exists (select 1 from public.supplier_members where user_id = v_user_id) then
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

create function public.register_supplier(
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
     or exists (select 1 from public.supplier_members where user_id = v_user_id) then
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

revoke all on function public.register_business(text, text, text, text, text) from public, anon;
revoke all on function public.register_supplier(text, text, text, text, text, text) from public, anon;
grant execute on function public.register_business(text, text, text, text, text) to authenticated;
grant execute on function public.register_supplier(text, text, text, text, text, text) to authenticated;
