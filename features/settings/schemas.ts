import { z } from "zod";

import { fullNameSchema, newPasswordSchema } from "@/features/auth/schemas";
import { registerOrganisationSchema } from "@/features/onboarding/schemas";
import { phoneNumberSchema } from "@/lib/validation/phone";

/** Your name and (optional) phone number, stored in public.profiles. */
export const profileSchema = z.object({
  fullName: fullNameSchema,
  phone: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined))
    .pipe(phoneNumberSchema.optional()),
});

export const PROFILE_FIELDS = ["fullName", "phone"] as const;
export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileValues = z.output<typeof profileSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: z
      .string({ error: "Enter your current password." })
      .min(1, "Enter your current password.")
      .max(72, "Your current password is incorrect."),
    newPassword: newPasswordSchema,
    confirmPassword: z.string({ error: "Type the new password again." }),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "The two new passwords do not match.",
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ["newPassword"],
    message: "The new password must be different from your current one.",
  });

export const PASSWORD_FIELDS = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
] as const;
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;

/** The repair business's own details (same rules as at registration). */
export const businessDetailsSchema = registerOrganisationSchema.pick({
  name: true,
  phone: true,
  city: true,
  address: true,
  email: true,
});

export const BUSINESS_DETAILS_FIELDS = [
  "name",
  "phone",
  "city",
  "address",
  "email",
] as const;
export type BusinessDetailsInput = z.input<typeof businessDetailsSchema>;

/** Invites stay valid for this long (set by the database). */
export const INVITE_VALID_DAYS = 7;
export const MAX_OPEN_INVITES = 10;
