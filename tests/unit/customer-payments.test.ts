import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  PESEPAY_BASE_URL,
  checkPayment,
  decryptPayload,
  encryptPayload,
  initiatePayment,
  mapTransactionStatus,
  sameAmount,
} = await import("@/lib/pesepay/client");
const { amountRemaining } = await import("@/lib/money");
const { paymentNoticeSchema, paymentTargetSchema, startOnlinePaymentSchema } =
  await import("@/features/customer-payments/schemas");
const { isPositiveAmount } =
  await import("@/features/customer-payments/constants");
const { pesepaySettingsSchema, paymentMethodDetailsSchema } =
  await import("@/features/payment-settings/schemas");
const { isPreRepairStatus } = await import("@/features/repairs/status");

// Test keys only (not real Pesepay keys).
const credentials = {
  integrationKey: "test-integration-1234",
  encryptionKey: "0123456789abcdef0123456789abcdef",
};

/** A pretend Pesepay that answers with an encrypted payload. */
function mockPesepay(reply: Record<string, unknown>, status = 200) {
  const fetchMock = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          payload: encryptPayload(
            JSON.stringify(reply),
            credentials.encryptionKey,
          ),
        }),
        { status },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Pesepay payload encryption", () => {
  it("round-trips JSON with AES-256-CBC", () => {
    const plain = JSON.stringify({ amount: 25.5, note: "Repair FD-00001" });
    const encrypted = encryptPayload(plain, credentials.encryptionKey);
    expect(encrypted).not.toContain("FD-00001");
    expect(decryptPayload(encrypted, credentials.encryptionKey)).toBe(plain);
  });

  it("fails with the wrong key", () => {
    const encrypted = encryptPayload("{}", credentials.encryptionKey);
    expect(() =>
      decryptPayload(encrypted, "ffffffffffffffffffffffffffffffff"),
    ).toThrow();
  });
});

describe("initiatePayment", () => {
  const input = {
    amount: "25.50",
    currency: "USD" as const,
    reason: "Repair FD-00001 at Phone Clinic",
    merchantReference: "tx-1",
    returnUrl: "https://fixdesk.example/pay/tx-1",
    resultUrl: "https://fixdesk.example/api/pesepay/result?transaction=tx-1",
  };

  it("sends an encrypted request and returns the checkout page", async () => {
    const fetchMock = mockPesepay({
      redirectUrl: "https://pay.pesepay.com/checkout/abc",
      referenceNumber: "20261208-1",
      pollUrl: "https://api.pesepay.com/poll/abc",
    });
    const result = await initiatePayment(credentials, input);
    expect(result).toEqual({
      ok: true,
      redirectUrl: "https://pay.pesepay.com/checkout/abc",
      referenceNumber: "20261208-1",
      pollUrl: "https://api.pesepay.com/poll/abc",
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`${PESEPAY_BASE_URL}/v1/payments/initiate`);
    const headers = init!.headers as Record<string, string>;
    expect(headers.authorization).toBe(credentials.integrationKey);
    const sent = JSON.parse(
      decryptPayload(
        JSON.parse(init!.body as string).payload,
        credentials.encryptionKey,
      ),
    );
    expect(sent).toMatchObject({
      amountDetails: { amount: 25.5, currencyCode: "USD" },
      merchantReference: "tx-1",
      returnUrl: input.returnUrl,
      resultUrl: input.resultUrl,
    });
  });

  it("refuses a non-https checkout page", async () => {
    mockPesepay({ redirectUrl: "javascript:alert(1)", referenceNumber: "1" });
    expect(await initiatePayment(credentials, input)).toEqual({
      ok: false,
      error: "pesepay_bad_response",
    });
  });

  it("reports HTTP errors with a short code", async () => {
    mockPesepay({}, 401);
    expect(await initiatePayment(credentials, input)).toEqual({
      ok: false,
      error: "pesepay_http_401",
    });
  });

  it("reports a network failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    expect(await initiatePayment(credentials, input)).toEqual({
      ok: false,
      error: "pesepay_network_error",
    });
  });

  it("reports an undecryptable reply (wrong key)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ payload: "bm90IGVuY3J5cHRlZA==" })),
      ),
    );
    expect(await initiatePayment(credentials, input)).toEqual({
      ok: false,
      error: "pesepay_decrypt_failed",
    });
  });
});

