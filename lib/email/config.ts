import "server-only";

/**
 * Email delivery settings (server-only).
 *
 *  RESEND_API_KEY   Resend API key ("Sending access"). Without it, emails stay
 *                   queued and nothing is sent.
 *  EMAIL_FROM       Sender. Defaults to Resend's test sender, which can only
 *                   deliver to the Resend account owner's own address. Set it
 *                   to e.g. "FixDesk <updates@your-domain>" once a domain is
 *                   verified in Resend.
 *  EMAIL_DELIVERY   "off" disables sending (used by automated tests).
 */

export const DEFAULT_EMAIL_FROM = "FixDesk <onboarding@resend.dev>";

export type EmailConfig = { apiKey: string; from: string };

export function getEmailConfig(): EmailConfig | null {
  if (process.env.EMAIL_DELIVERY === "off") return null;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return { apiKey, from: process.env.EMAIL_FROM || DEFAULT_EMAIL_FROM };
}
