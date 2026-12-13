import { z } from "zod";

const emailSchema = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address.")
  .max(254, "Email address is too long.")
  .pipe(z.email({ error: "Enter a valid email address." }));

export const fullNameSchema = z
  .string({ error: "Enter your full name." })
  .trim()
  .min(2, "Enter your full name.")
  .max(120, "Name must be 120 characters or fewer.");

/** Rules for choosing a password (sign-up and password change). */
export const newPasswordSchema = z
  .string({ error: "Choose a password." })
  .min(8, "Use at least 8 characters.")
  // bcrypt (used by Supabase Auth) ignores bytes beyond 72.
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const signUpSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  /** Where to continue after setup (validated with safeRedirectPath). */
  next: z.string().max(2048).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: "Enter your password." })
    .min(1, "Enter your password.")
    .max(72, "Incorrect email or password."),
  next: z.string().max(2048).optional(),
});

export type SignUpInput = z.input<typeof signUpSchema>;
export type LoginInput = z.input<typeof loginSchema>;
