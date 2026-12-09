import "server-only";

import { pageRange, phoneSearchDigits } from "@/lib/search";
import { assertQueryOk, listResult } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

import { REPAIR_ATTACHMENTS_BUCKET } from "./attachments";
import { type RepairStatus } from "./status";

/** Repair reads. RLS limits every query to the user's own business. */

export type RepairStatusFilter = RepairStatus | "open" | "all";

export async function listRepairs({
  businessId,
  search,
  status,
  page,
}: {
  businessId: string;
  search: string;
  status: RepairStatusFilter;
  page: number;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("repair_job_list")
    .select(
      "id, reference, status, reported_fault, promised_at, received_at, customer_id, customer_name, customer_phone, device_type, device_brand, device_model",
      { count: "exact" },
    )
    .eq("business_id", businessId);

  if (status === "open") {
    query = query.not("status", "in", "(collected,cancelled)");
  } else if (status !== "all") {
    query = query.eq("status", status);
  }

  if (search) {
    const filters = [
      `reference.ilike.*${search}*`,
      `customer_name.ilike.*${search}*`,
      `device_brand.ilike.*${search}*`,
      `device_model.ilike.*${search}*`,
    ];
    const digits = phoneSearchDigits(search);
    if (digits) filters.push(`customer_phone.like.*${digits}*`);
    query = query.or(filters.join(","));
  }

  const { from, to } = pageRange(page);
  const { data, count, error } = await query
    .order("received_at", { ascending: false })
    .range(from, to);

  return listResult("repairs", data, count, error);
}

export type RepairListRow = Awaited<
  ReturnType<typeof listRepairs>
>["rows"][number];

/** Signed photo URLs last one hour; the page is re-rendered on each visit. */
const SIGNED_URL_SECONDS = 60 * 60;

export async function getRepair(businessId: string, repairJobId: string) {
  if (!uuidSchema.safeParse(repairJobId).success) return null;
  const supabase = await createClient();

  const [jobResult, historyResult, notesResult, attachmentsResult] =
    await Promise.all([
      supabase
        .from("repair_jobs")
        .select(
          `id, reference, status, reported_fault, intake_condition, diagnosis,
           estimate_amount_text:estimate_amount::text, currency, promised_at,
           deposit_required_text:deposit_required::text,
           received_at, completed_at, collected_at, updated_at,
           customer:customers!repair_jobs_customer_fkey(id, full_name, phone, email),
           device:devices!repair_jobs_device_fkey(id, device_type, brand, model, serial_number, colour)`,
        )
        .eq("business_id", businessId)
        .eq("id", repairJobId)
        .maybeSingle(),
      supabase
        .from("repair_status_history")
        .select(
          "id, from_status, to_status, note, created_at, changed_by_profile:profiles!repair_status_history_changed_by_fkey(full_name)",
        )
        .eq("business_id", businessId)
        .eq("repair_job_id", repairJobId)
        .order("created_at", { ascending: false }),
      supabase
        .from("repair_notes")
        .select(
          "id, visibility, body, created_at, seen_by_customer_at, author:profiles!repair_notes_author_id_fkey(full_name)",
        )
        .eq("business_id", businessId)
        .eq("repair_job_id", repairJobId)
        .order("created_at", { ascending: false }),
      supabase
        .from("repair_attachments")
        .select(
          "id, storage_path, file_name, content_type, size_bytes, visibility, caption, created_at",
        )
        .eq("business_id", businessId)
        .eq("repair_job_id", repairJobId)
        .order("created_at", { ascending: false }),
    ]);

  assertQueryOk("repair", jobResult.error);
  assertQueryOk("repair history", historyResult.error);
  assertQueryOk("repair notes", notesResult.error);
  assertQueryOk("repair photos", attachmentsResult.error);
  if (!jobResult.data) return null;

  const attachmentRows = attachmentsResult.data ?? [];
  let signedUrls = new Map<string, string>();
  if (attachmentRows.length > 0) {
    const { data, error } = await supabase.storage
      .from(REPAIR_ATTACHMENTS_BUCKET)
      .createSignedUrls(
        attachmentRows.map((row) => row.storage_path),
        SIGNED_URL_SECONDS,
      );
    if (error) {
      // Photos failing to load should not hide the rest of the repair.
      console.error("Signing repair photo URLs failed:", error.name);
    } else {
      signedUrls = new Map(
        data.flatMap((item) =>
          item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [],
        ),
      );
    }
  }

  return {
    ...jobResult.data,
    history: historyResult.data ?? [],
    notes: notesResult.data ?? [],
    attachments: attachmentRows.map((row) => ({
      ...row,
      url: signedUrls.get(row.storage_path) ?? null,
    })),
  };
}

export type RepairDetail = NonNullable<Awaited<ReturnType<typeof getRepair>>>;

const ATTENTION_COLUMNS =
  "id, reference, status, promised_at, received_at, customer_name, device_brand, device_model";

/**
 * Dashboard "needs attention": repairs past their promised date that are
 * not finished, and finished repairs waiting to be collected (oldest first).
 * `today` is "YYYY-MM-DD" in Zimbabwe time.
 */
export async function listAttentionRepairs(
  businessId: string,
  today: string,
  limit = 5,
) {
  const supabase = await createClient();
  const [overdue, ready] = await Promise.all([
    supabase
      .from("repair_job_list")
      .select(ATTENTION_COLUMNS)
      .eq("business_id", businessId)
      .lt("promised_at", today)
      .not("status", "in", "(ready_for_collection,collected,cancelled)")
      .order("promised_at", { ascending: true })
      .limit(limit),
    supabase
      .from("repair_job_list")
      .select(ATTENTION_COLUMNS)
      .eq("business_id", businessId)
      .eq("status", "ready_for_collection")
      .order("received_at", { ascending: true })
      .limit(limit),
  ]);
  assertQueryOk("overdue repairs", overdue.error);
  assertQueryOk("repairs ready for collection", ready.error);
  return { overdue: overdue.data ?? [], ready: ready.data ?? [] };
}

export type AttentionRepair = Awaited<
  ReturnType<typeof listAttentionRepairs>
>["overdue"][number];

/**
 * Fingerprint of everything on the repair page that can change while it is
 * open (payments, "I've paid" notices, seen receipts, status, ...). The page
 * re-renders only when it changes. Null when the repair is not readable.
 */
export async function getRepairActivityStamp(
  repairJobId: string,
): Promise<string | null> {
  if (!uuidSchema.safeParse(repairJobId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("repair_activity_stamp", {
    p_repair_job_id: repairJobId,
  });
  if (error) throw new Error(`Activity check failed: ${error.code}`);
  return data ?? null;
}

/**
 * A customer's repairs at this business, newest first: the "Previous
 * repairs" history on a repair page and on the New repair form. Each repair
 * is its own ticket with its own page.
 */
export async function listCustomerRepairs(
  businessId: string,
  customerId: string,
  { excludeId, limit = 20 }: { excludeId?: string; limit?: number } = {},
) {
  if (!uuidSchema.safeParse(customerId).success) return [];
  const supabase = await createClient();
  let query = supabase
    .from("repair_job_list")
    .select(
      "id, reference, status, reported_fault, received_at, device_type, device_brand, device_model",
    )
    .eq("business_id", businessId)
    .eq("customer_id", customerId);
  if (excludeId) query = query.neq("id", excludeId);
  const { data, error } = await query
    .order("received_at", { ascending: false })
    .limit(limit);
  assertQueryOk("customer repairs", error);
  return data ?? [];
}

export type CustomerRepairRow = Awaited<
  ReturnType<typeof listCustomerRepairs>
>[number];
