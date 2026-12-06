/**
 * Small fixed-window rate limiter kept in memory.
 *
 * Best effort only: each server instance (and each serverless instance on
 * Vercel) keeps its own counts, and they reset on restart. It stops a single
 * client from hammering the public tracking page through one instance. The
 * tracking tokens themselves are 256-bit random values, so guessing one is
 * not feasible regardless; platform-level limits (Vercel firewall / WAF)
 * are planned for deployment (Phase 7).
 */

type Window = { count: number; resetAt: number };

export type RateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
}: {
  limit: number;
  windowMs: number;
  /** Memory bound: expired entries are pruned, then the oldest dropped. */
  maxKeys?: number;
}) {
  const windows = new Map<string, Window>();

  function prune(now: number) {
    for (const [key, window] of windows) {
      if (window.resetAt <= now) windows.delete(key);
    }
    // Still full: drop the oldest entries (Map keeps insertion order).
    for (const key of windows.keys()) {
      if (windows.size < maxKeys) break;
      windows.delete(key);
    }
  }

  return function check(key: string, now = Date.now()): RateLimitResult {
    let window = windows.get(key);
    if (!window || window.resetAt <= now) {
      if (!window && windows.size >= maxKeys) prune(now);
      window = { count: 0, resetAt: now + windowMs };
      windows.delete(key);
      windows.set(key, window);
    }
    window.count += 1;
    if (window.count > limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((window.resetAt - now) / 1000),
        ),
      };
    }
    return { allowed: true, remaining: limit - window.count };
  };
}

/**
 * Client IP for rate limiting. On Vercel and most proxies the first
 * x-forwarded-for entry is the client. Falls back to a shared key, which
 * only makes the limit stricter.
 */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
