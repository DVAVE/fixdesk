import "server-only";

import { getSiteUrl } from "@/lib/site-url";
import { createEmailDeliveryClient } from "@/lib/supabase/admin";

import { getEmailConfig } from "./config";
import { sendWithResend } from "./resend";
import { renderStatusEmail } from "./templates";

/**
 * Sends queued "repair stage changed" emails (see the email_notifications
 * migration for the outbox design).
 *
 * Called right after a status change (via after(), for that repair) and by
 * the protected retry endpoint (app/api/cron/deliver-emails). Safe to run
 * concurrently: rows are claimed with FOR UPDATE SKIP LOCKED, and Resend's
 * idempotency key (the notification id) prevents double sends on retry.
 */

export type DeliverySummary = {
  claimed: number;
  sent: number;
  failed: number;
  /** Why nothing was attempted, if so. */
  skippedReason?: "not_configured" | "no_secret_key";
};

/** Resend's default limit is 2 requests per second. */
const SEND_INTERVAL_MS = 600;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function deliverQueuedEmails({
  repairJobId,
  limit = 10,
}: {
  repairJobId?: string;
  limit?: number;
} = {}): Promise<DeliverySummary> {
  const config = getEmailConfig();
  if (!config) {
    return { claimed: 0, sent: 0, failed: 0, skippedReason: "not_configured" };
  }
  const supabase = createEmailDeliveryClient();
  if (!supabase) {
    return { claimed: 0, sent: 0, failed: 0, skippedReason: "no_secret_key" };
  }

  const { data: rows, error } = await supabase.rpc(
    "claim_email_notifications",
    { p_limit: limit, p_repair_job_id: repairJobId },
  );
  if (error) {
    console.error("Claiming queued emails failed:", error.code);
    return { claimed: 0, sent: 0, failed: 0 };
  }

  const siteUrl = getSiteUrl();
  const summary: DeliverySummary = {
    claimed: rows.length,
    sent: 0,
    failed: 0,
  };

  for (const [index, row] of rows.entries()) {
    if (index > 0) await sleep(SEND_INTERVAL_MS);

    const email = renderStatusEmail({
      recipientName: row.recipient_name,
      businessName: row.business_name,
      businessPhone: row.business_phone,
      reference: row.reference,
      deviceBrand: row.device_brand,
      deviceModel: row.device_model,
      status: row.to_status,
      repairUrl: `${siteUrl}/my-repairs/${row.repair_job_id}`,
      settingsUrl: `${siteUrl}/my-repairs#email-updates`,
    });

    const result = await sendWithResend(config.apiKey, {
      from: config.from,
      to: row.recipient_email,
      ...email,
      idempotencyKey: `fixdesk-status-${row.notification_id}`,
    });

    const { error: finishError } = await supabase.rpc(
      "finish_email_notification",
      result.ok
        ? {
            p_notification_id: row.notification_id,
            p_sent: true,
            p_provider_message_id: result.id ?? undefined,
          }
        : {
            p_notification_id: row.notification_id,
            p_sent: false,
            p_error: result.error,
            p_permanent: result.permanent,
          },
    );
    if (finishError) {
      console.error("Recording email outcome failed:", finishError.code);
    }

    if (result.ok) {
      summary.sent += 1;
    } else {
      summary.failed += 1;
      console.error("Status email not delivered:", result.error);
    }
  }

  return summary;
}
