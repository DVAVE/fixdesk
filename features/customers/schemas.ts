import { z } from "zod";

import {
  optionalEmailSchema,
  optionalText,
  requiredText,
} from "@/lib/validation/fields";
import { phoneNumberSchema } from "@/lib/validation/phone";

/** Customer details. Limits match public.customers in the database. */
export const customerFieldsSchema = z.object({
  fullName: requiredText("Enter the customer's name", { min: 2, max: 120 }),
  phone: phoneNumberSchema,
  email: optionalEmailSchema,
});

export const customerSchema = customerFieldsSchema.extend({
  notes: optionalText(1000),
});

export type CustomerInput = z.input<typeof customerSchema>;
export type CustomerValues = z.output<typeof customerSchema>;

export const CUSTOMER_FIELDS = ["fullName", "phone", "email", "notes"] as const;
