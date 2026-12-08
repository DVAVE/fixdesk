import "server-only";

import { type PayableMethod } from "@/features/payments/constants";
import { assertQueryOk } from "@/lib/supabase/list-query";
import { createClient } from "@/lib/supabase/server";

export type SavedPaymentMethod = {
  method: PayableMethod;
  account_name: string;
  account_number: string;
  bank_name: string | null;
  branch: string | null;
  instructions: string | null;
  updated_at: string;
};

export type PesepayStatus = {
  configured: boolean;
  enabled: boolean;
  keyHint: string | null;
  updatedAt: string | null;
};

/**
 * The shop's published payment details and Pesepay status. Members can
 * read these; only owners can change them. Pesepay keys are never read
 * back (they live encrypted in Supabase Vault); only a hint of the
 * integration key is shown.
 */
export async function getPaymentSettings(businessId: string) {
  const supabase = await createClient();
  const [methodsResult, pesepayResult] = await Promise.all([
    supabase
      .from("business_payment_methods")
      .select(
        "method, account_name, account_number, bank_name, branch, instructions, updated_at",
      )
      .eq("business_id", businessId),
    supabase.rpc("get_pesepay_settings").maybeSingle(),
  ]);
  assertQueryOk("payment methods", methodsResult.error);
  assertQueryOk("Pesepay settings", pesepayResult.error);

  const pesepay = pesepayResult.data;
  return {
    methods: (methodsResult.data ?? []) as SavedPaymentMethod[],
    pesepay: {
      configured: pesepay?.configured ?? false,
      enabled: pesepay?.enabled ?? false,
      keyHint: pesepay?.key_hint ?? null,
      updatedAt: pesepay?.updated_at ?? null,
    } satisfies PesepayStatus,
  };
}
