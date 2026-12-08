import { deviceDisplayName } from "@/features/devices/constants";
import { type RepairStatus } from "@/features/repairs/status";
import {
  CUSTOMER_STATUS_DESCRIPTIONS,
  CUSTOMER_STATUS_LABELS,
} from "@/features/tracking/constants";
import { formatPhone } from "@/lib/format";

/**
 * The "your repair moved to a new stage" email. Customer-safe content only:
 * shop name and phone, reference, device and the customer-facing status.
 * Every dynamic value is HTML-escaped.
 */

export type StatusEmailInput = {
  recipientName: string;
  businessName: string;
  businessPhone: string;
  reference: string;
  deviceBrand: string;
  deviceModel: string;
  status: RepairStatus;
  /** Absolute URL of the repair in My repairs. */
  repairUrl: string;
  /** Absolute URL where email updates can be turned off. */
  settingsUrl: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]!);
}

/** First word of a name, for the greeting. */
function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "there";
}

export function renderStatusEmail(input: StatusEmailInput): RenderedEmail {
  const label = CUSTOMER_STATUS_LABELS[input.status];
  const description = CUSTOMER_STATUS_DESCRIPTIONS[input.status];
  const device = deviceDisplayName({
    brand: input.deviceBrand,
    model: input.deviceModel,
  });
  const phone = formatPhone(input.businessPhone);
  const greeting = `Hi ${firstName(input.recipientName)},`;
  const intro = `${input.businessName} has updated your repair ${input.reference} (${device}).`;

  // Subject lines are plain text; strip line breaks to prevent header abuse.
  const subject = `Repair ${input.reference}: ${label}`.replace(
    /[\r\n]+/g,
    " ",
  );

  const text = [
    greeting,
    "",
    intro,
    "",
    `Status: ${label}`,
    description,
    "",
    `View your repair: ${input.repairUrl}`,
    "",
    `Questions? Contact ${input.businessName} on ${phone}.`,
    "",
    "—",
    "You receive this email because you follow this repair in your FixDesk customer account.",
    `Turn off email updates: ${input.settingsUrl}`,
  ].join("\n");

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fa;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
        <tr><td style="padding:24px;">
          <p style="margin:0 0 4px;font-size:13px;color:#6b7280;">${e(input.businessName)}</p>
          <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;">Repair ${e(input.reference)}: ${e(label)}</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">${e(greeting)}</p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">${e(intro)}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;border-radius:8px;margin:0 0 20px;">
            <tr><td style="padding:14px 16px;">
              <p style="margin:0 0 4px;font-size:13px;color:#6b7280;">Current status</p>
              <p style="margin:0 0 6px;font-size:17px;font-weight:bold;">${e(label)}</p>
              <p style="margin:0;font-size:14px;line-height:1.5;">${e(description)}</p>
            </td></tr>
          </table>
          <p style="margin:0 0 20px;">
            <a href="${e(input.repairUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:8px;">View your repair</a>
          </p>
          <p style="margin:0;font-size:14px;line-height:1.5;color:#374151;">Questions? Contact ${e(input.businessName)} on <a href="tel:${e(input.businessPhone)}" style="color:#2563eb;">${e(phone)}</a>.</p>
        </td></tr>
      </table>
      <p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#6b7280;">
        You receive this email because you follow this repair in your FixDesk customer account.
        <a href="${e(input.settingsUrl)}" style="color:#6b7280;">Turn off email updates</a>.
      </p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
