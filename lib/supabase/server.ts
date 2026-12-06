import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabasePublicEnv } from "@/lib/env";
import { type Database } from "@/types/database";

/**
 * Supabase client for Server Components, Server Functions and Route Handlers.
 *
 * Reads the user's session from request cookies (official @supabase/ssr
 * pattern). Queries run as the signed-in user, so Row Level Security applies.
 * Create a new client per request; never share one between requests.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabasePublicEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies; Next.js throws if they try.
          // Safe to ignore because proxy.ts refreshes the session on every
          // request before Server Components run. Server Functions and Route
          // Handlers can set cookies normally and do not reach this branch.
        }
      },
    },
  });
}
