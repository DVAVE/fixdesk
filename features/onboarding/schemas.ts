import { z } from "zod";

import { phoneNumberSchema } from "@/lib/validation/phone";

export const organisationKindSchema = z.enum(["repair_business", "supplier"], {
  error: "Choose whether you are a repair business or a parts supplier.",
});

export const registerOrganisationSchema = z.object({
  kind: organisationKindSchema,
  name: z
    .string({ error: "Enter the business name." })
    .trim()
    .min(2, "Enter the business name.")
    .max(120, "Name must be 120 characters or fewer."),
  phone: phoneNumberSchema,
  city: z
    .string({ error: "Enter the town or city." })
    .trim()
    .min(2, "Enter the town or city.")
    .max(80, "Town or city must be 80 characters or fewer."),
  address: z
    .string()
    .trim()
    .max(200, "Address must be 200 characters or fewer.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email address is too long.")
    .optional()
    .transform((value) => (value ? value : undefined))
    .pipe(z.email({ error: "Enter a valid email address." }).optional()),
  /** Only stored for suppliers; ignored for repair businesses. */
  contactPerson: z
    .string()
    .trim()
    .max(120, "Contact person must be 120 characters or fewer.")
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine((value) => value === undefined || value.length >= 2, {
      message: "Enter the contact person's name.",
    }),
});

export type RegisterOrganisationInput = z.input<
  typeof registerOrganisationSchema
>;
export type RegisterOrganisationValues = z.output<
  typeof registerOrganisationSchema
>;
