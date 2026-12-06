import "server-only";

import { z } from "zod";

/**
 * Public base URL of the app, used to build links in auth emails.
 *
 * Read from SITE_URL (server-only). Defaults to http://localhost:3000 in
 * development; required in production so email links never point at a
 * host taken from an untrusted request header.
 */
export function getSiteUrl(): string {
  const raw = process.env.SITE_URL;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SITE_URL must be set in production (see README).");
    }
    return "http://localhost:3000";
  }
  const parsed = z.url({ protocol: /^https?$/ }).safeParse(raw);
  if (!parsed.success) {
    throw new Error("SITE_URL must be a valid http(s) URL (see README).");
  }
  return parsed.data.replace(/\/+$/, "");
}
