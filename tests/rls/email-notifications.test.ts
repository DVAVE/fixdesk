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
 * Phase 5B part 3: queued stage-change emails (run: npm run test:rls).
 * Nothing is sent here: delivery is the app's job (lib/email). These tests
 * check what gets queued, who can see it, and the claim/finish rules.
 * Every claim is limited to this suite's repairs.
 *
 * Cast:
 *   shop   owns repair business A
 *   rival  owns repair business B
 *   carol  customer; saved repair 1 from its tracking link
 *   dan    customer; matched by the email the shop records
 *   eve    customer; follows nothing
 */

type Status = "received" | "diagnosing" | "in_repair" | "ready_for_collection";

let admin: TypedClient;
let anon: TypedClient;
let shop: TestUser;
let rival: TestUser;
let carol: TestUser;
let dan: TestUser;
let eve: TestUser;
let repair: string;

async function newRepair(extra: Record<string, unknown> = {}) {
  const { data, error } = await shop.client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Battery drains fast",
      p_customer_full_name: "Email Test Customer",
      p_customer_phone: `+26378${Math.floor(1000000 + Math.random() * 8999999)}`,
      p_device_type: "phone",
      p_device_brand: "Nokia",
      p_device_model: "G21",
      ...extra,
    } as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return (data as { repair_job_id: string }).repair_job_id;
}

async function move(repairJobId: string, from: Status, to: Status) {
  const { error } = await shop.client.rpc("change_repair_status", {
    p_repair_job_id: repairJobId,
    p_expected_status: from,
    p_new_status: to,
  });
  if (error) throw new Error(`status: ${error.message}`);
}

async function queued(repairJobId: string) {
  const { data, error } = await admin
    .from("email_notifications")
    .select(
      "id, user_id, to_status, status, attempts, last_error, next_attempt_at",
    )
    .eq("repair_job_id", repairJobId)
    .order("created_at");
  if (error) throw new Error(`queued: ${error.message}`);
  return data;
}

async function claim(repairJobId: string) {
  const { data, error } = await admin.rpc("claim_email_notifications", {
    p_limit: 10,
    p_repair_job_id: repairJobId,
  });
  if (error) throw new Error(`claim: ${error.message}`);
  return data;
}

beforeAll(async () => {
  admin = createAdminClient();
  anon = createAnonClient();
  shop = await createTestUser(admin, "mail-shop");
  rival = await createTestUser(admin, "mail-rival");
  carol = await createTestUser(admin, "mail-carol");
  dan = await createTestUser(admin, "mail-dan");
  eve = await createTestUser(admin, "mail-eve");

  for (const [user, name] of [
    [shop, "RLS Mail Shop A"],
    [rival, "RLS Mail Shop B"],
  ] as const) {
    const { error } = await user.client.rpc("register_business", {
      ...VALID_ORG,
      p_name: name,
    });
    if (error) throw new Error(`business: ${error.message}`);
  }
  for (const user of [carol, dan, eve]) {
    const { error } = await user.client.rpc("register_customer_account");
    if (error) throw new Error(`customer: ${error.message}`);
  }

  repair = await newRepair({ p_customer_email: dan.email });
  const { data: link, error: linkError } = await shop.client
    .rpc("create_tracking_link", { p_repair_job_id: repair })
    .single();
  if (linkError || !link) throw new Error(`link: ${linkError?.message}`);
  const save = await carol.client.rpc("save_repair_from_link", {
    p_token: link.tracking_token,
  });
  if (save.error) throw new Error(`save: ${save.error.message}`);
}, 120_000);

afterAll(async () => {
  await cleanup(admin, [shop, rival, carol, dan, eve].filter(Boolean));
}, 120_000);

describe("queueing", () => {
  it("queues a 'received' email at intake for an email-matched account", async () => {
    const rows = await queued(repair);
    expect(rows.map((r) => [r.user_id, r.to_status, r.status])).toEqual([
      [dan.id, "received", "pending"],
    ]);
  });

  it("queues one email per following account on each status change", async () => {
    await move(repair, "received", "diagnosing");
    const rows = (await queued(repair)).filter(
      (r) => r.to_status === "diagnosing",
    );
    expect(rows.map((r) => r.user_id).sort()).toEqual(
      [carol.id, dan.id].sort(),
    );
    expect(rows.every((r) => r.status === "pending")).toBe(true);
    expect(rows.map((r) => r.user_id)).not.toContain(eve.id);
  });

  it("does not queue emails for accounts that turned them off", async () => {
    await dan.client
      .from("customer_accounts")
      .update({ email_updates: false })
      .eq("user_id", dan.id);
    await move(repair, "diagnosing", "in_repair");
    const rows = (await queued(repair)).filter(
      (r) => r.to_status === "in_repair",
    );
    expect(rows.map((r) => r.user_id)).toEqual([carol.id]);
  });
});

