import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabasePublicEnv } from "@/lib/env";
import { type Database } from "@/types/database";

/**
 * Privileged Supabase client (secret key). It BYPASSES Row Level Security.
 *
 * Its only use is signing short-lived URLs for customer-visible repair
 * photos on the public tracking page. The photo paths it signs come from
 * public.get_repair_tracking(), which has already validated the tracking
 * token and returned only photos marked "customer can see". Never use it to
 * read or write data on behalf of a user.
 *
 * Returns null when SUPABASE_SECRET_KEY is not configured; the tracking page
 * then simply shows no photos. The key must never be given a NEXT_PUBLIC_
 * prefix or reach the browser ("server-only" enforces the latter).
 */
export function createPhotoSigningClient() {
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
