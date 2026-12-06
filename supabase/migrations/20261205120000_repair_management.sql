-- =============================================================================
-- FixDesk Phase 3: repair management
-- =============================================================================
-- Customers, devices, repair jobs, status history, notes and photo
-- attachments for repair businesses.
--
-- Tenancy model (same as Phase 2):
--   * Every row carries business_id and RLS limits access to members of that
--     business (private.is_business_member).
--   * Child rows reference their parent with a composite foreign key that
--     includes business_id, so a row can never point at another business's
--     customer, device or repair job, even if someone guesses an ID.
--   * Columns users must not set themselves (reference, status, created_by,
--     timestamps) are excluded from INSERT/UPDATE grants.
--
-- Business rules enforced in the database:
--   * Repair references (FD-00001, ...) come from a per-business counter that
--     is incremented atomically, never from a client-side count.
--   * Status changes only happen through public.change_repair_status(), which
--     checks the allowed transitions, records history and writes an audit log.
--   * Collected and cancelled repairs are closed and cannot be edited.
--   * Intake (customer + device + repair) is one transaction and is idempotent
--     per intake_key, so double submits and retries create one repair.
--
-- Errors raised with SQLSTATE P0001 use stable message codes that the app
-- maps to friendly messages (lib/supabase/errors.ts).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.repair_status as enum (
  'received',
  'diagnosing',
  'awaiting_approval',
  'awaiting_parts',
  'in_repair',
  'ready_for_collection',
  'collected',
  'cancelled'
);

create type public.device_type as enum (
  'phone', 'tablet', 'laptop', 'desktop', 'smartwatch', 'other'
);

-- Who may see a note or photo: staff only, or also the customer (Phase 5
-- tracking page).
create type public.repair_visibility as enum ('internal', 'customer');

