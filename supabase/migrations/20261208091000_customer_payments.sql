-- =============================================================================
-- FixDesk Phase 5B (parts 4-5): customers pay; deposit before repair;
-- "I've paid" notices; Pesepay; seen receipts for customer updates
-- =============================================================================
--
-- 1. Deposit before repair. The shop sets repair_jobs.deposit_required. Until
--    that much is paid, the repair cannot move from received / diagnosing /
--    awaiting approval to awaiting parts, in repair or later
--    (PAYMENT_REQUIRED). Only the owner may lower or clear a deposit.
--
-- 2. Shop payment details (business_payment_methods): bank transfer,
--    EcoCash, OneMoney, InnBucks and O'mari account details that customers
--    see when paying. Owner-managed.
--
-- 3. Pesepay (business_pesepay_settings + pesepay_transactions). Each shop
--    uses its OWN Pesepay account. Keys live encrypted in Supabase Vault and
--    are only readable by the server (service_role). A Pesepay payment is
--    recorded only after the server has confirmed it with Pesepay, exactly
--    once (payment_key = transaction id).
--
-- 4. Payment notices ("I've paid"). A customer who paid by bank, mobile
--    money or Pesepay tells the shop; the shop confirms (which records the
--    payment) or rejects with a reason.
--
-- 5. Seen receipts. repair_notes.seen_by_customer_at records when the
--    customer first opened an update in a real browser.
--
-- Customers still get no table access: everything goes through
-- security-definer functions and the customer-safe repair view.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Deposit before repair
-- -----------------------------------------------------------------------------
alter table public.repair_jobs
  add column deposit_required numeric(12, 2)
    check (deposit_required is null or deposit_required > 0);

