-- repair_activity_stamp read email_notifications.next_attempt_at, which shop
-- members may not select (column grants), so the call failed for them.
-- Use granted columns instead: attempts goes up on every delivery try and
-- sent_at is set on success. create or replace keeps the grants.
create or replace function public.repair_activity_stamp(p_repair_job_id uuid)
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
            || ':' || coalesce(sum(e.attempts), 0) || ':' || coalesce(max(e.sent_at)::text, '')
     from public.email_notifications e where e.repair_job_id = j.id)
  ))
  from public.repair_jobs j
  where j.id = p_repair_job_id;
$$;
