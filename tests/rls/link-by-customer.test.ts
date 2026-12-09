import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  VALID_ORG,
  cleanup,
  createAdminClient,
  createTestUser,
  type TestUser,
  type TypedClient,
} from "./helpers";

/**
 * Linking customer accounts by customer record (run: npm run test:rls).
 *
 * Once a customer account saves ONE repair from a tracking link, every repair
 * the shop keeps under the same customer record (past and future) appears in
 * "My repairs" as linked_via 'customer', with all customer features.
 *
 * Cast:
 *   shop   owns repair business A (customers X and Y)
 *   rival  owns repair business B
 *   carol  customer account; saves one of X's repairs
 *   dan    customer account; matched by the email on X's record
 *   eve    customer account; linked to nothing
 */

let admin: TypedClient;
let shop: TestUser;
let rival: TestUser;
let carol: TestUser;
let dan: TestUser;
let eve: TestUser;
let customerX: string;
let olderX: string; // X's repair created before carol saved anything
let savedX: string; // the repair carol saves
let laterX: string; // X's repair created after carol saved
let repairY: string; // another customer at the same shop
let rivalRepair: string;

const randomPhone = () =>
  `+26377${Math.floor(1000000 + Math.random() * 8999999)}`;

async function intake(
  owner: TestUser,
  extra: Record<string, unknown>,
): Promise<string> {
  const { data, error } = await owner.client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Battery drains fast",
      p_device_type: "phone",
      p_device_brand: "Tecno",
      p_device_model: "Spark 20",
      ...extra,
    } as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return (data as { repair_job_id: string }).repair_job_id;
}

async function saveFromLink(user: TestUser, repairJobId: string) {
  const link = await shop.client
    .rpc("create_tracking_link", { p_repair_job_id: repairJobId })
    .single();
  if (link.error || !link.data) throw new Error(`link: ${link.error?.message}`);
  const saved = await user.client.rpc("save_repair_from_link", {
    p_token: link.data.tracking_token,
  });
  if (saved.error) throw new Error(`save: ${saved.error.message}`);
}

async function mine(user: TestUser) {
  const { data, error } = await user.client.rpc("list_my_repairs");
  if (error) throw new Error(`list_my_repairs: ${error.message}`);
  return Object.fromEntries(
    (data ?? []).map((row) => [row.repair_job_id, row.linked_via]),
  );
}

async function followers(repairJobId: string) {
  const { data, error } = await shop.client.rpc("list_repair_followers", {
    p_repair_job_id: repairJobId,
  });
  if (error) throw new Error(`followers: ${error.message}`);
  return (data ?? []).map((row) => `${row.user_id}:${row.linked_via}`).sort();
}

beforeAll(async () => {
  admin = createAdminClient();
  shop = await createTestUser(admin, "link-shop");
  rival = await createTestUser(admin, "link-rival");
  carol = await createTestUser(admin, "link-carol");
  dan = await createTestUser(admin, "link-dan");
  eve = await createTestUser(admin, "link-eve");

  const a = await shop.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Link Shop A",
  });
  if (a.error) throw new Error(`business A: ${a.error.message}`);
  const b = await rival.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Link Shop B",
  });
  if (b.error) throw new Error(`business B: ${b.error.message}`);
  for (const user of [carol, dan, eve]) {
    const { error } = await user.client.rpc("register_customer_account");
    if (error) throw new Error(`customer: ${error.message}`);
  }

  olderX = await intake(shop, {
    p_customer_full_name: "Customer X",
    p_customer_phone: randomPhone(),
  });
  const { data: job, error: jobError } = await shop.client
    .from("repair_jobs")
    .select("customer_id")
    .eq("id", olderX)
    .single();
  if (jobError || !job) throw new Error(`customer id: ${jobError?.message}`);
  customerX = job.customer_id;

  savedX = await intake(shop, { p_customer_id: customerX });
  repairY = await intake(shop, {
    p_customer_full_name: "Customer Y",
    p_customer_phone: randomPhone(),
  });
  rivalRepair = await intake(rival, {
    p_customer_full_name: "Rival customer",
    p_customer_phone: randomPhone(),
  });
}, 120_000);

afterAll(async () => {
  await cleanup(admin, [shop, rival, carol, dan, eve].filter(Boolean));
}, 120_000);

