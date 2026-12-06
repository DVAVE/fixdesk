import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { safeRedirectPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES: readonly EmailOtpType[] = [
  "signup",
  "email",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
];

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return (
    value !== null && (EMAIL_OTP_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Landing route for links in Supabase auth emails.
 *
 * Supports both link styles:
 *  - ?token_hash=...&type=email  (recommended email template; works even if
 *    the link is opened on a different device or browser)
 *  - ?code=...                   (Supabase default template, PKCE; only works
 *    in the same browser that signed up)
 *
 * On success the user is signed in and sent to ?next= (validated against
 * open redirects). On failure they go to /login with a generic error.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeRedirectPath(searchParams.get("next"), "/onboarding");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");

  const supabase = await createClient();
  let failed = true;

  if (tokenHash && isEmailOtpType(type)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (error) console.error("Email link verification failed:", error.code);
    failed = Boolean(error);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) console.error("Auth code exchange failed:", error.code);
    failed = Boolean(error);
  }

  const destination = failed ? "/login?error=confirmation_failed" : next;
  return NextResponse.redirect(new URL(destination, request.nextUrl.origin));
}
