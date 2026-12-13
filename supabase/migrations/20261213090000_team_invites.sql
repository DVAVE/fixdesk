-- =============================================================================
-- Phase 6 part 2: team members and invite links
-- =============================================================================
-- Owners of a repair business or supplier invite staff with a single-use
-- link (no email needed): the token is shown once, only its SHA-256 hash is
-- stored, it expires after 7 days and can be cancelled. Whoever opens the
-- link and accepts it while signed in joins as STAFF, provided their account
-- has no role yet (one account = one organisation or customer account).
--
-- Owners can remove staff. Owners cannot be removed, and nobody can remove
-- themselves here. Every change is written to audit_logs.
--
-- Errors (P0001): NOT_AUTHENTICATED, NOT_OWNER, NOT_FOUND, TOO_MANY_INVITES,
--   INVITE_NOT_ACTIVE, ALREADY_IN_ORGANISATION, CANNOT_REMOVE_OWNER.
-- =============================================================================

create table public.team_invites (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid references public.businesses (id) on delete cascade,
  supplier_id  uuid references public.suppliers (id) on delete cascade,
  token_hash   text not null unique,
  role         public.member_role not null default 'staff' check (role = 'staff'),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles (id) on delete set null,
  revoked_at   timestamptz,
  revoked_by   uuid references public.profiles (id) on delete set null,
  constraint team_invites_one_organisation check (num_nonnulls(business_id, supplier_id) = 1)
);

create index team_invites_business_idx on public.team_invites (business_id, created_at desc);
create index team_invites_supplier_idx on public.team_invites (supplier_id, created_at desc);
create index team_invites_created_by_idx on public.team_invites (created_by);
create index team_invites_accepted_by_idx on public.team_invites (accepted_by);
create index team_invites_revoked_by_idx on public.team_invites (revoked_by);

revoke all on table public.team_invites from anon, authenticated;
-- Never the token hash.
grant select (id, business_id, supplier_id, role, created_by, created_at, expires_at,
              accepted_at, accepted_by, revoked_at, revoked_by)
  on table public.team_invites to authenticated;
alter table public.team_invites enable row level security;

create policy "team_invites: owners read" on public.team_invites
  for select to authenticated
  using ((business_id is not null and private.is_business_owner(business_id))
      or (supplier_id is not null and private.is_supplier_owner(supplier_id)));

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- The calling user's organisation (business or supplier) and role.
create function private.my_organisation()
returns table (business_id uuid, supplier_id uuid, role public.member_role)
language sql
stable
security definer
set search_path = ''
as $$
  select m.business_id, null::uuid, m.role
  from public.business_members m where m.user_id = (select auth.uid())
  union all
  select null::uuid, m.supplier_id, m.role
  from public.supplier_members m where m.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function private.my_organisation() from public, anon, authenticated;

-- Whether an account already has a role (organisation or customer account).
create function private.has_account_role(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.business_members where user_id = p_user_id)
      or exists (select 1 from public.supplier_members where user_id = p_user_id)
      or exists (select 1 from public.customer_accounts where user_id = p_user_id);
$$;

