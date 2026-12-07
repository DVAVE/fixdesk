"use server";

import { redirect } from "next/navigation";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getSiteUrl } from "@/lib/site-url";
import { authErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { loginSchema, signUpSchema } from "./schemas";

/**
 * Server Functions are public HTTP endpoints: every input is re-validated
 * here regardless of what the browser form already checked.
 */

export async function signUp(
  input: unknown,
): Promise<ActionResult<{ email: string }>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const { fullName, email, password, next } = parsed.data;
  const supabase = await createClient();
  const onboarding = onboardingPath(next);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=${encodeURIComponent(onboarding)}`,
    },
  });

  if (error) {
    return { ok: false, message: authErrorMessage(error) };
  }

  // If email confirmation is disabled in Supabase, a session is returned
  // immediately and the user can go straight to onboarding.
  if (data.session) redirect(onboarding);

  return { ok: true, data: { email } };
}

/** "/onboarding", carrying a safe ?next= to continue to after setup. */
function onboardingPath(next: string | undefined): string {
  const target = next ? safeRedirectPath(next, "") : "";
  return target
    ? `/onboarding?next=${encodeURIComponent(target)}`
    : "/onboarding";
}

export async function signIn(input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const { email, password, next } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { ok: false, message: authErrorMessage(error) };
  }

  // Accounts that have not chosen a role yet finish setup first, keeping
  // where they were going (e.g. "Save to my account" from a tracking link).
  // Without a `next`, the app's own redirects already lead to onboarding.
  if (next && !(await hasAccountRole(supabase, data.user.id))) {
    redirect(onboardingPath(next));
  }

  // redirect() throws, so it must stay outside any try/catch.
  redirect(safeRedirectPath(next));
}

/** Whether the user already set up a business, supplier or customer account. */
async function hasAccountRole(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<boolean> {
  const results = await Promise.all(
    (
      ["business_members", "supplier_members", "customer_accounts"] as const
    ).map((table) =>
      supabase
        .from(table)
        .select("user_id", { count: "exact", head: true })
        .eq("user_id", userId),
    ),
  );
  // On a lookup error, assume a role: the normal redirects still apply.
  return results.some((result) => result.error || (result.count ?? 0) > 0);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    // The local session cookie is cleared even if revoking the refresh token
    // on the server fails; log so the failure is not silent.
    console.error("Sign-out did not complete on the server:", error.code);
  }
  redirect("/login");
}
