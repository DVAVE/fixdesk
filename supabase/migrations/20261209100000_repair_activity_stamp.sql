-- =============================================================================
-- Live repair page for the shop
-- =============================================================================
-- public.repair_activity_stamp(repair) returns a short fingerprint of
-- everything shown on the shop's repair page that can change while it is
-- open: customer "I've paid" notices, payments (including Pesepay), customer
-- updates and seen receipts, photos, status changes, tracking-link views,
-- customer accounts following, and stage emails.
--
-- The repair page polls it every few seconds and re-renders only when it
-- changes, so photo links are not re-signed and forms are not disturbed for
-- nothing.
--
-- SECURITY INVOKER: the caller's RLS applies to every table read, so it
-- reveals nothing the caller could not already read (non-members get NULL).
-- =============================================================================

create function public.repair_activity_stamp(p_repair_job_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select md5(concat_ws('|',
    j.updated_at::text,
    (select count(*) || ':' || count(*) filter (where n.status = 'pending')
            || ':' || coalesce(max(n.created_at)::text, '') || ':' || coalesce(max(n.reviewed_at)::text, '')
     from public.payment_notices n where n.repair_job_id = j.id),
    (select count(*) || ':' || count(p.voided_at) || ':' || coalesce(max(p.recorded_at)::text, '')
     from public.payments p where p.repair_job_id = j.id),
    (select count(*) || ':' || coalesce(max(rn.created_at)::text, '')
            || ':' || coalesce(max(rn.seen_by_customer_at)::text, '')
     from public.repair_notes rn where rn.repair_job_id = j.id),
    (select count(*) || ':' || coalesce(max(a.created_at)::text, '')
     from public.repair_attachments a where a.repair_job_id = j.id),
    (select count(*)::text from public.repair_status_history h where h.repair_job_id = j.id),
    (select count(*) || ':' || coalesce(max(t.created_at)::text, '') || ':' || coalesce(max(t.revoked_at)::text, '')
            || ':' || coalesce(sum(t.view_count), 0) || ':' || coalesce(max(t.last_viewed_at)::text, '')
     from public.tracking_links t where t.repair_job_id = j.id),
    -- Followers come from saved links on any repair of the same customer record.
    (select count(*) || ':' || coalesce(max(l.created_at)::text, '')
     from public.customer_repair_links l
     join public.repair_jobs lj on lj.id = l.repair_job_id
     where lj.customer_id = j.customer_id and lj.business_id = j.business_id),
    (select count(*) || ':' || count(*) filter (where e.status = 'sent')
            || ':' || count(*) filter (where e.status = 'failed')
            || ':' || coalesce(max(e.next_attempt_at)::text, '')
     from public.email_notifications e where e.repair_job_id = j.id)
  ))
  from public.repair_jobs j
  where j.id = p_repair_job_id;
$$;

revoke all on function public.repair_activity_stamp(uuid) from public, anon;
grant execute on function public.repair_activity_stamp(uuid) to authenticated;
