import { z } from "zod";

/**
 * Public (browser-safe) environment variables.
 *
 * Only the Supabase project URL and the *publishable* key belong here. These
 * are designed to be exposed to browsers; data protection comes from Row Level
 * Security in PostgreSQL, not from hiding this key.
 *
 * Never add the Supabase secret / service-role key to this file or give it a
 * NEXT_PUBLIC_ prefix. Server-only secrets will live in a separate module that
 * imports "server-only" when they are first needed.
 */
const supabasePublicEnvSchema = z.object({
  url: z.url({
    protocol: /^https?$/,
    error: "NEXT_PUBLIC_SUPABASE_URL must be a valid http(s) URL.",
  }),
  publishableKey: z
    .string({ error: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required." })
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required."),
});

export type SupabasePublicEnv = z.infer<typeof supabasePublicEnvSchema>;

function parseSupabasePublicEnv() {
  // process.env.NEXT_PUBLIC_* must be referenced literally (not via a dynamic
  // key) so Next.js can inline the values into the browser bundle.
  return supabasePublicEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
    publishableKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  });
}

/**
 * Returns validated Supabase public settings, or throws an error explaining
 * exactly which variable is missing. Values themselves are never logged.
 */
export function getSupabasePublicEnv(): SupabasePublicEnv {
  const result = parseSupabasePublicEnv();
  if (!result.success) {
    const problems = result.error.issues.map((issue) => issue.message);
    throw new Error(
      `Supabase is not configured: ${problems.join(" ")} ` +
        "Copy .env.example to .env.local and fill in the values from your Supabase project (see README).",
    );
  }
  return result.data;
}