describe("checkPayment", () => {
  it("reads status, amount, currency and reference", async () => {
    const fetchMock = mockPesepay({
      transactionStatus: "SUCCESS",
      amountDetails: { amount: 25.5, currencyCode: "USD" },
      merchantReference: "tx-1",
    });
    expect(await checkPayment(credentials, "ref/1")).toEqual({
      ok: true,
      status: "success",
      amount: "25.5",
      currency: "USD",
      merchantReference: "tx-1",
    });
    expect(fetchMock.mock.calls[0]![0]).toBe(
      `${PESEPAY_BASE_URL}/v1/payments/check-payment?referenceNumber=ref%2F1`,
    );
  });

  it("maps Pesepay statuses, keeping unknown ones pending", () => {
    expect(mapTransactionStatus("SUCCESS")).toBe("success");
    expect(mapTransactionStatus("CANCELLED")).toBe("cancelled");
    expect(mapTransactionStatus("FAILED")).toBe("failed");
    expect(mapTransactionStatus("TIME_OUT")).toBe("failed");
    expect(mapTransactionStatus("PROCESSING")).toBe("pending");
    expect(mapTransactionStatus(undefined)).toBe("pending");
  });

  it("compares amounts exactly in cents", () => {
    expect(sameAmount("25.5", "25.50")).toBe(true);
    expect(sameAmount("40", "40.00")).toBe(true);
    expect(sameAmount("25.49", "25.50")).toBe(false);
    expect(sameAmount("abc", "25.50")).toBe(false);
  });
});

describe("customer payment input", () => {
  const token = "a".repeat(43);

  it("accepts a tracking link or an account repair as the target", () => {
    expect(paymentTargetSchema.safeParse({ via: "link", token }).success).toBe(
      true,
    );
    expect(
      paymentTargetSchema.safeParse({
        via: "account",
        repairJobId: "00000000-0000-4000-8000-000000000000",
      }).success,
    ).toBe(true);
    expect(
      paymentTargetSchema.safeParse({ via: "link", token: "short" }).success,
    ).toBe(false);
  });

  it("needs a positive amount to pay online", () => {
    const target = { via: "link", token };
    expect(
      startOnlinePaymentSchema.safeParse({ target, amount: "0" }).success,
    ).toBe(false);
    const ok = startOnlinePaymentSchema.safeParse({ target, amount: "1,250" });
    expect(ok.success && ok.data.amount).toBe("1250");
  });

  it("needs a method, amount and transaction reference for I've paid", () => {
    const result = paymentNoticeSchema.safeParse({
      method: "cash",
      amount: "",
      reference: "",
    });
    expect(result.success).toBe(false);
    const fields = result.error!.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(
      expect.arrayContaining(["method", "amount", "reference"]),
    );
    expect(
      paymentNoticeSchema.safeParse({
        method: "ecocash",
        amount: "20",
        reference: "MP261208.1234",
      }).success,
    ).toBe(true);
  });

  it("detects amounts above zero without float maths", () => {
    expect(isPositiveAmount("0.00")).toBe(false);
    expect(isPositiveAmount("-5.00")).toBe(false);
    expect(isPositiveAmount(null)).toBe(false);
    expect(isPositiveAmount("0.01")).toBe(true);
  });
});

describe("deposit maths", () => {
  it("returns what is left of the deposit, or null", () => {
    expect(amountRemaining("50", "20")).toBe("30.00");
    expect(amountRemaining("50.00", "50")).toBeNull();
    expect(amountRemaining("50", "60.5")).toBeNull();
    expect(amountRemaining("50", "-10.00")).toBe("60.00");
    expect(amountRemaining("0.30", "0.10")).toBe("0.20");
  });

  it("mirrors the database's pre-repair statuses", () => {
    expect(isPreRepairStatus("received")).toBe(true);
    expect(isPreRepairStatus("awaiting_approval")).toBe(true);
    expect(isPreRepairStatus("in_repair")).toBe(false);
    expect(isPreRepairStatus("cancelled")).toBe(false);
  });
});

describe("shop payment settings input", () => {
  it("needs the bank name for bank transfers only", () => {
    const base = { accountName: "Phone Clinic", accountNumber: "0771234567" };
    expect(
      paymentMethodDetailsSchema.safeParse({ ...base, method: "ecocash" })
        .success,
    ).toBe(true);
    const bank = paymentMethodDetailsSchema.safeParse({
      ...base,
      method: "bank_transfer",
    });
    expect(bank.success).toBe(false);
    expect(bank.error!.issues[0]!.path).toEqual(["bankName"]);
  });

  it("checks Pesepay key shapes and treats blank keys as keep", () => {
    expect(
      pesepaySettingsSchema.safeParse({
        enabled: true,
        integrationKey: "",
        encryptionKey: "",
      }).data,
    ).toEqual({
      enabled: true,
      integrationKey: undefined,
      encryptionKey: undefined,
    });
    expect(
      pesepaySettingsSchema.safeParse({ enabled: true, encryptionKey: "short" })
        .success,
    ).toBe(false);
    expect(
      pesepaySettingsSchema.safeParse({
        enabled: true,
        integrationKey: "bad key!",
      }).success,
    ).toBe(false);
    expect(
      pesepaySettingsSchema.safeParse({
        enabled: false,
        integrationKey: credentials.integrationKey,
        encryptionKey: credentials.encryptionKey,
      }).success,
    ).toBe(true);
  });
});
