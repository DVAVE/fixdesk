import { describe, expect, it } from "vitest";

import {
  businessDetailsSchema,
  passwordChangeSchema,
  profileSchema,
} from "@/features/settings/schemas";
import {
  isInviteToken,
  isJoinPath,
  joinPath,
} from "@/features/settings/tokens";
import { authErrorMessage, databaseErrorMessage } from "@/lib/supabase/errors";

const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJ-_01234";

describe("invite tokens", () => {
  it("accepts only 43-character URL-safe tokens", () => {
    expect(TOKEN).toHaveLength(43);
    expect(isInviteToken(TOKEN)).toBe(true);
    expect(isInviteToken(TOKEN.slice(1))).toBe(false);
    expect(isInviteToken(`${TOKEN}a`)).toBe(false);
    expect(isInviteToken(TOKEN.replace("a", "+"))).toBe(false);
    expect(isInviteToken(TOKEN.replace("a", "/"))).toBe(false);
    expect(isInviteToken(undefined)).toBe(false);
  });

  it("recognises invite paths for skipping business set-up", () => {
    expect(joinPath(TOKEN)).toBe(`/join/${TOKEN}`);
    expect(isJoinPath(joinPath(TOKEN))).toBe(true);
    expect(isJoinPath(`/join/${TOKEN}/x`)).toBe(false);
    expect(isJoinPath(`/join/${TOKEN}?a=1`)).toBe(false);
    expect(isJoinPath("/dashboard")).toBe(false);
    expect(isJoinPath("")).toBe(false);
  });
});

describe("profile", () => {
  it("normalises the phone and allows leaving it empty", () => {
    expect(
      profileSchema.parse({
        fullName: "  Tendai Moyo ",
        phone: "0771 234 567",
      }),
    ).toEqual({ fullName: "Tendai Moyo", phone: "+263771234567" });
    expect(profileSchema.parse({ fullName: "Tendai", phone: "" })).toEqual({
      fullName: "Tendai",
      phone: undefined,
    });
    expect(profileSchema.safeParse({ fullName: "T", phone: "" }).success).toBe(
      false,
    );
    expect(
      profileSchema.safeParse({ fullName: "Tendai", phone: "12" }).success,
    ).toBe(false);
  });
});

describe("password change", () => {
  const valid = {
    currentPassword: "old-pass1",
    newPassword: "newpass99",
    confirmPassword: "newpass99",
  };

  it("accepts a valid change", () => {
    expect(passwordChangeSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    [{ ...valid, currentPassword: "" }, "currentPassword"],
    [
      { ...valid, newPassword: "short1", confirmPassword: "short1" },
      "newPassword",
    ],
    [
      { ...valid, newPassword: "lettersonly", confirmPassword: "lettersonly" },
      "newPassword",
    ],
    [{ ...valid, confirmPassword: "different9" }, "confirmPassword"],
    [
      { ...valid, newPassword: "old-pass1", confirmPassword: "old-pass1" },
      "newPassword",
    ],
  ])("rejects %o on %s", (input, field) => {
    const result = passwordChangeSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toContain(field);
  });
});

describe("business details", () => {
  it("uses the registration rules", () => {
    expect(
      businessDetailsSchema.parse({
        name: "Moyo Repairs",
        phone: "+263 77 123 4567",
        city: "Harare",
        address: "",
        email: "",
      }),
    ).toEqual({
      name: "Moyo Repairs",
      phone: "+263771234567",
      city: "Harare",
      address: undefined,
      email: undefined,
    });
    expect(
      businessDetailsSchema.safeParse({
        name: "M",
        phone: "0771234567",
        city: "Harare",
      }).success,
    ).toBe(false);
  });
});

describe("team error messages", () => {
  it.each([
    "TOO_MANY_INVITES",
    "INVITE_NOT_ACTIVE",
    "ALREADY_IN_ORGANISATION",
    "CANNOT_REMOVE_OWNER",
    "NOT_OWNER",
  ])("has a friendly message for %s", (code) => {
    const message = databaseErrorMessage({ code: "P0001", message: code });
    expect(message).not.toMatch(/Something went wrong/);
  });

  it("explains password errors", () => {
    expect(authErrorMessage({ code: "same_password" })).toMatch(/different/);
    expect(authErrorMessage({ code: "reauthentication_needed" })).toMatch(
      /log back in/,
    );
  });
});
