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
 * Phase 5B parts 4–5: deposits, shop payment details, Pesepay settings and
 * transactions, "I've paid" notices and seen receipts (npm run test:rls).
 * Pesepay itself is never called here; these tests cover the database side
 * that the server code relies on.
 *
 * Cast:
 *   alice  owns repair business A
 *   cara   staff member of A
 *   bob    owns repair business B (must see nothing of A)
 *   carl   customer account; saved repair R1 from its tracking link
 *   eve    customer account; follows nothing
 */

type Status =
  | "received"
  | "diagnosing"
  | "awaiting_approval"
  | "awaiting_parts"
  | "in_repair"
  | "cancelled";

let admin: TypedClient;
let anon: TypedClient;
let alice: TestUser;
let cara: TestUser;
let bob: TestUser;
let carl: TestUser;
let eve: TestUser;
let businessA: string;

// Test keys only, never real Pesepay keys.
const INTEGRATION_KEY = "rls-test-key-ABCD";
const ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef";

async function newRepair(estimate: number | null = 100) {
  const { data, error } = await alice.client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Screen cracked",
      p_customer_full_name: "Payments Test Customer",
      p_customer_phone: `+26377${Math.floor(1000000 + Math.random() * 8999999)}`,
      p_device_type: "phone",
      p_device_brand: "Itel",
      p_device_model: "S23",
      ...(estimate === null ? {} : { p_estimate_amount: estimate }),
    } as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return (data as { repair_job_id: string }).repair_job_id;
}

async function move(client: TypedClient, id: string, from: Status, to: Status) {
  return client.rpc("change_repair_status", {
    p_repair_job_id: id,
    p_expected_status: from,
    p_new_status: to,
  });
}

async function linkFor(id: string) {
  const { data, error } = await alice.client
    .rpc("create_tracking_link", { p_repair_job_id: id })
    .single();
  if (error || !data) throw new Error(`link: ${error?.message}`);
  return data.tracking_token;
}

async function record(id: string, amount: number) {
  const { error } = await alice.client.rpc("record_payment", {
    p_repair_job_id: id,
    p_payment_key: randomUUID(),
    p_kind: "payment",
    p_method: "cash",
    p_amount: amount,
  });
  if (error) throw new Error(`record: ${error.message}`);
}

type View = {
  state?: string;
  balance: { net_paid: string; balance_due: string | null };
  deposit: { required: string | null; outstanding: string | null };
  payment_options: {
    pesepay: boolean;
    methods: { method: string; account_number: string }[];
  };
  payment_notices: {
    method: string;
    amount: string;
    status: string;
    review_note: string | null;
  }[];
  payments: { kind: string; method: string; amount: string }[];
};

async function trackingView(token: string): Promise<View> {
  const { data, error } = await anon.rpc("get_repair_tracking", {
    p_token: token,
  });
  if (error) throw new Error(`tracking: ${error.message}`);
  return data as unknown as View;
}

beforeAll(async () => {
  admin = createAdminClient();
  anon = createAnonClient();
  alice = await createTestUser(admin, "cpay-alice");
  cara = await createTestUser(admin, "cpay-cara");
  bob = await createTestUser(admin, "cpay-bob");
  carl = await createTestUser(admin, "cpay-carl");
  eve = await createTestUser(admin, "cpay-eve");

  for (const [user, name] of [
    [alice, "RLS Customer Pay A"],
    [bob, "RLS Customer Pay B"],
  ] as const) {
    const { error } = await user.client.rpc("register_business", {
      ...VALID_ORG,
      p_name: name,
    });
    if (error) throw new Error(`business: ${error.message}`);
  }
  for (const user of [carl, eve]) {
    const { error } = await user.client.rpc("register_customer_account");
    if (error) throw new Error(`customer: ${error.message}`);
  }
  const { data: member } = await alice.client
    .from("business_members")
    .select("business_id")
    .single();
  businessA = member!.business_id;
  // There is no staff-invite flow yet, so the membership is created directly.
  const { error } = await admin
    .from("business_members")
    .insert({ business_id: businessA, user_id: cara.id, role: "staff" });
  if (error) throw new Error(`staff: ${error.message}`);
}, 120_000);