revoke all on function private.has_account_role(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Owners: create and cancel invite links
-- -----------------------------------------------------------------------------
create function public.create_team_invite()
returns table (invite_id uuid, invite_token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_org     record;
  v_token   text;
  v_id      uuid;
  v_expires timestamptz := now() + interval '7 days';
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select * into v_org from private.my_organisation();
  if not found or v_org.role <> 'owner' then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  -- At most 10 open invites at a time per organisation.
  perform pg_advisory_xact_lock(hashtextextended(
    'team_invites:' || coalesce(v_org.business_id, v_org.supplier_id)::text, 0));
  if (select count(*) from public.team_invites i
      where (i.business_id = v_org.business_id or i.supplier_id = v_org.supplier_id)
        and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) >= 10 then
    raise exception 'TOO_MANY_INVITES' using errcode = 'P0001';
  end if;

  -- 32 random bytes as base64url without padding: 43 URL-safe characters.
  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');

  insert into public.team_invites (business_id, supplier_id, token_hash, created_by, expires_at)
  values (v_org.business_id, v_org.supplier_id, private.tracking_token_hash(v_token),
          v_user_id, v_expires)
  returning id into v_id;

  insert into public.audit_logs (actor_id, business_id, supplier_id, action, entity_type, entity_id)
  values (v_user_id, v_org.business_id, v_org.supplier_id, 'team.invite_created', 'team_invite', v_id);

  return query select v_id, v_token, v_expires;
end;
$$;

create function public.revoke_team_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_invite  record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select i.id, i.business_id, i.supplier_id, i.accepted_at, i.revoked_at into v_invite
  from public.team_invites i where i.id = p_invite_id
  for update;
  if not found
     or not ((v_invite.business_id is not null and private.is_business_owner(v_invite.business_id))
          or (v_invite.supplier_id is not null and private.is_supplier_owner(v_invite.supplier_id))) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    return; -- already used or cancelled: nothing to do
  end if;

  update public.team_invites set revoked_at = now(), revoked_by = v_user_id
  where id = v_invite.id;

  insert into public.audit_logs (actor_id, business_id, supplier_id, action, entity_type, entity_id)
  values (v_user_id, v_invite.business_id, v_invite.supplier_id, 'team.invite_revoked',
          'team_invite', v_invite.id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Anyone holding the link: what it is for (shown before signing in)
-- -----------------------------------------------------------------------------
-- Returns {state: ok | not_found | expired | revoked | used, kind,
-- organisation_name, city, invited_by, expires_at}. Details only for "ok".
create function public.get_team_invite(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_invite record;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('state', 'not_found');
  end if;
  select i.business_id, i.supplier_id, i.expires_at, i.accepted_at, i.revoked_at,
         coalesce(b.name, s.name) as org_name, coalesce(b.city, s.city) as org_city,
         p.full_name as inviter
  into v_invite
  from public.team_invites i
  left join public.businesses b on b.id = i.business_id
  left join public.suppliers s on s.id = i.supplier_id
  left join public.profiles p on p.id = i.created_by
  where i.token_hash = private.tracking_token_hash(p_token);

  if not found then
    return jsonb_build_object('state', 'not_found');
  elsif v_invite.revoked_at is not null then
    return jsonb_build_object('state', 'revoked');
  elsif v_invite.accepted_at is not null then
    return jsonb_build_object('state', 'used');
  elsif v_invite.expires_at <= now() then
    return jsonb_build_object('state', 'expired');
  end if;

  return jsonb_build_object(
    'state', 'ok',
    'kind', case when v_invite.business_id is not null then 'repair_business' else 'supplier' end,
    'organisation_name', v_invite.org_name,
    'city', v_invite.org_city,
    'invited_by', nullif(btrim(coalesce(v_invite.inviter, '')), ''),
    'expires_at', v_invite.expires_at
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- The invited person: join as staff
-- -----------------------------------------------------------------------------
-- Returns the organisation kind ('repair_business' | 'supplier'). Accepting
-- the same invite again by the same account returns the same result.
create function public.accept_team_invite(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_invite  record;
  v_kind    text;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Same lock as register_business/supplier/customer: one role per account.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select i.id, i.business_id, i.supplier_id, i.expires_at, i.accepted_at, i.accepted_by,
         i.revoked_at
  into v_invite
  from public.team_invites i
  where i.token_hash = private.tracking_token_hash(p_token)
  for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  v_kind := case when v_invite.business_id is not null then 'repair_business' else 'supplier' end;

  if v_invite.accepted_by = v_user_id then
    return v_kind; -- double submit
  end if;
  if v_invite.revoked_at is not null or v_invite.accepted_at is not null
     or v_invite.expires_at <= now() then
    raise exception 'INVITE_NOT_ACTIVE' using errcode = 'P0001';
  end if;
  if private.has_account_role(v_user_id) then
    raise exception 'ALREADY_IN_ORGANISATION' using errcode = 'P0001';
  end if;

  if v_invite.business_id is not null then
    insert into public.business_members (business_id, user_id, role)
    values (v_invite.business_id, v_user_id, 'staff');
  else
    insert into public.supplier_members (supplier_id, user_id, role)
    values (v_invite.supplier_id, v_user_id, 'staff');
  end if;

  update public.team_invites set accepted_at = now(), accepted_by = v_user_id
  where id = v_invite.id;

  insert into public.audit_logs (actor_id, business_id, supplier_id, action, entity_type, entity_id)
  values (v_user_id, v_invite.business_id, v_invite.supplier_id, 'team.invite_accepted',
          'team_invite', v_invite.id);

  return v_kind;
end;
$$;

-- -----------------------------------------------------------------------------
-- Team list and removing staff
-- -----------------------------------------------------------------------------
-- Everyone in the organisation sees names and roles; only owners also see
-- email addresses.
create function public.list_team_members()
returns table (user_id uuid, full_name text, role public.member_role, joined_at timestamptz,
               email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org record;
begin
  if (select auth.uid()) is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select * into v_org from private.my_organisation();
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  return query
    select m.user_id, p.full_name, m.role, m.created_at,
           case when v_org.role = 'owner' then u.email::text end
    from (select bm.user_id, bm.role, bm.created_at from public.business_members bm
          where bm.business_id = v_org.business_id
          union all
          select sm.user_id, sm.role, sm.created_at from public.supplier_members sm
          where sm.supplier_id = v_org.supplier_id) m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
    order by (m.role = 'owner') desc, m.created_at;
end;
$$;

create function public.remove_team_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_org     record;
  v_role    public.member_role;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  select * into v_org from private.my_organisation();
  if not found or v_org.role <> 'owner' then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  if v_org.business_id is not null then
    select m.role into v_role from public.business_members m
    where m.business_id = v_org.business_id and m.user_id = p_user_id;
  else
    select m.role into v_role from public.supplier_members m
    where m.supplier_id = v_org.supplier_id and m.user_id = p_user_id;
  end if;
  if v_role is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_role = 'owner' then
    raise exception 'CANNOT_REMOVE_OWNER' using errcode = 'P0001';
  end if;

  if v_org.business_id is not null then
    delete from public.business_members
    where business_id = v_org.business_id and user_id = p_user_id;
  else
    delete from public.supplier_members
    where supplier_id = v_org.supplier_id and user_id = p_user_id;
  end if;

  insert into public.audit_logs (actor_id, business_id, supplier_id, action, entity_type, entity_id)
  values (v_user_id, v_org.business_id, v_org.supplier_id, 'team.member_removed', 'profile', p_user_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on function
  public.create_team_invite(),
  public.revoke_team_invite(uuid),
  public.get_team_invite(text),
  public.accept_team_invite(text),
  public.list_team_members(),
  public.remove_team_member(uuid)
from public, anon;

grant execute on function
  public.create_team_invite(),
  public.revoke_team_invite(uuid),
  public.accept_team_invite(text),
  public.list_team_members(),
  public.remove_team_member(uuid)
to authenticated;

-- The invite page shows what the link is for before the visitor signs in.
grant execute on function public.get_team_invite(text) to anon, authenticated;
