"use server";

import { refresh } from "next/cache";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { moneyForDatabase } from "@/lib/money";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { recordPaymentSchema, voidPaymentSchema } from "./schemas";

const notBusiness = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_BUSINESS_MESSAGE,
});

/** Errors that mean the page shows stale amounts: refresh it. */
const STALE_STATE_ERRORS = new Set([
  "PAYMENT_EXCEEDS_BALANCE",
  "REFUND_EXCEEDS_PAID",
  "REPAIR_CANCELLED",
  "PAYMENT_VOIDED",
  "VOID_BREAKS_BALANCE",
]);

/**
 * Records a deposit, payment or refund. The database checks the balance
 * with the repair locked, and the form's payment key makes a resubmitted
 * form record the payment only once.
 */
export async function recordPayment(
  input: unknown,
): Promise<ActionResult<{ alreadyRecorded: boolean }>> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("record_payment", {
      p_repair_job_id: values.repairJobId,
      p_payment_key: values.paymentKey,
      p_kind: values.kind,
      p_method: values.method,
      p_amount: moneyForDatabase(values.amount),
      p_reference: values.reference,
      p_notes: values.notes,
    })
    .single();

  if (error) {
    console.error("Recording payment failed:", error.code, error.message);
    if (STALE_STATE_ERRORS.has(error.message)) refresh();
    const message = databaseErrorMessage(error);
    if (
      error.message === "PAYMENT_EXCEEDS_BALANCE" ||
      error.message === "REFUND_EXCEEDS_PAID"
    ) {
      return { ok: false, message, fieldErrors: { amount: [message] } };
    }
    if (
      error.message === "DUPLICATE_PAYMENT_REFERENCE" ||
      error.code === "23505"
    ) {
      return { ok: false, message, fieldErrors: { reference: [message] } };
    }
    return { ok: false, message };
  }

  refresh();
  return { ok: true, data: { alreadyRecorded: data.already_existed } };
}

/** Voids a payment (owners only). The record stays, marked void. */
export async function voidPayment(input: unknown): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = voidPaymentSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_payment", {
    p_payment_id: parsed.data.paymentId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    console.error("Voiding payment failed:", error.code, error.message);
    if (STALE_STATE_ERRORS.has(error.message)) refresh();
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}
