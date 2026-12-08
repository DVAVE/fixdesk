import { describe, expect, it } from "vitest";

import {
  isPaymentKind,
  isPaymentMethod,
  PAYMENT_KIND_LABELS,
  PAYMENT_KINDS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
} from "@/features/payments/constants";
import {
  recordPaymentSchema,
  voidPaymentSchema,
} from "@/features/payments/schemas";
import { REPAIR_STATUSES } from "@/features/repairs/status";
import {
  CUSTOMER_STATUS_DESCRIPTIONS,
  CUSTOMER_STATUS_LABELS,
  isTrackingToken,
  PROGRESS_STEPS,
  progressStep,
  trackingLinkAllowed,
  trackingShareMessage,
  whatsAppUrl,
} from "@/features/tracking/constants";
import { trackingResponseSchema } from "@/features/tracking/schemas";
import { clientKey, createRateLimiter } from "@/lib/rate-limit";
import { databaseErrorMessage } from "@/lib/supabase/errors";

const UUID = "3f1c2a9e-8b7d-4c6e-9f0a-1b2c3d4e5f60";
const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJ-_01234";

describe("rate limiter", () => {
  it("allows up to the limit per window, then refuses with a retry time", () => {
    const check = createRateLimiter({ limit: 3, windowMs: 60_000 });
    expect(check("a", 0)).toEqual({ allowed: true, remaining: 2 });
    check("a", 1);
    expect(check("a", 2)).toEqual({ allowed: true, remaining: 0 });
    expect(check("a", 30_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 30,
    });
    // Other clients are counted separately.
    expect(check("b", 30_000).allowed).toBe(true);
  });

  it("starts a new window once the old one has passed", () => {
    const check = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(check("a", 0).allowed).toBe(true);
    expect(check("a", 999).allowed).toBe(false);
    expect(check("a", 1000).allowed).toBe(true);
  });

  it("stays within its memory bound", () => {
    const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    check("a", 0);
    check("b", 0);
    check("c", 0); // evicts "a", the oldest
    expect(check("a", 1).allowed).toBe(true);
  });

  it("keys on the first forwarded address", () => {
    expect(
      clientKey(new Headers({ "x-forwarded-for": "41.1.2.3, 10.0.0.1" })),
    ).toBe("41.1.2.3");
    expect(clientKey(new Headers({ "x-real-ip": "41.9.9.9" }))).toBe(
      "41.9.9.9",
    );
    expect(clientKey(new Headers())).toBe("unknown");
  });
});

describe("tracking wording", () => {
  it("has a customer label and description for every repair status", () => {
    for (const status of REPAIR_STATUSES) {
      expect(CUSTOMER_STATUS_LABELS[status]).toBeTruthy();
      expect(CUSTOMER_STATUS_DESCRIPTIONS[status]).toBeTruthy();
    }
  });

  it("maps statuses onto the simplified progress steps", () => {
    expect(progressStep("received")).toBe(0);
    expect(progressStep("awaiting_approval")).toBe(1);
    expect(progressStep("awaiting_parts")).toBe(2);
    expect(progressStep("ready_for_collection")).toBe(3);
    expect(progressStep("collected")).toBe(PROGRESS_STEPS.length - 1);
    expect(progressStep("cancelled")).toBeNull();
  });

  it("recognises only well-formed tokens", () => {
    expect(isTrackingToken(TOKEN)).toBe(true);
    expect(isTrackingToken(TOKEN.slice(1))).toBe(false);
    expect(isTrackingToken(`${TOKEN.slice(1)}=`)).toBe(false);
    expect(isTrackingToken(`${TOKEN.slice(1)}/`)).toBe(false);
  });

  it("allows new links until 14 days after a repair closes", () => {
    const closed = "2026-12-01T10:00:00Z";
    const day = 86_400_000;
    const closedMs = Date.parse(closed);
    expect(trackingLinkAllowed(null)).toBe(true);
    expect(trackingLinkAllowed(closed, closedMs + 13 * day)).toBe(true);
    expect(trackingLinkAllowed(closed, closedMs + 14 * day)).toBe(false);
  });

  it("builds WhatsApp links from E.164 numbers", () => {
    expect(whatsAppUrl("+263771234567", "Hi & bye")).toBe(
      "https://wa.me/263771234567?text=Hi%20%26%20bye",
    );
    expect(whatsAppUrl(null, "Hi")).toBe("https://wa.me/?text=Hi");
  });

  it("writes a share message with the first name, reference and link", () => {
    const message = trackingShareMessage({
      customerName: "  Tendai  Moyo ",
      businessName: "QuickFix",
      reference: "FD-00012",
      url: "https://app.example/track/x",
    });
    expect(message).toContain("Hello Tendai, this is QuickFix.");
    expect(message).toContain("FD-00012");
    expect(message).toContain("https://app.example/track/x");
  });
});