afterAll(async () => {
  if (!admin) return;
  // Server-recorded events (Pesepay) have no actor: remove them by business.
  if (businessA) {
    await admin.from("audit_logs").delete().eq("business_id", businessA);
  }
  await cleanup(admin, [alice, cara, bob, carl, eve].filter(Boolean));
}, 120_000);

// -----------------------------------------------------------------------------
describe("shop payment details", () => {
  it("only the owner can publish details; bank transfers need a bank", async () => {
    const staff = await cara.client.rpc("save_payment_method", {
      p_method: "ecocash",
      p_account_name: "RLS Shop",
      p_account_number: "0771000001",
    });
    expect(staff.error?.message).toBe("NOT_OWNER");

    const noBank = await alice.client.rpc("save_payment_method", {
      p_method: "bank_transfer",
      p_account_name: "RLS Shop",
      p_account_number: "1234567890",
    });
    expect(noBank.error?.message).toBe("INVALID_INPUT");

    const cash = await alice.client.rpc("save_payment_method", {
      p_method: "cash",
      p_account_name: "RLS Shop",
      p_account_number: "n/a",
    });
    expect(cash.error?.message).toBe("INVALID_INPUT");

    for (const args of [
      {
        p_method: "ecocash" as const,
        p_account_name: "RLS Shop",
        p_account_number: "0771000001",
        p_instructions: "Use Pay Merchant",
      },
      {
        p_method: "bank_transfer" as const,
        p_account_name: "RLS Shop (Pvt) Ltd",
        p_account_number: "1234567890",
        p_bank_name: "Test Bank",
        p_branch: "Harare",
      },
      {
        p_method: "omari" as const,
        p_account_name: "RLS Shop",
        p_account_number: "0771000002",
      },
    ]) {
      const { error } = await alice.client.rpc("save_payment_method", args);
      expect(error).toBeNull();
    }
    // Saving again replaces the details.
    const again = await alice.client.rpc("save_payment_method", {
      p_method: "omari",
      p_account_name: "RLS Shop",
      p_account_number: "0771000003",
    });
    expect(again.error).toBeNull();
  });

  it("members can read them; other businesses and the public cannot", async () => {
    const staff = await cara.client
      .from("business_payment_methods")
      .select("method, account_number")
      .order("method");
    expect(staff.data?.map((row) => row.method).sort()).toEqual(
      ["bank_transfer", "ecocash", "omari"].sort(),
    );
    expect(
      staff.data?.find((row) => row.method === "omari")?.account_number,
    ).toBe("0771000003");

    const rival = await bob.client.from("business_payment_methods").select("*");
    expect(rival.data).toEqual([]);
    const anonymous = await anon.from("business_payment_methods").select("*");
    expect(anonymous.error).not.toBeNull();
    const direct = await alice.client
      .from("business_payment_methods")
      .update({ account_number: "999" })
      .eq("business_id", businessA)
      .select();
    expect(direct.error ?? direct.data?.length === 0).toBeTruthy();
  });

  it("the owner can remove an option", async () => {
    expect(
      (await cara.client.rpc("delete_payment_method", { p_method: "omari" }))
        .error?.message,
    ).toBe("NOT_OWNER");
    expect(
      (await alice.client.rpc("delete_payment_method", { p_method: "omari" }))
        .error,
    ).toBeNull();
    const { data } = await alice.client
      .from("business_payment_methods")
      .select("method");
    expect(data?.map((row) => row.method).sort()).toEqual(
      ["bank_transfer", "ecocash"].sort(),
    );
  });
});

