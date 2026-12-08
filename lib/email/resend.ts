import "server-only";

/**
 * Minimal Resend client (https://resend.com/docs/api-reference/emails/send-email),
 * using fetch so no extra dependency is needed.
 *
 * Errors are reduced to a short code such as "resend_403_validation_error".
 * Resend's error *message* is never stored or logged: it can contain email
 * addresses.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

export type EmailMessage = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend ignores repeats of the same key for 24 hours. */
  idempotencyKey: string;
};

export type SendResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string; permanent: boolean };

/**
 * 400 / 403 / 422: Resend refused this message (invalid or, while no domain
 * is verified, a recipient other than the Resend account owner). Retrying
 * will not help. Everything else (401 bad key, 429 rate limit, 5xx, network)
 * is retried, so fixing the key or waiting lets queued emails go out.
 */
export function isPermanentStatus(status: number): boolean {
  return status === 400 || status === 403 || status === 422;
}

export async function sendWithResend(
  apiKey: string,
  message: EmailMessage,
): Promise<SendResult> {
  let response: Response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({
        from: message.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      error: timedOut ? "resend_timeout" : "resend_network_error",
      permanent: false,
    };
  }

  const body: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const id =
      body && typeof body === "object" && "id" in body
        ? String(body.id).slice(0, 100)
        : null;
    return { ok: true, id };
  }

  const name =
    body && typeof body === "object" && "name" in body
      ? String(body.name)
          .replace(/[^a-z0-9_]/gi, "")
          .slice(0, 60)
      : "error";
  return {
    ok: false,
    error: `resend_${response.status}_${name}`,
    permanent: isPermanentStatus(response.status),
  };
}
