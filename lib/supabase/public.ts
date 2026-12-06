import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabasePublicEnv } from "@/lib/env";
import { type Database } from "@/types/database";

/**
 * Supabase client for public pages (the customer tracking page).
 *
 * Uses the publishable key with no cookies and no session, so requests run
 * as the `anon` role even when the visitor happens to be signed in. The
 * database grants anon exactly one thing: public.get_repair_tracking().
 */
export function createPublicClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  return createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
