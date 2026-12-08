import "server-only";

import { createCipheriv, createDecipheriv } from "node:crypto";

import { amountToCents } from "@/lib/money";

/**
 * Pesepay client (redirect checkout), following the protocol used by
 * Pesepay's official SDKs:
 *
 *  - every request/response body is {"payload": <base64 AES-256-CBC>},
 *    encrypted with the shop's 32-character encryption key, the IV being
 *    the first 16 characters of that key (PKCS#7 padding);
 *  - the integration key is sent in the "authorization" header;
 *  - POST  /v1/payments/initiate                    -> redirectUrl, referenceNumber, pollUrl
 *  - GET   /v1/payments/check-payment?referenceNumber=...  -> transactionStatus
 *
 * VERIFICATION STATUS: written against the SDK protocol and unit-tested with
 * a simulated Pesepay. It has not yet processed a real payment; confirm with
 * one small live payment before relying on it (see README).
 *
 * Never log keys, payloads or Pesepay's raw messages.
 */

export const PESEPAY_BASE_URL = "https://api.pesepay.com/api/payments-engine";
const TIMEOUT_MS = 15_000;

export type PesepayCredentials = {
  integrationKey: string;
  encryptionKey: string;
};

export function encryptPayload(plain: string, encryptionKey: string): string {
  const key = Buffer.from(encryptionKey, "utf8");
  const iv = Buffer.from(encryptionKey.slice(0, 16), "utf8");
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString(
    "base64",
  );
}

export function decryptPayload(payload: string, encryptionKey: string): string {
  const key = Buffer.from(encryptionKey, "utf8");
  const iv = Buffer.from(encryptionKey.slice(0, 16), "utf8");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([
    decipher.update(Buffer.from(payload, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export type PesepayError = {
  ok: false;
  /** Short code for logs and the database, e.g. "pesepay_http_401". */
  error: string;
};

async function call(
  credentials: PesepayCredentials,
  url: string,
  init: { method: "GET" | "POST"; body?: unknown },
): Promise<{ ok: true; data: Record<string, unknown> } | PesepayError> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        authorization: credentials.integrationKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body:
        init.body === undefined
          ? undefined
          : JSON.stringify({
              payload: encryptPayload(
                JSON.stringify(init.body),
                credentials.encryptionKey,
              ),
            }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      error: timedOut ? "pesepay_timeout" : "pesepay_network_error",
    };
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, error: `pesepay_http_${response.status}` };
  }
  const payload =
    body && typeof body === "object" && "payload" in body
      ? (body as { payload: unknown }).payload
      : null;
  if (typeof payload !== "string") {
    return { ok: false, error: "pesepay_bad_response" };
  }
  try {
    const data: unknown = JSON.parse(
      decryptPayload(payload, credentials.encryptionKey),
    );
    if (!data || typeof data !== "object") {
      return { ok: false, error: "pesepay_bad_response" };
    }
    return { ok: true, data: data as Record<string, unknown> };
  } catch {
    // Wrong encryption key, or Pesepay changed its format.
    return { ok: false, error: "pesepay_decrypt_failed" };
  }
}

const str = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : null;

export type InitiateInput = {
  amount: string;
  currency: "USD" | "ZWG";
  reason: string;
  /** Our transaction id, echoed back by Pesepay. */
  merchantReference: string;
  returnUrl: string;
  resultUrl: string;
};

export type InitiateResult =
  | {
      ok: true;
      redirectUrl: string;
      referenceNumber: string;
      pollUrl: string | null;
    }
  | PesepayError;

export async function initiatePayment(
  credentials: PesepayCredentials,
  input: InitiateInput,
): Promise<InitiateResult> {
  const result = await call(
    credentials,
    `${PESEPAY_BASE_URL}/v1/payments/initiate`,
    {
      method: "POST",
      body: {
        amountDetails: {
          amount: Number(input.amount),
          currencyCode: input.currency,
        },
        merchantReference: input.merchantReference,
        reasonForPayment: input.reason.slice(0, 100),
        resultUrl: input.resultUrl,
        returnUrl: input.returnUrl,
      },
    },
  );
  if (!result.ok) return result;

  const redirectUrl = str(result.data.redirectUrl);
  const referenceNumber = str(result.data.referenceNumber);
  if (!redirectUrl || !referenceNumber || !isHttpsUrl(redirectUrl)) {
    return { ok: false, error: "pesepay_bad_response" };
  }
  return {
    ok: true,
    redirectUrl,
    referenceNumber,
    pollUrl: str(result.data.pollUrl),
  };
}

export type PesepayStatus = "success" | "pending" | "failed" | "cancelled";

/** Maps Pesepay's transactionStatus to ours. Unknown values stay pending. */
export function mapTransactionStatus(value: unknown): PesepayStatus {
  const status = typeof value === "string" ? value.toUpperCase() : "";
  if (status === "SUCCESS") return "success";
  if (status === "CANCELLED") return "cancelled";
  if (
    [
      "FAILED",
      "DECLINED",
      "ERROR",
      "TIME_OUT",
      "TIMED_OUT",
      "REVERSED",
    ].includes(status)
  ) {
    return "failed";
  }
  return "pending";
}

export type CheckResult =
  | {
      ok: true;
      status: PesepayStatus;
      /** As reported by Pesepay, for comparing with what we asked for. */
      amount: string | null;
      currency: string | null;
      merchantReference: string | null;
    }
  | PesepayError;

export async function checkPayment(
  credentials: PesepayCredentials,
  referenceNumber: string,
): Promise<CheckResult> {
  const url = `${PESEPAY_BASE_URL}/v1/payments/check-payment?referenceNumber=${encodeURIComponent(referenceNumber)}`;
  const result = await call(credentials, url, { method: "GET" });
  if (!result.ok) return result;

  const details =
    result.data.amountDetails && typeof result.data.amountDetails === "object"
      ? (result.data.amountDetails as Record<string, unknown>)
      : {};
  const rawAmount = details.amount ?? result.data.amount;
  return {
    ok: true,
    status: mapTransactionStatus(result.data.transactionStatus),
    amount:
      typeof rawAmount === "number" || typeof rawAmount === "string"
        ? String(rawAmount)
        : null,
    currency: str(details.currencyCode) ?? str(result.data.currencyCode),
    merchantReference: str(result.data.merchantReference),
  };
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Amount strings like "40", "40.0", "40.00" compared in cents. */
export function sameAmount(a: string, b: string): boolean {
  try {
    return amountToCents(a) === amountToCents(b);
  } catch {
    return false;
  }
}
