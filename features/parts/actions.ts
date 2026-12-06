"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

import {
  type EligibleSupplier,
  listEligibleSuppliersForBusiness,
} from "./queries";
import {
  acceptQuoteSchema,
  addRecipientsSchema,
  partsRequestSchema,
} from "./schemas";

/**
 * Parts-request actions for repair businesses. Every state change goes
 * through a database function that re-checks membership, eligibility and
 * the request's current state; these actions validate input and translate
 * errors into friendly messages.
 */

const notBusiness = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_BUSINESS_MESSAGE,
});

/** Errors that mean the page is out of date: show the latest state. */
const STALE_STATE_ERRORS = new Set([
  "REQUEST_NOT_OPEN",
  "QUOTE_CHANGED",
  "QUOTE_NOT_AVAILABLE",
  "SUPPLIER_NOT_ELIGIBLE",
]);

function failure(
  label: string,
  error: { code?: string; message?: string },
): ActionResult<never> {
  console.error(`${label} failed:`, error.code, error.message);
  if (error.message && STALE_STATE_ERRORS.has(error.message)) refresh();
  return { ok: false, message: databaseErrorMessage(error) };
}

/** Suppliers that stock a category, for the request form. */
export async function listEligibleSuppliers(
  categoryId: string,
): Promise<ActionResult<EligibleSupplier[]>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(categoryId);
  if (!id.success) return { ok: false, message: "Choose a parts category." };

  try {
    const suppliers = await listEligibleSuppliersForBusiness(
      context.business.id,
      id.data,
    );
    return { ok: true, data: suppliers };
  } catch {
    return { ok: false, message: "Could not load suppliers. Try again." };
  }
}

/**
 * Creates the request and sends it to the chosen suppliers in one database
 * transaction. Submitting the same form twice returns the first request.
 */
export async function createPartsRequest(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = partsRequestSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_parts_request", {
      p_request_key: values.requestKey,
      p_category_id: values.categoryId,
      p_part_name: values.partName,
      p_supplier_ids: values.supplierIds,
      p_repair_job_id: values.repairJobId,
      p_device_make: values.deviceMake,
      p_device_model: values.deviceModel,
      p_description: values.description,
      p_quantity: values.quantity,
      p_preferred_condition: values.preferredCondition,
      p_needed_by: values.neededBy,
    })
    .single();

  if (error) {
    console.error("Create parts request failed:", error.code, error.message);
    const message = databaseErrorMessage(error);
    const field =
      error.message === "REPAIR_NOT_FOUND" || error.message === "REPAIR_CLOSED"
        ? "repairJobId"
        : error.message === "SUPPLIER_NOT_ELIGIBLE" ||
            error.message === "NO_RECIPIENTS"
          ? "supplierIds"
          : error.message === "CATEGORY_NOT_FOUND"
            ? "categoryId"
            : null;
    return field
      ? { ok: false, message, fieldErrors: { [field]: [message] } }
      : { ok: false, message };
  }

  redirect(`/parts-requests/${data.parts_request_id}`);
}

/** Sends an open request to more suppliers. Returns how many were added. */
export async function addPartsRequestRecipients(
  input: unknown,
): Promise<ActionResult<number>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = addRecipientsSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_parts_request_recipients", {
    p_parts_request_id: parsed.data.partsRequestId,
    p_supplier_ids: parsed.data.supplierIds,
  });
  if (error) return failure("Add recipients", error);

  refresh();
  return { ok: true, data: data ?? 0 };
}

export async function cancelPartsRequest(
  partsRequestId: string,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const id = uuidSchema.safeParse(partsRequestId);
  if (!id.success) return { ok: false, message: "Request not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_parts_request", {
    p_parts_request_id: id.data,
  });
  if (error) return failure("Cancel parts request", error);

  refresh();
  return { ok: true, data: undefined };
}

/**
 * Accepts one quotation. The revision the user saw is sent along, so a
 * quotation revised or withdrawn in the meantime is not accepted.
 */
export async function acceptSupplierQuote(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = acceptQuoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Quotation not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_supplier_quote", {
    p_supplier_quote_id: parsed.data.quoteId,
    p_expected_revision: parsed.data.expectedRevision,
  });
  if (error) return failure("Accept quotation", error);

  refresh();
  return { ok: true, data: undefined };
}
