import { Constants, type Enums } from "@/types/database";

/** Parts-sourcing labels and limits shared by the business and supplier UIs. */

export type PartCondition = Enums<"part_condition">;
export type PartsRequestStatus = Enums<"parts_request_status">;
export type SupplierQuoteStatus = Enums<"supplier_quote_status">;

export const PART_CONDITIONS = Constants.public.Enums.part_condition;
export const PARTS_REQUEST_STATUSES =
  Constants.public.Enums.parts_request_status;
export const SUPPLIER_QUOTE_STATUSES =
  Constants.public.Enums.supplier_quote_status;

export const PART_CONDITION_LABELS: Record<PartCondition, string> = {
  new_original: "New – original",
  new_compatible: "New – compatible",
  refurbished: "Refurbished",
  used: "Used",
};

export const PARTS_REQUEST_STATUS_LABELS: Record<PartsRequestStatus, string> = {
  open: "Open",
  accepted: "Quote accepted",
  cancelled: "Cancelled",
};

export const SUPPLIER_QUOTE_STATUS_LABELS: Record<SupplierQuoteStatus, string> =
  {
    submitted: "Submitted",
    withdrawn: "Withdrawn",
    accepted: "Accepted",
    not_selected: "Not selected",
  };

/** Mirrors the limits in the database functions. */
export const MAX_RECIPIENTS = 50;
export const MAX_SUPPLIER_CATEGORIES = 30;
export const MAX_QUANTITY = 100;
export const MAX_AVAILABLE_IN_DAYS = 90;
export const MAX_WARRANTY_DAYS = 730;

export function isPartsRequestStatus(
  value: string | undefined,
): value is PartsRequestStatus {
  return (PARTS_REQUEST_STATUSES as readonly string[]).includes(value ?? "");
}

export function isSupplierQuoteStatus(
  value: string | undefined,
): value is SupplierQuoteStatus {
  return (SUPPLIER_QUOTE_STATUSES as readonly string[]).includes(value ?? "");
}

/** "In stock", "1 day", "5 days". */
export function formatAvailability(days: number): string {
  if (days === 0) return "In stock";
  return days === 1 ? "1 day" : `${days} days`;
}

/** "No warranty", "30 days", "1 year". */
export function formatWarranty(days: number | null): string {
  if (days === null || days === 0) return "No warranty";
  if (days % 365 === 0) {
    const years = days / 365;
    return years === 1 ? "1 year" : `${years} years`;
  }
  return days === 1 ? "1 day" : `${days} days`;
}

/** "Samsung Galaxy A54", or null when neither is known. */
export function partsDeviceName(device: {
  device_make: string | null;
  device_model: string | null;
}): string | null {
  const name = [device.device_make, device.device_model]
    .filter(Boolean)
    .join(" ");
  return name || null;
}
