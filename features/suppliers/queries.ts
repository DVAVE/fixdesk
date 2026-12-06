import "server-only";

import { type SupplierQuoteStatus } from "@/features/parts/constants";
import { pageRange } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

/**
 * Supplier-portal reads. RLS shows a supplier only the requests it received
 * and only its own quotations; the supplier_id filters narrow the views to
 * the signed-in supplier's rows.
 */

export async function getSupplierProfile(supplierId: string) {
  const supabase = await createClient();
  const [profileResult, categoriesResult] = await Promise.all([
    supabase
      .from("suppliers")
      .select(
        "id, name, phone, city, address, email, contact_person, delivers_nationwide",
      )
      .eq("id", supplierId)
      .single(),
    supabase
      .from("supplier_parts_categories")
      .select("category_id")
      .eq("supplier_id", supplierId),
  ]);
  assertQueryOk("supplier profile", profileResult.error);
  assertQueryOk("supplier categories", categoriesResult.error);
  return {
    ...profileResult.data!,
    categoryIds: (categoriesResult.data ?? []).map((row) => row.category_id),
  };
}

export async function countSupplierCategories(supplierId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("supplier_parts_categories")
    .select("category_id", { count: "exact", head: true })
    .eq("supplier_id", supplierId);
  assertQueryOk("supplier categories", error);
  return count ?? 0;
}

export type SupplierRequestFilter = "open" | "all";

export async function listSupplierRequests({
  supplierId,
  search,
  filter,
  categoryId,
  page,
}: {
  supplierId: string;
  search: string;
  filter: SupplierRequestFilter;
  categoryId: string | undefined;
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("supplier_request_list")
    .select(
      "id, reference, status, part_name, device_make, device_model, quantity, needed_by, category_name, received_at, business_name, business_city, quote_status",
      { count: "exact" },
    )
    .eq("supplier_id", supplierId);

  if (filter === "open") query = query.eq("status", "open");
  if (categoryId) query = query.eq("category_id", categoryId);
  if (search) {
    query = query.or(
      [
        `reference.ilike.*${search}*`,
        `part_name.ilike.*${search}*`,
        `device_make.ilike.*${search}*`,
        `device_model.ilike.*${search}*`,
        `business_name.ilike.*${search}*`,
        `business_city.ilike.*${search}*`,
      ].join(","),
    );
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("received_at", { ascending: false })
    .range(from, to);
  return listResult("parts requests", data, count, error);
}

export type SupplierRequestRow = Awaited<
  ReturnType<typeof listSupplierRequests>
>["rows"][number];

export async function listSupplierQuotes({
  supplierId,
  search,
  status,
  page,
}: {
  supplierId: string;
  search: string;
  status: SupplierQuoteStatus | "all";
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("supplier_request_list")
    .select(
      "id, reference, status, part_name, device_make, device_model, business_name, business_city, quote_id, quote_status, quote_total_text:quote_total_price::text, quote_currency, quote_updated_at",
      { count: "exact" },
    )
    .eq("supplier_id", supplierId)
    .not("quote_id", "is", null);

  if (status !== "all") query = query.eq("quote_status", status);
  if (search) {
    query = query.or(
      [
        `reference.ilike.*${search}*`,
        `part_name.ilike.*${search}*`,
        `device_model.ilike.*${search}*`,
        `business_name.ilike.*${search}*`,
      ].join(","),
    );
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("quote_updated_at", { ascending: false })
    .range(from, to);
  return listResult("quotations", data, count, error);
}

export type SupplierQuoteRow = Awaited<
  ReturnType<typeof listSupplierQuotes>
>["rows"][number];

/**
 * A request the supplier received, the requesting business's contact
 * details and the supplier's own quotation. Returns null when the request
 * was not sent to this supplier (RLS hides it).
 */
export async function getSupplierRequest(
  supplierId: string,
  partsRequestId: string,
) {
  if (!uuidSchema.safeParse(partsRequestId).success) return null;
  const supabase = await createClient();

  const [requestResult, quoteResult] = await Promise.all([
    supabase
      .from("parts_requests")
      .select(
        `id, reference, status, part_name, device_make, device_model, description,
         quantity, preferred_condition, needed_by, created_at,
         category:parts_categories!parts_requests_category_id_fkey(name),
         business:businesses!parts_requests_business_id_fkey(name, city, phone, email, address)`,
      )
      .eq("id", partsRequestId)
      .maybeSingle(),
    supabase
      .from("supplier_quotes")
      .select(
        `id, status, unit_price_text:unit_price::text,
         total_price_text:total_price::text, currency, quantity, part_condition,
         available_in_days, warranty_days, notes, revision, submitted_at,
         withdrawn_at, accepted_at`,
      )
      .eq("supplier_id", supplierId)
      .eq("parts_request_id", partsRequestId)
      .maybeSingle(),
  ]);

  assertQueryOk("parts request", requestResult.error);
  assertQueryOk("quotation", quoteResult.error);
  if (!requestResult.data) return null;
  return { ...requestResult.data, quote: quoteResult.data };
}

export type SupplierRequestDetail = NonNullable<
  Awaited<ReturnType<typeof getSupplierRequest>>
>;
export type SupplierOwnQuote = NonNullable<SupplierRequestDetail["quote"]>;
