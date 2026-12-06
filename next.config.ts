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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // "/" opens the dashboard; proxy.ts then sends signed-out visitors to
    // /login and the dashboard sends users without an organisation to
    // /onboarding. Temporary (307) so it can change later.
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};

export default nextConfig;