describe("tracking response", () => {
  const business = {
    name: "QuickFix",
    phone: "+263771234567",
    city: "Harare",
    address: null,
  };

  it("parses every state the database function returns", () => {
    expect(trackingResponseSchema.parse({ state: "not_found" })).toEqual({
      state: "not_found",
    });
    expect(
      trackingResponseSchema.parse({ state: "revoked", business }).state,
    ).toBe("revoked");

    const ok = trackingResponseSchema.parse({
      state: "ok",
      expires_at: "2027-03-01T10:00:00+00:00",
      business,
      repair: {
        reference: "FD-00001",
        status: "in_repair",
        reported_fault: "Cracked screen",
        device_type: "phone",
        device_brand: "Samsung",
        device_model: "A54",
        estimate_amount: "80.00",
        currency: "USD",
        promised_at: "2026-12-10",
        received_at: "2026-12-06T08:00:00+00:00",
        completed_at: null,
        collected_at: null,
      },
      balance: { net_paid: "30.00", balance_due: "50.00" },
      deposit: { required: "30.00", outstanding: null },
      payment_options: {
        pesepay: true,
        methods: [
          {
            method: "ecocash",
            account_name: "Phone Clinic",
            account_number: "0771234567",
            bank_name: null,
            branch: null,
            instructions: null,
          },
        ],
      },
      payment_notices: [
        {
          method: "ecocash",
          amount: "30.00",
          status: "confirmed",
          review_note: null,
          created_at: "2026-12-06T08:04:00+00:00",
        },
      ],
      payments: [
        {
          kind: "deposit",
          method: "ecocash",
          amount: "30.00",
          recorded_at: "2026-12-06T08:05:00+00:00",
        },
      ],
      history: [{ status: "received", at: "2026-12-06T08:00:00+00:00" }],
      updates: [],
      photos: [],
    });
    expect(ok.state).toBe("ok");
  });

  it("rejects unexpected shapes instead of rendering them", () => {
    expect(
      trackingResponseSchema.safeParse({ state: "ok", business }).success,
    ).toBe(false);
    expect(trackingResponseSchema.safeParse({ state: "weird" }).success).toBe(
      false,
    );
  });
});

describe("payment form", () => {
  const valid = {
    repairJobId: UUID,
    paymentKey: UUID,
    kind: "deposit",
    method: "ecocash",
    amount: "1,250.50",
    reference: "  MP123  ",
    notes: "",
  };

  it("normalises the amount and optional fields", () => {
    const parsed = recordPaymentSchema.parse(valid);
    expect(parsed.amount).toBe("1250.50");
    expect(parsed.reference).toBe("MP123");
    expect(parsed.notes).toBeUndefined();
  });

  it("rejects zero, negative, sub-cent and missing amounts", () => {
    for (const amount of ["0", "0.00", "-5", "10.005", "", "abc"]) {
      expect(
        recordPaymentSchema.safeParse({ ...valid, amount }).success,
        amount,
      ).toBe(false);
    }
  });

  it("rejects unknown kinds and methods and a missing payment key", () => {
    expect(
      recordPaymentSchema.safeParse({ ...valid, kind: "gift" }).success,
    ).toBe(false);
    expect(
      recordPaymentSchema.safeParse({ ...valid, method: "bitcoin" }).success,
    ).toBe(false);
    expect(
      recordPaymentSchema.safeParse({ ...valid, paymentKey: "" }).success,
    ).toBe(false);
  });

  it("requires a real reason to void", () => {
    expect(
      voidPaymentSchema.safeParse({ paymentId: UUID, reason: "  ab " }).success,
    ).toBe(false);
    expect(
      voidPaymentSchema.safeParse({ paymentId: UUID, reason: "Entered twice" })
        .success,
    ).toBe(true);
  });

  it("labels every payment kind and method", () => {
    for (const kind of PAYMENT_KINDS) {
      expect(PAYMENT_KIND_LABELS[kind]).toBeTruthy();
      expect(isPaymentKind(kind)).toBe(true);
    }
    for (const method of PAYMENT_METHODS) {
      expect(PAYMENT_METHOD_LABELS[method]).toBeTruthy();
      expect(isPaymentMethod(method)).toBe(true);
    }
    expect(isPaymentKind("all")).toBe(false);
    expect(isPaymentMethod(undefined)).toBe(false);
  });

  it("explains payment rule violations in plain language", () => {
    for (const code of [
      "PAYMENT_EXCEEDS_BALANCE",
      "REFUND_EXCEEDS_PAID",
      "REPAIR_CANCELLED",
      "DUPLICATE_PAYMENT_REFERENCE",
      "PAYMENT_VOIDED",
      "VOID_BREAKS_BALANCE",
      "CURRENCY_LOCKED",
      "ESTIMATE_BELOW_PAID",
    ]) {
      const message = databaseErrorMessage({ code: "P0001", message: code });
      expect(message).not.toMatch(/something went wrong/i);
      expect(message).not.toContain(code);
    }
    expect(
      databaseErrorMessage({
        code: "23505",
        message:
          'duplicate key value violates unique constraint "payments_reference_key"',
      }),
    ).toMatch(/already recorded/);
  });
});
