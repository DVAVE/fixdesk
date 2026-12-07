import "server-only";

import { REPAIR_ATTACHMENTS_BUCKET } from "@/features/repairs/attachments";
import { createPhotoSigningClient } from "@/lib/supabase/admin";
import { assertQueryOk } from "@/lib/supabase/list-query";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

import { isTrackingToken } from "./constants";
import {
  type CustomerRepairViewData,
  type TrackingOk,
  trackingResponseSchema,
} from "./schemas";

/** Signed photo URLs on the public page are short-lived. */
const PUBLIC_PHOTO_URL_SECONDS = 10 * 60;

/** "<business_id>/<repair_job_id>/<attachment_id>.<ext>" */
const PHOTO_PATH_PATTERN =
  /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export type TrackingPhoto = {
  id: string;
  caption: string | null;
  at: string;
  url: string;
};

/** A customer-safe repair view with photos signed for display. */
export type CustomerRepairView = Omit<CustomerRepairViewData, "photos"> & {
  photos: TrackingPhoto[];
};

export type TrackingView =
  | { state: "not_found" }
  | { state: "revoked" | "expired"; business: TrackingOk["business"] }
  | (CustomerRepairView & { state: "ok"; expires_at: string });

/**
 * Data for the public tracking page. The token is checked by the database
 * function, which returns customer-safe fields only.
 */
export async function getTrackingView(token: string): Promise<TrackingView> {
  // Malformed tokens never reach the database.
  if (!isTrackingToken(token)) return { state: "not_found" };

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_repair_tracking", {
    p_token: token,
  });
  if (error) {
    throw new Error(`Loading repair tracking failed (${error.code}).`);
  }
  const parsed = trackingResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error("Repair tracking returned an unexpected response.");
  }
  if (parsed.data.state !== "ok") return parsed.data;

  return {
    ...parsed.data,
    photos: await signCustomerPhotos(parsed.data.photos),
  };
}

/**
 * Signs the customer-visible photos of a repair_customer_view() result
 * (customers have no Storage access of their own). Needs
 * SUPABASE_SECRET_KEY on the server (see lib/supabase/admin.ts); without
 * it, or if signing fails, no photos are shown.
 */
export async function signCustomerPhotos(
  photos: CustomerRepairViewData["photos"],
): Promise<TrackingPhoto[]> {
  const valid = photos.filter((photo) =>
    PHOTO_PATH_PATTERN.test(photo.storage_path),
  );
  if (valid.length === 0) return [];

  const signer = createPhotoSigningClient();
  if (!signer) return [];

  const { data, error } = await signer.storage
    .from(REPAIR_ATTACHMENTS_BUCKET)
    .createSignedUrls(
      valid.map((photo) => photo.storage_path),
      PUBLIC_PHOTO_URL_SECONDS,
    );
  if (error) {
    console.error("Signing tracking photo URLs failed:", error.name);
    return [];
  }
  const urls = new Map(
    data.flatMap((item) =>
      item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [],
    ),
  );
  return valid.flatMap((photo) => {
    const url = urls.get(photo.storage_path);
    return url
      ? [{ id: photo.id, caption: photo.caption, at: photo.at, url }]
      : [];
  });
}

export type TrackingLinkState = "active" | "expired" | "revoked";

/** The most recent tracking link of a repair, for the repair page. */
export async function getLatestTrackingLink(
  businessId: string,
  repairJobId: string,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tracking_links")
    .select(
      "id, created_at, expires_at, revoked_at, view_count, last_viewed_at",
    )
    .eq("business_id", businessId)
    .eq("repair_job_id", repairJobId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  assertQueryOk("tracking link", error);
  if (!data) return null;

  const state: TrackingLinkState = data.revoked_at
    ? "revoked"
    : new Date(data.expires_at).getTime() <= Date.now()
      ? "expired"
      : "active";
  return { ...data, state };
}

export type LatestTrackingLink = NonNullable<
  Awaited<ReturnType<typeof getLatestTrackingLink>>
>;
