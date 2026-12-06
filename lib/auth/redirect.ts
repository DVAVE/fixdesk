/**
 * Returns `candidate` only if it is a safe same-site path, otherwise
 * `fallback`. Prevents open redirects through ?next= parameters
 * (e.g. "//evil.example", "https://evil.example", "/\\evil.example").
 */
export function safeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!candidate) return fallback;
  if (!candidate.startsWith("/")) return fallback;
  if (candidate.startsWith("//") || candidate.startsWith("/\\"))
    return fallback;
  // Reject control characters, which some browsers strip before resolving.
  if (/[\u0000-\u001f\u007f]/.test(candidate)) return fallback;

  try {
    const base = "http://fixdesk.invalid";
    const url = new URL(candidate, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
