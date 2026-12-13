import { NextResponse, type NextRequest } from "next/server";

import { safeRedirectPath } from "@/lib/auth/redirect";
import { clientKey, createRateLimiter } from "@/lib/rate-limit";
import { updateSession } from "@/lib/supabase/proxy";

/** Paths reachable without signing in. Everything else requires a session. */
const PUBLIC_PATH_PREFIXES = [
  "/login",
  "/signup",
  "/auth/",
  // Team invite links: visitors see who invited them before signing up.
  "/join/",
  // Machine endpoints with their own secret check (no user session).
  "/api/cron/",
];

/** Invite links are public and guessable only by brute force: rate limit. */
const JOIN_PATH_PREFIX = "/join/";
const joinLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

/**
 * Public customer and Pesepay routes: no session handling at all (no cookies
 * are read or set), rate limited per client IP. See lib/rate-limit.ts for
 * the limits of in-memory rate limiting.
 */
const trackingLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });
/** Pesepay's own servers call this; one IP serves every shop. */
const pesepayCallbackLimiter = createRateLimiter({
  limit: 120,
  windowMs: 60_000,
});
const SESSIONLESS_ROUTES = [
  // Customer tracking pages (the token in the URL is the credential).
  { prefix: "/track/", limiter: trackingLimiter },
  // Where Pesepay sends the customer back after paying.
  { prefix: "/pay/", limiter: trackingLimiter },
  // Pesepay's result notification (the server re-checks with Pesepay).
  { prefix: "/api/pesepay/", limiter: pesepayCallbackLimiter },
];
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
  const { pathname, search } = request.nextUrl;

  const sessionless = SESSIONLESS_ROUTES.find((route) =>
    pathname.startsWith(route.prefix),
  );
  if (sessionless) {
    const limit = sessionless.limiter(clientKey(request.headers));
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds);
    return NextResponse.next();
  }

  if (pathname.startsWith(JOIN_PATH_PREFIX)) {
    const limit = joinLimiter(clientKey(request.headers));
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds);
  }

  const { response, isSignedIn } = await updateSession(request);

  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectPreservingCookies(loginUrl, response);
  }

  if (isSignedIn && SIGNED_OUT_ONLY_PATHS.includes(pathname)) {
    const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
    return redirectPreservingCookies(new URL(next, request.url), response);
  }

  return response;
}

function tooManyRequests(retryAfterSeconds: number) {
  return new NextResponse(
    "Too many requests. Please wait a minute and try again.",
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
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
