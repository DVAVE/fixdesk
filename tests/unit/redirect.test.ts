import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "@/lib/auth/redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/repairs?status=open", "/repairs?status=open"],
    ["/supplier/requests#top", "/supplier/requests#top"],
  ])("allows same-site path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["dashboard"],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/\u0000//evil.example"],
    ["/\t/evil.example"],
  ])("rejects %j and uses the fallback", (input) => {
    expect(safeRedirectPath(input)).toBe("/dashboard");
  });

  it("uses a custom fallback", () => {
    expect(safeRedirectPath("//evil.example", "/onboarding")).toBe(
      "/onboarding",
    );
  });
});
