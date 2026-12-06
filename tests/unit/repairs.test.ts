import { describe, expect, it } from "vitest";

import { cleanFileName, detectImageType } from "@/features/repairs/attachments";
import {
  repairIntakeSchema,
  repairDetailsSchema,
} from "@/features/repairs/schemas";
import {
  canTransition,
  isRepairClosed,
  nextRepairStatuses,
  OPEN_REPAIR_STATUSES,
  REPAIR_STATUSES,
} from "@/features/repairs/status";
import { formatDate, formatPhone } from "@/lib/format";
import {
  formatMoney,
  moneyForDatabase,
  optionalMoneySchema,
} from "@/lib/money";
import {
  normaliseSearchTerm,
  pageRange,
  parsePage,
  phoneSearchDigits,
} from "@/lib/search";
import { databaseErrorMessage } from "@/lib/supabase/errors";

const KEY = "8f14e45f-ceea-4e7a-9c3b-1d2f3a4b5c6d";
const CUSTOMER_ID = "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b";
const DEVICE_ID = "6fa459ea-ee8a-4ca4-894e-db77e160355e";

const baseIntake = {
  intakeKey: KEY,
  reportedFault: "Screen cracked",
  currency: "USD",
};

describe("money", () => {
  it("accepts amounts with up to two decimals and strips separators", () => {
    expect(optionalMoneySchema.parse("25")).toBe("25");
    expect(optionalMoneySchema.parse("1,250.50")).toBe("1250.50");
    expect(optionalMoneySchema.parse("")).toBeUndefined();
  });

  it("rejects negative, over-precise and non-numeric amounts", () => {
    for (const bad of ["-5", "10.555", "abc", "1e5", "12345678901"]) {
      expect(optionalMoneySchema.safeParse(bad).success).toBe(false);
    }
  });

  it("sends exact values to the database", () => {
    expect(JSON.stringify(moneyForDatabase("0.10"))).toBe("0.1");
    expect(JSON.stringify(moneyForDatabase("9999999999.99"))).toBe(
      "9999999999.99",
    );
    expect(() => moneyForDatabase("1.234")).toThrow();
  });

  it("formats decimal text without float rounding", () => {
    expect(formatMoney("1250.5", "USD")).toBe("USD 1,250.50");
    expect(formatMoney("0.10", "ZWG")).toBe("ZWG 0.10");
    expect(formatMoney(null, "USD")).toBeNull();
  });
});

describe("search helpers", () => {
  it("removes characters that could alter PostgREST filters", () => {
    expect(normaliseSearchTerm("a,b)(c*%\\d")).toBe("a b c d");
    expect(normaliseSearchTerm(["  Tendai  ", "x"])).toBe("Tendai");
    expect(normaliseSearchTerm("x".repeat(200))).toHaveLength(80);
  });

  it("turns phone-like terms into searchable digits", () => {
    expect(phoneSearchDigits("0771 234")).toBe("771234");
    expect(phoneSearchDigits("+263 77 123")).toBe("77123");
    expect(phoneSearchDigits("00263771")).toBe("771");
    expect(phoneSearchDigits("Tendai")).toBeNull();
    expect(phoneSearchDigits("07")).toBeNull();
  });

  it("parses page numbers safely", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("3")).toBe(3);
    expect(parsePage("999999")).toBe(1000);
    expect(pageRange(2)).toEqual({ from: 20, to: 39 });
  });
});

describe("repair status workflow", () => {
  it("closes only at collected and cancelled", () => {
    expect(nextRepairStatuses("collected")).toEqual([]);
    expect(nextRepairStatuses("cancelled")).toEqual([]);
    expect(isRepairClosed("collected")).toBe(true);
    expect(OPEN_REPAIR_STATUSES).not.toContain("cancelled");
  });

  it("every open status has a way forward and none loops to itself", () => {
    for (const status of REPAIR_STATUSES) {
      if (isRepairClosed(status)) continue;
      expect(nextRepairStatuses(status).length).toBeGreaterThan(0);
      expect(nextRepairStatuses(status)).not.toContain(status);
    }
  });

  it("requires a repair to be ready before it is collected", () => {
    expect(canTransition("in_repair", "collected")).toBe(false);
    expect(canTransition("ready_for_collection", "collected")).toBe(true);
    expect(canTransition("received", "cancelled")).toBe(true);
  });
});

