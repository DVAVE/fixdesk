"use server";

import { refresh } from "next/cache";

import { isPayableMethod } from "@/features/payments/constants";
import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { paymentMethodDetailsSchema, pesepaySettingsSchema } from "./schemas";

const notBusiness = (): ActionResult<never> => ({
  ok: false,
  message: NOT_A_BUSINESS_MESSAGE,
});

/** Adds or replaces the details customers see for one payment option. */
export async function savePaymentMethod(input: unknown): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = paymentMethodDetailsSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_payment_method", {
    p_method: values.method,
    p_account_name: values.accountName,
    p_account_number: values.accountNumber,
    p_bank_name:
      values.method === "bank_transfer" ? values.bankName : undefined,
    p_branch: values.method === "bank_transfer" ? values.branch : undefined,
    p_instructions: values.instructions,
  });
  if (error) {
    console.error("Saving payment method failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  refresh();
  return { ok: true, data: undefined };
}

/** Stops offering one payment option to customers. */
export async function deletePaymentMethod(
  method: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();
  if (!isPayableMethod(method)) {
    return { ok: false, message: "Choose a payment option." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_payment_method", {
    p_method: method,
  });
  if (error) {
    console.error("Removing payment method failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  refresh();
  return { ok: true, data: undefined };
}

/**
 * Saves Pesepay keys and/or switches online payments on or off. Keys go
 * straight to the database, which stores them encrypted in Supabase Vault;
 * they are never logged or sent back to the browser.
 */
export async function savePesepaySettings(
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return notBusiness();

  const parsed = pesepaySettingsSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_pesepay_settings", {
    p_enabled: values.enabled,
    p_integration_key: values.integrationKey,
    p_encryption_key: values.encryptionKey,
  });
  if (error) {
    // Only the code: the message never contains the keys, but keep logs lean.
    console.error("Saving Pesepay settings failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  refresh();
  return { ok: true, data: undefined };
}
