import { z } from "zod";

/** E.164 format, matching the CHECK constraints in the database. */
export const E164_PATTERN = /^\+[1-9][0-9]{7,14}$/;

const ZIMBABWE_COUNTRY_CODE = "263";

/**
 * Normalises a phone number to E.164 (e.g. "+263771234567").
 *
 * Accepts the formats people actually type in Zimbabwe:
 *   "0771 234 567", "077-123-4567", "263771234567", "+263 77 123 4567",
 *   "00263771234567", and other international numbers starting with "+".
 *
 * Returns null when the input cannot be a valid phone number.
 */
export function normalizePhoneNumber(input: string): string | null {
  const compact = input.trim().replace(/[\s\-().]/g, "");
  if (compact === "") return null;

  let e164: string;
  if (compact.startsWith("+")) {
    e164 = compact;
  } else if (compact.startsWith("00")) {
    e164 = `+${compact.slice(2)}`;
  } else if (compact.startsWith(ZIMBABWE_COUNTRY_CODE)) {
    e164 = `+${compact}`;
  } else if (compact.startsWith("0")) {
    e164 = `+${ZIMBABWE_COUNTRY_CODE}${compact.slice(1)}`;
  } else {
    return null;
  }

  if (!E164_PATTERN.test(e164)) return null;

  // Zimbabwean numbers have 8 or 9 digits after the country code
  // (9 for mobiles such as 77 123 4567; landlines vary by area).
  if (e164.startsWith(`+${ZIMBABWE_COUNTRY_CODE}`)) {
    const national = e164.slice(ZIMBABWE_COUNTRY_CODE.length + 1);
    if (
      national.length < 8 ||
      national.length > 9 ||
      national.startsWith("0")
    ) {
      return null;
    }
  }

  return e164;
}

/** Zod schema: accepts common formats and outputs E.164. */
export const phoneNumberSchema = z
  .string({ error: "Enter a phone number." })
  .trim()
  .min(1, "Enter a phone number.")
  .transform((value, ctx) => {
    const normalized = normalizePhoneNumber(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid phone number, e.g. 0771 234 567.",
      });
      return z.NEVER;
    }
    return normalized;
  });
