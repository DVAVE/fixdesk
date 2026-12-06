import "server-only";

import { pageRange, phoneSearchDigits } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

/**
 * Customer reads. RLS limits every query to the signed-in user's business;
 * the explicit business_id filter keeps queries on the right index and is a
 * second line of defence.
 */

export async function listCustomers({
  businessId,
  search,
  page,
}: {
  businessId: string;
  search: string;
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("id, full_name, phone, email, created_at", { count: "exact" })
    .eq("business_id", businessId);

  if (search) {
    const filters = [`full_name.ilike.*${search}*`, `email.ilike.*${search}*`];
    const digits = phoneSearchDigits(search);
    if (digits) filters.push(`phone.like.*${digits}*`);
    query = query.or(filters.join(","));
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  return listResult("customers", data, count, error);
}

export type CustomerListRow = Awaited<
  ReturnType<typeof listCustomers>
>["rows"][number];

export async function getCustomer(businessId: string, customerId: string) {
  if (!uuidSchema.safeParse(customerId).success) return null;
  const supabase = await createClient();

  const [customerResult, devicesResult, repairsResult] = await Promise.all([
    supabase
      .from("customers")
      .select("id, full_name, phone, email, notes, created_at")
      .eq("business_id", businessId)
      .eq("id", customerId)
      .maybeSingle(),
    supabase
      .from("devices")
      .select("id, device_type, brand, model, serial_number, colour")
      .eq("business_id", businessId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    supabase
      .from("repair_job_list")
      .select(
        "id, reference, status, reported_fault, received_at, device_brand, device_model",
      )
      .eq("business_id", businessId)
      .eq("customer_id", customerId)
      .order("received_at", { ascending: false })
      .limit(50),
  ]);

  assertQueryOk("customer", customerResult.error);
  assertQueryOk("customer devices", devicesResult.error);
  assertQueryOk("customer repairs", repairsResult.error);
  if (!customerResult.data) return null;

  return {
    ...customerResult.data,
    devices: devicesResult.data ?? [],
    repairs: repairsResult.data ?? [],
  };
}

export type CustomerDetail = NonNullable<
  Awaited<ReturnType<typeof getCustomer>>
>;

/** Small lookup used by the repair intake form's customer search. */
export async function searchCustomersForPicker(
  businessId: string,
  search: string,
) {
  const supabase = await createClient();
  const filters = [`full_name.ilike.*${search}*`];
  const digits = phoneSearchDigits(search);
  if (digits) filters.push(`phone.like.*${digits}*`);

  const { data, error } = await supabase
    .from("customers")
    .select("id, full_name, phone")
    .eq("business_id", businessId)
    .or(filters.join(","))
    .order("full_name")
    .limit(8);

  assertQueryOk("customer search", error);
  return data ?? [];
}

export async function listDevicesForCustomer(
  businessId: string,
  customerId: string,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("devices")
    .select("id, device_type, brand, model, serial_number, colour")
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });

  assertQueryOk("customer devices", error);
  return data ?? [];
}

export type PickerDevice = Awaited<
  ReturnType<typeof listDevicesForCustomer>
>[number];