// -----------------------------------------------------------------------------
describe("Pesepay settings (keys in Supabase Vault)", () => {
  it("needs both keys the first time, of the right shape, from the owner", async () => {
    expect(
      (await alice.client.rpc("save_pesepay_settings", { p_enabled: true }))
        .error?.message,
    ).toBe("PESEPAY_KEYS_REQUIRED");
    expect(
      (
        await alice.client.rpc("save_pesepay_settings", {
          p_enabled: true,
          p_integration_key: INTEGRATION_KEY,
          p_encryption_key: "too-short",
        })
      ).error?.message,
    ).toBe("INVALID_INPUT");
    expect(
      (
        await cara.client.rpc("save_pesepay_settings", {
          p_enabled: true,
          p_integration_key: INTEGRATION_KEY,
          p_encryption_key: ENCRYPTION_KEY,
        })
      ).error?.message,
    ).toBe("NOT_OWNER");

    const saved = await alice.client.rpc("save_pesepay_settings", {
      p_enabled: true,
      p_integration_key: INTEGRATION_KEY,
      p_encryption_key: ENCRYPTION_KEY,
    });
    expect(saved.error).toBeNull();
  });

  it("shows members only whether it is set up and a key hint", async () => {
    const { data, error } = await cara.client
      .rpc("get_pesepay_settings")
      .single();
    expect(error).toBeNull();
    expect(data).toMatchObject({
      configured: true,
      enabled: true,
      key_hint: "ABCD",
    });
    expect(JSON.stringify(data)).not.toContain(ENCRYPTION_KEY);

    const rival = await bob.client.rpc("get_pesepay_settings").single();
    expect(rival.data).toMatchObject({ configured: false, enabled: false });

    const table = await alice.client
      .from("business_pesepay_settings")
      .select("*");
    expect(table.error).not.toBeNull();
  });

  it("gives the keys only to the server (service role)", async () => {
    for (const client of [alice.client, anon]) {
      const { data, error } = await client.rpc("get_pesepay_credentials", {
        p_business_id: businessA,
      });
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    }
    const { data, error } = await admin
      .rpc("get_pesepay_credentials", { p_business_id: businessA })
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({
      integration_key: INTEGRATION_KEY,
      encryption_key: ENCRYPTION_KEY,
    });
  });

  it("can be switched off and on without re-entering the keys", async () => {
    expect(
      (await alice.client.rpc("save_pesepay_settings", { p_enabled: false }))
        .error,
    ).toBeNull();
    const off = await alice.client.rpc("get_pesepay_settings").single();
    expect(off.data).toMatchObject({ enabled: false, key_hint: "ABCD" });
    expect(
      (await alice.client.rpc("save_pesepay_settings", { p_enabled: true }))
        .error,
    ).toBeNull();
  });
});

// -----------------------------------------------------------------------------
describe("deposit gate", () => {
  let repair: string;

  beforeAll(async () => {
    repair = await newRepair(100);
  });

  it("needs an estimate and cannot exceed it", async () => {
    const noEstimate = await newRepair(null);
    expect(
      (
        await alice.client.rpc("set_repair_deposit", {
          p_repair_job_id: noEstimate,
          p_amount: 10,
        })
      ).error?.message,
    ).toBe("DEPOSIT_NEEDS_ESTIMATE");
    expect(
      (
        await alice.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: 150,
        })
      ).error?.message,
    ).toBe("DEPOSIT_ABOVE_ESTIMATE");
  });

  it("staff can ask for a deposit but not lower or waive it", async () => {
    expect(
      (
        await cara.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: 40,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await cara.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: 20,
        })
      ).error?.message,
    ).toBe("NOT_OWNER");
    expect(
      (
        await cara.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: null as unknown as number,
        })
      ).error?.message,
    ).toBe("NOT_OWNER");
    expect(
      (
        await bob.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: 50,
        })
      ).error?.message,
    ).toBe("NOT_FOUND");
    // Not writable directly.
    const direct = await alice.client
      .from("repair_jobs")
      .update({ deposit_required: 1 } as never)
      .eq("id", repair);
    expect(direct.error).not.toBeNull();
  });

  it("blocks starting work until the deposit is paid", async () => {
    expect(
      (await move(cara.client, repair, "received", "diagnosing")).error,
    ).toBeNull();
    const blocked = await move(cara.client, repair, "diagnosing", "in_repair");
    expect(blocked.error?.message).toBe("PAYMENT_REQUIRED");

    await record(repair, 25);
    expect(
      (await move(cara.client, repair, "diagnosing", "awaiting_parts")).error
        ?.message,
    ).toBe("PAYMENT_REQUIRED");

    await record(repair, 15);
    expect(
      (await move(cara.client, repair, "diagnosing", "in_repair")).error,
    ).toBeNull();
    expect(
      (
        await alice.client.rpc("set_repair_deposit", {
          p_repair_job_id: repair,
          p_amount: 50,
        })
      ).error?.message,
    ).toBe("DEPOSIT_LOCKED");
  });

  it("the owner can waive it, and cancelling is always allowed", async () => {
    const waived = await newRepair(60);
    await alice.client.rpc("set_repair_deposit", {
      p_repair_job_id: waived,
      p_amount: 30,
    });
    expect(
      (
        await alice.client.rpc("set_repair_deposit", {
          p_repair_job_id: waived,
          p_amount: null as unknown as number,
        })
      ).error,
    ).toBeNull();
    await move(alice.client, waived, "received", "diagnosing");
    expect(
      (await move(alice.client, waived, "diagnosing", "in_repair")).error,
    ).toBeNull();

    const cancelled = await newRepair(60);
    await alice.client.rpc("set_repair_deposit", {
      p_repair_job_id: cancelled,
      p_amount: 30,
    });
    expect(
      (await move(alice.client, cancelled, "received", "cancelled")).error,
    ).toBeNull();

    const { data: logs } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", waived);
    expect(logs?.map((row) => row.action)).toEqual(
      expect.arrayContaining(["repair.deposit_set", "repair.deposit_waived"]),
    );
  });
});

