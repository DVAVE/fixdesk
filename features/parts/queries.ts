import "server-only";

import { cache } from "react";

import { OPEN_REPAIR_STATUSES } from "@/features/repairs/status";
import { pageRange } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

import { type PartsRequestStatus } from "./constants";

/**
 * Parts-request reads for repair businesses. RLS limits every query to the
 * user's own business; the explicit business_id filters keep the queries
 * index-friendly and make intent obvious.
 */

/** Active categories, in display order. */
export const listPartsCategories = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("parts_categories")
    .select("id, name, description")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  assertQueryOk("parts categories", error);
  return data ?? [];
});

export type PartsCategory = Awaited<
  ReturnType<typeof listPartsCategories>
>[number];

export type EligibleSupplier = {
  supplierId: string;
  name: string;
  city: string;
  deliversNationwide: boolean;
  sameCity: boolean;
};

/**
 * Suppliers that stock a category (from the database directory function),
 * ordered: same town as the business first, then nationwide delivery, then
 * the rest, each alphabetically.
 */
export async function listEligibleSuppliersForBusiness(
  businessId: string,
  categoryId: string,
): Promise<EligibleSupplier[]> {
  const supabase = await createClient();
  const [suppliersResult, businessResult] = await Promise.all([
    supabase.rpc("list_parts_suppliers", { p_category_id: categoryId }),
    supabase.from("businesses").select("city").eq("id", businessId).single(),
  ]);
  assertQueryOk("suppliers", suppliersResult.error);
  assertQueryOk("business", businessResult.error);

  const city = businessResult.data?.city.trim().toLowerCase() ?? "";
  const rank = (supplier: EligibleSupplier) =>
    supplier.sameCity ? 0 : supplier.deliversNationwide ? 1 : 2;

  return (suppliersResult.data ?? [])
    .map((row) => ({
      supplierId: row.supplier_id,
      name: row.name,
      city: row.city,
      deliversNationwide: row.delivers_nationwide,
      sameCity: row.city.trim().toLowerCase() === city,
    }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export type PartsRequestStatusFilter = PartsRequestStatus | "all";

export async function listPartsRequests({
  businessId,
  search,
  status,
  page,
}: {
  businessId: string;
  search: string;
  status: PartsRequestStatusFilter;
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("parts_request_list")
    .select(
      "id, reference, status, part_name, device_make, device_model, quantity, needed_by, created_at, category_name, repair_job_id, repair_reference, recipient_count, quote_count",
      { count: "exact" },
    )
    .eq("business_id", businessId);

  if (status !== "all") query = query.eq("status", status);

  if (search) {
    query = query.or(
      [
        `reference.ilike.*${search}*`,
        `part_name.ilike.*${search}*`,
        `device_make.ilike.*${search}*`,
        `device_model.ilike.*${search}*`,
        `category_name.ilike.*${search}*`,
        `repair_reference.ilike.*${search}*`,
      ].join(","),
    );
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  return listResult("parts requests", data, count, error);
}

export type PartsRequestListRow = Awaited<
  ReturnType<typeof listPartsRequests>
>["rows"][number];

/** Parts requests linked to one repair, for the repair page. */
export async function listPartsRequestsForRepair(
  businessId: string,
  repairJobId: string,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("parts_request_list")
    .select("id, reference, status, part_name, quote_count, created_at")
    .eq("business_id", businessId)
    .eq("repair_job_id", repairJobId)
    .order("created_at", { ascending: false });
  assertQueryOk("parts requests", error);
  return data ?? [];
}

/** One request with its recipients (and their contact details) and quotes. */
export async function getPartsRequest(
  businessId: string,
  partsRequestId: string,
) {
  if (!uuidSchema.safeParse(partsRequestId).success) return null;
  const supabase = await createClient();

  const [requestResult, recipientsResult, quotesResult] = await Promise.all([
    supabase
      .from("parts_requests")
      .select(
        `id, reference, status, part_name, device_make, device_model, description,
         quantity, preferred_condition, needed_by, created_at, accepted_at,
         cancelled_at, category_id,
         category:parts_categories!parts_requests_category_id_fkey(name),
         repair:repair_jobs!parts_requests_repair_job_fkey(id, reference, status),
         created_by_profile:profiles!parts_requests_created_by_fkey(full_name)`,
      )
      .eq("business_id", businessId)
      .eq("id", partsRequestId)
      .maybeSingle(),
    supabase
      .from("parts_request_recipients")
      .select(
        `supplier_id, created_at,
         supplier:suppliers!parts_request_recipients_supplier_id_fkey(
           id, name, city, phone, email, contact_person, delivers_nationwide)`,
      )
      .eq("business_id", businessId)
      .eq("parts_request_id", partsRequestId)
      .order("created_at"),
    supabase
      .from("supplier_quotes")
      .select(
        `id, supplier_id, status, unit_price_text:unit_price::text,
         total_price_text:total_price::text, currency, quantity, part_condition,
         available_in_days, warranty_days, notes, revision, submitted_at,
         withdrawn_at, accepted_at`,
      )
      .eq("business_id", businessId)
      .eq("parts_request_id", partsRequestId),
  ]);

  assertQueryOk("parts request", requestResult.error);
  assertQueryOk("parts request suppliers", recipientsResult.error);
  assertQueryOk("quotations", quotesResult.error);
  if (!requestResult.data) return null;

  return {
    ...requestResult.data,
    recipients: recipientsResult.data ?? [],
    quotes: quotesResult.data ?? [],
  };
}

export type PartsRequestDetail = NonNullable<
  Awaited<ReturnType<typeof getPartsRequest>>
>;
export type PartsRequestQuote = PartsRequestDetail["quotes"][number];
export type PartsRequestRecipient = PartsRequestDetail["recipients"][number];

/** Open repairs for the "link to repair" picker (most recent first). */
export async function listOpenRepairsForPicker(businessId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("repair_job_list")
    .select("id, reference, device_brand, device_model, customer_name")
    .eq("business_id", businessId)
    .in("status", [...OPEN_REPAIR_STATUSES])
    .order("received_at", { ascending: false })
    .limit(200);
  assertQueryOk("open repairs", error);
  return data ?? [];
}

/** The repair a new request is being raised for, to prefill the device. */
export async function getRepairForPartsRequest(
  businessId: string,
  repairJobId: string,
) {
  if (!uuidSchema.safeParse(repairJobId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("repair_jobs")
    .select(
      "id, reference, status, device:devices!repair_jobs_device_fkey(brand, model)",
    )
    .eq("business_id", businessId)
    .eq("id", repairJobId)
    .maybeSingle();
  assertQueryOk("repair", error);
  return data;
}
