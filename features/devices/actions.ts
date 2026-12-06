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

import { deviceSchema } from "./schemas";

/**
 * Adds a device to a customer. The composite foreign key
 * (customer_id, business_id) means the customer must belong to the same
 * business, so another business's customer ID is rejected by the database.
 */
export async function createDevice(
  customerId: string,
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return { ok: false, message: NOT_A_BUSINESS_MESSAGE };

  const customer = uuidSchema.safeParse(customerId);
  if (!customer.success) return { ok: false, message: "Customer not found." };

  const parsed = deviceSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("devices").insert({
    business_id: context.business.id,
    customer_id: customer.data,
    device_type: values.deviceType,
    brand: values.brand,
    model: values.model,
    serial_number: toNullable(values.serialNumber),
    colour: toNullable(values.colour),
    notes: toNullable(values.notes),
  });

  if (error) {
    console.error("Create device failed:", error.code);
    return {
      ok: false,
      message:
        error.code === "23503"
          ? "Customer not found."
          : databaseErrorMessage(error),
    };
  }

  redirect(`/customers/${customer.data}`);
}

export async function updateDevice(
  deviceId: string,
  input: unknown,
): Promise<ActionResult> {
  const context = await getBusinessContext();
  if (!context) return { ok: false, message: NOT_A_BUSINESS_MESSAGE };

  const id = uuidSchema.safeParse(deviceId);
  if (!id.success) return { ok: false, message: "Device not found." };

  const parsed = deviceSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("devices")
    .update({
      device_type: values.deviceType,
      brand: values.brand,
      model: values.model,
      serial_number: toNullable(values.serialNumber),
      colour: toNullable(values.colour),
      notes: toNullable(values.notes),
    })
    .eq("business_id", context.business.id)
    .eq("id", id.data)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Update device failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  if (!data) return { ok: false, message: "Device not found." };

  redirect(`/devices/${data.id}`);
}