describe("repair intake schema", () => {
  it("accepts a new customer and new device", () => {
    const result = repairIntakeSchema.parse({
      ...baseIntake,
      customerFullName: "Tendai Moyo",
      customerPhone: "0771 234 567",
      deviceType: "phone",
      deviceBrand: "Samsung",
      deviceModel: "A54",
    });
    expect(result.customer).toEqual({
      kind: "new",
      fullName: "Tendai Moyo",
      phone: "+263771234567",
      email: undefined,
    });
    expect(result.device).toMatchObject({ kind: "new", brand: "Samsung" });
  });

  it("accepts an existing customer and device", () => {
    const result = repairIntakeSchema.parse({
      ...baseIntake,
      customerId: CUSTOMER_ID,
      deviceId: DEVICE_ID,
    });
    expect(result.customer).toEqual({ kind: "existing", id: CUSTOMER_ID });
    expect(result.device).toEqual({ kind: "existing", id: DEVICE_ID });
  });

  it("reports new-customer errors on the form field names", () => {
    const result = repairIntakeSchema.safeParse({
      ...baseIntake,
      customerPhone: "123",
      deviceType: "phone",
      deviceBrand: "Samsung",
      deviceModel: "A54",
    });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((issue) => issue.path.join("."));
    expect(paths).toContain("customerFullName");
    expect(paths).toContain("customerPhone");
  });

  it("rejects an existing device for a new customer", () => {
    const result = repairIntakeSchema.safeParse({
      ...baseIntake,
      customerFullName: "Tendai Moyo",
      customerPhone: "0771234567",
      deviceId: DEVICE_ID,
    });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual(["deviceId"]);
  });

  it("requires a valid intake key and fault description", () => {
    const result = repairIntakeSchema.safeParse({
      intakeKey: "not-a-uuid",
      reportedFault: "x",
      currency: "USD",
      customerId: CUSTOMER_ID,
      deviceId: DEVICE_ID,
    });
    expect(result.success).toBe(false);
  });
});

describe("repair details schema", () => {
  it("validates money, currency and dates", () => {
    expect(
      repairDetailsSchema.safeParse({
        reportedFault: "No power",
        estimateAmount: "45.00",
        currency: "ZWG",
        promisedAt: "2026-12-10",
      }).success,
    ).toBe(true);
    expect(
      repairDetailsSchema.safeParse({
        reportedFault: "No power",
        currency: "EUR",
      }).success,
    ).toBe(false);
    expect(
      repairDetailsSchema.safeParse({
        reportedFault: "No power",
        currency: "USD",
        promisedAt: "10/12/2026",
      }).success,
    ).toBe(false);
  });
});

describe("photo validation", () => {
  it("detects real image types from file bytes", () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      detectImageType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(detectImageType(webp)).toBe("image/webp");
  });

  it("rejects non-images disguised with an image name", () => {
    const html = new TextEncoder().encode("<html><script>");
    expect(detectImageType(html)).toBeNull();
    expect(detectImageType(new Uint8Array([]))).toBeNull();
  });

  it("cleans file names", () => {
    expect(cleanFileName("C:\\Users\\me\\IMG_01.jpg")).toBe("IMG_01.jpg");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("<script>.png")).toBe("script.png");
    expect(cleanFileName("")).toBe("photo");
  });
});

describe("formatting", () => {
  it("formats plain dates without shifting the day", () => {
    expect(formatDate("2026-12-05")).toBe("5 Dec 2026");
    expect(formatDate(null)).toBe("—");
  });

  it("formats Zimbabwean phone numbers", () => {
    expect(formatPhone("+263771234567")).toBe("+263 77 123 4567");
    expect(formatPhone("+447700900123")).toBe("+447700900123");
  });
});

describe("repair error messages", () => {
  it("maps database codes to friendly messages", () => {
    expect(
      databaseErrorMessage({ code: "P0001", message: "REPAIR_CLOSED" }),
    ).toMatch(/closed/);
    expect(
      databaseErrorMessage({
        code: "23505",
        message:
          'duplicate key value violates unique constraint "customers_business_phone_key"',
      }),
    ).toBe("A customer with this phone number already exists.");
    expect(databaseErrorMessage({ code: "23503" })).toMatch(/no longer exists/);
  });
});