-- Zimbabwe trades in US dollars and ZiG (ISO 4217 code ZWG).
create type public.currency_code as enum ('USD', 'ZWG');

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Parses a UUID, returning null instead of raising on bad input. Used by the
-- storage policies, where object names are user-supplied strings.
create function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Customers
-- -----------------------------------------------------------------------------
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  full_name   text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone       text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email       text check (email is null or (char_length(email) <= 254
                          and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  notes       text check (notes is null or char_length(notes) <= 1000),
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- One customer record per phone number within a business.
  constraint customers_business_phone_key unique (business_id, phone),
  constraint customers_id_business_key unique (id, business_id)
);

create index customers_business_created_idx on public.customers (business_id, created_at desc);
create index customers_business_name_idx on public.customers (business_id, full_name);
create index customers_created_by_idx on public.customers (created_by);

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Devices
-- -----------------------------------------------------------------------------
-- Never store device PINs, passcodes or account passwords here.
create table public.devices (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  customer_id   uuid not null,
  device_type   public.device_type not null,
  brand         text not null check (char_length(btrim(brand)) between 1 and 60),
  model         text not null check (char_length(btrim(model)) between 1 and 80),
  serial_number text check (serial_number is null or char_length(serial_number) between 1 and 60),
  colour        text check (colour is null or char_length(colour) between 1 and 40),
  notes         text check (notes is null or char_length(notes) <= 500),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint devices_customer_fkey foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete restrict,
  constraint devices_id_customer_business_key unique (id, customer_id, business_id)
);

create index devices_customer_idx on public.devices (customer_id, business_id);
create index devices_business_created_idx on public.devices (business_id, created_at desc);
create index devices_created_by_idx on public.devices (created_by);

create trigger devices_set_updated_at
  before update on public.devices
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Repair jobs
-- -----------------------------------------------------------------------------
create table public.repair_jobs (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  -- Assigned by trigger from private.repair_reference_counters.
  reference        text not null,
  customer_id      uuid not null,
  device_id        uuid not null,
  status           public.repair_status not null default 'received',
  reported_fault   text not null check (char_length(btrim(reported_fault)) between 3 and 2000),
  -- Condition on arrival and accessories handed over (e.g. "cracked back,
  -- no SIM tray, charger included").
  intake_condition text check (intake_condition is null or char_length(intake_condition) <= 1000),
  diagnosis        text check (diagnosis is null or char_length(diagnosis) <= 4000),
  estimate_amount  numeric(12, 2) check (estimate_amount is null or estimate_amount >= 0),
  currency         public.currency_code not null default 'USD',
  promised_at      date,
  -- Client-generated idempotency key for the intake form.
  intake_key       uuid not null,
  received_at      timestamptz not null default now(),
  completed_at     timestamptz,
  collected_at     timestamptz,
  created_by       uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint repair_jobs_business_reference_key unique (business_id, reference),
  constraint repair_jobs_business_intake_key unique (business_id, intake_key),
  constraint repair_jobs_id_business_key unique (id, business_id),
  constraint repair_jobs_customer_fkey foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete restrict,
  -- The device must belong to the same customer and business.
  constraint repair_jobs_device_fkey foreign key (device_id, customer_id, business_id)
    references public.devices (id, customer_id, business_id) on delete restrict
);

create index repair_jobs_business_created_idx on public.repair_jobs (business_id, created_at desc);
create index repair_jobs_business_status_idx on public.repair_jobs (business_id, status);
create index repair_jobs_customer_idx on public.repair_jobs (customer_id, business_id);
create index repair_jobs_device_idx on public.repair_jobs (device_id, customer_id, business_id);
create index repair_jobs_created_by_idx on public.repair_jobs (created_by);

create trigger repair_jobs_set_updated_at
  before update on public.repair_jobs
  for each row execute function private.set_updated_at();

-- Per-business reference counter. Lives in the private schema so it is not
-- reachable through the API.
create table private.repair_reference_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_value  bigint not null check (last_value > 0)
);

create function private.assign_repair_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  -- The upsert takes a row lock on the business's counter, so concurrent
  -- inserts are serialised and every reference is unique.
  insert into private.repair_reference_counters as c (business_id, last_value)
  values (new.business_id, 1)
  on conflict (business_id) do update set last_value = c.last_value + 1
  returning c.last_value into v_next;

  new.reference := 'FD-' || case when v_next < 100000
                                 then lpad(v_next::text, 5, '0')
                                 else v_next::text end;
  -- A new repair always starts at the beginning of the workflow.
  new.status := 'received';
  new.received_at := now();
  new.completed_at := null;
  new.collected_at := null;
  return new;
end;
$$;

create trigger repair_jobs_assign_reference
  before insert on public.repair_jobs
  for each row execute function private.assign_repair_reference();

-- Closed repairs are read-only.
create function private.guard_closed_repair()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('collected', 'cancelled') then
    raise exception 'REPAIR_CLOSED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger repair_jobs_guard_closed
  before update on public.repair_jobs
  for each row execute function private.guard_closed_repair();

-- -----------------------------------------------------------------------------
-- Status workflow
-- -----------------------------------------------------------------------------
-- Allowed transitions. The app mirrors this list in
-- features/repairs/status.ts; an integration test checks they match.
create table public.repair_status_transitions (
  from_status public.repair_status not null,
  to_status   public.repair_status not null,
  primary key (from_status, to_status),
  check (from_status <> to_status)
);

insert into public.repair_status_transitions (from_status, to_status) values
  ('received',             'diagnosing'),
  ('received',             'cancelled'),
  ('diagnosing',           'awaiting_approval'),
  ('diagnosing',           'awaiting_parts'),
  ('diagnosing',           'in_repair'),
  ('diagnosing',           'cancelled'),
  ('awaiting_approval',    'awaiting_parts'),
  ('awaiting_approval',    'in_repair'),
  ('awaiting_approval',    'cancelled'),
  ('awaiting_parts',       'in_repair'),
  ('awaiting_parts',       'cancelled'),
  ('in_repair',            'awaiting_parts'),
  ('in_repair',            'ready_for_collection'),
  ('in_repair',            'cancelled'),
  ('ready_for_collection', 'in_repair'),
  ('ready_for_collection', 'collected');

create table public.repair_status_history (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  repair_job_id uuid not null,
  from_status   public.repair_status,
  to_status     public.repair_status not null,
  note          text check (note is null or char_length(note) <= 500),
  changed_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint repair_status_history_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade
);

create index repair_status_history_job_idx
  on public.repair_status_history (repair_job_id, business_id, created_at);
create index repair_status_history_changed_by_idx on public.repair_status_history (changed_by);

-- Records the initial "received" entry and an audit log when a repair is
-- created. SECURITY DEFINER because users cannot write history or audit rows
-- directly.
create function private.record_repair_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.repair_status_history
    (business_id, repair_job_id, from_status, to_status, changed_by)
  values (new.business_id, new.id, null, new.status, (select auth.uid()));

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), new.business_id, 'repair.created', 'repair_job', new.id,
          jsonb_build_object('reference', new.reference));
  return null;