describe("linking by customer record", () => {
  it("shows the customer's other repairs once one is saved", async () => {
    expect(await mine(carol)).toEqual({});
    await saveFromLink(carol, savedX);
    expect(await mine(carol)).toEqual({
      [savedX]: "saved",
      [olderX]: "customer",
    });
  });

  it("shows new repairs for the same customer automatically", async () => {
    laterX = await intake(shop, {
      p_customer_id: customerX,
      p_estimate_amount: 50,
    });
    expect(await mine(carol)).toEqual({
      [savedX]: "saved",
      [olderX]: "customer",
      [laterX]: "customer",
    });

    const { data, error } = await carol.client.rpc("get_my_repair", {
      p_repair_job_id: laterX,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ state: "ok", linked_via: "customer" });
  });

  it("does not show other customers' repairs or other shops' repairs", async () => {
    const ids = Object.keys(await mine(carol));
    expect(ids).not.toContain(repairY);
    expect(ids).not.toContain(rivalRepair);
    expect(await mine(eve)).toEqual({});
    for (const id of [olderX, laterX]) {
      const peek = await eve.client.rpc("get_my_repair", {
        p_repair_job_id: id,
      });
      expect(peek.error?.message).toBe("NOT_FOUND");
    }
  });

  it("gives customer-linked repairs the full customer features", async () => {
    const stamp = async (user: TestUser) =>
      (
        await user.client.rpc("repair_activity_stamp", {
          p_repair_job_id: laterX,
        })
      ).data;
    const before = await stamp(shop);
    expect(before).toMatch(/^[0-9a-f]{32}$/);
    expect(await stamp(shop)).toBe(before); // stable while nothing changes

    const notice = await carol.client.rpc("submit_my_payment_notice", {
      p_repair_job_id: laterX,
      p_method: "ecocash",
      p_amount: 10,
      p_reference: "MP261209.0001",
    });
    expect(notice.error).toBeNull();

    // The shop's open repair page notices the "I've paid" straight away.
    const afterNotice = await stamp(shop);
    expect(afterNotice).not.toBe(before);
    // Other shops and customers learn nothing from it.
    expect(await stamp(rival)).toBeNull();
    expect(await stamp(carol)).toBeNull();

    const seen = await carol.client.rpc("mark_my_updates_seen", {
      p_repair_job_id: laterX,
    });
    expect(seen.error).toBeNull();

    const stranger = await eve.client.rpc("submit_my_payment_notice", {
      p_repair_job_id: laterX,
      p_method: "ecocash",
      p_amount: 10,
      p_reference: "MP261209.0002",
    });
    expect(stranger.error?.message).toBe("NOT_FOUND");
  });

  it("queues stage emails for customer-linked accounts", async () => {
    const { error } = await shop.client.rpc("change_repair_status", {
      p_repair_job_id: laterX,
      p_expected_status: "received",
      p_new_status: "diagnosing",
    });
    expect(error).toBeNull();
    // One for the new ticket ("received"), one for the stage change.
    const { data } = await admin
      .from("email_notifications")
      .select("user_id, to_status")
      .eq("repair_job_id", laterX)
      .order("created_at");
    expect(data).toEqual([
      { user_id: carol.id, to_status: "received" },
      { user_id: carol.id, to_status: "diagnosing" },
    ]);
  });
});

describe("the shop's follower list", () => {
  it("labels saved and customer links without duplicates", async () => {
    expect(await followers(savedX)).toEqual([`${carol.id}:saved`]);
    expect(await followers(laterX)).toEqual([`${carol.id}:customer`]);
    expect(await followers(repairY)).toEqual([]);
  });

  it("lists an email match once, after the customer link", async () => {
    // X's record now carries dan's email, then carol's.
    const toDan = await shop.client
      .from("customers")
      .update({ email: dan.email })
      .eq("id", customerX);
    expect(toDan.error).toBeNull();
    expect(await followers(laterX)).toEqual(
      [`${carol.id}:customer`, `${dan.id}:email`].sort(),
    );
    expect((await mine(dan))[laterX]).toBe("email");

    const toCarol = await shop.client
      .from("customers")
      .update({ email: carol.email })
      .eq("id", customerX);
    expect(toCarol.error).toBeNull();
    expect(await followers(laterX)).toEqual([`${carol.id}:customer`]);
    expect((await mine(carol))[laterX]).toBe("customer");

    await shop.client
      .from("customers")
      .update({ email: null })
      .eq("id", customerX);
  });

  it("removes every link to the customer record from any of its repairs", async () => {
    const { error } = await shop.client.rpc("remove_repair_follower", {
      p_repair_job_id: laterX,
      p_user_id: carol.id,
    });
    expect(error).toBeNull();
    expect(await mine(carol)).toEqual({});
    expect(await followers(savedX)).toEqual([]);
  });
});

describe("removing from my account", () => {
  it("unlinks the whole customer record but keeps other shops' customers", async () => {
    await saveFromLink(carol, olderX);
    await saveFromLink(carol, repairY);
    expect(await mine(carol)).toEqual({
      [olderX]: "saved",
      [savedX]: "customer",
      [laterX]: "customer",
      [repairY]: "saved",
    });

    // Removing from a customer-linked repair removes the saved one too.
    const { error } = await carol.client.rpc("remove_my_repair", {
      p_repair_job_id: laterX,
    });
    expect(error).toBeNull();
    expect(await mine(carol)).toEqual({ [repairY]: "saved" });
  });

  it("cannot touch another account's links", async () => {
    await eve.client.rpc("remove_my_repair", { p_repair_job_id: repairY });
    expect(await mine(carol)).toEqual({ [repairY]: "saved" });
  });
});