// -----------------------------------------------------------------------------
describe("customer payments", () => {
  let repair: string;
  let token: string;

  beforeAll(async () => {
    repair = await newRepair(100);
    await alice.client.rpc("set_repair_deposit", {
      p_repair_job_id: repair,
      p_amount: 40,
    });
    token = await linkFor(repair);
    const saved = await carl.client.rpc("save_repair_from_link", {
      p_token: token,
    });
    if (saved.error) throw new Error(`save: ${saved.error.message}`);
  });

  it("shows the customer the deposit and the shop's payment options", async () => {
    const view = await trackingView(token);
    expect(view.deposit).toEqual({ required: "40.00", outstanding: "40.00" });
    expect(view.payment_options.pesepay).toBe(true);
    expect(view.payment_options.methods.map((m) => m.method)).toEqual([
      "ecocash",
      "bank_transfer",
    ]);
    expect(view.payment_notices).toEqual([]);

    const mine = await carl.client.rpc("get_my_repair", {
      p_repair_job_id: repair,
    });
    expect(mine.error).toBeNull();
    expect((mine.data as unknown as View).deposit.outstanding).toBe("40.00");
  });

  describe("I've paid", () => {
    let noticeId: string;

    it("anyone with the link can tell the shop, within the rules", async () => {
      const { data, error } = await anon.rpc("submit_payment_notice_by_token", {
        p_token: token,
        p_method: "ecocash",
        p_amount: 40,
        p_reference: "MP261208.0001",
        p_note: "Paid from my wife's phone",
      });
      expect(error).toBeNull();
      noticeId = data!;

      for (const [args, code] of [
        [{ p_method: "cash" as const, p_amount: 10 }, "INVALID_INPUT"],
        [
          { p_method: "ecocash" as const, p_amount: 500 },
          "PAYMENT_EXCEEDS_BALANCE",
        ],
        [{ p_method: "ecocash" as const, p_amount: 0 }, "INVALID_INPUT"],
      ] as const) {
        const result = await anon.rpc("submit_payment_notice_by_token", {
          p_token: token,
          p_reference: "MP261208.0002",
          ...args,
        });
        expect(result.error?.message).toBe(code);
      }
      const badLink = await anon.rpc("submit_payment_notice_by_token", {
        p_token: "x".repeat(43),
        p_method: "ecocash",
        p_amount: 10,
        p_reference: "MP261208.0003",
      });
      expect(badLink.error?.message).toBe("NOT_FOUND");
    });

    it("followers can tell the shop from My repairs; others cannot", async () => {
      const mine = await carl.client.rpc("submit_my_payment_notice", {
        p_repair_job_id: repair,
        p_method: "bank_transfer",
        p_amount: 10,
        p_reference: "BANK-REF-1",
      });
      expect(mine.error).toBeNull();
      const stranger = await eve.client.rpc("submit_my_payment_notice", {
        p_repair_job_id: repair,
        p_method: "ecocash",
        p_amount: 10,
        p_reference: "MP261208.0004",
      });
      expect(stranger.error?.message).toBe("NOT_FOUND");
    });

    it("limits pending notices per repair", async () => {
      await anon.rpc("submit_payment_notice_by_token", {
        p_token: token,
        p_method: "ecocash",
        p_amount: 5,
        p_reference: "MP261208.0005",
      });
      const fourth = await anon.rpc("submit_payment_notice_by_token", {
        p_token: token,
        p_method: "ecocash",
        p_amount: 5,
        p_reference: "MP261208.0006",
      });
      expect(fourth.error?.message).toBe("TOO_MANY_NOTICES");
    });

    it("only the shop's members see notices", async () => {
      const staff = await cara.client
        .from("payment_notices")
        .select("id, status, note")
        .eq("repair_job_id", repair);
      expect(staff.data).toHaveLength(3);
      expect(
        (await bob.client.from("payment_notices").select("id")).data,
      ).toEqual([]);
      expect(
        (await carl.client.from("payment_notices").select("id")).data,
      ).toEqual([]);
      expect(
        (await anon.from("payment_notices").select("id")).error,
      ).not.toBeNull();
    });

    it("confirming records the payment once and opens the deposit gate", async () => {
      expect(
        (
          await bob.client.rpc("confirm_payment_notice", {
            p_notice_id: noticeId,
          })
        ).error,
      ).not.toBeNull();
      const confirmed = await cara.client.rpc("confirm_payment_notice", {
        p_notice_id: noticeId,
      });
      expect(confirmed.error).toBeNull();
      const again = await cara.client.rpc("confirm_payment_notice", {
        p_notice_id: noticeId,
      });
      expect(again.error?.message).toBe("NOTICE_NOT_PENDING");

      const view = await trackingView(token);
      expect(view.deposit.outstanding).toBeNull();
      expect(view.payments).toEqual([
        expect.objectContaining({
          kind: "deposit",
          method: "ecocash",
          amount: "40.00",
        }),
      ]);
      expect(
        view.payment_notices.find((n) => n.amount === "40.00")?.status,
      ).toBe("confirmed");
    });

    it("rejecting needs a reason, which the customer sees", async () => {
      const { data: pending } = await alice.client
        .from("payment_notices")
        .select("id")
        .eq("repair_job_id", repair)
        .eq("method", "bank_transfer")
        .single();
      expect(
        (
          await alice.client.rpc("reject_payment_notice", {
            p_notice_id: pending!.id,
            p_reason: "",
          })
        ).error,
      ).not.toBeNull();
      expect(
        (
          await alice.client.rpc("reject_payment_notice", {
            p_notice_id: pending!.id,
            p_reason: "No transfer with this reference yet.",
          })
        ).error,
      ).toBeNull();
      const view = await trackingView(token);
      expect(
        view.payment_notices.find((n) => n.method === "bank_transfer"),
      ).toMatchObject({
        status: "rejected",
        review_note: "No transfer with this reference yet.",
      });
    });
  });

  describe("Pesepay transactions", () => {
    let txId: string;

    it("start from the link or the account, for the shop's own repair", async () => {
      const byLink = await anon
        .rpc("create_pesepay_transaction_by_token", {
          p_token: token,
          p_amount: 20,
        })
        .single();
      expect(byLink.error).toBeNull();
      txId = byLink.data!.transaction_id;
      expect(byLink.data).toMatchObject({
        business_id: businessA,
        amount: "20.00",
        currency: "USD",
        business_name: "RLS Customer Pay A",
      });

      const mine = await carl.client
        .rpc("create_my_pesepay_transaction", {
          p_repair_job_id: repair,
          p_amount: 5,
        })
        .single();
      expect(mine.error).toBeNull();
      const stranger = await eve.client.rpc("create_my_pesepay_transaction", {
        p_repair_job_id: repair,
        p_amount: 5,
      });
      expect(stranger.error?.message).toBe("NOT_FOUND");
      const tooMuch = await anon.rpc("create_pesepay_transaction_by_token", {
        p_token: token,
        p_amount: 1000,
      });
      expect(tooMuch.error?.message).toBe("PAYMENT_EXCEEDS_BALANCE");
    });

    it("are refused while the shop has Pesepay switched off", async () => {
      await alice.client.rpc("save_pesepay_settings", { p_enabled: false });
      const off = await anon.rpc("create_pesepay_transaction_by_token", {
        p_token: token,
        p_amount: 5,
      });
      expect(off.error?.message).toBe("PESEPAY_UNAVAILABLE");
      expect((await trackingView(token)).payment_options.pesepay).toBe(false);
      await alice.client.rpc("save_pesepay_settings", { p_enabled: true });
    });

    it("only the server can read, update or complete them", async () => {
      for (const client of [anon, carl.client, alice.client]) {
        expect(
          (
            await client.rpc("get_pesepay_transaction", {
              p_transaction_id: txId,
            })
          ).error,
        ).not.toBeNull();
        expect(
          (
            await client.rpc("complete_pesepay_payment", {
              p_transaction_id: txId,
            })
          ).error,
        ).not.toBeNull();
      }
      const update = await admin.rpc("update_pesepay_transaction", {
        p_transaction_id: txId,
        p_status: "pending",
        p_reference_number: "PSP-RLS-0001",
      });
      expect(update.error).toBeNull();
      const tx = await admin
        .rpc("get_pesepay_transaction", { p_transaction_id: txId })
        .single();
      expect(tx.data).toMatchObject({
        status: "pending",
        reference_number: "PSP-RLS-0001",
        amount: "20.00",
        repair_job_id: repair,
      });
    });

    it("completing records one Pesepay payment, however often it runs", async () => {
      const first = await admin.rpc("complete_pesepay_payment", {
        p_transaction_id: txId,
      });
      const second = await admin.rpc("complete_pesepay_payment", {
        p_transaction_id: txId,
      });
      expect(first.error).toBeNull();
      expect(second.error).toBeNull();
      expect(second.data).toBe(first.data);

      const { data: payments } = await alice.client
        .from("payments")
        .select("method, amount_text:amount::text, reference, recorded_by")
        .eq("repair_job_id", repair)
        .eq("method", "pesepay");
      expect(payments).toEqual([
        {
          method: "pesepay",
          amount_text: "20.00",
          reference: "PSP-RLS-0001",
          recorded_by: null,
        },
      ]);
      const staffView = await cara.client
        .from("pesepay_transactions")
        .select("status")
        .eq("id", txId)
        .single();
      expect(staffView.data?.status).toBe("success");
      expect(
        (await bob.client.from("pesepay_transactions").select("id")).data,
      ).toEqual([]);
    });
  });
});

