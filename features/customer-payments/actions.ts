"use server";

import { refresh } from "next/cache";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import { requireUser } from "@/lib/auth/session";
import { moneyForDatabase } from "@/lib/money";
import { type StartedTransaction, startCheckout } from "@/lib/pesepay/service";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

import {
  type PaymentTarget,
  paymentNoticeSchema,
  paymentTargetSchema,
  startOnlinePaymentSchema,
} from "./schemas";

/**
 * Customer payment actions, callable from the public tracking page (by
 * anyone holding the link) and from My repairs (signed-in customers). The
 * database functions check the link or the account, the amount and the
 * repair's state; these actions only validate input and pick the client.
 */

/** Link visitors act as the anonymous role; customers with their session. */
async function clientFor(target: PaymentTarget) {
  if (target.via === "link") return createPublicClient();
  await requireUser();
  return createClient();
}

const PESEPAY_FALLBACK_MESSAGE =
  "Online payment is not working right now. You can still pay using one of the options below and then tell the shop.";

/**
 * Starts a Pesepay checkout and returns the page to send the customer to.
 * On any Pesepay problem the customer is offered the other ways to pay.
 */
export async function startOnlinePayment(
  input: unknown,
): Promise<ActionResult<{ redirectUrl: string }>> {
  const parsed = startOnlinePaymentSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { target, amount } = parsed.data;

  const supabase = await clientFor(target);
  const p_amount = moneyForDatabase(amount);
  const { data, error } =
    target.via === "link"
      ? await supabase
          .rpc("create_pesepay_transaction_by_token", {
            p_token: target.token,
            p_amount,
          })
          .single()
      : await supabase
          .rpc("create_my_pesepay_transaction", {
            p_repair_job_id: target.repairJobId,
            p_amount,
          })
          .single();

  if (error || !data) {
    console.error(
      "Starting online payment failed:",
      error?.code,
      error?.message,
    );
    return {
      ok: false,
      message: error ? databaseErrorMessage(error) : PESEPAY_FALLBACK_MESSAGE,
    };
  }

  const started = await startCheckout(data as StartedTransaction);
  if (!started.ok) {
    return { ok: false, message: PESEPAY_FALLBACK_MESSAGE };
  }
  return { ok: true, data: { redirectUrl: started.redirectUrl } };
}

/** "I've paid": tells the shop about a payment made outside FixDesk. */
export async function submitPaymentNotice(
  targetInput: unknown,
  input: unknown,
): Promise<ActionResult> {
  const target = paymentTargetSchema.safeParse(targetInput);
  if (!target.success) {
    return databaseErrorResult("NOT_FOUND");
  }
  const parsed = paymentNoticeSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { method, amount, reference, note } = parsed.data;

  const supabase = await clientFor(target.data);
  const common = {
    p_method: method,
    p_amount: moneyForDatabase(amount),
    p_reference: reference,
    p_note: note,
  };
  const { error } =
    target.data.via === "link"
      ? await supabase.rpc("submit_payment_notice_by_token", {
          p_token: target.data.token,
          ...common,
        })
      : await supabase.rpc("submit_my_payment_notice", {
          p_repair_job_id: target.data.repairJobId,
          ...common,
        });

  if (error) {
    console.error("Payment notice failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  refresh();
  return { ok: true, data: undefined };
}

/**
 * Marks the shop's updates as seen. Called by the page from a real browser
 * once it has been on screen for a moment (link previews never call it).
 */
export async function markUpdatesSeen(targetInput: unknown): Promise<void> {
  const target = paymentTargetSchema.safeParse(targetInput);
  if (!target.success) return;
  const supabase = await clientFor(target.data);
  const { error } =
    target.data.via === "link"
      ? await supabase.rpc("mark_updates_seen_by_token", {
          p_token: target.data.token,
        })
      : await supabase.rpc("mark_my_updates_seen", {
          p_repair_job_id: target.data.repairJobId,
        });
  if (error) console.error("Marking updates seen failed:", error.code);
}

function databaseErrorResult(code: string): ActionResult<never> {
  return {
    ok: false,
    message: databaseErrorMessage({ code: "P0001", message: code }),
  };
}
