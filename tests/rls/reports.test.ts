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
 * Phase 6 tests: dashboard statistics and reports (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A (the one with activity)
 *   bob    owns repair business B (must see none of A's figures)
 *   sue    owns supplier S (quotes on A's parts request)
 */

let admin: TypedClient;
let alice: TestUser;
let bob: TestUser;
let sue: TestUser;
let businessA: string;
let businessB: string;
let supplierS: string;
let samsungRepair: string; // USD, overdue, part-paid
let tecnoRepair: string; // USD, finished (ready for collection)
// Plus a ZiG repair (unpaid), created below.

/** Today in Zimbabwe time, as YYYY-MM-DD. */
function harareDate(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

type Report = {
  from: string;
  to: string;
  repairs: {
    received: number;
    completed: number;
    collected: number;
    avg_turnaround_hours: string | null;
  };
  cancelled: number;
  open_by_status: Record<string, number>;
  overdue: number;
  outstanding: { currency: string; amount: string; repairs: number }[];
  pending_notices: number;
  money: {
    currency: string;
    received: string;
    refunded: string;
    net: string;
    count: number;
  }[];
  money_by_method: {
    currency: string;
    method: string;
    net: string;
    count: number;
  }[];
  top_brands: { brand: string; count: number }[];
  daily: { day: string; received: number; completed: number }[];
  parts: { requests: number; quotes: number; accepted: number; open: number };
};

async function report(
  user: TestUser,
  businessId: string,
  from = harareDate(),
  to = harareDate(),
) {
  return user.client.rpc("business_report", {
    p_business_id: businessId,
    p_from: from,
    p_to: to,
  });
}

async function intake(extra: Record<string, unknown>) {
  const { data, error } = await alice.client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Not charging",
      p_customer_full_name: "Report Customer",
      p_customer_phone: `+26377${Math.floor(1000000 + Math.random() * 8999999)}`,
      p_device_type: "phone",
      p_device_model: "Model",
      ...extra,
    } as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return (data as { repair_job_id: string }).repair_job_id;
}

async function pay(
  repairJobId: string,
  amount: number,
  kind: "payment" | "deposit" | "refund",
  method: "cash" | "ecocash",
) {
  const { error } = await alice.client.rpc("record_payment", {
    p_repair_job_id: repairJobId,
    p_payment_key: randomUUID(),
    p_kind: kind,
    p_method: method,
    p_amount: amount,
  });
  if (error) throw new Error(`payment: ${error.message}`);
}

async function move(repairJobId: string, from: string, to: string) {
  const { error } = await alice.client.rpc("change_repair_status", {
    p_repair_job_id: repairJobId,
    p_expected_status: from,
    p_new_status: to,
  } as never);
  if (error) throw new Error(`status ${from}->${to}: ${error.message}`);
}

beforeAll(async () => {
  admin = createAdminClient();
  [alice, bob, sue] = await Promise.all([
    createTestUser(admin, "report-alice"),
    createTestUser(admin, "report-bob"),
    createTestUser(admin, "report-sue"),
  ]);
  const a = await alice.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Report Shop A",
  });
  if (a.error || !a.data) throw new Error(`business A: ${a.error?.message}`);
  businessA = a.data;
  const b = await bob.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Report Shop B",
  });
  if (b.error || !b.data) throw new Error(`business B: ${b.error?.message}`);
  businessB = b.data;
  const s = await sue.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: "RLS Report Supplier",
  });
  if (s.error || !s.data) throw new Error(`supplier: ${s.error?.message}`);
  supplierS = s.data;

  const { data: categories } = await alice.client
    .from("parts_categories")
    .select("id, slug");
  const screens = categories!.find((c) => c.slug === "screens")!.id;
  const profile = await sue.client.rpc("update_supplier_profile", {
    p_name: "RLS Report Supplier",
    p_phone: "+263772000000",
    p_city: "Harare",
    p_delivers_nationwide: true,
    p_category_ids: [screens],
  });
  if (profile.error) throw new Error(`profile: ${profile.error.message}`);

  // Repairs.
  samsungRepair = await intake({
    p_device_brand: "Samsung",
    p_estimate_amount: 100,
  });
  tecnoRepair = await intake({
    p_device_brand: "Tecno",
    p_estimate_amount: 40,
  });
  await intake({
    p_device_brand: "Samsung",
    p_estimate_amount: 500,
    p_currency: "ZWG",
  });
  // Promised yesterday and not finished: overdue.
  const overdue = await admin
    .from("repair_jobs")
    .update({ promised_at: harareDate(-1) })
    .eq("id", samsungRepair);
  if (overdue.error) throw new Error(`overdue: ${overdue.error.message}`);

  // Money: USD 30 cash + 20 EcoCash in, 5 cash refunded.
  await pay(samsungRepair, 30, "deposit", "cash");
  await pay(samsungRepair, 5, "refund", "cash");
  await pay(tecnoRepair, 20, "payment", "ecocash");

  // The Tecno repair is finished.
  await move(tecnoRepair, "received", "diagnosing");
  await move(tecnoRepair, "diagnosing", "in_repair");
  await move(tecnoRepair, "in_repair", "ready_for_collection");

  // Parts: one request, one quote from sue, accepted.
  const request = await alice.client
    .rpc("create_parts_request", {
      p_request_key: randomUUID(),
      p_category_id: screens,
      p_part_name: "Screen assembly",
      p_supplier_ids: [supplierS],
      p_quantity: 1,
    } as never)
    .single();
  if (request.error) throw new Error(`request: ${request.error.message}`);
  const requestId = (request.data as { parts_request_id: string })
    .parts_request_id;
  const quote = await sue.client
    .rpc("submit_supplier_quote", {
      p_parts_request_id: requestId,
      p_unit_price: 45.5,
      p_quantity: 1,
      p_part_condition: "new_compatible",
      p_available_in_days: 1,
    } as never)
    .single();
  if (quote.error) throw new Error(`quote: ${quote.error.message}`);
  const quoteId = (quote.data as { supplier_quote_id: string })
    .supplier_quote_id;
  const accept = await alice.client.rpc("accept_supplier_quote", {
    p_supplier_quote_id: quoteId,
    p_expected_revision: 1,
  });
  if (accept.error) throw new Error(`accept: ${accept.error.message}`);
}, 180_000);

