"use server";

import { redirect } from "next/navigation";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import {
  getBusinessContext,
  NOT_A_BUSINESS_MESSAGE,
} from "@/lib/auth/business";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { toNullable, uuidSchema } from "@/lib/validation/fields";

import { customerSchema } from "./schemas";

const PHONE_TAKEN = "A customer with this phone number already exists.";

function phoneTakenResult(): ActionResult<never> {
  return {
    ok: false,
    message: PHONE_TAKEN,
    fieldErrors: { phone: [PHONE_TAKEN] },
  };
}

export async function createCustomer(input: unknown): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return { ok: false, message: NOT_A_BUSINESS_MESSAGE };

  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { fullName, phone, email, notes } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      business_id: context.business.id,
      full_name: fullName,
      phone,
      email: toNullable(email),
      notes: toNullable(notes),
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return phoneTakenResult();
    console.error("Create customer failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  redirect(`/customers/${data.id}`);
}

export async function updateCustomer(
  customerId: string,
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return { ok: false, message: NOT_A_BUSINESS_MESSAGE };

  const id = uuidSchema.safeParse(customerId);
  if (!id.success) return { ok: false, message: "Customer not found." };

  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const { fullName, phone, email, notes } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update({
      full_name: fullName,
      phone,
      email: toNullable(email),
      notes: toNullable(notes),
    })
    .eq("business_id", context.business.id)
    .eq("id", id.data)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") return phoneTakenResult();
    console.error("Update customer failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  if (!data) return { ok: false, message: "Customer not found." };

  redirect(`/customers/${data.id}`);
}
