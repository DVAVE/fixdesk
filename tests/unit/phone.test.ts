import { describe, expect, it } from "vitest";

import {
  normalizePhoneNumber,
  phoneNumberSchema,
} from "@/lib/validation/phone";

describe("normalizePhoneNumber", () => {
  it.each([
    ["0771234567", "+263771234567"],
    ["0771 234 567", "+263771234567"],
    ["077-123-4567", "+263771234567"],
    ["(077) 123 4567", "+263771234567"],
    ["263771234567", "+263771234567"],
    ["+263 77 123 4567", "+263771234567"],
    ["00263771234567", "+263771234567"],
    ["0242123456", "+263242123456"], // Harare landline
    ["+27821234567", "+27821234567"], // South Africa
  ])("normalises %s to %s", (input, expected) => {
    expect(normalizePhoneNumber(input)).toBe(expected);
  });

  it.each([
    [""],
    ["   "],
    ["abc"],
    ["771234567"], // missing leading 0 / country code
    ["077123"], // too short
    ["07712345678901"], // too long for Zimbabwe
    ["+2630771234567"], // trunk 0 kept after country code
    ["+0123456789"], // country code cannot start with 0
    ["0771234567x"],
  ])("rejects %j", (input) => {
    expect(normalizePhoneNumber(input)).toBeNull();
  });
});

describe("phoneNumberSchema", () => {
  it("outputs E.164", () => {
    expect(phoneNumberSchema.parse(" 0771 234 567 ")).toBe("+263771234567");
  });

  it("returns a helpful message for invalid input", () => {
    const result = phoneNumberSchema.safeParse("12");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/valid phone number/);
  });
});
