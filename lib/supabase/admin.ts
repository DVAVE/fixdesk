import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabasePublicEnv } from "@/lib/env";
import { type Database } from "@/types/database";

/**
 * Privileged Supabase client (secret key). It BYPASSES Row Level Security.
 *
 * It has exactly three uses, each with its own constructor below: signing
 * short-lived URLs for customer-visible repair photos (the paths come from
 * database functions that already checked access and returned only photos
 * marked "customer can see"), delivering queued customer emails, and
 * processing Pesepay payments. Never use it to read or write data on behalf
 * of a user.
 *
 * Returns null when SUPABASE_SECRET_KEY is not configured; the tracking page
 * then simply shows no photos. The key must never be given a NEXT_PUBLIC_
 * prefix or reach the browser ("server-only" enforces the latter).
 */
export function createPhotoSigningClient() {
  return createSecretKeyClient();
}

/**
 * Privileged client for delivering queued customer emails (lib/email). Its
 * only use is calling claim_email_notifications() and
 * finish_email_notification(), which only service_role may execute; they
 * return the recipient address and customer-safe repair details. Returns
 * null without SUPABASE_SECRET_KEY (emails then stay queued).
 */
export function createEmailDeliveryClient() {
  return createSecretKeyClient();
}

/**
 * Privileged client for Pesepay (lib/pesepay/service.ts). Its only use is
 * the service-role-only functions get_pesepay_credentials(),
 * get_pesepay_transaction(), update_pesepay_transaction() and
 * complete_pesepay_payment(). A payment is only recorded after the server
 * itself has confirmed it with Pesepay. Returns null without
 * SUPABASE_SECRET_KEY (Pesepay is then unavailable).
 */
export function createPaymentServiceClient() {
  return createSecretKeyClient();
}

function createSecretKeyClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) return null;
  const { url } = getSupabasePublicEnv();
  return createClient<Database>(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
