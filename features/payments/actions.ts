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

import {
  confirmNoticeSchema,
  recordPaymentSchema,
  rejectNoticeSchema,
  setDepositSchema,
  voidPaymentSchema,
} from "./schemas";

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

/**
 * Sets the deposit the customer must pay before work starts. Any member can
 * set or raise it; lowering or waiving it (blank / 0) needs the owner.
 */
export async function setRepairDeposit(input: unknown): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = setDepositSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { repairJobId, amount } = parsed.data;
  const waive = !amount || !/[1-9]/.test(amount);

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_repair_deposit", {
    p_repair_job_id: repairJobId,
    // null waives the deposit (the generated type does not show nullability).
    p_amount: (waive ? null : moneyForDatabase(amount)) as number,
  });
  if (error) {
    console.error("Setting deposit failed:", error.code, error.message);
    const message = databaseErrorMessage(error);
    if (error.message === "DEPOSIT_LOCKED") refresh();
    if (
      error.message === "DEPOSIT_ABOVE_ESTIMATE" ||
      error.message === "DEPOSIT_NEEDS_ESTIMATE" ||
      error.message === "NOT_OWNER"
    ) {
      return { ok: false, message, fieldErrors: { amount: [message] } };
    }
    return { ok: false, message };
  }
  refresh();
  return { ok: true, data: undefined };
}

/**
 * Confirms a customer's "I've paid" notice: records the payment (same
 * checks as recording it by hand) and tells the customer it was received.
 */
export async function confirmPaymentNotice(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = confirmNoticeSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { noticeId, amount } = parsed.data;
  if (amount !== undefined && !/[1-9]/.test(amount)) {
    const message = "The amount must be above zero.";
    return { ok: false, message, fieldErrors: { amount: [message] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_payment_notice", {
    p_notice_id: noticeId,
    p_amount: amount === undefined ? undefined : moneyForDatabase(amount),
  });
  if (error) {
    console.error(
      "Confirming payment notice failed:",
      error.code,
      error.message,
    );
    if (
      STALE_STATE_ERRORS.has(error.message) ||
      error.message === "NOTICE_NOT_PENDING"
    ) {
      refresh();
    }
    const message = databaseErrorMessage(error);
    if (error.message === "PAYMENT_EXCEEDS_BALANCE") {
      return { ok: false, message, fieldErrors: { amount: [message] } };
    }
    return { ok: false, message };
  }
  refresh();
  return { ok: true, data: undefined };
}

/** Rejects a notice the shop could not match to a payment received. */
export async function rejectPaymentNotice(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = rejectNoticeSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_payment_notice", {
    p_notice_id: parsed.data.noticeId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    console.error(
      "Rejecting payment notice failed:",
      error.code,
      error.message,
    );
    if (error.message === "NOTICE_NOT_PENDING") refresh();
    return { ok: false, message: databaseErrorMessage(error) };
  }
  refresh();
  return { ok: true, data: undefined };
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