// -----------------------------------------------------------------------------
describe("seen receipts", () => {
  let repair: string;
  let token: string;

  beforeAll(async () => {
    repair = await newRepair(100);
    token = await linkFor(repair);
    await alice.client.from("repair_notes").insert([
      {
        business_id: businessA,
        repair_job_id: repair,
        visibility: "customer",
        body: "Your screen has arrived.",
      },
      {
        business_id: businessA,
        repair_job_id: repair,
        visibility: "internal",
        body: "Internal only.",
      },
    ]);
  });

  async function seenAt() {
    const { data } = await alice.client
      .from("repair_notes")
      .select("visibility, seen_by_customer_at")
      .eq("repair_job_id", repair);
    return data ?? [];
  }

  it("starts unseen and is marked when the customer opens the link", async () => {
    expect((await seenAt()).every((n) => n.seen_by_customer_at === null)).toBe(
      true,
    );
    const marked = await anon.rpc("mark_updates_seen_by_token", {
      p_token: token,
    });
    expect(marked.error).toBeNull();
    expect(marked.data).toBe(1);
    const notes = await seenAt();
    expect(
      notes.find((n) => n.visibility === "customer")?.seen_by_customer_at,
    ).not.toBeNull();
    expect(
      notes.find((n) => n.visibility === "internal")?.seen_by_customer_at,
    ).toBeNull();

    // Already seen: nothing more to mark.
    const again = await anon.rpc("mark_updates_seen_by_token", {
      p_token: token,
    });
    expect(again.data).toBe(0);
  });

  it("ignores bad links quietly and needs the account to follow the repair", async () => {
    const bad = await anon.rpc("mark_updates_seen_by_token", {
      p_token: "y".repeat(43),
    });
    expect(bad.error).toBeNull();
    expect(bad.data).toBe(0);

    const stranger = await eve.client.rpc("mark_my_updates_seen", {
      p_repair_job_id: repair,
    });
    expect(stranger.error?.message).toBe("NOT_FOUND");
  });

  it("cannot be set by the shop directly", async () => {
    const direct = await alice.client
      .from("repair_notes")
      .update({ seen_by_customer_at: new Date().toISOString() } as never)
      .eq("repair_job_id", repair);
    expect(direct.error).not.toBeNull();
  });
});
