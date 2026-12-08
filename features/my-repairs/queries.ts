import "server-only";

import {
  type CustomerRepairView,
  signCustomerPhotos,
} from "@/features/tracking/queries";
import { assertQueryOk } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

import { type LinkedVia, myRepairResponseSchema } from "./schemas";

/**
 * Reads for customer accounts ("My repairs") and for the shop's view of who
 * follows a repair. Customers have no table access to repair data: every
 * read goes through a security-definer database function that returns
 * customer-safe fields only.
 */

/** Repairs the signed-in customer account can see, open ones first. */
export async function listMyRepairs() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_repairs");
  assertQueryOk("your repairs", error);
  return (data ?? []).map((row) => ({
    ...row,
    linked_via: row.linked_via as LinkedVia,
  }));
}

export type MyRepairRow = Awaited<ReturnType<typeof listMyRepairs>>[number];

export type MyRepairView = CustomerRepairView & { linked_via: LinkedVia };

/**
 * One of the customer's repairs, or null when it does not exist or this
 * account cannot see it (the two are indistinguishable on purpose).
 */
export async function getMyRepair(
  repairJobId: string,
): Promise<MyRepairView | null> {
  const id = uuidSchema.safeParse(repairJobId);
  if (!id.success) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_repair", {
    p_repair_job_id: id.data,
  });
  if (error) {
    if (error.code === "P0001" && error.message === "NOT_FOUND") return null;
    assertQueryOk("repair", error);
  }
  const parsed = myRepairResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("Repair details returned an unexpected response.");
  }
  return {
    ...parsed.data,
    photos: await signCustomerPhotos(parsed.data.photos),
  };
}

/** Customer accounts following a repair (shop side; names only). */
export async function listRepairFollowers(repairJobId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_repair_followers", {
    p_repair_job_id: repairJobId,
  });
  // Unknown repair: the page shows its own "not found".
  if (error?.code === "P0001" && error.message === "NOT_FOUND") return [];
  assertQueryOk("customer accounts", error);
  return (data ?? []).map((row) => ({
    ...row,
    linked_via: row.linked_via as LinkedVia,
  }));
}

export type RepairFollower = Awaited<
  ReturnType<typeof listRepairFollowers>
>[number];

/** Whether the signed-in customer gets an email when a repair changes stage. */
export async function getEmailUpdatesSetting(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_accounts")
    .select("email_updates")
    .eq("user_id", userId)
    .maybeSingle();
  assertQueryOk("email settings", error);
  return data?.email_updates ?? false;
}

export type FollowerEmailStatus = {
  status: "pending" | "sending" | "sent" | "failed" | "skipped";
  at: string;
  error: string | null;
  /** A failed email that will be tried again (fewer than 5 attempts). */
  willRetry: boolean;
};

/** Matches the database's limit in claim_email_notifications(). */
const MAX_EMAIL_ATTEMPTS = 5;

/**
 * Shop side: the latest stage-change email per follower of a repair
 * (RLS: the shop's own repairs only).
 */
export async function listFollowerEmailStatus(
  businessId: string,
  repairJobId: string,
): Promise<Map<string, FollowerEmailStatus>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("email_notifications")
    .select("user_id, status, attempts, sent_at, created_at, last_error")
    .eq("business_id", businessId)
    .eq("repair_job_id", repairJobId)
    .neq("status", "skipped")
    .order("created_at", { ascending: false })
    .limit(100);
  assertQueryOk("email status", error);

  const latest = new Map<string, FollowerEmailStatus>();
  for (const row of data ?? []) {
    if (latest.has(row.user_id)) continue;
    latest.set(row.user_id, {
      status: row.status,
      at: row.sent_at ?? row.created_at,
      error: row.last_error,
      willRetry: row.status === "failed" && row.attempts < MAX_EMAIL_ATTEMPTS,
    });
  }
  return latest;
}