-- Statuses before the repair work (and parts spending) starts.
create function private.is_pre_repair_status(p_status public.repair_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('received', 'diagnosing', 'awaiting_approval');
$$;

create function private.guard_repair_deposit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deposit_required is not null and new.estimate_amount is not null
     and new.deposit_required > new.estimate_amount then
    raise exception 'DEPOSIT_ABOVE_ESTIMATE' using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status
     and private.is_pre_repair_status(old.status)
     and new.status <> 'cancelled'
     and not private.is_pre_repair_status(new.status)
     and new.deposit_required is not null
     and private.repair_net_paid(new.id) < new.deposit_required then
    raise exception 'PAYMENT_REQUIRED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger repair_jobs_guard_deposit
  before update of status, estimate_amount, deposit_required on public.repair_jobs
  for each row
  execute function private.guard_repair_deposit();

-- Sets (or, with null, clears) the deposit needed before the repair starts.
-- Members may set or raise it; lowering or clearing an existing deposit
-- (waiving) needs the owner.
-- Errors: NOT_AUTHENTICATED, INVALID_INPUT, NOT_FOUND, NOT_OWNER,
--         DEPOSIT_LOCKED, DEPOSIT_NEEDS_ESTIMATE, DEPOSIT_ABOVE_ESTIMATE (P0001).
create function public.set_repair_deposit(p_repair_job_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_job     record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if p_amount is not null
     and (p_amount <= 0 or p_amount >= 10000000000 or p_amount <> round(p_amount, 2)) then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select j.id, j.business_id, j.status, j.estimate_amount, j.deposit_required into v_job
  from public.repair_jobs j
  where j.id = p_repair_job_id
  for update;
  if not found or not private.is_business_member(v_job.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not private.is_pre_repair_status(v_job.status) then
    raise exception 'DEPOSIT_LOCKED' using errcode = 'P0001';
  end if;
  if p_amount is not null and v_job.estimate_amount is null then
    raise exception 'DEPOSIT_NEEDS_ESTIMATE' using errcode = 'P0001';
  end if;
  if p_amount is not null and p_amount > v_job.estimate_amount then
    raise exception 'DEPOSIT_ABOVE_ESTIMATE' using errcode = 'P0001';
  end if;
  if v_job.deposit_required is not null
     and (p_amount is null or p_amount < v_job.deposit_required)
     and not private.is_business_owner(v_job.business_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  if p_amount is not distinct from v_job.deposit_required then
    return;
  end if;

  update public.repair_jobs set deposit_required = p_amount where id = v_job.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_job.business_id,
          case when p_amount is null then 'repair.deposit_waived' else 'repair.deposit_set' end,
          'repair_job', v_job.id,
          jsonb_build_object('from', v_job.deposit_required, 'to', p_amount));
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Shop payment details (manual methods)
-- -----------------------------------------------------------------------------
create table public.business_payment_methods (
  business_id    uuid not null references public.businesses (id) on delete cascade,
  method         public.payment_method not null
    check (method in ('bank_transfer', 'ecocash', 'onemoney', 'innbucks', 'omari')),
  account_name   text not null check (char_length(account_name) between 2 and 120),
  -- Account, wallet or merchant number / code.
  account_number text not null check (char_length(account_number) between 2 and 60),
  bank_name      text check (bank_name is null or char_length(bank_name) between 2 and 80),
  branch         text check (branch is null or char_length(branch) between 2 and 80),
  instructions   text check (instructions is null or char_length(instructions) <= 300),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles (id) on delete set null,
  primary key (business_id, method),
  constraint business_payment_methods_bank_check
    check (method <> 'bank_transfer' or bank_name is not null)
);

create index business_payment_methods_updated_by_idx
  on public.business_payment_methods (updated_by);

revoke all on table public.business_payment_methods from anon, authenticated;
grant select on table public.business_payment_methods to authenticated;
alter table public.business_payment_methods enable row level security;
create policy "business_payment_methods: members read" on public.business_payment_methods
  for select to authenticated using (private.is_business_member(business_id));

-- Adds or replaces the shop's details for one payment method (owner only).
-- Errors: NOT_AUTHENTICATED, NO_BUSINESS, NOT_OWNER, INVALID_INPUT (P0001).
create function public.save_payment_method(
  p_method         public.payment_method,
  p_account_name   text,
  p_account_number text,
  p_bank_name      text default null,
  p_branch         text default null,
  p_instructions   text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
  v_name        text := btrim(coalesce(p_account_name, ''));
  v_number      text := btrim(coalesce(p_account_number, ''));
  v_bank        text := nullif(btrim(coalesce(p_bank_name, '')), '');
  v_branch      text := nullif(btrim(coalesce(p_branch, '')), '');
  v_instr       text := nullif(btrim(coalesce(p_instructions, '')), '');
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select m.business_id into v_business_id
  from public.business_members m where m.user_id = v_user_id limit 1;
  if v_business_id is null then
    raise exception 'NO_BUSINESS' using errcode = 'P0001';
  end if;
  if not private.is_business_owner(v_business_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if p_method is null
     or p_method not in ('bank_transfer', 'ecocash', 'onemoney', 'innbucks', 'omari')
     or char_length(v_name) not between 2 and 120
     or char_length(v_number) not between 2 and 60
     or (p_method = 'bank_transfer' and v_bank is null)
     or char_length(v_bank) not between 2 and 80
     or char_length(v_branch) not between 2 and 80
     or char_length(v_instr) > 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  insert into public.business_payment_methods
    (business_id, method, account_name, account_number, bank_name, branch, instructions,
     updated_at, updated_by)
  values (v_business_id, p_method, v_name, v_number,
          case when p_method = 'bank_transfer' then v_bank end,
          case when p_method = 'bank_transfer' then v_branch end,
          v_instr, now(), v_user_id)
  on conflict (business_id, method) do update
  set account_name = excluded.account_name, account_number = excluded.account_number,
      bank_name = excluded.bank_name, branch = excluded.branch,
      instructions = excluded.instructions, updated_at = now(), updated_by = v_user_id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_business_id, 'payment_method.saved', 'business', v_business_id,
          jsonb_build_object('method', p_method));
end;
$$;

-- Removes one payment method from the shop's details (owner only).
create function public.delete_payment_method(p_method public.payment_method)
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
  select m.business_id into v_business_id
  from public.business_members m where m.user_id = v_user_id limit 1;
  if v_business_id is null then
    raise exception 'NO_BUSINESS' using errcode = 'P0001';
  end if;
  if not private.is_business_owner(v_business_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  delete from public.business_payment_methods
  where business_id = v_business_id and method = p_method;
  if found then
    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_business_id, 'payment_method.deleted', 'business', v_business_id,
            jsonb_build_object('method', p_method));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3a. Pesepay settings (keys in Vault)
-- -----------------------------------------------------------------------------
create table public.business_pesepay_settings (
  business_id              uuid primary key references public.businesses (id) on delete cascade,
  enabled                  boolean not null default false,
  integration_key_secret   uuid not null,
  encryption_key_secret    uuid not null,
  -- Last 4 characters of the integration key, to recognise which key is set.
  key_hint                 text not null check (char_length(key_hint) = 4),
  updated_at               timestamptz not null default now(),
  updated_by               uuid references public.profiles (id) on delete set null
);

create index business_pesepay_settings_updated_by_idx
  on public.business_pesepay_settings (updated_by);

-- No API access at all; read through get_pesepay_settings().
revoke all on table public.business_pesepay_settings from anon, authenticated;
alter table public.business_pesepay_settings enable row level security;

-- Vault secrets of deleted businesses are removed too.
create function private.delete_pesepay_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets
  where id in (old.integration_key_secret, old.encryption_key_secret);
  return null;
end;
$$;

create trigger business_pesepay_settings_delete_secrets
  after delete on public.business_pesepay_settings
  for each row execute function private.delete_pesepay_secrets();

-- Pesepay status for the signed-in user's business (never the keys).
create function public.get_pesepay_settings()
returns table (configured boolean, enabled boolean, key_hint text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.business_id is not null, coalesce(s.enabled, false), s.key_hint, s.updated_at
  from public.business_members m
  left join public.business_pesepay_settings s on s.business_id = m.business_id
  where m.user_id = (select auth.uid())
  limit 1;
$$;

-- Saves the shop's Pesepay keys (owner only). Keys may be null to keep the
-- stored ones (e.g. only switching Pesepay on or off); the first save needs
-- both. Keys are validated for shape only: whether Pesepay accepts them is
-- only known on the first payment.
-- Errors: NOT_AUTHENTICATED, NO_BUSINESS, NOT_OWNER, INVALID_INPUT,
--         PESEPAY_KEYS_REQUIRED (P0001).
create function public.save_pesepay_settings(
  p_enabled         boolean,
  p_integration_key text default null,
  p_encryption_key  text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
  v_existing    record;
  v_int         text := nullif(btrim(coalesce(p_integration_key, '')), '');
  v_enc         text := nullif(btrim(coalesce(p_encryption_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select m.business_id into v_business_id
  from public.business_members m where m.user_id = v_user_id limit 1;
  if v_business_id is null then
    raise exception 'NO_BUSINESS' using errcode = 'P0001';
  end if;
  if not private.is_business_owner(v_business_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if p_enabled is null
     or (v_int is not null and v_int !~ '^[A-Za-z0-9-]{8,100}$')
     -- AES-256 key: exactly 32 characters.
     or (v_enc is not null and v_enc !~ '^[ -~]{32}$') then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.business_pesepay_settings s
  where s.business_id = v_business_id
  for update;

  if not found then
    if v_int is null or v_enc is null then
      raise exception 'PESEPAY_KEYS_REQUIRED' using errcode = 'P0001';
    end if;
    insert into public.business_pesepay_settings
      (business_id, enabled, integration_key_secret, encryption_key_secret, key_hint, updated_by)
    values (v_business_id, p_enabled,
            vault.create_secret(v_int, null, 'FixDesk Pesepay integration key'),
            vault.create_secret(v_enc, null, 'FixDesk Pesepay encryption key'),
            right(v_int, 4), v_user_id);
  else
    if v_int is not null then
      perform vault.update_secret(v_existing.integration_key_secret, v_int);
    end if;
    if v_enc is not null then
      perform vault.update_secret(v_existing.encryption_key_secret, v_enc);
    end if;
    update public.business_pesepay_settings
    set enabled = p_enabled,
        key_hint = coalesce(right(v_int, 4), key_hint),
        updated_at = now(), updated_by = v_user_id
    where business_id = v_business_id;
  end if;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_business_id, 'pesepay.settings_saved', 'business', v_business_id,
          jsonb_build_object('enabled', p_enabled,
                             'integration_key_changed', v_int is not null,
                             'encryption_key_changed', v_enc is not null));
end;
$$;

-- Server only: decrypted keys of a business with Pesepay switched on.
create function public.get_pesepay_credentials(p_business_id uuid)
returns table (integration_key text, encryption_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.decrypted_secret, e.decrypted_secret
  from public.business_pesepay_settings s
  join vault.decrypted_secrets i on i.id = s.integration_key_secret
  join vault.decrypted_secrets e on e.id = s.encryption_key_secret
  where s.business_id = p_business_id and s.enabled;
$$;

-- -----------------------------------------------------------------------------
-- 3b. Pesepay transactions
-- -----------------------------------------------------------------------------
create table public.pesepay_transactions (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null,
  repair_job_id    uuid not null,
  amount           numeric(12, 2) not null check (amount > 0),
  currency         public.currency_code not null,
  status           text not null default 'created'
    check (status in ('created', 'pending', 'success', 'failed', 'cancelled', 'error')),
  reference_number text check (char_length(reference_number) <= 100),
  poll_url         text check (char_length(poll_url) <= 500),
  failure_reason   text check (char_length(failure_reason) <= 200),
  -- Customer account that started it (null: tracking-link visitor).
  initiated_by     uuid references public.profiles (id) on delete set null,
  payment_id       uuid references public.payments (id) on delete set null,
  created_at       timestamptz not null default now(),
  last_checked_at  timestamptz,
  completed_at     timestamptz,
  constraint pesepay_transactions_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade
);

create index pesepay_transactions_job_idx
  on public.pesepay_transactions (repair_job_id, created_at desc);
create index pesepay_transactions_business_idx
  on public.pesepay_transactions (business_id, created_at desc);
create index pesepay_transactions_initiated_by_idx on public.pesepay_transactions (initiated_by);
create index pesepay_transactions_payment_idx on public.pesepay_transactions (payment_id);

revoke all on table public.pesepay_transactions from anon, authenticated;
grant select (id, business_id, repair_job_id, amount, currency, status, reference_number,
              failure_reason, payment_id, created_at, completed_at)
  on table public.pesepay_transactions to authenticated;
alter table public.pesepay_transactions enable row level security;
create policy "pesepay_transactions: members read" on public.pesepay_transactions
  for select to authenticated using (private.is_business_member(business_id));

-- Amount still owed on a repair (null when there is no estimate).
create function private.repair_balance_due(p_repair_job_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select j.estimate_amount - private.repair_net_paid(j.id)
  from public.repair_jobs j where j.id = p_repair_job_id;
$$;

-- Repair behind an ACTIVE tracking link, or an error.
create function private.repair_for_active_token(p_token text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_link record;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select l.repair_job_id, l.expires_at, l.revoked_at into v_link
  from public.tracking_links l
  where l.token_hash = private.tracking_token_hash(p_token);
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_link.revoked_at is not null or v_link.expires_at <= now() then
    raise exception 'LINK_NOT_ACTIVE' using errcode = 'P0001';
  end if;
  return v_link.repair_job_id;
end;
$$;

-- Repair a signed-in customer account can see, or NOT_FOUND.
create function private.repair_for_customer(p_repair_job_id uuid)
returns uuid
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
  if not exists (select 1 from private.customer_repair_access(v_user_id) a
                 where a.repair_job_id = p_repair_job_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return p_repair_job_id;
end;
$$;

-- Validates a customer payment amount against the repair.
create function private.check_customer_payment(p_repair_job_id uuid, p_amount numeric)
returns public.repair_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.repair_jobs;
begin
  select j.* into v_job
  from public.repair_jobs j where j.id = p_repair_job_id;
  if v_job.status in ('collected', 'cancelled') then
    raise exception 'REPAIR_CLOSED' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000
     or p_amount <> round(p_amount, 2) then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  if v_job.estimate_amount is null then
    raise exception 'NO_ESTIMATE' using errcode = 'P0001';
  end if;
  if p_amount > private.repair_balance_due(v_job.id) then
    raise exception 'PAYMENT_EXCEEDS_BALANCE' using errcode = 'P0001';
  end if;
  return v_job;
end;
$$;

create function private.create_pesepay_transaction(
  p_repair_job_id uuid, p_amount numeric, p_user_id uuid
)
returns table (transaction_id uuid, business_id uuid, amount text,
               currency public.currency_code, repair_reference text, business_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job record;
  v_id  uuid;
begin
  v_job := private.check_customer_payment(p_repair_job_id, p_amount);
  if not exists (select 1 from public.business_pesepay_settings s
                 where s.business_id = v_job.business_id and s.enabled) then
    raise exception 'PESEPAY_UNAVAILABLE' using errcode = 'P0001';
  end if;
  if (select count(*) from public.pesepay_transactions t
      where t.repair_job_id = p_repair_job_id
        and t.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'TOO_MANY_ATTEMPTS' using errcode = 'P0001';
  end if;

  insert into public.pesepay_transactions (business_id, repair_job_id, amount, currency, initiated_by)
  values (v_job.business_id, v_job.id, p_amount, v_job.currency, p_user_id)
  returning id into v_id;

  return query
    select v_id, v_job.business_id, p_amount::text, v_job.currency, j.reference, b.name
    from public.repair_jobs j join public.businesses b on b.id = j.business_id
    where j.id = v_job.id;
end;
$$;

-- Starts a Pesepay payment for the repair behind a tracking link.
-- Errors: NOT_FOUND, LINK_NOT_ACTIVE, REPAIR_CLOSED, INVALID_INPUT,
--         NO_ESTIMATE, PAYMENT_EXCEEDS_BALANCE, PESEPAY_UNAVAILABLE,
--         TOO_MANY_ATTEMPTS (P0001).
create function public.create_pesepay_transaction_by_token(p_token text, p_amount numeric)
returns table (transaction_id uuid, business_id uuid, amount text,
               currency public.currency_code, repair_reference text, business_name text)
language sql
security definer
set search_path = ''
as $$
  select * from private.create_pesepay_transaction(
    private.repair_for_active_token(p_token), p_amount, (select auth.uid()));
$$;

-- Same, for a repair in the signed-in customer's My repairs.
create function public.create_my_pesepay_transaction(p_repair_job_id uuid, p_amount numeric)
returns table (transaction_id uuid, business_id uuid, amount text,
               currency public.currency_code, repair_reference text, business_name text)
language sql
security definer
set search_path = ''
as $$
  select * from private.create_pesepay_transaction(
    private.repair_for_customer(p_repair_job_id), p_amount, (select auth.uid()));
$$;

-- Server only: a transaction to process.
create function public.get_pesepay_transaction(p_transaction_id uuid)
returns table (id uuid, business_id uuid, repair_job_id uuid, amount text,
               currency public.currency_code, status text, reference_number text,
               poll_url text, payment_id uuid, business_name text, repair_reference text,
               created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.business_id, t.repair_job_id, t.amount::text, t.currency, t.status,
         t.reference_number, t.poll_url, t.payment_id, b.name, j.reference, t.created_at
  from public.pesepay_transactions t
  join public.businesses b on b.id = t.business_id
  join public.repair_jobs j on j.id = t.repair_job_id
  where t.id = p_transaction_id;
$$;

-- Server only: records what Pesepay said (not success; see below).
create function public.update_pesepay_transaction(
  p_transaction_id   uuid,
  p_status           text,
  p_reference_number text default null,
  p_poll_url         text default null,
  p_failure_reason   text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('pending', 'failed', 'cancelled', 'error') then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.pesepay_transactions
  set status = p_status,
      reference_number = coalesce(left(p_reference_number, 100), reference_number),
      poll_url = coalesce(left(p_poll_url, 500), poll_url),
      failure_reason = left(p_failure_reason, 200),
      last_checked_at = now(),
      completed_at = case when p_status in ('failed', 'cancelled', 'error') then now() end
  where id = p_transaction_id and status <> 'success';
end;
$$;

-- Server only: Pesepay confirmed the payment. Records it once (payment_key =
-- transaction id) and returns the payment id. Recorded even if the balance
-- changed meanwhile: the money has been received, so the shop must see it
-- (and refund if needed).
create function public.complete_pesepay_payment(p_transaction_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx      record;
  v_job     record;
  v_payment uuid;
begin
  select t.* into v_tx from public.pesepay_transactions t where t.id = p_transaction_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select j.id, j.business_id, j.status into v_job
  from public.repair_jobs j where j.id = v_tx.repair_job_id
  for update;

  select t.payment_id into v_payment
  from public.pesepay_transactions t where t.id = p_transaction_id for update;
  if v_payment is not null then
    return v_payment;
  end if;

  select p.id into v_payment
  from public.payments p
  where p.business_id = v_tx.business_id and p.payment_key = v_tx.id;

  if v_payment is null then
    insert into public.payments (business_id, repair_job_id, kind, method, amount, currency,
                                 reference, notes, payment_key, recorded_by)
    values (v_tx.business_id, v_tx.repair_job_id,
            case when private.is_pre_repair_status(v_job.status) then 'deposit'
                 else 'payment' end::public.payment_kind,
            'pesepay', v_tx.amount, v_tx.currency,
            left(coalesce(v_tx.reference_number, 'PESEPAY-' || left(v_tx.id::text, 8)), 60),
            'Paid online with Pesepay (confirmed by FixDesk).', v_tx.id, null)
    returning id into v_payment;

    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (null, v_tx.business_id, 'payment.pesepay_recorded', 'payment', v_payment,
            jsonb_build_object('repair_job_id', v_tx.repair_job_id, 'amount', v_tx.amount,
                               'pesepay_transaction_id', v_tx.id));
  end if;

  update public.pesepay_transactions
  set status = 'success', payment_id = v_payment, completed_at = now(),
      last_checked_at = now(), failure_reason = null
  where id = p_transaction_id;

  return v_payment;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Payment notices ("I've paid")
-- -----------------------------------------------------------------------------
create table public.payment_notices (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null,
  repair_job_id uuid not null,
  method        public.payment_method not null
    check (method in ('bank_transfer', 'ecocash', 'onemoney', 'innbucks', 'omari', 'pesepay')),
  amount        numeric(12, 2) not null check (amount > 0),
  currency      public.currency_code not null,
  reference     text check (reference is null or char_length(reference) between 2 and 60),
  note          text check (note is null or char_length(note) <= 300),
  submitted_by  uuid references public.profiles (id) on delete set null,
  status        text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected')),
  payment_id    uuid references public.payments (id) on delete set null,
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  review_note   text check (review_note is null or char_length(review_note) between 3 and 300),
  created_at    timestamptz not null default now(),
  constraint payment_notices_job_fkey foreign key (repair_job_id, business_id)
    references public.repair_jobs (id, business_id) on delete cascade,
  constraint payment_notices_reject_check check (status <> 'rejected' or review_note is not null)
);

create index payment_notices_job_idx on public.payment_notices (repair_job_id, created_at desc);
create index payment_notices_pending_idx on public.payment_notices (business_id, created_at)
  where status = 'pending';
create index payment_notices_submitted_by_idx on public.payment_notices (submitted_by);
create index payment_notices_reviewed_by_idx on public.payment_notices (reviewed_by);
create index payment_notices_payment_idx on public.payment_notices (payment_id);

revoke all on table public.payment_notices from anon, authenticated;
grant select on table public.payment_notices to authenticated;
alter table public.payment_notices enable row level security;
create policy "payment_notices: members read" on public.payment_notices
  for select to authenticated using (private.is_business_member(business_id));

create function private.submit_payment_notice(
  p_repair_job_id uuid, p_user_id uuid, p_method public.payment_method,
  p_amount numeric, p_reference text, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job       record;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_note      text := nullif(btrim(coalesce(p_note, '')), '');
  v_id        uuid;
begin
  if p_method is null
     or p_method not in ('bank_transfer', 'ecocash', 'onemoney', 'innbucks', 'omari', 'pesepay')
     or char_length(v_reference) not between 2 and 60
     or char_length(v_note) > 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  v_job := private.check_customer_payment(p_repair_job_id, p_amount);

  if (select count(*) from public.payment_notices n
      where n.repair_job_id = p_repair_job_id and n.status = 'pending') >= 3 then
    raise exception 'TOO_MANY_NOTICES' using errcode = 'P0001';
  end if;

  insert into public.payment_notices
    (business_id, repair_job_id, method, amount, currency, reference, note, submitted_by)
  values (v_job.business_id, v_job.id, p_method, p_amount, v_job.currency,
          v_reference, v_note, p_user_id)
  returning id into v_id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (p_user_id, v_job.business_id, 'payment_notice.submitted', 'payment_notice', v_id,
          jsonb_build_object('repair_job_id', v_job.id, 'method', p_method, 'amount', p_amount));
  return v_id;
end;
$$;

-- "I've paid" from the tracking link (signed out or in).
-- Errors: NOT_FOUND, LINK_NOT_ACTIVE, REPAIR_CLOSED, INVALID_INPUT,
--         NO_ESTIMATE, PAYMENT_EXCEEDS_BALANCE, TOO_MANY_NOTICES (P0001).
create function public.submit_payment_notice_by_token(
  p_token     text,
  p_method    public.payment_method,
  p_amount    numeric,
  p_reference text default null,
  p_note      text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.submit_payment_notice(
    private.repair_for_active_token(p_token), (select auth.uid()),
    p_method, p_amount, p_reference, p_note);
$$;

-- "I've paid" from My repairs.
create function public.submit_my_payment_notice(
  p_repair_job_id uuid,
  p_method        public.payment_method,
  p_amount        numeric,
  p_reference     text default null,
  p_note          text default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.submit_payment_notice(
    private.repair_for_customer(p_repair_job_id), (select auth.uid()),
    p_method, p_amount, p_reference, p_note);
$$;

-- Shop confirms a notice: records the payment (same rules as recording it by
-- hand) and links it. p_amount may correct the amount actually received.
-- Errors: as record_payment, plus NOTICE_NOT_PENDING (P0001).
create function public.confirm_payment_notice(p_notice_id uuid, p_amount numeric default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_notice  record;
  v_status  public.repair_status;
  v_payment uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select n.* into v_notice from public.payment_notices n where n.id = p_notice_id for update;
  if not found or not private.is_business_member(v_notice.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_notice.status <> 'pending' then
    raise exception 'NOTICE_NOT_PENDING' using errcode = 'P0001';
  end if;

  select j.status into v_status from public.repair_jobs j where j.id = v_notice.repair_job_id;

  select r.payment_id into v_payment
  from public.record_payment(
    v_notice.repair_job_id, v_notice.id,
    case when private.is_pre_repair_status(v_status) then 'deposit'
         else 'payment' end::public.payment_kind,
    v_notice.method, coalesce(p_amount, v_notice.amount), v_notice.reference,
    'Confirmed from the customer''s payment notice.') r;

  update public.payment_notices
  set status = 'confirmed', payment_id = v_payment, reviewed_by = v_user_id, reviewed_at = now()
  where id = v_notice.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_notice.business_id, 'payment_notice.confirmed', 'payment_notice',
          v_notice.id, jsonb_build_object('payment_id', v_payment));
  return v_payment;
end;
$$;

-- Shop rejects a notice (e.g. money not received), with a reason the
-- customer sees.
-- Errors: NOT_AUTHENTICATED, INVALID_INPUT, NOT_FOUND, NOTICE_NOT_PENDING (P0001).
create function public.reject_payment_notice(p_notice_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_notice  record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if char_length(v_reason) not between 3 and 300 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  select n.* into v_notice from public.payment_notices n where n.id = p_notice_id for update;
  if not found or not private.is_business_member(v_notice.business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_notice.status <> 'pending' then
    raise exception 'NOTICE_NOT_PENDING' using errcode = 'P0001';
  end if;

  update public.payment_notices
  set status = 'rejected', review_note = v_reason, reviewed_by = v_user_id, reviewed_at = now()
  where id = v_notice.id;

  insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
  values (v_user_id, v_notice.business_id, 'payment_notice.rejected', 'payment_notice',
          v_notice.id, '{}'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Seen receipts for customer updates
-- -----------------------------------------------------------------------------
alter table public.repair_notes add column seen_by_customer_at timestamptz;

create function private.mark_updates_seen(p_repair_job_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.repair_notes
  set seen_by_customer_at = now()
  where repair_job_id = p_repair_job_id
    and visibility = 'customer'
    and seen_by_customer_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Called by the tracking page from a real browser once it is on screen (not
-- by link previews, which do not run scripts). Inactive links do nothing.
create function public.mark_updates_seen_by_token(p_token text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_repair uuid;
begin
  begin
    v_repair := private.repair_for_active_token(p_token);
  exception when others then
    return 0;
  end;
  return private.mark_updates_seen(v_repair);
end;
$$;

create function public.mark_my_updates_seen(p_repair_job_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  select private.mark_updates_seen(private.repair_for_customer(p_repair_job_id));
$$;

-- -----------------------------------------------------------------------------
-- Customer-safe repair view: now with deposit, ways to pay and notices
-- -----------------------------------------------------------------------------
create or replace function private.repair_customer_view(p_repair_job_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_job      record;
  v_net_paid numeric;
begin
  select j.id, j.business_id, j.reference, j.status, j.reported_fault,
         j.estimate_amount, j.deposit_required, j.currency, j.promised_at, j.received_at,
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

  v_net_paid := private.repair_net_paid(v_job.id);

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
    'balance', jsonb_build_object(
      'net_paid', v_net_paid::text,
      'balance_due', (v_job.estimate_amount - v_net_paid)::text),
    'deposit', jsonb_build_object(
      'required', v_job.deposit_required::text,
      -- Still needed before work can start (null once paid or not needed).
      'outstanding', case
        when v_job.deposit_required is not null
             and private.is_pre_repair_status(v_job.status)
             and v_job.deposit_required > v_net_paid
          then (v_job.deposit_required - v_net_paid)::text end),
    'payment_options', jsonb_build_object(
      'pesepay', exists (select 1 from public.business_pesepay_settings s
                         where s.business_id = v_job.business_id and s.enabled),
      'methods', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'method', m.method, 'account_name', m.account_name,
                 'account_number', m.account_number, 'bank_name', m.bank_name,
                 'branch', m.branch, 'instructions', m.instructions)
               order by array_position(
                 array['ecocash', 'onemoney', 'innbucks', 'omari', 'bank_transfer']::text[],
                 m.method::text))
        from public.business_payment_methods m
        where m.business_id = v_job.business_id), '[]'::jsonb)),
    'payment_notices', coalesce((
      select jsonb_agg(jsonb_build_object(
               'method', n.method, 'amount', n.amount::text, 'status', n.status,
               'review_note', n.review_note, 'created_at', n.created_at)
             order by n.created_at desc)
      from (select * from public.payment_notices n2
            where n2.repair_job_id = v_job.id and n2.business_id = v_job.business_id
            order by n2.created_at desc limit 10) n), '[]'::jsonb),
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
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on function
  private.is_pre_repair_status(public.repair_status),
  private.guard_repair_deposit(),
  private.delete_pesepay_secrets(),
  private.repair_balance_due(uuid),
  private.repair_for_active_token(text),
  private.repair_for_customer(uuid),
  private.check_customer_payment(uuid, numeric),
  private.create_pesepay_transaction(uuid, numeric, uuid),
  private.submit_payment_notice(uuid, uuid, public.payment_method, numeric, text, text),
  private.mark_updates_seen(uuid)
from public, anon, authenticated;

revoke all on function
  public.set_repair_deposit(uuid, numeric),
  public.save_payment_method(public.payment_method, text, text, text, text, text),
  public.delete_payment_method(public.payment_method),
  public.get_pesepay_settings(),
  public.save_pesepay_settings(boolean, text, text),
  public.get_pesepay_credentials(uuid),
  public.create_pesepay_transaction_by_token(text, numeric),
  public.create_my_pesepay_transaction(uuid, numeric),
  public.get_pesepay_transaction(uuid),
  public.update_pesepay_transaction(uuid, text, text, text, text),
  public.complete_pesepay_payment(uuid),
  public.submit_payment_notice_by_token(text, public.payment_method, numeric, text, text),
  public.submit_my_payment_notice(uuid, public.payment_method, numeric, text, text),
  public.confirm_payment_notice(uuid, numeric),
  public.reject_payment_notice(uuid, text),
  public.mark_updates_seen_by_token(text),
  public.mark_my_updates_seen(uuid)
from public, anon, authenticated;

-- Shop (signed in; each function checks membership / ownership).
grant execute on function
  public.set_repair_deposit(uuid, numeric),
  public.save_payment_method(public.payment_method, text, text, text, text, text),
  public.delete_payment_method(public.payment_method),
  public.get_pesepay_settings(),
  public.save_pesepay_settings(boolean, text, text),
  public.confirm_payment_notice(uuid, numeric),
  public.reject_payment_notice(uuid, text)
to authenticated;

-- Customers holding a tracking link (signed out or in).
grant execute on function
  public.create_pesepay_transaction_by_token(text, numeric),
  public.submit_payment_notice_by_token(text, public.payment_method, numeric, text, text),
  public.mark_updates_seen_by_token(text)
to anon, authenticated;

-- Customer accounts.
grant execute on function
  public.create_my_pesepay_transaction(uuid, numeric),
  public.submit_my_payment_notice(uuid, public.payment_method, numeric, text, text),
  public.mark_my_updates_seen(uuid)
to authenticated;

-- Server only (secret key).
grant execute on function
  public.get_pesepay_credentials(uuid),
  public.get_pesepay_transaction(uuid),
  public.update_pesepay_transaction(uuid, text, text, text, text),
  public.complete_pesepay_payment(uuid)
to service_role;
