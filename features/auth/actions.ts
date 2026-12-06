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

  const { fullName, email, password } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=/onboarding`,
    },
  });

  if (error) {
    return { ok: false, message: authErrorMessage(error) };
  }

  // If email confirmation is disabled in Supabase, a session is returned
  // immediately and the user can go straight to onboarding.
  if (data.session) redirect("/onboarding");

  return { ok: true, data: { email } };
}

export async function signIn(input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const { email, password, next } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { ok: false, message: authErrorMessage(error) };
  }

  // redirect() throws, so it must stay outside any try/catch.
  redirect(safeRedirectPath(next));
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
