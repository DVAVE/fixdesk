import "server-only";

import { getSiteUrl } from "@/lib/site-url";
import { createPaymentServiceClient } from "@/lib/supabase/admin";

import {
  checkPayment,
  initiatePayment,
  type PesepayCredentials,
  sameAmount,
} from "./client";

/**
 * Pesepay payment flow (server side):
 *
 *  start    The customer's request creates a pesepay_transactions row through
 *           a database function that checks their access, the amount and
 *           that the shop has Pesepay on. The server then asks Pesepay for a
 *           checkout page and sends the customer there.
 *  confirm  When the customer comes back (/pay/<id>) or Pesepay calls the
 *           result URL, the server asks Pesepay for the status itself (never
 *           trusting what the browser or callback says), checks amount,
 *           currency and reference, then records the payment exactly once.
 */

export type StartedTransaction = {
  transaction_id: string;
  business_id: string;
  amount: string;
  currency: "USD" | "ZWG";
  repair_reference: string;
  business_name: string;
};

export type StartResult =
  | { ok: true; redirectUrl: string; transactionId: string }
  | { ok: false; error: string };

async function credentialsFor(
  businessId: string,
): Promise<PesepayCredentials | null> {
  const service = createPaymentServiceClient();
  if (!service) return null;
  const { data, error } = await service
    .rpc("get_pesepay_credentials", { p_business_id: businessId })
    .maybeSingle();
  if (error || !data) return null;
  return {
    integrationKey: data.integration_key,
    encryptionKey: data.encryption_key,
  };
}

/** Second half of "start": ask Pesepay for a checkout page. */
export async function startCheckout(
  transaction: StartedTransaction,
): Promise<StartResult> {
  const service = createPaymentServiceClient();
  const credentials = await credentialsFor(transaction.business_id);
  if (!service || !credentials) {
    if (service) {
      await service.rpc("update_pesepay_transaction", {
        p_transaction_id: transaction.transaction_id,
        p_status: "error",
        p_failure_reason: "not_configured",
      });
    }
    return { ok: false, error: "not_configured" };
  }

  const site = getSiteUrl();
  const result = await initiatePayment(credentials, {
    amount: transaction.amount,
    currency: transaction.currency,
    reason: `Repair ${transaction.repair_reference} at ${transaction.business_name}`,
    merchantReference: transaction.transaction_id,
    returnUrl: `${site}/pay/${transaction.transaction_id}`,
    resultUrl: `${site}/api/pesepay/result?transaction=${transaction.transaction_id}`,
  });

  if (!result.ok) {
    console.error("Pesepay checkout could not start:", result.error);
    await service.rpc("update_pesepay_transaction", {
      p_transaction_id: transaction.transaction_id,
      p_status: "error",
      p_failure_reason: result.error,
    });
    return { ok: false, error: result.error };
  }

  await service.rpc("update_pesepay_transaction", {
    p_transaction_id: transaction.transaction_id,
    p_status: "pending",
    p_reference_number: result.referenceNumber,
    p_poll_url: result.pollUrl ?? undefined,
  });
  return {
    ok: true,
    redirectUrl: result.redirectUrl,
    transactionId: transaction.transaction_id,
  };
}

export type TransactionState = {
  state: "success" | "pending" | "failed" | "not_found";
  amount?: string;
  currency?: "USD" | "ZWG";
  businessName?: string;
  repairReference?: string;
};

/**
 * Asks Pesepay for the latest status and records the payment on success.
 * Safe to call repeatedly and concurrently (recording is idempotent).
 */
export async function confirmTransaction(
  transactionId: string,
): Promise<TransactionState> {
  const service = createPaymentServiceClient();
  if (!service) return { state: "not_found" };

  const { data: tx, error } = await service
    .rpc("get_pesepay_transaction", { p_transaction_id: transactionId })
    .maybeSingle();
  if (error || !tx) return { state: "not_found" };

  const base = {
    amount: tx.amount,
    currency: tx.currency,
    businessName: tx.business_name,
    repairReference: tx.repair_reference,
  };
  if (tx.status === "success") return { state: "success", ...base };
  if (["failed", "cancelled", "error"].includes(tx.status)) {
    return { state: "failed", ...base };
  }
  if (!tx.reference_number) return { state: "failed", ...base };

  const credentials = await credentialsFor(tx.business_id);
  if (!credentials) return { state: "pending", ...base };

  const check = await checkPayment(credentials, tx.reference_number);
  if (!check.ok) {
    console.error("Pesepay status check failed:", check.error);
    return { state: "pending", ...base };
  }

  if (check.status === "success") {
    const matches =
      (check.amount === null || sameAmount(check.amount, tx.amount)) &&
      (check.currency === null || check.currency === tx.currency) &&
      (check.merchantReference === null || check.merchantReference === tx.id);
    if (!matches) {
      // Never record a payment that does not match what was asked for.
      await service.rpc("update_pesepay_transaction", {
        p_transaction_id: tx.id,
        p_status: "error",
        p_failure_reason: "pesepay_details_mismatch",
      });
      console.error("Pesepay payment details did not match the transaction.");
      return { state: "failed", ...base };
    }
    const { error: completeError } = await service.rpc(
      "complete_pesepay_payment",
      { p_transaction_id: tx.id },
    );
    if (completeError) {
      console.error("Recording Pesepay payment failed:", completeError.code);
      return { state: "pending", ...base };
    }
    return { state: "success", ...base };
  }

  if (check.status === "failed" || check.status === "cancelled") {
    await service.rpc("update_pesepay_transaction", {
      p_transaction_id: tx.id,
      p_status: check.status,
      p_failure_reason: `pesepay_${check.status}`,
    });
    return { state: "failed", ...base };
  }

  return { state: "pending", ...base };
}
