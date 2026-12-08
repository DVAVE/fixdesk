"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionResult } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { requireOrganisation, requireUser } from "@/lib/auth/session";
import { HOME_PATHS } from "@/lib/auth/types";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";
import { isTrackingToken } from "@/features/tracking/constants";

const failure = (code: string): ActionResult<never> => ({
  ok: false,
  message: databaseErrorMessage({ code: "P0001", message: code }),
});

/**
 * Turns the signed-in user into a customer account, then continues to
 * `next` (e.g. "Save to my account" for the tracking link they came from).
 * The database refuses if the user already owns or works for a business or
 * supplier; registering twice as a customer does nothing.
 */
export async function registerCustomerAccount(
  next?: string,
): Promise<ActionResult> {
  await requireUser();

  const supabase = await createClient();
  const { error } = await supabase.rpc("register_customer_account");
  if (error) {
    console.error("Customer registration failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  redirect(safeRedirectPath(next, HOME_PATHS.customer));
}

/**
 * Saves the repair behind an active tracking link to the signed-in customer
 * account. Holding the link is the proof that the repair is theirs, exactly
 * as for the public tracking page.
 */
export async function saveRepairFromLink(token: string): Promise<ActionResult> {
  const { organisation } = await requireOrganisation();
  if (organisation.kind !== "customer") return failure("NO_CUSTOMER_ACCOUNT");
  if (typeof token !== "string" || !isTrackingToken(token)) {
    return failure("NOT_FOUND");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_repair_from_link", {
    p_token: token,
  });
  if (error) {
    console.error("Saving repair failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  redirect(`/my-repairs/${data}`);
}

/** Turns stage-change emails on or off for the signed-in customer. */
export async function setEmailUpdates(enabled: boolean): Promise<ActionResult> {
  const user = await requireUser();
  if (typeof enabled !== "boolean") return failure("INVALID_INPUT");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_accounts")
    .update({ email_updates: enabled })
    .eq("user_id", user.id)
    .select("user_id");
  if (error) {
    console.error("Updating email setting failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  if (!data || data.length === 0) return failure("NO_CUSTOMER_ACCOUNT");

  refresh();
  return { ok: true, data: undefined };
}

/** Removes a repair the customer saved from a link from their account. */
export async function removeMyRepair(
  repairJobId: string,
): Promise<ActionResult> {
  await requireUser();
  const id = uuidSchema.safeParse(repairJobId);
  if (!id.success) return failure("NOT_FOUND");

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_my_repair", {
    p_repair_job_id: id.data,
  });
  if (error) {
    console.error("Removing repair failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  return { ok: true, data: undefined };
}

/**
 * Shop side: stops a customer account from following a repair it saved
 * from a tracking link (for example, a link sent to the wrong person).
 */
export async function removeRepairFollower(
  repairJobId: string,
  userId: string,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return { ok: false, message: NOT_A_BUSINESS_MESSAGE };

  const repairId = uuidSchema.safeParse(repairJobId);
  const followerId = uuidSchema.safeParse(userId);
  if (!repairId.success || !followerId.success) return failure("NOT_FOUND");

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_repair_follower", {
    p_repair_job_id: repairId.data,
    p_user_id: followerId.data,
  });
  if (error) {
    console.error("Removing follower failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}
