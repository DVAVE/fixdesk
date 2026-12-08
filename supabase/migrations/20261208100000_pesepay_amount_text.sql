-- Return the stored (2-decimal) amount of a new Pesepay transaction instead
-- of echoing the caller's input ("20" -> "20.00"), so the amount sent to
-- Pesepay is exactly what the database recorded. Same signature and
-- privileges (create or replace keeps grants).
create or replace function private.create_pesepay_transaction(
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
    select v_id, v_job.business_id, t.amount::text, v_job.currency, j.reference, b.name
    from public.pesepay_transactions t
    join public.repair_jobs j on j.id = t.repair_job_id
    join public.businesses b on b.id = j.business_id
    where t.id = v_id;
end;
$$;
