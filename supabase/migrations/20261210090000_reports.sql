-- =============================================================================
-- Phase 6 part 1: dashboard statistics and reports
-- =============================================================================
-- Two read-only report functions, both SECURITY INVOKER: every table read
-- goes through the caller's RLS, so they can only ever count the caller's
-- own records. Dates are calendar days in Zimbabwe time (Africa/Harare),
-- inclusive: p_from 00:00 up to the end of p_to.
--
-- Money is grouped per currency (USD and ZiG are never added together) and
-- returned as text so no precision is lost on the way to the app.
--
-- Errors: NOT_FOUND (not a member), INVALID_INPUT (bad range, > 366 days).
-- =============================================================================

create function public.business_report(p_business_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz    constant text := 'Africa/Harare';
  v_start timestamptz;
  v_end   timestamptz;
  v_today date := (now() at time zone 'Africa/Harare')::date;
begin
  if p_business_id is null or not private.is_business_member(p_business_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  v_start := p_from::timestamp at time zone v_tz;
  v_end   := (p_to + 1)::timestamp at time zone v_tz;

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,

    -- Activity in the range.
    'repairs', (
      select jsonb_build_object(
        'received',  count(*) filter (where j.received_at  >= v_start and j.received_at  < v_end),
        'completed', count(*) filter (where j.completed_at >= v_start and j.completed_at < v_end),
        'collected', count(*) filter (where j.collected_at >= v_start and j.collected_at < v_end),
        -- Average hours from intake to "ready for collection".
        'avg_turnaround_hours', round((avg(extract(epoch from (j.completed_at - j.received_at)) / 3600)
          filter (where j.completed_at >= v_start and j.completed_at < v_end))::numeric, 1)::text
      )
      from public.repair_jobs j
      where j.business_id = p_business_id
    ),
    'cancelled', (
      select count(*) from public.repair_status_history h
      where h.business_id = p_business_id and h.to_status = 'cancelled'
        and h.created_at >= v_start and h.created_at < v_end
    ),

    -- Right now (not limited to the range).
    'open_by_status', (
      select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
      from (select j.status, count(*) as n from public.repair_jobs j
            where j.business_id = p_business_id and j.status not in ('collected', 'cancelled')
            group by j.status) s
    ),
    'overdue', (
      select count(*) from public.repair_jobs j
      where j.business_id = p_business_id
        and j.promised_at < v_today
        and j.status not in ('ready_for_collection', 'collected', 'cancelled')
    ),
    'outstanding', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'currency', o.currency, 'amount', o.amount::text, 'repairs', o.n) order by o.currency), '[]'::jsonb)
      from (select b.currency, sum(b.balance_due) as amount, count(*) as n
            from public.repair_balances b
            join public.repair_jobs j on j.id = b.repair_job_id
            where b.business_id = p_business_id
              and j.status not in ('collected', 'cancelled')
              and b.balance_due > 0
            group by b.currency) o
    ),
    'pending_notices', (
      select count(*) from public.payment_notices n
      where n.business_id = p_business_id and n.status = 'pending'
    ),

    -- Money recorded in the range (voided payments excluded).
    'money', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'currency', m.currency, 'received', m.received::text,
               'refunded', m.refunded::text, 'net', (m.received - m.refunded)::text,
               'count', m.n) order by m.currency), '[]'::jsonb)
      from (select p.currency,
                   coalesce(sum(p.amount) filter (where p.kind <> 'refund'), 0) as received,
                   coalesce(sum(p.amount) filter (where p.kind = 'refund'), 0)  as refunded,
                   count(*) as n
            from public.payments p
            where p.business_id = p_business_id and p.voided_at is null
              and p.recorded_at >= v_start and p.recorded_at < v_end
            group by p.currency) m
    ),
    'money_by_method', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'currency', m.currency, 'method', m.method, 'net', m.net::text, 'count', m.n)
               order by m.currency, m.net desc), '[]'::jsonb)
      from (select p.currency, p.method,
                   sum(case when p.kind = 'refund' then -p.amount else p.amount end) as net,
                   count(*) as n
            from public.payments p
            where p.business_id = p_business_id and p.voided_at is null
              and p.recorded_at >= v_start and p.recorded_at < v_end
            group by p.currency, p.method) m
    ),

    -- What came in, by brand (top 5).
    'top_brands', (
      select coalesce(jsonb_agg(jsonb_build_object('brand', t.brand, 'count', t.n) order by t.n desc, t.brand), '[]'::jsonb)
      from (select d.brand, count(*) as n
            from public.repair_jobs j
            join public.devices d on d.id = j.device_id and d.business_id = j.business_id
            where j.business_id = p_business_id
              and j.received_at >= v_start and j.received_at < v_end
            group by d.brand
            order by count(*) desc, d.brand
            limit 5) t
    ),

    -- Per day, for the chart (every day in the range, zeros included).
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'day', g.day, 'received', coalesce(r.n, 0), 'completed', coalesce(c.n, 0)) order by g.day), '[]'::jsonb)
      from (select gs::date as day
            from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as gs) g
      left join (select (j.received_at at time zone v_tz)::date as day, count(*) as n
                 from public.repair_jobs j
                 where j.business_id = p_business_id
                   and j.received_at >= v_start and j.received_at < v_end
                 group by 1) r on r.day = g.day
      left join (select (j.completed_at at time zone v_tz)::date as day, count(*) as n
                 from public.repair_jobs j
                 where j.business_id = p_business_id
                   and j.completed_at >= v_start and j.completed_at < v_end
                 group by 1) c on c.day = g.day
    ),

    -- Parts sourcing in the range.
    'parts', (
      select jsonb_build_object(
        'requests', (select count(*) from public.parts_requests pr
                     where pr.business_id = p_business_id
                       and pr.created_at >= v_start and pr.created_at < v_end),
        'quotes', (select count(*) from public.supplier_quotes q
                   where q.business_id = p_business_id and q.status <> 'withdrawn'
                     and q.submitted_at >= v_start and q.submitted_at < v_end),
        'accepted', (select count(*) from public.parts_requests pr
                     where pr.business_id = p_business_id
                       and pr.accepted_at >= v_start and pr.accepted_at < v_end),
        'open', (select count(*) from public.parts_requests pr
                 where pr.business_id = p_business_id and pr.status = 'open')
      )
    )
  );