describe("access", () => {
  it("lets the shop read its own email status, nobody else", async () => {
    const own = await shop.client
      .from("email_notifications")
      .select("user_id, status, to_status")
      .eq("repair_job_id", repair);
    expect(own.error).toBeNull();
    expect(own.data!.length).toBeGreaterThanOrEqual(4);

    for (const user of [rival, carol, eve]) {
      const { data } = await user.client
        .from("email_notifications")
        .select("id")
        .eq("repair_job_id", repair);
      expect(data ?? []).toEqual([]);
    }
    const anonRead = await anon.from("email_notifications").select("id");
    expect(anonRead.data ?? []).toEqual([]);
  });

  it("never exposes delivery internals or allows writes", async () => {
    const hidden = await shop.client
      .from("email_notifications")
      .select("provider_message_id" as "id");
    expect(hidden.error?.code).toBe("42501");

    const insert = await shop.client.from("email_notifications").insert({
      business_id: randomUUID(),
      repair_job_id: repair,
      status_history_id: randomUUID(),
      user_id: carol.id,
      to_status: "received",
    });
    expect(insert.error?.code).toBe("42501");
  });

  it("allows only the server (service role) to claim or finish emails", async () => {
    for (const client of [shop.client, carol.client, anon]) {
      const claimed = await client.rpc("claim_email_notifications", {
        p_repair_job_id: repair,
      });
      expect(claimed.error).not.toBeNull();
      const finished = await client.rpc("finish_email_notification", {
        p_notification_id: randomUUID(),
        p_sent: true,
      });
      expect(finished.error).not.toBeNull();
    }
    // Nothing was claimed by the refused calls.
    expect((await queued(repair)).some((r) => r.status === "sending")).toBe(
      false,
    );
  });
});

describe("delivery rules", () => {
  it("claims only the latest stage per person, skipping older ones", async () => {
    const rows = await claim(repair);
    // carol: in_repair (latest). dan: opted out since, so nothing.
    expect(rows.map((r) => [r.recipient_email, r.to_status])).toEqual([
      [carol.email, "in_repair"],
    ]);
    expect(rows[0]).toMatchObject({
      business_name: "RLS Mail Shop A",
      device_brand: "Nokia",
      repair_job_id: repair,
    });

    const after = await queued(repair);
    const carolRows = after.filter((r) => r.user_id === carol.id);
    expect(carolRows.map((r) => [r.to_status, r.status, r.last_error])).toEqual(
      [
        ["diagnosing", "skipped", "superseded"],
        ["in_repair", "sending", null],
      ],
    );
    const danRows = after.filter((r) => r.user_id === dan.id);
    expect(danRows.map((r) => r.status)).toEqual(["skipped", "skipped"]);
    expect(danRows.map((r) => r.last_error)).toEqual([
      "superseded",
      "opted_out",
    ]);

    // Claimed rows are not handed out twice.
    expect(await claim(repair)).toEqual([]);
  });

  it("records a successful send", async () => {
    const sending = (await queued(repair)).find((r) => r.status === "sending")!;
    const { error } = await admin.rpc("finish_email_notification", {
      p_notification_id: sending.id,
      p_sent: true,
      p_provider_message_id: "msg_test",
    });
    expect(error).toBeNull();
    const row = (await queued(repair)).find((r) => r.id === sending.id)!;
    expect(row.status).toBe("sent");
  });

  it("retries temporary failures later and stops on permanent ones", async () => {
    await move(repair, "in_repair", "ready_for_collection");
    const [first] = await claim(repair);
    await admin.rpc("finish_email_notification", {
      p_notification_id: first!.notification_id,
      p_sent: false,
      p_error: "resend_429_rate_limit_exceeded",
    });
    let row = (await queued(repair)).find(
      (r) => r.id === first!.notification_id,
    )!;
    expect(row.status).toBe("failed");
    expect(new Date(row.next_attempt_at).getTime()).toBeGreaterThan(Date.now());
    expect(await claim(repair)).toEqual([]); // not due yet

    // Make it due again, then fail permanently.
    await admin
      .from("email_notifications")
      .update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", first!.notification_id);
    const [again] = await claim(repair);
    expect(again?.notification_id).toBe(first!.notification_id);
    await admin.rpc("finish_email_notification", {
      p_notification_id: first!.notification_id,
      p_sent: false,
      p_error: "resend_403_validation_error",
      p_permanent: true,
    });
    row = (await queued(repair)).find((r) => r.id === first!.notification_id)!;
    expect(row).toMatchObject({
      status: "failed",
      attempts: 5,
      last_error: "resend_403_validation_error",
    });
    await admin
      .from("email_notifications")
      .update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", first!.notification_id);
    expect(await claim(repair)).toEqual([]); // never again
  });

  it("skips emails to accounts the shop removed", async () => {
    const other = await newRepair();
    const { data: link } = await shop.client
      .rpc("create_tracking_link", { p_repair_job_id: other })
      .single();
    await carol.client.rpc("save_repair_from_link", {
      p_token: link!.tracking_token,
    });
    await move(other, "received", "diagnosing");
    await shop.client.rpc("remove_repair_follower", {
      p_repair_job_id: other,
      p_user_id: carol.id,
    });
    expect(await claim(other)).toEqual([]);
    const rows = await queued(other);
    expect(rows.map((r) => [r.status, r.last_error])).toEqual([
      ["skipped", "not_following"],
    ]);
  });
});