end;
$$;

create trigger repair_jobs_record_created
  after insert on public.repair_jobs
  for each row execute function private.record_repair_created();

-- Audit estimate changes: they matter when a customer disputes a price.
create function private.record_estimate_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), new.business_id, 'repair.estimate_changed', 'repair_job', new.id,
          jsonb_build_object(
            'from_amount', old.estimate_amount, 'from_currency', old.currency,
            'to_amount', new.estimate_amount, 'to_currency', new.currency));
  return null;
end;
$$;

create trigger repair_jobs_record_estimate_changed
  after update of estimate_amount, currency on public.repair_jobs
  for each row
  when (old.estimate_amount is distinct from new.estimate_amount
        or old.currency is distinct from new.currency)
  execute function private.record_estimate_changed();

-- -----------------------------------------------------------------------------
-- Notes and customer-facing updates
-- -----------------------------------------------------------------------------
-- Notes are append-only: customer-facing updates may already have been seen,
-- and internal notes form part of the job record.
create table public.repair_notes (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  repair_job_id uuid not null,
  visibility    public.repair_visibility not null default 'internal',
  body          text not null check (char_length(btrim(body)) between 1 and 2000),
  author_id     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint repair_notes_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade
);

create index repair_notes_job_idx on public.repair_notes (repair_job_id, business_id, created_at);
create index repair_notes_author_idx on public.repair_notes (author_id);

-- -----------------------------------------------------------------------------
-- Photo attachments (files live in the private "repair-attachments" bucket)
-- -----------------------------------------------------------------------------
create table public.repair_attachments (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  repair_job_id uuid not null,
  -- "<business_id>/<repair_job_id>/<attachment_id>.<ext>"
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) between 1 and 200),
  content_type  text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes    integer not null check (size_bytes between 1 and 5242880),
  visibility    public.repair_visibility not null default 'internal',
  caption       text check (caption is null or char_length(caption) <= 200),
  uploaded_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint repair_attachments_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade,
  constraint repair_attachments_path_check check (
    storage_path ~ ('^' || business_id::text || '/' || repair_job_id::text || '/'
                    || id::text || '\.(jpg|png|webp)$'))
);

create index repair_attachments_job_idx
  on public.repair_attachments (repair_job_id, business_id, created_at);
create index repair_attachments_uploaded_by_idx on public.repair_attachments (uploaded_by);

-- Caps photos per repair so one job cannot fill the storage quota.
create function private.limit_repair_attachments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('attachments:' || new.repair_job_id::text, 0));
  if (select count(*) from public.repair_attachments a
      where a.repair_job_id = new.repair_job_id) >= 20 then
    raise exception 'ATTACHMENT_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger repair_attachments_limit
  before insert on public.repair_attachments
  for each row execute function private.limit_repair_attachments();