end;
$$;

create function public.supplier_report(p_supplier_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz    constant text := 'Africa/Harare';
  v_start timestamptz;
  v_end   timestamptz;
begin
  if p_supplier_id is null or not private.is_supplier_member(p_supplier_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  v_start := p_from::timestamp at time zone v_tz;
  v_end   := (p_to + 1)::timestamp at time zone v_tz;

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'requests_received', (
      select count(*) from public.parts_request_recipients r
      where r.supplier_id = p_supplier_id
        and r.created_at >= v_start and r.created_at < v_end
    ),
    'quotes_sent', (
      select count(*) from public.supplier_quotes q
      where q.supplier_id = p_supplier_id
        and q.submitted_at >= v_start and q.submitted_at < v_end
    ),
    'quotes_won', (
      select count(*) from public.supplier_quotes q
      where q.supplier_id = p_supplier_id and q.status = 'accepted'
        and q.accepted_at >= v_start and q.accepted_at < v_end
    ),
    'quotes_not_selected', (
      select count(*) from public.supplier_quotes q
      where q.supplier_id = p_supplier_id and q.status = 'not_selected'
        and q.submitted_at >= v_start and q.submitted_at < v_end
    ),
    'won_value', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', w.currency, 'amount', w.amount::text)
               order by w.currency), '[]'::jsonb)
      from (select q.currency, sum(q.total_price) as amount
            from public.supplier_quotes q
            where q.supplier_id = p_supplier_id and q.status = 'accepted'
              and q.accepted_at >= v_start and q.accepted_at < v_end
            group by q.currency) w
    ),
    -- Right now: open requests sent to this supplier with no live quote yet.
    'awaiting_quote', (
      select count(*) from public.parts_request_recipients r
      join public.parts_requests pr on pr.id = r.parts_request_id
      where r.supplier_id = p_supplier_id and pr.status = 'open'
        and not exists (select 1 from public.supplier_quotes q
                        where q.parts_request_id = r.parts_request_id
                          and q.supplier_id = r.supplier_id
                          and q.status in ('submitted', 'accepted'))
    )
  );
end;
$$;

revoke all on function public.business_report(uuid, date, date), public.supplier_report(uuid, date, date)
  from public, anon;
grant execute on function public.business_report(uuid, date, date), public.supplier_report(uuid, date, date)
  to authenticated;
