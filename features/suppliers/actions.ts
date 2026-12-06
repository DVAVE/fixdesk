"use server";

import { refresh } from "next/cache";

import { quoteSchema, supplierProfileSchema } from "@/features/parts/schemas";
import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getSupplierContext,
  NOT_A_SUPPLIER_MESSAGE,
} from "@/lib/auth/supplier";
import { moneyForDatabase } from "@/lib/money";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/fields";

/**
 * Supplier-portal actions. The database functions derive the supplier from
 * the signed-in user and check that the request was sent to it, so a
 * supplier cannot quote on (or even detect) requests it did not receive.
 */

const notSupplier = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_SUPPLIER_MESSAGE,
});

/** Saves the profile and parts categories in one transaction. */
export async function updateSupplierProfile(
  input: unknown,
): Promise<ActionResult> {
  const context = await getSupplierContext();
  if (!context) return notSupplier();

  const parsed = supplierProfileSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_supplier_profile", {
    p_name: values.name,
    p_phone: values.phone,
    p_city: values.city,
    p_address: values.address,
    p_email: values.email,
    p_contact_person: values.contactPerson,
    p_delivers_nationwide: values.deliversNationwide,
    p_category_ids: values.categoryIds,
  });

  if (error) {
    console.error("Update supplier profile failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}

/** Submits a new quotation or revises the supplier's existing one. */
export async function submitSupplierQuote(
  input: unknown,
): Promise<ActionResult<{ revision: number }>> {
  const context = await getSupplierContext();
  if (!context) return notSupplier();

  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("submit_supplier_quote", {
      p_parts_request_id: values.partsRequestId,
      p_unit_price: moneyForDatabase(values.unitPrice),
      p_currency: values.currency,
      p_quantity: values.quantity,
      p_part_condition: values.partCondition,
      p_available_in_days: values.availableInDays,
      p_warranty_days: values.warrantyDays,
      p_notes: values.notes,
    })
    .single();

  if (error) {
    console.error("Submit quotation failed:", error.code, error.message);
    if (
      error.message === "REQUEST_NOT_OPEN" ||
      error.message === "QUOTE_CLOSED"
    )
      refresh();
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: { revision: data.quote_revision } };
}

export async function withdrawSupplierQuote(
  quoteId: string,
): Promise<ActionResult> {
  const context = await getSupplierContext();
  if (!context) return notSupplier();

  const id = uuidSchema.safeParse(quoteId);
  if (!id.success) return { ok: false, message: "Quotation not found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_supplier_quote", {
    p_supplier_quote_id: id.data,
  });

  if (error) {
    console.error("Withdraw quotation failed:", error.code, error.message);
    refresh();
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}
