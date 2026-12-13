import type { NextConfig } from "next";

/**
 * Baseline security headers for every response. A Content-Security-Policy
 * will be added before the pilot release (Phase 7), once the full set of
 * required origins (Supabase, storage) is known and can be tested.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    agentFeedback: true,
    serverActions: {
      // Repair photos are resized in the browser and capped at 4 MB
      // (features/repairs/attachments.ts); allow a little form overhead.
      bodySizeLimit: "5mb",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Tracking links carry a secret token in the URL: never send it to
      // other sites (photo hosts, WhatsApp, phone links) as a referrer, and
      // keep the pages out of search engines and shared caches. Listed
      // after the global rule so these values win.
      {
        source: "/track/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      // Pesepay return page: private payment result, never cached.
      {
        source: "/pay/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      // Team invite links: the token in the URL lets someone join the team.
      {
        source: "/join/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      // "Save to my account" also receives the tracking token in its URL.
      {
        source: "/my-repairs/add",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
  async redirects() {
    // "/" opens the dashboard; proxy.ts then sends signed-out visitors to
    // /login and the dashboard sends users without an organisation to
    // /onboarding. Temporary (307) so it can change later.
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};

export default nextConfig;