-- -----------------------------------------------------------------------------
-- List views (security_invoker: the caller's RLS applies to every table)
-- -----------------------------------------------------------------------------
create view public.repair_job_list
with (security_invoker = true)
as
select
  j.id,
  j.business_id,
  j.reference,
  j.status,
  j.reported_fault,
  j.estimate_amount,
  j.currency,
  j.promised_at,
  j.received_at,
  j.updated_at,
  j.customer_id,
  c.full_name   as customer_name,
  c.phone       as customer_phone,
  j.device_id,
  d.device_type,
  d.brand       as device_brand,
  d.model       as device_model
from public.repair_jobs j
join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
join public.devices d on d.id = j.device_id and d.business_id = j.business_id;

create view public.device_list
with (security_invoker = true)
as
select
  d.id,
  d.business_id,
  d.device_type,
  d.brand,
  d.model,
  d.serial_number,
  d.colour,
  d.created_at,
  d.customer_id,
  c.full_name as customer_name,
  c.phone     as customer_phone
from public.devices d
join public.customers c on c.id = d.customer_id and c.business_id = d.business_id;

-- -----------------------------------------------------------------------------
-- Privileges (defence in depth on top of RLS)
-- -----------------------------------------------------------------------------
revoke all on table
  public.customers, public.devices, public.repair_jobs,
  public.repair_status_transitions, public.repair_status_history,
  public.repair_notes, public.repair_attachments,
  public.repair_job_list, public.device_list
from anon, authenticated;

grant select on table
  public.customers, public.devices, public.repair_jobs,
  public.repair_status_transitions, public.repair_status_history,
  public.repair_notes, public.repair_attachments,
  public.repair_job_list, public.device_list
to authenticated;

grant insert (business_id, full_name, phone, email, notes)
  on table public.customers to authenticated;
grant update (full_name, phone, email, notes)
  on table public.customers to authenticated;

grant insert (business_id, customer_id, device_type, brand, model, serial_number, colour, notes)
  on table public.devices to authenticated;
grant update (device_type, brand, model, serial_number, colour, notes)
  on table public.devices to authenticated;

grant insert (business_id, customer_id, device_id, reported_fault, intake_condition,
              diagnosis, estimate_amount, currency, promised_at, intake_key)
  on table public.repair_jobs to authenticated;
-- No status column: status changes go through change_repair_status().
grant update (reported_fault, intake_condition, diagnosis, estimate_amount, currency, promised_at)
  on table public.repair_jobs to authenticated;

grant insert (business_id, repair_job_id, visibility, body)
  on table public.repair_notes to authenticated;

grant insert (id, business_id, repair_job_id, storage_path, file_name, content_type,
              size_bytes, visibility, caption)
  on table public.repair_attachments to authenticated;
grant delete on table public.repair_attachments to authenticated;

revoke all on function
  private.try_uuid(text),
  private.assign_repair_reference(),
  private.guard_closed_repair(),
  private.record_repair_created(),
  private.record_estimate_changed(),
  private.limit_repair_attachments()
from public, anon, authenticated;
grant execute on function private.try_uuid(text) to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.customers                 enable row level security;
alter table public.devices                   enable row level security;
alter table public.repair_jobs               enable row level security;
alter table public.repair_status_transitions enable row level security;
alter table public.repair_status_history     enable row level security;
alter table public.repair_notes              enable row level security;
alter table public.repair_attachments        enable row level security;

create policy "customers: members read" on public.customers
  for select to authenticated using (private.is_business_member(business_id));
create policy "customers: members create" on public.customers
  for insert to authenticated with check (private.is_business_member(business_id));
create policy "customers: members update" on public.customers
  for update to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

create policy "devices: members read" on public.devices
  for select to authenticated using (private.is_business_member(business_id));
create policy "devices: members create" on public.devices
  for insert to authenticated with check (private.is_business_member(business_id));
create policy "devices: members update" on public.devices
  for update to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

create policy "repair_jobs: members read" on public.repair_jobs
  for select to authenticated using (private.is_business_member(business_id));
create policy "repair_jobs: members create" on public.repair_jobs
  for insert to authenticated with check (private.is_business_member(business_id));
create policy "repair_jobs: members update" on public.repair_jobs
  for update to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

create policy "repair_status_transitions: signed-in read" on public.repair_status_transitions
  for select to authenticated using (true);

create policy "repair_status_history: members read" on public.repair_status_history
  for select to authenticated using (private.is_business_member(business_id));

create policy "repair_notes: members read" on public.repair_notes
  for select to authenticated using (private.is_business_member(business_id));
create policy "repair_notes: members create" on public.repair_notes
  for insert to authenticated with check (private.is_business_member(business_id));

create policy "repair_attachments: members read" on public.repair_attachments
  for select to authenticated using (private.is_business_member(business_id));
create policy "repair_attachments: members create" on public.repair_attachments
  for insert to authenticated with check (private.is_business_member(business_id));
create policy "repair_attachments: members delete" on public.repair_attachments
  for delete to authenticated using (private.is_business_member(business_id));

-- -----------------------------------------------------------------------------
-- Intake: customer + device + repair job in one transaction
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER: every insert runs with the caller's privileges, so the
-- RLS policies and column grants above apply exactly as for direct inserts.
-- Pass p_customer_id / p_device_id to reuse existing records, or the details
-- to create new ones.
--
-- Errors: NOT_AUTHENTICATED, NO_BUSINESS, CUSTOMER_PHONE_EXISTS,
--         CUSTOMER_NOT_FOUND, DEVICE_NOT_FOUND (P0001); CHECK violations for
--         invalid values (23514 / 23502).
create function public.create_repair_intake(
  p_intake_key           uuid,
  p_reported_fault       text,
  p_customer_id          uuid default null,
  p_customer_full_name   text default null,
  p_customer_phone       text default null,
  p_customer_email       text default null,
  p_device_id            uuid default null,
  p_device_type          public.device_type default null,
  p_device_brand         text default null,
  p_device_model         text default null,
  p_device_serial_number text default null,
  p_device_colour        text default null,
  p_intake_condition     text default null,
  p_estimate_amount      numeric default null,
  p_currency             public.currency_code default 'USD',
  p_promised_at          date default null
)
returns table (repair_job_id uuid, repair_reference text, already_existed boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
  v_customer_id uuid := p_customer_id;
  v_device_id   uuid := p_device_id;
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

  if p_intake_key is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  -- Serialise submissions with the same key; the second one then finds the
  -- repair created by the first and returns it.
  perform pg_advisory_xact_lock(
    hashtextextended(v_business_id::text || ':' || p_intake_key::text, 0));

  return query
    select j.id, j.reference, true
    from public.repair_jobs j
    where j.business_id = v_business_id and j.intake_key = p_intake_key;
  if found then
    return;
  end if;

  if v_customer_id is null then
    if exists (select 1 from public.customers c
               where c.business_id = v_business_id
                 and c.phone = btrim(coalesce(p_customer_phone, ''))) then
      raise exception 'CUSTOMER_PHONE_EXISTS' using errcode = 'P0001';
    end if;

    insert into public.customers (business_id, full_name, phone, email)
    values (v_business_id,
            btrim(p_customer_full_name),
            btrim(p_customer_phone),
            nullif(lower(btrim(coalesce(p_customer_email, ''))), ''))
    returning id into v_customer_id;
  else
    perform 1 from public.customers c
    where c.id = v_customer_id and c.business_id = v_business_id;
    if not found then
      raise exception 'CUSTOMER_NOT_FOUND' using errcode = 'P0001';
    end if;
  end if;

  if v_device_id is null then
    insert into public.devices (business_id, customer_id, device_type, brand, model,
                                serial_number, colour)
    values (v_business_id, v_customer_id, p_device_type,
            btrim(p_device_brand), btrim(p_device_model),
            nullif(btrim(coalesce(p_device_serial_number, '')), ''),
            nullif(btrim(coalesce(p_device_colour, '')), ''))
    returning id into v_device_id;
  else
    perform 1 from public.devices d
    where d.id = v_device_id and d.customer_id = v_customer_id
      and d.business_id = v_business_id;
    if not found then
      raise exception 'DEVICE_NOT_FOUND' using errcode = 'P0001';
    end if;
  end if;

  insert into public.repair_jobs (business_id, customer_id, device_id, reported_fault,
                                  intake_condition, estimate_amount, currency,
                                  promised_at, intake_key)
  values (v_business_id, v_customer_id, v_device_id, btrim(p_reported_fault),
          nullif(btrim(coalesce(p_intake_condition, '')), ''),
          p_estimate_amount, coalesce(p_currency, 'USD'), p_promised_at, p_intake_key)
  returning id, reference into repair_job_id, repair_reference;

  already_existed := false;
  return next;
end;
$$;

revoke all on function public.create_repair_intake(
  uuid, text, uuid, text, text, text, uuid, public.device_type, text, text, text,
  text, text, numeric, public.currency_code, date) from public, anon;
grant execute on function public.create_repair_intake(
  uuid, text, uuid, text, text, text, uuid, public.device_type, text, text, text,
  text, text, numeric, public.currency_code, date) to authenticated;

-- -----------------------------------------------------------------------------
-- Status changes
-- -----------------------------------------------------------------------------
-- p_expected_status is the status the user saw when choosing the new one.
-- If someone else changed it in the meantime (or the form was submitted
-- twice), the call fails with STATUS_CHANGED instead of applying a stale
-- decision.
--
-- Errors: NOT_AUTHENTICATED, NOT_FOUND, STATUS_CHANGED,
--         INVALID_STATUS_TRANSITION, NOTE_TOO_LONG (P0001).
create function public.change_repair_status(
  p_repair_job_id   uuid,
  p_expected_status public.repair_status,
  p_new_status      public.repair_status,
  p_note            text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_job     record;
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select j.id, j.business_id, j.status into v_job
  from public.repair_jobs j
  where j.id = p_repair_job_id
  for update;

  -- Same error for "does not exist" and "belongs to another business", so
  -- other tenants' IDs cannot be probed.
  if not found or not private.is_business_member(v_job.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_job.status <> p_expected_status then
    raise exception 'STATUS_CHANGED' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.repair_status_transitions t
                 where t.from_status = v_job.status and t.to_status = p_new_status) then
    raise exception 'INVALID_STATUS_TRANSITION' using errcode = 'P0001';
  end if;

  if char_length(v_note) > 500 then
    raise exception 'NOTE_TOO_LONG' using errcode = 'P0001';
  end if;

  update public.repair_jobs
  set status = p_new_status,
      completed_at = case
        when p_new_status = 'ready_for_collection' then now()
        when p_new_status in ('in_repair', 'awaiting_parts') then null
        else completed_at end,
      collected_at = case when p_new_status = 'collected' then now() else collected_at end
  where id = v_job.id;

  insert into public.repair_status_history
    (business_id, repair_job_id, from_status, to_status, note, changed_by)
  values (v_job.business_id, v_job.id, v_job.status, p_new_status, v_note, v_user_id);

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_job.business_id, 'repair.status_changed', 'repair_job', v_job.id,
          jsonb_build_object('from', v_job.status, 'to', p_new_status));
end;
$$;

revoke all on function public.change_repair_status(
  uuid, public.repair_status, public.repair_status, text) from public, anon;
grant execute on function public.change_repair_status(
  uuid, public.repair_status, public.repair_status, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: private bucket for repair photos
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('repair-attachments', 'repair-attachments', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Object names are "<business_id>/<repair_job_id>/<file>". Members may read,
-- upload and delete files in their own business's folders only, and uploads
-- must target an existing repair job of that business. There is no UPDATE
-- policy: files are never overwritten in place.
create policy "repair attachments: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'repair-attachments'
    and private.is_business_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "repair attachments: members upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'repair-attachments'
    and private.is_business_member(private.try_uuid((storage.foldername(name))[1]))
    and exists (
      select 1 from public.repair_jobs j
      where j.id = private.try_uuid((storage.foldername(name))[2])
        and j.business_id = private.try_uuid((storage.foldername(name))[1])
    )
  );

create policy "repair attachments: members delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'repair-attachments'
    and private.is_business_member(private.try_uuid((storage.foldername(name))[1]))
  );
