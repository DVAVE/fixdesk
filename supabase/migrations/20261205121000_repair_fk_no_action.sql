-- Customer/device references from devices and repair jobs used ON DELETE
-- RESTRICT. RESTRICT is checked immediately, before a cascade from
-- public.businesses has removed the dependent rows, so deleting a business
-- could fail. NO ACTION gives the same protection for direct deletes but is
-- checked at the end of the statement, after cascades complete.

alter table public.devices
  drop constraint devices_customer_fkey,
  add constraint devices_customer_fkey foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete no action;

alter table public.repair_jobs
  drop constraint repair_jobs_customer_fkey,
  add constraint repair_jobs_customer_fkey foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete no action,
  drop constraint repair_jobs_device_fkey,
  add constraint repair_jobs_device_fkey foreign key (device_id, customer_id, business_id)
    references public.devices (id, customer_id, business_id) on delete no action;
