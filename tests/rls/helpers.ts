import { randomBytes } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { type Database } from "@/types/database";

/**
 * Helpers for the RLS integration suite. These tests run against a REAL
 * Supabase project (no local Docker available), so:
 *  - every test user gets a unique, clearly-labelled example.com address;
 *  - everything created is deleted again in cleanup().
 *
 * The secret key is used ONLY here, to create/delete test users and clean
 * up. All assertions are made through normal user/anon clients so that RLS
 * is exactly what the application experiences.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. The RLS suite needs NEXT_PUBLIC_SUPABASE_URL, ` +
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local (see README).",
    );
  }
  return value;
}

const url = () => requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const publishableKey = () => requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

const clientOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

export type TypedClient = SupabaseClient<Database>;

export function createAdminClient(): TypedClient {
  return createClient<Database>(
    url(),
    requireEnv("SUPABASE_SECRET_KEY"),
    clientOptions,
  );
}

export function createAnonClient(): TypedClient {
  return createClient<Database>(url(), publishableKey(), clientOptions);
}

export type TestUser = {
  id: string;
  email: string;
  client: TypedClient;
};

const RUN_ID = randomBytes(4).toString("hex");

export async function createTestUser(
  admin: TypedClient,
  label: string,
): Promise<TestUser> {
  const email = `fixdesk-rls-test+${RUN_ID}-${label}@example.com`;
  const password = `T3st-${randomBytes(12).toString("hex")}`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `RLS Test ${label}` },
  });
  if (error || !data.user)
    throw new Error(`createUser failed: ${error?.message}`);

  const client = createAnonClient();
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw new Error(`signIn failed: ${signInError.message}`);

  return { id: data.user.id, email, client };
}

/** Deletes everything created by the given test users, then the users. */
export async function cleanup(
  admin: TypedClient,
  users: TestUser[],
): Promise<void> {
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;

  const problems: string[] = [];
  const check = (step: string, error: { message: string } | null) => {
    if (error) problems.push(`${step}: ${error.message}`);
  };

  check(
    "audit_logs",
    (await admin.from("audit_logs").delete().in("actor_id", ids)).error,
  );
  check(
    "businesses",
    (await admin.from("businesses").delete().in("created_by", ids)).error,
  );
  check(
    "suppliers",
    (await admin.from("suppliers").delete().in("created_by", ids)).error,
  );
  for (const id of ids) {
    check(`deleteUser ${id}`, (await admin.auth.admin.deleteUser(id)).error);
  }

  if (problems.length > 0) {
    throw new Error(`RLS test cleanup incomplete:\n${problems.join("\n")}`);
  }
}

export const VALID_ORG = {
  p_phone: "+263771234567",
  p_city: "Harare",
} as const;
