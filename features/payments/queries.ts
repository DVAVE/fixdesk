import "server-only";

import { pageRange } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";

import { type PaymentKind, type PaymentMethod } from "./constants";

/** Payment reads. RLS limits every query to the user's own business. */

/** Payments and the calculated balance for one repair. */
export async function getRepairPayments(
  businessId: string,
  repairJobId: string,
) {
  const supabase = await createClient();
  const [paymentsResult, balanceResult] = await Promise.all([
    supabase
      .from("payments")
      .select(
        `id, kind, method, amount_text:amount::text, currency, reference, notes,
         recorded_at, voided_at, void_reason,
         recorded_by_profile:profiles!payments_recorded_by_fkey(full_name),
         voided_by_profile:profiles!payments_voided_by_fkey(full_name)`,
      )
      .eq("business_id", businessId)
      .eq("repair_job_id", repairJobId)
      .order("recorded_at", { ascending: false }),
    supabase
      .from("repair_balances")
      .select(
        `net_paid_text:net_paid::text, balance_due_text:balance_due::text,
         total_paid_text:total_paid::text, total_refunded_text:total_refunded::text`,
      )
      .eq("business_id", businessId)
      .eq("repair_job_id", repairJobId)
      .maybeSingle(),
  ]);
  assertQueryOk("payments", paymentsResult.error);
  assertQueryOk("repair balance", balanceResult.error);

  const balance = balanceResult.data;
  return {
    payments: paymentsResult.data ?? [],
    netPaid: balance?.net_paid_text ?? "0",
    totalRefunded: balance?.total_refunded_text ?? "0",
    /** Null when the repair has no estimate yet. */
    balanceDue: balance?.balance_due_text ?? null,
  };
}

export type RepairPayments = Awaited<ReturnType<typeof getRepairPayments>>;
export type RepairPayment = RepairPayments["payments"][number];

/**
 * Customers' "I've paid" notices. For one repair (all statuses, newest
 * first) or, without a repair, the business's pending ones (oldest first,
 * so the longest-waiting customer is checked first).
 */
export async function listPaymentNotices(
  businessId: string,
  { repairJobId, limit = 50 }: { repairJobId?: string; limit?: number } = {},
) {
  const supabase = await createClient();
  let query = supabase
    .from("payment_notices")
    .select(
      `id, repair_job_id, method, amount_text:amount::text, currency, reference,
       note, status, review_note, created_at, reviewed_at,
       repair:repair_jobs!payment_notices_job_fkey(reference)`,
    )
    .eq("business_id", businessId);
  query = repairJobId
    ? query.eq("repair_job_id", repairJobId)
    : query.eq("status", "pending");
  const { data, error } = await query
    .order("created_at", { ascending: !repairJobId })
    .limit(limit);
  assertQueryOk("payment notices", error);
  return data ?? [];
}

export type PaymentNoticeRow = Awaited<
  ReturnType<typeof listPaymentNotices>
>[number];

export type PaymentKindFilter = PaymentKind | "all";
export type PaymentMethodFilter = PaymentMethod | "all";

export async function listPayments({
  businessId,
  search,
  kind,
  method,
  includeVoided,
  page,
}: {
  businessId: string;
  search: string;
  kind: PaymentKindFilter;
  method: PaymentMethodFilter;
  includeVoided: boolean;
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("payment_list")
    .select(
      `id, repair_job_id, repair_reference, customer_name, kind, method,
       amount_text:amount::text, currency, reference, recorded_at, voided_at,
       void_reason, recorded_by_name`,
      { count: "exact" },
    )
    .eq("business_id", businessId);

  if (kind !== "all") query = query.eq("kind", kind);
  if (method !== "all") query = query.eq("method", method);
  if (!includeVoided) query = query.is("voided_at", null);
  if (search) {
    // The search term is already reduced to filter-safe characters
    // (lib/search.ts normaliseSearchTerm).
    query = query.or(
      [
        `repair_reference.ilike.*${search}*`,
        `customer_name.ilike.*${search}*`,
        `reference.ilike.*${search}*`,
      ].join(","),
    );
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("recorded_at", { ascending: false })
    .range(from, to);

  return listResult("payments", data, count, error);
}

export type PaymentListRow = Awaited<
  ReturnType<typeof listPayments>
>["rows"][number];
