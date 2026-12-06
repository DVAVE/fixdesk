import { type RepairStatus } from "@/features/repairs/status";

/**
 * Wording for the customer tracking page. Customers see plain language,
 * not the shop's internal workflow names.
 */

/** Tokens are 32 random bytes as unpadded base64url: 43 characters. */
export const TRACKING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isTrackingToken(value: string): boolean {
  return TRACKING_TOKEN_PATTERN.test(value);
}

/** Links stay usable for 14 days after a repair is collected or cancelled. */
export const TRACKING_DAYS_AFTER_CLOSE = 14;
const DAY_MS = 86_400_000;

/**
 * Whether a new tracking link can be created: always for open repairs,
 * and up to 14 days after closing (the database enforces the same rule).
 */
export function trackingLinkAllowed(
  closedAt: string | null,
  now: number = Date.now(),
): boolean {
  if (closedAt === null) return true;
  return (
    new Date(closedAt).getTime() + TRACKING_DAYS_AFTER_CLOSE * DAY_MS > now
  );
}

export const CUSTOMER_STATUS_LABELS: Record<RepairStatus, string> = {
  received: "Received",
  diagnosing: "Being checked",
  awaiting_approval: "Waiting for your approval",
  awaiting_parts: "Waiting for parts",
  in_repair: "Being repaired",
  ready_for_collection: "Ready for collection",
  collected: "Collected",
  cancelled: "Cancelled",
};

export const CUSTOMER_STATUS_DESCRIPTIONS: Record<RepairStatus, string> = {
  received:
    "We have received your device. It is in the queue to be checked by a technician.",
  diagnosing: "A technician is checking your device to find the problem.",
  awaiting_approval:
    "We have checked your device and need your go-ahead before repairing it. Please contact us to approve the price.",
  awaiting_parts:
    "We are waiting for a replacement part. We will continue the repair as soon as it arrives.",
  in_repair: "Your device is being repaired.",
  ready_for_collection:
    "Your device is ready. Please collect it and bring this page or your repair reference.",
  collected: "You have collected your device. Thank you for choosing us.",
  cancelled:
    "This repair was cancelled. Please contact us if you have any questions.",
};

/** The simplified progress shown to customers. */
export const PROGRESS_STEPS = [
  "Received",
  "Checked",
  "Repaired",
  "Ready",
  "Collected",
] as const;

/**
 * Index of the current step in PROGRESS_STEPS, or null for cancelled
 * repairs (which have no progress to show).
 */
export function progressStep(status: RepairStatus): number | null {
  switch (status) {
    case "received":
      return 0;
    case "diagnosing":
    case "awaiting_approval":
      return 1;
    case "awaiting_parts":
    case "in_repair":
      return 2;
    case "ready_for_collection":
      return 3;
    case "collected":
      return 4;
    case "cancelled":
      return null;
  }
}

/**
 * wa.me link that opens WhatsApp with a prepared message. Numbers are
 * stored in E.164 ("+263771234567"); wa.me wants the digits only.
 */
export function whatsAppUrl(phoneE164: string | null, message: string): string {
  const digits = phoneE164?.replace(/\D/g, "") ?? "";
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}

/** Message the shop sends with a new tracking link. */
export function trackingShareMessage({
  customerName,
  businessName,
  reference,
  url,
}: {
  customerName: string;
  businessName: string;
  reference: string;
  url: string;
}): string {
  const firstName = customerName.trim().split(/\s+/)[0] ?? "";
  return (
    `Hello${firstName ? ` ${firstName}` : ""}, this is ${businessName}. ` +
    `You can follow your repair ${reference} here: ${url} ` +
    "Please keep this link private."
  );
}
