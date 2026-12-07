import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  VALID_ORG,
  cleanup,
  createAdminClient,
  createAnonClient,
  createTestUser,
  type TestUser,
  type TypedClient,
} from "./helpers";

/**
 * Phase 5 tests: tracking links and payments (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A
 *   cara   staff member of A (records payments, cannot void them)
 *   bob    owns repair business B (tries to reach A's data)
 *   sam    owns supplier S
 *   anon   a signed-out visitor holding (or guessing) a tracking link
 */

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

let admin: TypedClient;
let anon: TypedClient;
let alice: TestUser;
let cara: TestUser;
let bob: TestUser;
let sam: TestUser;
let businessA: string;

type TrackingLink = {
  tracking_link_id: string;
  tracking_token: string;
  link_expires_at: string;
};

type Tracking = {
  state: string;
  business?: { name: string; phone: string };
  repair?: { reference: string; status: string; estimate_amount: string };
  balance?: { net_paid: string; balance_due: string | null };
  payments?: { kind: string; amount: string }[];
  updates?: { body: string }[];
  photos?: unknown[];
  history?: { status: string }[];
};

async function registerBusiness(user: TestUser, name: string) {
  const { data, error } = await user.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: name,
  });
  if (error || !data) throw new Error(`register_business: ${error?.message}`);
  return data;
}

async function newRepair(
  client: TypedClient,
  phone: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const { data, error } = await client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Phone does not charge",
      p_customer_full_name: "Tendai Secretname",
      p_customer_phone: phone,
      p_device_type: "phone",
      p_device_brand: "Samsung",
      p_device_model: "Galaxy A54",
      p_device_serial_number: "SERIAL-SECRET-123",
      ...extra,
    } as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return (data as { repair_job_id: string }).repair_job_id;
}

async function createLink(client: TypedClient, repairJobId: string) {
  const { data, error } = await client
    .rpc("create_tracking_link", { p_repair_job_id: repairJobId })
    .single();
  if (error || !data) throw new Error(`create link: ${error?.message}`);
  return data as TrackingLink;
}

async function track(token: string): Promise<Tracking> {
  const { data, error } = await anon.rpc("get_repair_tracking", {
    p_token: token,
  });
  if (error) throw new Error(`track: ${error.message}`);
  return data as unknown as Tracking;
}

function pay(
  client: TypedClient,
  repairJobId: string,
  amount: number,
  options: {
    kind?: "deposit" | "payment" | "refund";
    method?: "cash" | "ecocash" | "card";
    reference?: string;
    notes?: string;
    key?: string;
  } = {},
) {
  return client
    .rpc("record_payment", {
      p_repair_job_id: repairJobId,
      p_payment_key: options.key ?? randomUUID(),
      p_kind: options.kind ?? "payment",
      p_method: options.method ?? "cash",
      p_amount: amount,
      p_reference: options.reference,
      p_notes: options.notes,
    })
    .single();
}

async function balance(repairJobId: string) {
  const { data, error } = await alice.client
    .from("repair_balances")
    .select(
      "net_paid:net_paid::text, balance_due:balance_due::text, payment_count",
    )
    .eq("repair_job_id", repairJobId)
    .single();
  if (error || !data) throw new Error(`balance: ${error?.message}`);
  return data;
}

async function advance(repairJobId: string, path: string[]) {
  for (let i = 1; i < path.length; i++) {
    const { error } = await alice.client.rpc("change_repair_status", {
      p_repair_job_id: repairJobId,
      p_expected_status: path[i - 1] as never,
      p_new_status: path[i] as never,
    });
    if (error) throw new Error(`status ${path[i]}: ${error.message}`);
  }
}

beforeAll(async () => {
  admin = createAdminClient();
  anon = createAnonClient();
  alice = await createTestUser(admin, "pay-alice");
  cara = await createTestUser(admin, "pay-cara");
  bob = await createTestUser(admin, "pay-bob");
  sam = await createTestUser(admin, "pay-sam");

  businessA = await registerBusiness(alice, "RLS Payments Business A");
  await registerBusiness(bob, "RLS Payments Business B");
  const { error } = await sam.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: "RLS Payments Supplier S",
  });
  if (error) throw new Error(`register_supplier: ${error.message}`);

  // There is no staff-invite flow yet, so the membership is created directly.
  const { error: staffError } = await admin
    .from("business_members")
    .insert({ business_id: businessA, user_id: cara.id, role: "staff" });
  if (staffError) throw new Error(`staff member: ${staffError.message}`);
});