afterAll(async () => {
  if (!admin) return;
  await cleanup(admin, [alice, bob, sue].filter(Boolean));
}, 120_000);

describe("business report", () => {
  let today: Report;

  it("counts today's repairs, money and parts from real records", async () => {
    const { data, error } = await report(alice, businessA);
    expect(error).toBeNull();
    today = data as Report;

    expect(today.repairs.received).toBe(3);
    expect(today.repairs.completed).toBe(1);
    expect(today.repairs.collected).toBe(0);
    expect(Number(today.repairs.avg_turnaround_hours)).toBeGreaterThanOrEqual(
      0,
    );
    expect(today.cancelled).toBe(0);
    expect(today.parts).toEqual({
      requests: 1,
      quotes: 1,
      accepted: 1,
      open: 0,
    });
  });

  it("keeps currencies apart and excludes nothing it shouldn't", async () => {
    expect(today.money).toEqual([
      {
        currency: "USD",
        received: "50.00",
        refunded: "5.00",
        net: "45.00",
        count: 3,
      },
    ]);
    expect(today.money_by_method).toEqual([
      { currency: "USD", method: "cash", net: "25.00", count: 2 },
      { currency: "USD", method: "ecocash", net: "20.00", count: 1 },
    ]);
    // Still owed on open repairs: Samsung 100 - 25, Tecno 40 - 20, ZiG 500.
    expect(today.outstanding).toEqual([
      { currency: "USD", amount: "95.00", repairs: 2 },
      { currency: "ZWG", amount: "500.00", repairs: 1 },
    ]);
  });

  it("shows what needs attention right now", async () => {
    expect(today.overdue).toBe(1);
    expect(today.open_by_status).toEqual({
      received: 2,
      ready_for_collection: 1,
    });
    expect(today.pending_notices).toBe(0);
    expect(today.top_brands).toEqual([
      { brand: "Samsung", count: 2 },
      { brand: "Tecno", count: 1 },
    ]);
  });

  it("returns one row per day in the range, zeros included", async () => {
    const { data } = await report(alice, businessA, harareDate(-6));
    const week = data as Report;
    expect(week.daily).toHaveLength(7);
    expect(week.daily[0]).toEqual({
      day: harareDate(-6),
      received: 0,
      completed: 0,
    });
    expect(week.daily[6]).toEqual({
      day: harareDate(),
      received: 3,
      completed: 1,
    });

    // A range before anything happened has activity of zero.
    const { data: old } = await report(
      alice,
      businessA,
      harareDate(-30),
      harareDate(-20),
    );
    const before = old as Report;
    expect(before.repairs.received).toBe(0);
    expect(before.money).toEqual([]);
    expect(before.parts.requests).toBe(0);
  });

  it("refuses bad ranges", async () => {
    const backwards = await report(
      alice,
      businessA,
      harareDate(),
      harareDate(-1),
    );
    expect(backwards.error?.message).toBe("INVALID_INPUT");
    const tooLong = await report(
      alice,
      businessA,
      harareDate(-400),
      harareDate(),
    );
    expect(tooLong.error?.message).toBe("INVALID_INPUT");
  });

  it("never shows one business's figures to anyone else", async () => {
    for (const user of [bob, sue]) {
      const { error } = await report(user, businessA);
      expect(error?.message).toBe("NOT_FOUND");
    }
    const anon = await createAnonClient().rpc("business_report", {
      p_business_id: businessA,
      p_from: harareDate(),
      p_to: harareDate(),
    });
    expect(anon.error).not.toBeNull();

    const { data } = await report(bob, businessB);
    const empty = data as Report;
    expect(empty.repairs.received).toBe(0);
    expect(empty.money).toEqual([]);
    expect(empty.outstanding).toEqual([]);
    expect(empty.parts.requests).toBe(0);
  });
});

describe("supplier report", () => {
  it("counts requests, quotes and wins", async () => {
    const { data, error } = await sue.client.rpc("supplier_report", {
      p_supplier_id: supplierS,
      p_from: harareDate(-6),
      p_to: harareDate(),
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      requests_received: 1,
      quotes_sent: 1,
      quotes_won: 1,
      quotes_not_selected: 0,
      won_value: [{ currency: "USD", amount: "45.50" }],
      awaiting_quote: 0,
    });
  });

  it("is private to the supplier", async () => {
    for (const user of [alice, bob]) {
      const { error } = await user.client.rpc("supplier_report", {
        p_supplier_id: supplierS,
        p_from: harareDate(),
        p_to: harareDate(),
      });
      expect(error?.message).toBe("NOT_FOUND");
    }
  });
});
