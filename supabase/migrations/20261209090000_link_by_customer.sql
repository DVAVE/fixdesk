-- =============================================================================
-- Link customer accounts by customer record
-- =============================================================================
-- Once a customer account has saved ONE repair (from a tracking link), it is
-- linked to that repair's customer record at that shop: every repair the shop
-- keeps under the same customer record, past and future, appears in the
-- account's "My repairs" with all features (payments, notices, seen receipts,
-- stage emails). No new tracking link and no email match are needed.
--
-- linked_via is now 'saved' | 'customer' | 'email' (in that priority).
-- Removing (by the customer or the shop) removes the account's saved links on
-- every repair of that customer record, so the whole link goes away.
--
-- create or replace keeps the existing grants.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Which repairs a customer account may see
-- -----------------------------------------------------------------------------
create or replace function private.customer_repair_access(p_user_id uuid)
returns table (repair_job_id uuid, business_id uuid, linked_via text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (a.repair_job_id) a.repair_job_id, a.business_id, a.linked_via
  from (
    -- Saved from a tracking link.
    select l.repair_job_id, l.business_id, 'saved'::text as linked_via, 0 as rank
    from public.customer_repair_links l
    where l.user_id = p_user_id
    union all
    -- Same customer record (same shop) as a saved repair.
    select j.id, j.business_id, 'customer'::text, 1
    from public.customer_repair_links l
    join public.repair_jobs lj on lj.id = l.repair_job_id and lj.business_id = l.business_id
    join public.repair_jobs j on j.customer_id = lj.customer_id and j.business_id = lj.business_id
    where l.user_id = p_user_id
    union all
    -- Shop-recorded email matches the account's verified email.
    select j.id, j.business_id, 'email'::text, 2
    from public.repair_jobs j
    join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
    where c.email is not null
      and lower(c.email) = (
        select lower(u.email) from auth.users u
        where u.id = p_user_id and u.email_confirmed_at is not null)
  ) a
  where exists (select 1 from public.customer_accounts ca where ca.user_id = p_user_id)
  order by a.repair_job_id, a.rank;
$$;

-- -----------------------------------------------------------------------------
-- Who gets stage-change emails for a repair
-- -----------------------------------------------------------------------------
create or replace function private.repair_follower_ids(p_repair_job_id uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  -- Saved this repair, or any repair of the same customer record.
  select l.user_id
  from public.repair_jobs j
  join public.repair_jobs lj on lj.customer_id = j.customer_id and lj.business_id = j.business_id
  join public.customer_repair_links l on l.repair_job_id = lj.id
  where j.id = p_repair_job_id
  union
  select ca.user_id
  from public.repair_jobs j
  join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
  join auth.users u on lower(u.email) = lower(c.email) and u.email_confirmed_at is not null
  join public.customer_accounts ca on ca.user_id = u.id
  where j.id = p_repair_job_id and c.email is not null;
$$;

-- -----------------------------------------------------------------------------
-- Shop: who follows this repair (names only)
-- -----------------------------------------------------------------------------
create or replace function public.list_repair_followers(p_repair_job_id uuid)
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
    -- Saved this repair.
    select l.user_id, p.full_name, 'saved'::text, l.created_at
    from public.customer_repair_links l
    join public.profiles p on p.id = l.user_id
    where l.repair_job_id = p_repair_job_id
    union all
    -- Saved another repair of the same customer record.
    select x.follower_id, p.full_name, 'customer'::text, x.first_linked_at
    from (
      select l.user_id as follower_id, min(l.created_at) as first_linked_at
      from public.repair_jobs j
      join public.repair_jobs lj on lj.customer_id = j.customer_id
                                and lj.business_id = j.business_id
                                and lj.id <> j.id
      join public.customer_repair_links l on l.repair_job_id = lj.id
      join public.customer_accounts ca on ca.user_id = l.user_id
      where j.id = p_repair_job_id
        and not exists (select 1 from public.customer_repair_links l2
                        where l2.user_id = l.user_id and l2.repair_job_id = j.id)
      group by l.user_id
    ) x
    join public.profiles p on p.id = x.follower_id
    union all
    -- Email match, unless already linked through the customer record.
    select ca.user_id, p.full_name, 'email'::text, ca.created_at
    from public.repair_jobs j
    join public.customers c on c.id = j.customer_id and c.business_id = j.business_id
    join auth.users u on lower(u.email) = lower(c.email) and u.email_confirmed_at is not null
    join public.customer_accounts ca on ca.user_id = u.id
    join public.profiles p on p.id = ca.user_id
    where j.id = p_repair_job_id
      and c.email is not null
      and not exists (select 1 from public.customer_repair_links l3
                      join public.repair_jobs lj3 on lj3.id = l3.repair_job_id
                      where l3.user_id = ca.user_id
                        and lj3.customer_id = j.customer_id
                        and lj3.business_id = j.business_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Shop: unlink a customer account from this repair's customer record
-- -----------------------------------------------------------------------------
-- Deletes the account's saved links on every repair of the same customer
-- record at this shop. (An email match cannot be removed this way; the shop
-- changes the email on the customer record instead.)
-- Errors: NOT_AUTHENTICATED, NOT_FOUND (P0001).
create or replace function public.remove_repair_follower(p_repair_job_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := (select auth.uid());
  v_business_id uuid;
  v_customer_id uuid;
  v_removed     int;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select j.business_id, j.customer_id into v_business_id, v_customer_id
  from public.repair_jobs j where j.id = p_repair_job_id;
  if not found or not private.is_business_member(v_business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  delete from public.customer_repair_links l
  using public.repair_jobs lj
  where l.user_id = p_user_id
    and lj.id = l.repair_job_id
    and lj.business_id = v_business_id
    and lj.customer_id = v_customer_id;
  get diagnostics v_removed = row_count;

  if v_removed > 0 then
    insert into public.audit_logs (actor_id, business_id, action, entity_type, entity_id, metadata)
    values (v_user_id, v_business_id, 'customer.repair_removed', 'repair_job', p_repair_job_id,
            jsonb_build_object('customer_user_id', p_user_id, 'links_removed', v_removed));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Customer: stop following this shop's repairs for this customer record
-- -----------------------------------------------------------------------------
-- Deletes my saved links on every repair of the same customer record as
-- p_repair_job_id. Email-matched repairs stay. Unknown repairs do nothing.
create or replace function public.remove_my_repair(p_repair_job_id uuid)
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

  delete from public.customer_repair_links l
  using public.repair_jobs lj, public.repair_jobs target
  where l.user_id = v_user_id
    and lj.id = l.repair_job_id
    and target.id = p_repair_job_id
    and lj.customer_id = target.customer_id
    and lj.business_id = target.business_id;
end;
$$;
