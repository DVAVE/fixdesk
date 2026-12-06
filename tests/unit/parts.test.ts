import { describe, expect, it } from "vitest";

import {
  type ComparableQuote,
  quoteHighlights,
  sortQuotes,
} from "@/features/parts/compare";
import {
  formatAvailability,
  formatWarranty,
  partsDeviceName,
} from "@/features/parts/constants";
import {
  partsRequestSchema,
  quoteSchema,
  supplierProfileSchema,
} from "@/features/parts/schemas";
import { todayInZimbabwe } from "@/lib/format";
import {
  amountToCents,
  multiplyAmount,
  requiredPositiveMoneySchema,
} from "@/lib/money";
import { databaseErrorMessage } from "@/lib/supabase/errors";
import { optionalInteger, requiredInteger } from "@/lib/validation/fields";

const KEY = "8f14e45f-ceea-4e7a-9c3b-1d2f3a4b5c6d";
const CATEGORY = "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b";
const SUPPLIER = "6fa459ea-ee8a-4ca4-894e-db77e160355e";
const REQUEST = "3d6f4c1e-8b2a-4f7e-9c0d-5a1b2c3d4e5f";

/** A valid UUID per index, for "too many" checks. */
const uuid = (i: number) =>
  `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

describe("exact money helpers", () => {
  it("converts decimal text to cents without floating point", () => {
    expect(amountToCents("45.5")).toBe(BigInt(4550));
    expect(amountToCents("45.50")).toBe(BigInt(4550));
    expect(amountToCents("0.1")).toBe(BigInt(10));
    expect(amountToCents("9999999999.99")).toBe(BigInt("999999999999"));
    expect(() => amountToCents("1.005")).toThrow();
    expect(() => amountToCents("-1")).toThrow();
  });

  it("multiplies exactly (0.1 × 3 is 0.30, not 0.30000000000000004)", () => {
    expect(multiplyAmount("0.1", 3)).toBe("0.30");
    expect(multiplyAmount("21.5", 3)).toBe("64.50");
    expect(multiplyAmount("9999999999.99", 100)).toBe("999999999999.00");
    expect(() => multiplyAmount("1", 1.5)).toThrow();
  });

  it("requires a price above zero", () => {
    expect(requiredPositiveMoneySchema.parse("1,250.5")).toBe("1250.5");
    expect(requiredPositiveMoneySchema.safeParse("0").success).toBe(false);
    expect(requiredPositiveMoneySchema.safeParse("0.00").success).toBe(false);
    expect(requiredPositiveMoneySchema.safeParse("").success).toBe(false);
    expect(requiredPositiveMoneySchema.safeParse("12.345").success).toBe(false);
    expect(requiredPositiveMoneySchema.parse("0.01")).toBe("0.01");
  });
});

describe("integer fields", () => {
  it("parses whole numbers within limits", () => {
    const quantity = requiredInteger("Enter the quantity", {
      min: 1,
      max: 100,
    });
    expect(quantity.parse(" 3 ")).toBe(3);
    expect(quantity.safeParse("0").success).toBe(false);
    expect(quantity.safeParse("101").success).toBe(false);
    expect(quantity.safeParse("2.5").success).toBe(false);
    expect(quantity.safeParse("").success).toBe(false);

    const warranty = optionalInteger({ min: 0, max: 730 });
    expect(warranty.parse("")).toBeUndefined();
    expect(warranty.parse("0")).toBe(0);
    expect(warranty.safeParse("731").success).toBe(false);
  });
});

describe("parts request schema", () => {
  const valid = {
    requestKey: KEY,
    repairJobId: "",
    categoryId: CATEGORY,
    partName: "Screen assembly",
    deviceMake: "",
    deviceModel: "Galaxy A54",
    description: "",
    quantity: "1",
    preferredCondition: "",
    neededBy: "",
    supplierIds: [SUPPLIER],
  };

  it("accepts a minimal request and normalises empty optionals", () => {
    const result = partsRequestSchema.parse(valid);
    expect(result).toMatchObject({
      repairJobId: undefined,
      deviceMake: undefined,
      deviceModel: "Galaxy A54",
      quantity: 1,
      preferredCondition: undefined,
      neededBy: undefined,
    });
  });

  it("requires a category, a part and at least one supplier", () => {
    const result = partsRequestSchema.safeParse({
      ...valid,
      categoryId: "",
      partName: " ",
      supplierIds: [],
    });
    expect(result.success).toBe(false);
    const fields = result.error!.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(
      expect.arrayContaining(["categoryId", "partName", "supplierIds"]),
    );
  });

  it("limits recipients to 50 and rejects past dates", () => {
    const tooMany = Array.from({ length: 51 }, (_, i) => uuid(i + 1));
    expect(
      partsRequestSchema.safeParse({ ...valid, supplierIds: tooMany }).success,
    ).toBe(false);
    expect(
      partsRequestSchema.safeParse({ ...valid, neededBy: "2020-01-01" })
        .success,
    ).toBe(false);
    expect(
      partsRequestSchema.safeParse({ ...valid, neededBy: todayInZimbabwe() })
        .success,
    ).toBe(true);
  });

  it("rejects an unknown condition and a malformed repair link", () => {
    expect(
      partsRequestSchema.safeParse({ ...valid, preferredCondition: "mint" })
        .success,
    ).toBe(false);
    expect(
      partsRequestSchema.safeParse({ ...valid, repairJobId: "FD-00001" })
        .success,
    ).toBe(false);
  });
});

describe("quotation schema", () => {
  const valid = {
    partsRequestId: REQUEST,
    unitPrice: "45",
    currency: "USD",
    quantity: "2",
    partCondition: "new_compatible",
    availableInDays: "0",
    warrantyDays: "",
    notes: "",
  };

  it("parses a quotation", () => {
    expect(quoteSchema.parse(valid)).toMatchObject({
      unitPrice: "45",
      quantity: 2,
      availableInDays: 0,
      warrantyDays: undefined,
      notes: undefined,
    });
  });

  it("requires a condition and keeps days within limits", () => {
    expect(quoteSchema.safeParse({ ...valid, partCondition: "" }).success).toBe(
      false,
    );
    expect(
      quoteSchema.safeParse({ ...valid, availableInDays: "91" }).success,
    ).toBe(false);
    expect(quoteSchema.safeParse({ ...valid, currency: "ZAR" }).success).toBe(
      false,
    );
  });
});

describe("supplier profile schema", () => {
  const valid = {
    name: "Harare Parts Hub",
    phone: "0772 123 456",
    city: "Harare",
    address: "",
    email: "",
    contactPerson: "",
    deliversNationwide: true,
    categoryIds: [CATEGORY],
  };

  it("normalises the phone number and empty optionals", () => {
    expect(supplierProfileSchema.parse(valid)).toMatchObject({
      phone: "+263772123456",
      address: undefined,
      categoryIds: [CATEGORY],
    });
  });

  it("allows no categories but at most 30", () => {
    expect(
      supplierProfileSchema.safeParse({ ...valid, categoryIds: [] }).success,
    ).toBe(true);
    const tooMany = Array.from({ length: 31 }, (_, i) => uuid(i + 1));
    expect(
      supplierProfileSchema.safeParse({ ...valid, categoryIds: tooMany })
        .success,
    ).toBe(false);
  });
});

describe("quotation comparison", () => {
  const quote = (
    id: string,
    overrides: Partial<ComparableQuote> = {},
  ): ComparableQuote => ({
    id,
    status: "submitted",
    currency: "USD",
    unit_price_text: "40.00",
    available_in_days: 2,
    warranty_days: 30,
    submitted_at: `2026-12-05T10:00:0${id.length}Z`,
    ...overrides,
  });

  it("sorts by exact unit price within each currency", () => {
    const sorted = sortQuotes(
      [
        quote("a", { unit_price_text: "40.10" }),
        quote("b", { unit_price_text: "40.09" }),
        quote("c", { unit_price_text: "500", currency: "ZWG" }),
        quote("d", { unit_price_text: "9.99" }),
      ],
      "price",
    );
    expect(sorted.map((q) => q.id)).toEqual(["d", "b", "a", "c"]);
  });

  it("sorts by speed or warranty, falling back to price", () => {
    const quotes = [
      quote("a", { available_in_days: 3, warranty_days: null }),
      quote("b", { available_in_days: 0, unit_price_text: "50" }),
      quote("c", { available_in_days: 0, unit_price_text: "45" }),
    ];
    expect(sortQuotes(quotes, "speed").map((q) => q.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(sortQuotes(quotes, "warranty").map((q) => q.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  it("highlights the lowest unit price per currency, ignoring withdrawn quotes", () => {
    const { lowestPrice, fastest } = quoteHighlights([
      quote("a", { unit_price_text: "30", available_in_days: 1 }),
      quote("b", { unit_price_text: "35", available_in_days: 4 }),
      quote("c", { unit_price_text: "10", status: "withdrawn" }),
      quote("d", { unit_price_text: "900", currency: "ZWG" }),
    ]);
    // ZWG has a single quotation, so nothing to compare it with.
    expect([...lowestPrice]).toEqual(["a"]);
    expect([...fastest]).toEqual(["a"]);
  });

  it("gives no highlights when there is nothing to compare", () => {
    const single = quoteHighlights([quote("a")]);
    expect(single.lowestPrice.size).toBe(0);
    expect(single.fastest.size).toBe(0);

    const sameSpeed = quoteHighlights([
      quote("a", { unit_price_text: "20" }),
      quote("b", { unit_price_text: "20" }),
    ]);
    expect([...sameSpeed.lowestPrice].sort()).toEqual(["a", "b"]);
    expect(sameSpeed.fastest.size).toBe(0);
  });
});

describe("parts labels and dates", () => {
  it("formats availability and warranty", () => {
    expect(formatAvailability(0)).toBe("In stock");
    expect(formatAvailability(1)).toBe("1 day");
    expect(formatAvailability(5)).toBe("5 days");
    expect(formatWarranty(null)).toBe("No warranty");
    expect(formatWarranty(0)).toBe("No warranty");
    expect(formatWarranty(30)).toBe("30 days");
    expect(formatWarranty(365)).toBe("1 year");
    expect(formatWarranty(730)).toBe("2 years");
  });

  it("names the device from make and model", () => {
    expect(
      partsDeviceName({ device_make: "Samsung", device_model: "A54" }),
    ).toBe("Samsung A54");
    expect(partsDeviceName({ device_make: null, device_model: null })).toBe(
      null,
    );
  });

  it("uses Zimbabwe's date, not the server's UTC date", () => {
    // 23:30 UTC on 5 Dec is 01:30 on 6 Dec in Harare (UTC+2).
    expect(todayInZimbabwe(new Date("2026-12-05T23:30:00Z"))).toBe(
      "2026-12-06",
    );
    expect(todayInZimbabwe(new Date("2026-12-05T21:59:00Z"))).toBe(
      "2026-12-05",
    );
  });
});

describe("parts error messages", () => {
  it("maps database codes to friendly text", () => {
    for (const code of [
      "NO_SUPPLIER",
      "NOT_OWNER",
      "SUPPLIER_NOT_ELIGIBLE",
      "REQUEST_NOT_OPEN",
      "QUOTE_CHANGED",
      "QUOTE_NOT_AVAILABLE",
    ]) {
      const message = databaseErrorMessage({ code: "P0001", message: code });
      expect(message).not.toMatch(/something went wrong/i);
      expect(message).not.toContain(code);
    }
    expect(databaseErrorMessage({ code: "22003" })).toMatch(/not valid/);
  });
});
