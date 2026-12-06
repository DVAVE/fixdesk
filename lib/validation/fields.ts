import { z } from "zod";

/**
 * Reusable Zod field builders. Limits mirror the CHECK constraints in the
 * database migrations, so a value that passes here is accepted by Postgres.
 *
 * Optional text fields turn "" into undefined. Update actions convert
 * undefined to null so clearing a field in a form clears it in the database.
 */

export function requiredText(
  message: string,
  { min = 1, max }: { min?: number; max: number },
) {
  return z
    .string({ error: message })
    .trim()
    .min(min, min > 1 ? `${message} (at least ${min} characters).` : message)
    .max(max, `Must be ${max} characters or fewer.`);
}

export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => (value ? value : undefined));
}

export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email address is too long.")
  .optional()
  .transform((value) => (value ? value : undefined))
  .pipe(z.email({ error: "Enter a valid email address." }).optional());

/** Optional calendar date from an <input type="date"> ("YYYY-MM-DD"). */
export const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .pipe(z.iso.date({ error: "Enter a valid date." }).optional());

export const uuidSchema = z.uuid({ error: "Invalid record reference." });

/** Optional record reference from a <select>: "" becomes undefined. */
export const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .pipe(uuidSchema.optional());

/**
 * Whole number typed into a text/number input. Form values stay strings;
 * the parsed output is a number.
 */
export function requiredInteger(
  message: string,
  { min, max }: { min: number; max: number },
) {
  return z
    .string({ error: message })
    .trim()
    .min(1, message)
    .regex(/^\d{1,6}$/, "Enter a whole number.")
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(min, `Must be at least ${min}.`)
        .max(max, `Must be ${max} or less.`),
    );
}

export function optionalInteger({ min, max }: { min: number; max: number }) {
  return z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined))
    .pipe(
      z
        .string()
        .regex(/^\d{1,6}$/, "Enter a whole number.")
        .transform(Number)
        .pipe(
          z
            .number()
            .int()
            .min(min, `Must be at least ${min}.`)
            .max(max, `Must be ${max} or less.`),
        )
        .optional(),
    );
}

/** Converts undefined to null for UPDATE statements (clears the column). */
export function toNullable<T>(value: T | undefined): T | null {
  return value === undefined ? null : value;
}
