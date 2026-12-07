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
 * Phase 5B tests: customer accounts and "My repairs" (run: npm run test:rls).
 *
 * Cast:
 *   shop   owns repair business A
 *   rival  owns repair business B (must not see A's followers)
 *   sam    owns supplier S
 *   carol  customer account; saves repairs from tracking links
 *   dan    customer account; matched by the email the shop records
 *   anon   signed-out visitor
 */

let admin: TypedClient;
let anon: TypedClient;
let shop: TestUser;
let rival: TestUser;
let sam: TestUser;
let carol: TestUser;
let dan: TestUser;
let businessA: string;
let repair: string;
let token: string;

async function newRepair(extra: Record<string, unknown> = {}) {
  const { data, error } = await shop.client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Screen cracked",
      p_customer_full_name: "Tendai Secretname",
      p_customer_phone: `+26377${Math.floor(1000000 + Math.random() * 8999999)}`,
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

async function createLink(repairJobId: string) {
  const { data, error } = await shop.client
    .rpc("create_tracking_link", { p_repair_job_id: repairJobId })
    .single();
  if (error || !data) throw new Error(`create link: ${error?.message}`);
  return data;
}

async function myRepairIds(user: TestUser) {
  const { data, error } = await user.client.rpc("list_my_repairs");
  if (error) throw new Error(`list_my_repairs: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.repair_job_id,
    via: row.linked_via,
  }));
}

beforeAll(async () => {
  admin = createAdminClient();
  anon = createAnonClient();
  shop = await createTestUser(admin, "cust-shop");
  rival = await createTestUser(admin, "cust-rival");
  sam = await createTestUser(admin, "cust-sam");
  carol = await createTestUser(admin, "cust-carol");
  dan = await createTestUser(admin, "cust-dan");

  const a = await shop.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Customer Shop A",
  });
  if (a.error || !a.data) throw new Error(`business A: ${a.error?.message}`);
  businessA = a.data;
  const b = await rival.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Customer Shop B",
  });
  if (b.error) throw new Error(`business B: ${b.error.message}`);
  const s = await sam.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: "RLS Customer Supplier",
  });
  if (s.error) throw new Error(`supplier: ${s.error.message}`);

  repair = await newRepair({ p_customer_phone: "+263719998877" });
  const link = await createLink(repair);
  token = link.tracking_token;

  const { error: noteError } = await shop.client.from("repair_notes").insert([
    {
      business_id: businessA,
      repair_job_id: repair,
      visibility: "internal",
      body: "SECRET-INTERNAL-NOTE",
    },
    {
      business_id: businessA,
      repair_job_id: repair,
      visibility: "customer",
      body: "Your screen has arrived",
    },
  ]);
  if (noteError) throw new Error(`notes: ${noteError.message}`);
}, 120_000);

afterAll(async () => {
  await cleanup(admin, [shop, rival, sam, carol, dan].filter(Boolean));
}, 120_000);

describe("registering a customer account", () => {
  it("creates the account once; registering again does nothing", async () => {
    expect((await carol.client.rpc("register_customer_account")).error).toBe(
      null,
    );
    expect((await carol.client.rpc("register_customer_account")).error).toBe(
      null,
    );
    expect((await dan.client.rpc("register_customer_account")).error).toBe(
      null,
    );

    const { data } = await carol.client
      .from("customer_accounts")
      .select("user_id, email_updates");
    expect(data).toEqual([{ user_id: carol.id, email_updates: true }]);
  });

  it("allows one role per account", async () => {
    const asBusiness = await carol.client.rpc("register_business", {
      ...VALID_ORG,
      p_name: "Carol's Shop",
    });
    expect(asBusiness.error?.message).toBe("ALREADY_REGISTERED");
    const asSupplier = await carol.client.rpc("register_supplier", {
      ...VALID_ORG,
      p_name: "Carol's Parts",
    });
    expect(asSupplier.error?.message).toBe("ALREADY_REGISTERED");

    for (const user of [shop, sam]) {
      const { error } = await user.client.rpc("register_customer_account");
      expect(error?.message).toBe("ALREADY_REGISTERED");
    }
  });

  it("lets a customer change only their own email preference", async () => {
    const own = await carol.client
      .from("customer_accounts")
      .update({ email_updates: false })
      .eq("user_id", carol.id)
      .select("email_updates");
    expect(own.data).toEqual([{ email_updates: false }]);

    const other = await carol.client
      .from("customer_accounts")
      .update({ email_updates: false })
      .eq("user_id", dan.id)
      .select("user_id");
    expect(other.data).toEqual([]);

    await carol.client
      .from("customer_accounts")
      .update({ email_updates: true })
      .eq("user_id", carol.id);
  });

  it("refuses customer functions for non-customers and signed-out users", async () => {
    for (const user of [shop, sam]) {
      expect((await user.client.rpc("list_my_repairs")).error?.message).toBe(
        "NO_CUSTOMER_ACCOUNT",
      );
      expect(
        (await user.client.rpc("save_repair_from_link", { p_token: token }))
          .error?.message,
      ).toBe("NO_CUSTOMER_ACCOUNT");
    }
    const anonList = await anon.rpc("list_my_repairs");
    expect(anonList.error).not.toBeNull();
    const anonSave = await anon.rpc("save_repair_from_link", {
      p_token: token,
    });
    expect(anonSave.error).not.toBeNull();
  });
});

describe("saving a repair from a tracking link", () => {
  it("starts empty", async () => {
    expect(await myRepairIds(carol)).toEqual([]);
  });

  it("saves via an active link, once", async () => {
    const first = await carol.client.rpc("save_repair_from_link", {
      p_token: token,
    });
    expect(first.error).toBeNull();
    expect(first.data).toBe(repair);
    const again = await carol.client.rpc("save_repair_from_link", {
      p_token: token,
    });
    expect(again.data).toBe(repair);

    expect(await myRepairIds(carol)).toEqual([{ id: repair, via: "saved" }]);

    const audits = await admin
      .from("audit_logs")
      .select("action")
      .eq("actor_id", carol.id)
      .eq("action", "customer.repair_saved");
    expect(audits.data).toHaveLength(1);
  });

  it("returns only customer-safe details", async () => {
    const { data, error } = await carol.client.rpc("get_my_repair", {
      p_repair_job_id: repair,
    });
    expect(error).toBeNull();
    const view = data as {
      state: string;
      linked_via: string;
      repair: { reference: string };
      updates: { body: string }[];
    };
    expect(view.state).toBe("ok");
    expect(view.linked_via).toBe("saved");
    expect(view.updates.map((u) => u.body)).toEqual([
      "Your screen has arrived",
    ]);

    const text = JSON.stringify(data);
    for (const secret of [
      "SECRET-INTERNAL-NOTE",
      "SERIAL-SECRET-123",
      "Tendai Secretname",
      "719998877", // the customer's phone (the shop's phone is public)
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("gives customers no direct table access to repairs", async () => {
    const jobs = await carol.client.from("repair_jobs").select("id");
    expect(jobs.data ?? []).toEqual([]);
    const notes = await carol.client.from("repair_notes").select("id");
    expect(notes.data ?? []).toEqual([]);

    const insert = await carol.client.from("customer_repair_links").insert({
      user_id: carol.id,
      repair_job_id: repair,
      business_id: businessA,
    });
    expect(insert.error?.code).toBe("42501");
  });

  it("keeps each customer's repairs private", async () => {
    expect(await myRepairIds(dan)).toEqual([]);
    const peek = await dan.client.rpc("get_my_repair", {
      p_repair_job_id: repair,
    });
    expect(peek.error?.message).toBe("NOT_FOUND");

    const links = await dan.client.from("customer_repair_links").select("*");
    expect(links.data).toEqual([]);
    const accounts = await dan.client.from("customer_accounts").select("*");
    expect(accounts.data?.map((a) => a.user_id)).toEqual([dan.id]);
  });

  it("rejects unknown, malformed, turned-off and expired links", async () => {
    const save = (p_token: string) =>
      dan.client.rpc("save_repair_from_link", { p_token });

    expect((await save("A".repeat(43))).error?.message).toBe("NOT_FOUND");
    expect((await save("' or 1=1 --")).error?.message).toBe("NOT_FOUND");

    const revokedRepair = await newRepair();
    const revoked = await createLink(revokedRepair);
    await shop.client.rpc("revoke_tracking_link", {
      p_tracking_link_id: revoked.tracking_link_id,
    });
    expect((await save(revoked.tracking_token)).error?.message).toBe(
      "LINK_NOT_ACTIVE",
    );

    const expiredRepair = await newRepair();
    const expired = await createLink(expiredRepair);
    const { error: expireError } = await admin
      .from("tracking_links")
      .update({
        created_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
        expires_at: new Date(Date.now() - 86_400_000).toISOString(),
      })
      .eq("id", expired.tracking_link_id);
    expect(expireError).toBeNull();
    expect((await save(expired.tracking_token)).error?.message).toBe(
      "LINK_NOT_ACTIVE",
    );

    expect(await myRepairIds(dan)).toEqual([]);
  });

  it("keeps a saved repair after the link is replaced", async () => {
    await createLink(repair); // replaces (revokes) the original link
    const { data } = await anon.rpc("get_repair_tracking", { p_token: token });
    expect((data as { state: string }).state).toBe("revoked");
    expect(await myRepairIds(carol)).toEqual([{ id: repair, via: "saved" }]);
  });
});

describe("matching repairs by verified email", () => {
  let emailRepair: string;

  it("shows a repair whose customer email matches the account", async () => {
    emailRepair = await newRepair({
      p_customer_email: dan.email.toUpperCase(),
    });
    expect(await myRepairIds(dan)).toEqual([{ id: emailRepair, via: "email" }]);
    // Other customers do not get it.
    expect((await myRepairIds(carol)).map((r) => r.id)).not.toContain(
      emailRepair,
    );
  });

  it("cannot be removed by the customer, only by changing the email", async () => {
    await dan.client.rpc("remove_my_repair", { p_repair_job_id: emailRepair });
    expect(await myRepairIds(dan)).toEqual([{ id: emailRepair, via: "email" }]);
  });
});

describe("the shop's view of followers", () => {
  it("lists followers by name only", async () => {
    const { data, error } = await shop.client.rpc("list_repair_followers", {
      p_repair_job_id: repair,
    });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(Object.keys(data![0]!).sort()).toEqual([
      "full_name",
      "linked_at",
      "linked_via",
      "user_id",
    ]);
    expect(data![0]).toMatchObject({
      user_id: carol.id,
      full_name: "RLS Test cust-carol",
      linked_via: "saved",
    });
  });

  it("hides followers from other businesses and suppliers", async () => {
    for (const user of [rival, sam, carol]) {
      const list = await user.client.rpc("list_repair_followers", {
        p_repair_job_id: repair,
      });
      expect(list.error?.message).toBe("NOT_FOUND");
      const remove = await user.client.rpc("remove_repair_follower", {
        p_repair_job_id: repair,
        p_user_id: carol.id,
      });
      expect(remove.error?.message).toBe("NOT_FOUND");
    }
    expect(await myRepairIds(carol)).toEqual([{ id: repair, via: "saved" }]);
  });

  it("lets the shop remove a saved follower", async () => {
    const { error } = await shop.client.rpc("remove_repair_follower", {
      p_repair_job_id: repair,
      p_user_id: carol.id,
    });
    expect(error).toBeNull();
    expect(await myRepairIds(carol)).toEqual([]);

    const audits = await admin
      .from("audit_logs")
      .select("action, business_id")
      .eq("actor_id", shop.id)
      .eq("action", "customer.repair_removed");
    expect(audits.data).toEqual([
      { action: "customer.repair_removed", business_id: businessA },
    ]);
  });
});

describe("removing a repair from my account", () => {
  it("removes a saved repair", async () => {
    const other = await newRepair();
    const link = await createLink(other);
    await carol.client.rpc("save_repair_from_link", {
      p_token: link.tracking_token,
    });
    expect(await myRepairIds(carol)).toEqual([{ id: other, via: "saved" }]);

    const { error } = await carol.client.rpc("remove_my_repair", {
      p_repair_job_id: other,
    });
    expect(error).toBeNull();
    expect(await myRepairIds(carol)).toEqual([]);
  });
});

describe("tracking view counts", () => {
  it("counts quick repeat loads (auto-refresh) as one visit", async () => {
    const fresh = await newRepair();
    const link = await createLink(fresh);
    for (let i = 0; i < 3; i++) {
      await anon.rpc("get_repair_tracking", { p_token: link.tracking_token });
    }
    const { data } = await shop.client
      .from("tracking_links")
      .select("view_count")
      .eq("id", link.tracking_link_id)
      .single();
    expect(data?.view_count).toBe(1);
  });
});
