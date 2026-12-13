-- Phase 6 part 3 (RLS review): businesses and suppliers each had two
-- permissive SELECT policies, which Postgres evaluates separately for every
-- row (performance advisor: multiple_permissive_policies). Merge each pair
-- into one policy with exactly the same rule (A or B). Access is unchanged.

drop policy "businesses: members read" on public.businesses;
drop policy "businesses: suppliers read businesses that sent requests" on public.businesses;

create policy "businesses: members or contacted suppliers read"
  on public.businesses for select to authenticated
  using (
    private.is_business_member(id)
    or private.supplier_has_request_from_business(id)
  );

drop policy "suppliers: members read" on public.suppliers;
drop policy "suppliers: businesses read suppliers they contacted" on public.suppliers;

create policy "suppliers: members or contacting businesses read"
  on public.suppliers for select to authenticated
  using (
    private.is_supplier_member(id)
    or private.business_has_contacted_supplier(id)
  );
