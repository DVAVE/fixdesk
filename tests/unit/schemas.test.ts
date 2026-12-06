import { describe, expect, it } from "vitest";

import { loginSchema, signUpSchema } from "@/features/auth/schemas";
import { registerOrganisationSchema } from "@/features/onboarding/schemas";

describe("signUpSchema", () => {
  const valid = {
    fullName: "Tendai Moyo",
    email: "Tendai@Example.com ",
    password: "repair123",
  };

  it("accepts valid input and normalises the email", () => {
    const result = signUpSchema.parse(valid);
    expect(result.email).toBe("tendai@example.com");
  });

  it.each([
    ["short", "Use at least 8 characters."],
    ["onlyletters", "Include at least one number."],
    ["12345678", "Include at least one letter."],
    ["a1".repeat(37), "Use 72 characters or fewer."],
  ])("rejects password %j", (password, message) => {
    const result = signUpSchema.safeParse({ ...valid, password });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toContain(message);
  });

  it("rejects an invalid email", () => {
    expect(
      signUpSchema.safeParse({ ...valid, email: "not-an-email" }).success,
    ).toBe(false);
  });

  it("rejects a missing name", () => {
    expect(signUpSchema.safeParse({ ...valid, fullName: " " }).success).toBe(
      false,
    );
  });
});

describe("loginSchema", () => {
  it("requires a password", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.co", password: "" }).success,
    ).toBe(false);
  });
});

describe("registerOrganisationSchema", () => {
  const valid = {
    kind: "repair_business",
    name: "  Moyo Phone Repairs ",
    phone: "0771 234 567",
    city: "Harare",
    address: "",
    email: "",
    contactPerson: "",
  };

  it("trims fields, normalises the phone and drops empty optional fields", () => {
    expect(registerOrganisationSchema.parse(valid)).toEqual({
      kind: "repair_business",
      name: "Moyo Phone Repairs",
      phone: "+263771234567",
      city: "Harare",
      address: undefined,
      email: undefined,
      contactPerson: undefined,
    });
  });

  it("normalises an optional email and accepts a contact person", () => {
    const result = registerOrganisationSchema.parse({
      ...valid,
      kind: "supplier",
      email: " Parts@Example.CO.ZW ",
      contactPerson: " Rudo ",
    });
    expect(result.email).toBe("parts@example.co.zw");
    expect(result.contactPerson).toBe("Rudo");
  });

  it("rejects an invalid optional email", () => {
    expect(
      registerOrganisationSchema.safeParse({ ...valid, email: "nope" }).success,
    ).toBe(false);
  });

  it("rejects a one-letter contact person", () => {
    expect(
      registerOrganisationSchema.safeParse({ ...valid, contactPerson: "R" })
        .success,
    ).toBe(false);
  });

  it("rejects an unknown organisation kind", () => {
    expect(
      registerOrganisationSchema.safeParse({ ...valid, kind: "marketplace" })
        .success,
    ).toBe(false);
  });

  it("rejects an invalid phone number", () => {
    expect(
      registerOrganisationSchema.safeParse({ ...valid, phone: "123" }).success,
    ).toBe(false);
  });
});
