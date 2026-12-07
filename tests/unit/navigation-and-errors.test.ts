import { describe, expect, it } from "vitest";

import {
  audienceIncludes,
  findNavItem,
  getNavAudience,
  navSections,
  navSectionsFor,
} from "@/config/navigation";
import { databaseErrorMessage } from "@/lib/supabase/errors";

describe("navigation audience rules", () => {
  it("hides the supplier portal from repair businesses", () => {
    const labels = navSectionsFor("repair_business").map((s) => s.label);
    expect(labels).toContain("Repair business");
    expect(labels).not.toContain("Supplier portal");
  });

  it("hides repair-business modules from suppliers", () => {
    const labels = navSectionsFor("supplier").map((s) => s.label);
    expect(labels).toContain("Supplier portal");
    expect(labels).not.toContain("Repair business");
  });

  it("shows customers only their own section and account settings", () => {
    const labels = navSectionsFor("customer").map((s) => s.label);
    expect(labels).toEqual(["Customer", "Account"]);
  });

  it("hides the customer section from businesses and suppliers", () => {
    expect(navSectionsFor("repair_business").map((s) => s.label)).not.toContain(
      "Customer",
    );
    expect(navSectionsFor("supplier").map((s) => s.label)).not.toContain(
      "Customer",
    );
  });

  it("maps pages to the right audience", () => {
    expect(getNavAudience("/dashboard")).toBe("organisation");
    expect(getNavAudience("/repairs")).toBe("repair_business");
    expect(getNavAudience("/supplier/quotations")).toBe("supplier");
    expect(getNavAudience("/my-repairs")).toBe("customer");
  });

  it("applies audience rules per account type", () => {
    expect(audienceIncludes("organisation", "customer")).toBe(false);
    expect(audienceIncludes("organisation", "supplier")).toBe(true);
    expect(audienceIncludes("all", "customer")).toBe(true);
    expect(audienceIncludes("customer", "repair_business")).toBe(false);
  });

  it("throws for unregistered pages instead of allowing them", () => {
    expect(() => getNavAudience("/unknown")).toThrow();
  });

  it("matches nested routes to their module", () => {
    expect(findNavItem("/repairs/123")?.href).toBe("/repairs");
    expect(findNavItem("/supplier/requests/abc")?.href).toBe(
      "/supplier/requests",
    );
    expect(findNavItem("/repairsx")).toBeUndefined();
  });

  it("has unique hrefs", () => {
    const hrefs = navSections.flatMap((s) => s.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("databaseErrorMessage", () => {
  it("maps known function errors", () => {
    expect(
      databaseErrorMessage({ code: "P0001", message: "ALREADY_REGISTERED" }),
    ).toMatch(/already set up/);
  });

  it("never echoes raw database messages", () => {
    const raw = 'new row violates check constraint "businesses_phone_check"';
    const message = databaseErrorMessage({ code: "23514", message: raw });
    expect(message).not.toContain("businesses");
    expect(databaseErrorMessage({ code: "XX000", message: raw })).not.toContain(
      "check",
    );
  });
});
