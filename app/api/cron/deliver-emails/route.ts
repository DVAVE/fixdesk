import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { deliverQueuedEmails } from "@/lib/email/deliver";

/**
 * Retries queued customer emails that were not sent straight after the
 * status change (Resend down, rate limit, app restarted...).
 *
 * Protected by CRON_SECRET: callers must send "Authorization: Bearer
 * <CRON_SECRET>" (Vercel Cron does this automatically when CRON_SECRET is
 * set). Without CRON_SECRET configured the endpoint is disabled.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isAuthorised(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }

  const summary = await deliverQueuedEmails({ limit: 25 });
  return NextResponse.json(summary, {
    headers: { "Cache-Control": "no-store" },
  });
}

function isAuthorised(header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}