afterAll(async () => {
  if (!admin) return;
  // Business deletion cascades to repairs, payments and tracking links.
  await cleanup(admin, [alice, cara, bob, sam].filter(Boolean));
});

// -----------------------------------------------------------------------------
// Tracking links
// -----------------------------------------------------------------------------
describe("tracking links", () => {
  let repair: string;
  let link: TrackingLink;

  beforeAll(async () => {
    repair = await newRepair(alice.client, "+263772000001", {
      p_estimate_amount: 80,
      p_intake_condition: "SECRET-CONDITION scratched back",
    });
    // Material that must never reach the public page.
    await alice.client
      .from("repair_jobs")
      .update({ diagnosis: "SECRET-DIAGNOSIS charging port" })
      .eq("id", repair);
    await alice.client.from("repair_notes").insert([
      {
        business_id: businessA,
        repair_job_id: repair,
        visibility: "internal",
        body: "SECRET-INTERNAL-NOTE customer was rude",
      },
      {
        business_id: businessA,
        repair_job_id: repair,
        visibility: "customer",
        body: "Your replacement port has arrived.",
      },
    ]);
    const { error } = await alice.client.rpc("change_repair_status", {
      p_repair_job_id: repair,
      p_expected_status: "received",
      p_new_status: "diagnosing",
      p_note: "SECRET-STATUS-NOTE",
    });
    if (error) throw new Error(error.message);
    const paid = await pay(alice.client, repair, 30, {
      kind: "deposit",
      method: "ecocash",
      reference: "SECRET-REF-1",
      notes: "SECRET-PAYMENT-NOTE",
    });
    if (paid.error) throw new Error(paid.error.message);

    link = await createLink(alice.client, repair);
  });

  it("returns a 256-bit URL-safe token once and stores only its hash", async () => {
    expect(link.tracking_token).toMatch(TOKEN_PATTERN);
    const days =
      (new Date(link.link_expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89);
    expect(days).toBeLessThanOrEqual(90);

    const visible = await alice.client
      .from("tracking_links")
      .select("id, revoked_at, view_count")
      .eq("id", link.tracking_link_id)
      .single();
    expect(visible.data?.revoked_at).toBeNull();

    // The hash column is not readable through the API at all.
    const hash = await alice.client
      .from("tracking_links")
      .select("token_hash" as "id")
      .eq("id", link.tracking_link_id);
    expect(hash.error?.code).toBe("42501");

    // The stored hash is the SHA-256 of the token, not the token.
    const stored = await admin
      .from("tracking_links")
      .select("token_hash")
      .eq("id", link.tracking_link_id)
      .single();
    expect(stored.data?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.data?.token_hash).not.toContain(link.tracking_token);
  });

  it("shows customer-safe details to anyone with the token", async () => {
    const result = await track(link.tracking_token);
    expect(result.state).toBe("ok");
    expect(result.business?.name).toBe("RLS Payments Business A");
    expect(result.repair?.status).toBe("diagnosing");
    expect(result.repair?.estimate_amount).toBe("80.00");
    expect(result.balance).toEqual({ net_paid: "30.00", balance_due: "50.00" });
    expect(result.payments).toHaveLength(1);
    expect(result.updates?.map((u) => u.body)).toEqual([
      "Your replacement port has arrived.",
    ]);
    expect(result.history?.map((h) => h.status)).toEqual([
      "received",
      "diagnosing",
    ]);
  });

  it("never exposes customer details, internal notes or payment details", async () => {
    const json = JSON.stringify(await track(link.tracking_token));
    for (const secret of [
      "Secretname",
      "+263772000001",
      "SERIAL-SECRET",
      "SECRET-CONDITION",
      "SECRET-DIAGNOSIS",
      "SECRET-INTERNAL-NOTE",
      "SECRET-STATUS-NOTE",
      "SECRET-REF-1",
      "SECRET-PAYMENT-NOTE",
      alice.email,
      "RLS Test",
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("counts views", async () => {
    const { data } = await alice.client
      .from("tracking_links")
      .select("view_count, last_viewed_at")
      .eq("id", link.tracking_link_id)
      .single();
    // Counted per visit: repeat loads within 30 minutes count once.
    expect(data?.view_count).toBe(1);
    expect(data?.last_viewed_at).not.toBeNull();
  });

  it("returns nothing for unknown or malformed tokens", async () => {
    const unknown = "A".repeat(43);
    expect(await track(unknown)).toEqual({ state: "not_found" });
    expect(await track("short")).toEqual({ state: "not_found" });
    expect(await track(`${link.tracking_token}x`)).toEqual({
      state: "not_found",
    });
    expect(await track("' or 1=1 --")).toEqual({ state: "not_found" });
  });

  it("keeps signed-out visitors away from the tables and management functions", async () => {
    const links = await anon.from("tracking_links").select("id");
    expect(links.error?.code).toBe("42501");
    const payments = await anon.from("payments").select("id");
    expect(payments.error?.code).toBe("42501");
    const balances = await anon.from("repair_balances").select("net_paid");
    expect(balances.error?.code).toBe("42501");

    const create = await anon.rpc("create_tracking_link", {
      p_repair_job_id: repair,
    });
    expect(create.error?.code).toBe("42501");
    const record = await pay(anon, repair, 1);
    expect(record.error?.code).toBe("42501");
  });

  it("stops other businesses and suppliers from creating, seeing or revoking links", async () => {
    for (const outsider of [bob, sam]) {
      const create = await outsider.client.rpc("create_tracking_link", {
        p_repair_job_id: repair,
      });
      expect(create.error?.message).toBe("NOT_FOUND");
      const revoke = await outsider.client.rpc("revoke_tracking_link", {
        p_tracking_link_id: link.tracking_link_id,
      });
      expect(revoke.error?.message).toBe("NOT_FOUND");
      const read = await outsider.client
        .from("tracking_links")
        .select("id")
        .eq("repair_job_id", repair);
      expect(read.data).toEqual([]);
    }
    expect((await track(link.tracking_token)).state).toBe("ok");
  });

  it("revokes the previous link when a new one is created", async () => {
    const replacement = await createLink(alice.client, repair);
    expect(replacement.tracking_token).not.toBe(link.tracking_token);

    const old = await track(link.tracking_token);
    expect(old.state).toBe("revoked");
    // Only the shop's contact details: no repair information.
    expect(old.business?.name).toBe("RLS Payments Business A");
    expect(old).not.toHaveProperty("repair");
    expect((await track(replacement.tracking_token)).state).toBe("ok");

    const active = await alice.client
      .from("tracking_links")
      .select("id")
      .eq("repair_job_id", repair)
      .is("revoked_at", null);
    expect(active.data?.map((row) => row.id)).toEqual([
      replacement.tracking_link_id,
    ]);
    link = replacement;
  });

  it("revokes a link on request (and again without error)", async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await alice.client.rpc("revoke_tracking_link", {
        p_tracking_link_id: link.tracking_link_id,
      });
      expect(error).toBeNull();
    }
    expect((await track(link.tracking_token)).state).toBe("revoked");

    const { data: audit } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", link.tracking_link_id);
    expect(audit?.map((row) => row.action).sort()).toEqual([
      "tracking_link.created",
      "tracking_link.revoked",
    ]);
  });

  it("reports expired links without repair details", async () => {
    const expiring = await createLink(alice.client, repair);
    await admin
      .from("tracking_links")
      .update({
        created_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      })
      .eq("id", expiring.tracking_link_id);
    const result = await track(expiring.tracking_token);
    expect(result.state).toBe("expired");
    expect(result).not.toHaveProperty("repair");
  });

  it("expires links 14 days after the repair is closed", async () => {
    const closing = await newRepair(alice.client, "+263772000002");
    const closingLink = await createLink(alice.client, closing);
    await advance(closing, ["received", "cancelled"]);

    const { data } = await alice.client
      .from("tracking_links")
      .select("expires_at")
      .eq("id", closingLink.tracking_link_id)
      .single();
    const days =
      (new Date(data!.expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThanOrEqual(14);
    expect((await track(closingLink.tracking_token)).repair?.status).toBe(
      "cancelled",
    );
  });

  it("refuses links for repairs closed more than 14 days ago", async () => {
    const old = await newRepair(alice.client, "+263772000003");
    await advance(old, ["received", "cancelled"]);
    await admin
      .from("repair_status_history")
      .update({
        created_at: new Date(Date.now() - 20 * 86_400_000).toISOString(),
      })
      .eq("repair_job_id", old)
      .eq("to_status", "cancelled");
    const { error } = await alice.client.rpc("create_tracking_link", {
      p_repair_job_id: old,
    });
    expect(error?.message).toBe("REPAIR_CLOSED");
  });
});

// -----------------------------------------------------------------------------
// Payments
// -----------------------------------------------------------------------------
describe("payments", () => {
  let repair: string;
  let depositId: string;

  beforeAll(async () => {
    repair = await newRepair(alice.client, "+263773000001", {
      p_estimate_amount: 100,
    });
  });

  it("records a deposit and calculates the balance from payment records", async () => {
    const key = randomUUID();
    const first = await pay(alice.client, repair, 40, { kind: "deposit", key });
    expect(first.error).toBeNull();
    expect(first.data?.already_existed).toBe(false);
    depositId = first.data!.payment_id;

    const { data: row } = await alice.client
      .from("payments")
      .select("amount:amount::text, currency, recorded_by, kind")
      .eq("id", depositId)
      .single();
    expect(row).toEqual({
      amount: "40.00",
      currency: "USD",
      recorded_by: alice.id,
      kind: "deposit",
    });
    expect(await balance(repair)).toEqual({
      net_paid: "40.00",
      balance_due: "60.00",
      payment_count: 1,
    });
  });

  it("records a resubmitted form only once", async () => {
    const key = randomUUID();
    const [a, b] = await Promise.all([
      pay(alice.client, repair, 5, { key }),
      pay(alice.client, repair, 5, { key }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    expect(a.data?.payment_id).toBe(b.data?.payment_id);
    expect([a.data?.already_existed, b.data?.already_existed].sort()).toEqual([
      false,
      true,
    ]);
    expect((await balance(repair)).net_paid).toBe("45.00");
  });

  it("never lets concurrent payments exceed the estimate", async () => {
    // Balance is 55.00: only one of two 50.00 payments can fit.
    const results = await Promise.all([
      pay(alice.client, repair, 50),
      pay(alice.client, repair, 50),
    ]);
    const errors = results.map((r) => r.error?.message ?? null).sort();
    expect(errors).toEqual(["PAYMENT_EXCEEDS_BALANCE", null].sort());
    expect((await balance(repair)).net_paid).toBe("95.00");
  });

  it("rejects payments above the balance and refunds above the amount paid", async () => {
    const over = await pay(alice.client, repair, 5.01);
    expect(over.error?.message).toBe("PAYMENT_EXCEEDS_BALANCE");
    const refund = await pay(alice.client, repair, 95.01, { kind: "refund" });
    expect(refund.error?.message).toBe("REFUND_EXCEEDS_PAID");

    const ok = await pay(alice.client, repair, 10, { kind: "refund" });
    expect(ok.error).toBeNull();
    expect(await balance(repair)).toEqual({
      net_paid: "85.00",
      balance_due: "15.00",
      payment_count: 4,
    });
  });

  it("rejects invalid amounts instead of rounding them", async () => {
    for (const amount of [0, -5, 10.005, 1e10]) {
      const { error } = await pay(alice.client, repair, amount);
      expect(error?.message, `amount ${amount}`).toBe("INVALID_INPUT");
    }
  });

  it("refuses a transaction reference already recorded for the method", async () => {
    const first = await pay(alice.client, repair, 1, {
      method: "ecocash",
      reference: "MP240101.1234.A5678",
    });
    expect(first.error).toBeNull();
    const again = await pay(alice.client, repair, 1, {
      method: "ecocash",
      reference: " mp240101.1234.a5678 ",
    });
    expect(again.error?.message).toBe("DUPLICATE_PAYMENT_REFERENCE");
  });

  it("keeps payments private to the business and read-only", async () => {
    const theirs = await pay(bob.client, repair, 1);
    expect(theirs.error?.message).toBe("NOT_FOUND");
    const supplier = await pay(sam.client, repair, 1);
    expect(supplier.error?.message).toBe("NOT_FOUND");

    const read = await bob.client
      .from("payments")
      .select("id")
      .eq("repair_job_id", repair);
    expect(read.data).toEqual([]);
    const readBalance = await bob.client
      .from("repair_balances")
      .select("net_paid")
      .eq("repair_job_id", repair);
    expect(readBalance.data).toEqual([]);

    const insert = await alice.client.from("payments").insert({
      business_id: businessA,
      repair_job_id: repair,
      kind: "payment",
      method: "cash",
      amount: 1,
      currency: "USD",
      payment_key: randomUUID(),
    });
    expect(insert.error?.code).toBe("42501");
    const update = await alice.client
      .from("payments")
      .update({ amount: 1 })
      .eq("id", depositId);
    expect(update.error?.code).toBe("42501");
    const remove = await alice.client
      .from("payments")
      .delete()
      .eq("id", depositId);
    expect(remove.error?.code).toBe("42501");
  });

  it("keeps the estimate and currency consistent with payments", async () => {
    const lower = await alice.client
      .from("repair_jobs")
      .update({ estimate_amount: 50 })
      .eq("id", repair);
    expect(lower.error?.message).toBe("ESTIMATE_BELOW_PAID");
    const currency = await alice.client
      .from("repair_jobs")
      .update({ currency: "ZWG" })
      .eq("id", repair);
    expect(currency.error?.message).toBe("CURRENCY_LOCKED");

    const raise = await alice.client
      .from("repair_jobs")
      .update({ estimate_amount: 120 })
      .eq("id", repair);
    expect(raise.error).toBeNull();
    expect((await balance(repair)).balance_due).toBe("34.00");
  });

  it("lets staff record payments but only owners void them", async () => {
    const staffPayment = await pay(cara.client, repair, 4);
    expect(staffPayment.error).toBeNull();

    const staffVoid = await cara.client.rpc("void_payment", {
      p_payment_id: staffPayment.data!.payment_id,
      p_reason: "Entered twice",
    });
    expect(staffVoid.error?.message).toBe("NOT_OWNER");
    const outsiderVoid = await bob.client.rpc("void_payment", {
      p_payment_id: staffPayment.data!.payment_id,
      p_reason: "Entered twice",
    });
    expect(outsiderVoid.error?.message).toBe("NOT_FOUND");

    const noReason = await alice.client.rpc("void_payment", {
      p_payment_id: staffPayment.data!.payment_id,
      p_reason: " a ",
    });
    expect(noReason.error?.message).toBe("INVALID_INPUT");

    const before = await balance(repair);
    const voided = await alice.client.rpc("void_payment", {
      p_payment_id: staffPayment.data!.payment_id,
      p_reason: "Entered twice",
    });
    expect(voided.error).toBeNull();
    const after = await balance(repair);
    expect(Number(before.net_paid) - Number(after.net_paid)).toBeCloseTo(4);
    expect(after.payment_count).toBe((before.payment_count ?? 0) - 1);

    const again = await alice.client.rpc("void_payment", {
      p_payment_id: staffPayment.data!.payment_id,
      p_reason: "Entered twice",
    });
    expect(again.error?.message).toBe("PAYMENT_VOIDED");

    const { data: audit } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", staffPayment.data!.payment_id);
    expect(audit?.map((row) => row.action).sort()).toEqual([
      "payment.recorded",
      "payment.voided",
    ]);
  });

  it("frees a voided transaction reference for re-entry", async () => {
    const first = await pay(alice.client, repair, 1, {
      method: "card",
      reference: "CARD-777",
    });
    await alice.client.rpc("void_payment", {
      p_payment_id: first.data!.payment_id,
      p_reason: "Wrong repair",
    });
    const again = await pay(alice.client, repair, 1, {
      method: "card",
      reference: "CARD-777",
    });
    expect(again.error).toBeNull();
  });

  it("refuses voids that would leave the records inconsistent", async () => {
    const other = await newRepair(alice.client, "+263773000002", {
      p_estimate_amount: 50,
    });
    const paid = await pay(alice.client, other, 40);
    await pay(alice.client, other, 30, { kind: "refund" });
    // Voiding the 40.00 payment would leave a 30.00 refund of nothing.
    const { error } = await alice.client.rpc("void_payment", {
      p_payment_id: paid.data!.payment_id,
      p_reason: "Testing",
    });
    expect(error?.message).toBe("VOID_BREAKS_BALANCE");
  });

  it("allows only refunds on cancelled repairs", async () => {
    const cancelled = await newRepair(alice.client, "+263773000003");
    // No estimate: payments are not capped, the balance is unknown.
    expect(
      (await pay(alice.client, cancelled, 25, { kind: "deposit" })).error,
    ).toBeNull();
    expect(await balance(cancelled)).toEqual({
      net_paid: "25.00",
      balance_due: null,
      payment_count: 1,
    });
    await advance(cancelled, ["received", "cancelled"]);

    const payment = await pay(alice.client, cancelled, 5);
    expect(payment.error?.message).toBe("REPAIR_CANCELLED");
    const refund = await pay(alice.client, cancelled, 25, { kind: "refund" });
    expect(refund.error).toBeNull();
    expect((await balance(cancelled)).net_paid).toBe("0.00");
  });

  it("lists payments with the repair and customer for the business", async () => {
    const { data, error } = await alice.client
      .from("payment_list")
      .select("repair_reference, customer_name, recorded_by_name")
      .eq("repair_job_id", repair)
      .limit(1)
      .single();
    expect(error).toBeNull();
    expect(data?.customer_name).toBe("Tendai Secretname");
    expect(data?.recorded_by_name).toBe("RLS Test pay-alice");

    const theirs = await bob.client.from("payment_list").select("id");
    expect(theirs.data).toEqual([]);
  });
});
