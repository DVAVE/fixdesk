"use server";

import { redirect } from "next/navigation";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import { requireUser } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

import { registerOrganisationSchema } from "./schemas";

/**
 * Registers the signed-in user's repair business or supplier.
 *
 * The database function creates the organisation, the owner membership and
 * an audit-log entry in one transaction, and refuses if the user already
 * belongs to an organisation (which also makes double submits harmless).
 */
export async function registerOrganisation(
  input: unknown,
): Promise<ActionResult> {
  await requireUser();

  const parsed = registerOrganisationSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const { kind, name, phone, city, address, email, contactPerson } =
    parsed.data;
  const args = {
    p_name: name,
    p_phone: phone,
    p_city: city,
    p_address: address,
    p_email: email,
  };

  const supabase = await createClient();
  const { error } =
    kind === "repair_business"
      ? await supabase.rpc("register_business", args)
      : await supabase.rpc("register_supplier", {
          ...args,
          p_contact_person: contactPerson,
        });

  if (error) {
    if (error.message === "ALREADY_REGISTERED") redirect("/dashboard");
    console.error("Organisation registration failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  redirect("/dashboard");
}
