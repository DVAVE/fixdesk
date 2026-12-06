import { createBrowserClient } from "@supabase/ssr";

import { getSupabasePublicEnv } from "@/lib/env";
import { type Database } from "@/types/database";

/**
 * Supabase client for Client Components (runs in the browser).
 *
 * Uses only the publishable key; every query is subject to Row Level Security
 * for the signed-in user. Do not use this for privileged operations.
 * Prefer Server Components / Server Functions for data access.
 */
export function createClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
