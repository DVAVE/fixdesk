import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { escapeHtml, renderStatusEmail } = await import("@/lib/email/templates");
const { isPermanentStatus, sendWithResend } =
  await import("@/lib/email/resend");
const { DEFAULT_EMAIL_FROM, getEmailConfig } =
  await import("@/lib/email/config");

const base = {
  recipientName: "Rudo Chikwanha",
  businessName: "Phone Clinic",
  businessPhone: "+263771999000",
  reference: "FD-00001",
  deviceBrand: "Tecno",
  deviceModel: "Spark 20",
  status: "ready_for_collection" as const,
  repairUrl: "https://fixdesk.example/my-repairs/abc",
  settingsUrl: "https://fixdesk.example/my-repairs#email-updates",
};

describe("status email", () => {
  it("uses the customer-facing status and links to the repair", () => {
    const email = renderStatusEmail(base);
    expect(email.subject).toBe("Repair FD-00001: Ready for collection");
    expect(email.text).toContain("Hi Rudo,");
    expect(email.text).toContain("Status: Ready for collection");
    expect(email.text).toContain(base.repairUrl);
    expect(email.text).toContain(base.settingsUrl);
    expect(email.html).toContain(`href="${base.repairUrl}"`);
    expect(email.html).toContain("Turn off email updates");
  });

  it("escapes shop-entered text in the HTML", () => {
    const email = renderStatusEmail({
      ...base,
      businessName: `<script>alert("x")</script> & Co`,
      deviceModel: `"><img src=x>`,
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img src=x>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("&amp; Co");
  });

  it("keeps subjects on one line", () => {
    const email = renderStatusEmail({ ...base, reference: "FD-1\r\nBcc: x" });
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it("escapes every HTML special character", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});

describe("Resend client", () => {
  afterEach(() => vi.unstubAllGlobals());

  const message = {
    from: DEFAULT_EMAIL_FROM,
    to: "someone@example.com",
    subject: "s",
    html: "<p>h</p>",
    text: "t",
    idempotencyKey: "fixdesk-status-1",
  };

  it("classifies refusals as permanent and outages as retryable", () => {
    expect(isPermanentStatus(403)).toBe(true);
    expect(isPermanentStatus(422)).toBe(true);
    expect(isPermanentStatus(401)).toBe(false);
    expect(isPermanentStatus(429)).toBe(false);
    expect(isPermanentStatus(500)).toBe(false);
  });

  it("returns the message id and sends the idempotency key", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ id: "msg_123" }, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendWithResend("re_test", message)).toEqual({
      ok: true,
      id: "msg_123",
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(
      "fixdesk-status-1",
    );
  });

  it("reduces errors to a short code without Resend's message", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json(
        {
          statusCode: 403,
          name: "validation_error",
          message: "You can only send testing emails to owner@example.com",
        },
        { status: 403 },
      ),
    );
    const result = await sendWithResend("re_test", message);
    expect(result).toEqual({
      ok: false,
      error: "resend_403_validation_error",
      permanent: true,
    });
    expect(JSON.stringify(result)).not.toContain("@");
  });

  it("treats network failures as retryable", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect(await sendWithResend("re_test", message)).toEqual({
      ok: false,
      error: "resend_network_error",
      permanent: false,
    });
  });
});

describe("email config", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off without a key or when disabled", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(getEmailConfig()).toBeNull();
    vi.stubEnv("RESEND_API_KEY", "re_x");
    vi.stubEnv("EMAIL_DELIVERY", "off");
    expect(getEmailConfig()).toBeNull();
  });

  it("defaults to Resend's test sender", () => {
    vi.stubEnv("RESEND_API_KEY", "re_x");
    vi.stubEnv("EMAIL_DELIVERY", "");
    vi.stubEnv("EMAIL_FROM", "");
    expect(getEmailConfig()).toEqual({
      apiKey: "re_x",
      from: DEFAULT_EMAIL_FROM,
    });
  });
});
