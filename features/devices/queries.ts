import "server-only";

import { pageRange, phoneSearchDigits } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

/** Device reads. RLS limits every query to the user's own business. */

export async function listDevices({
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
    .from("device_list")
    .select(
      "id, device_type, brand, model, serial_number, colour, customer_id, customer_name, customer_phone",
      { count: "exact" },
    )
    .eq("business_id", businessId);

  if (search) {
    const filters = [
      `brand.ilike.*${search}*`,
      `model.ilike.*${search}*`,
      `serial_number.ilike.*${search}*`,
      `customer_name.ilike.*${search}*`,
    ];
    const digits = phoneSearchDigits(search);
    if (digits) filters.push(`customer_phone.like.*${digits}*`);
    query = query.or(filters.join(","));
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  return listResult("devices", data, count, error);
}

export type DeviceListRow = Awaited<
  ReturnType<typeof listDevices>
>["rows"][number];

export async function getDevice(businessId: string, deviceId: string) {
  if (!uuidSchema.safeParse(deviceId).success) return null;
  const supabase = await createClient();

  const [deviceResult, repairsResult] = await Promise.all([
    supabase
      .from("devices")
      .select(
        "id, device_type, brand, model, serial_number, colour, notes, created_at, customer:customers!devices_customer_fkey(id, full_name, phone)",
      )
      .eq("business_id", businessId)
      .eq("id", deviceId)
      .maybeSingle(),
    supabase
      .from("repair_job_list")
      .select("id, reference, status, reported_fault, received_at")
      .eq("business_id", businessId)
      .eq("device_id", deviceId)
      .order("received_at", { ascending: false })
      .limit(50),
  ]);

  assertQueryOk("device", deviceResult.error);
  assertQueryOk("device repairs", repairsResult.error);
  if (!deviceResult.data) return null;

  return { ...deviceResult.data, repairs: repairsResult.data ?? [] };
}

export type DeviceDetail = NonNullable<Awaited<ReturnType<typeof getDevice>>>;
