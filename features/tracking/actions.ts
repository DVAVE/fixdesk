"use server";

import { refresh } from "next/cache";

import { type ActionResult } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { getSiteUrl } from "@/lib/site-url";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

const notBusiness = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_BUSINESS_MESSAGE,
});

const notFound = (): ActionResult<never> => ({
  ok: false,
  message: databaseErrorMessage({ code: "P0001", message: "NOT_FOUND" }),
});

/**
 * Creates a tracking link for a repair, replacing any active one. The full
 * URL is returned once: only a hash of the token is stored, so it cannot be
 * shown again later.
 */
export async function createTrackingLink(
  repairJobId: string,
): Promise<ActionResult<{ url: string; expiresAt: string }>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(repairJobId);
  if (!id.success) return notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_tracking_link", { p_repair_job_id: id.data })
    .single();

  if (error) {
    console.error("Creating tracking link failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return {
    ok: true,
    data: {
      url: `${getSiteUrl()}/track/${data.tracking_token}`,
      expiresAt: data.link_expires_at,
    },
  };
}

/** Turns a tracking link off. The customer then sees "link turned off". */
export async function revokeTrackingLink(
  trackingLinkId: string,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(trackingLinkId);
  if (!id.success) return notFound();

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_tracking_link", {
    p_tracking_link_id: id.data,
  });

  if (error) {
    console.error("Revoking tracking link failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}
