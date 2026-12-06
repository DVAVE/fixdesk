import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/** Paths reachable without signing in. Everything else requires a session. */
const PUBLIC_PATH_PREFIXES = ["/login", "/signup", "/auth/"];
/** Pages a signed-in user has no reason to see. */
const SIGNED_OUT_ONLY_PATHS = ["/login", "/signup"];

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    PUBLIC_PATH_PREFIXES.some(
      (prefix) =>
        pathname === prefix.replace(/\/$/, "") || pathname.startsWith(prefix),
    )
  );
}

/**
 * Runs before every matched request:
 *  1. Refreshes the Supabase session cookie.
 *  2. Optimistic redirects (signed-out → /login, signed-in → away from
 *     /login and /signup).
 *
 * This is NOT the security boundary. Pages re-check the session on the
 * server (lib/auth/session.ts) and PostgreSQL RLS enforces data access.
 */
export async function proxy(request: NextRequest) {
  const { response, isSignedIn } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectPreservingCookies(loginUrl, response);
  }

  if (isSignedIn && SIGNED_OUT_ONLY_PATHS.includes(pathname)) {
    return redirectPreservingCookies(
      new URL("/dashboard", request.url),
      response,
    );
  }

  return response;
}

/** Redirect while keeping any refreshed session cookies. */
function redirectPreservingCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}

export const config = {
  matcher: [
    // Everything except Next.js internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
