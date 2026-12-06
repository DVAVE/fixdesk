import { randomUUID } from "node:crypto";

import { type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { REPAIR_STATUS_TRANSITIONS } from "@/features/repairs/status";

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
 * Phase 3 isolation and business-rule tests (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A (creates the records under test)
 *   bob    owns repair business B (tries to reach A's data)
 *   sam    owns supplier S (repair features are not for suppliers)
 */

const BUCKET = "repair-attachments";
// Smallest valid PNG (1×1 transparent pixel).
const PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  ),
);

let admin: TypedClient;
let alice: TestUser;
let bob: TestUser;
let sam: TestUser;
let businessA: string;
let businessB: string;
const uploadedPaths: string[] = [];

type Intake = {
  repair_job_id: string;
  repair_reference: string;
  already_existed: boolean;
};

let repairA: Intake;
let customerA: string;
let deviceA: string;

async function registerBusiness(user: TestUser, name: string) {
  const { data, error } = await user.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: name,
  });
  if (error || !data) throw new Error(`register_business: ${error?.message}`);
  return data;
}

function newCustomerIntake(phone: string, key = randomUUID()) {
  return {
    p_intake_key: key,
    p_reported_fault: "Cracked screen",
    p_customer_full_name: "RLS Test Customer",
    p_customer_phone: phone,
    p_device_type: "phone" as const,
    p_device_brand: "Samsung",
    p_device_model: "Galaxy A54",
  };
}

async function intake(
  client: TypedClient,
  args: Parameters<TypedClient["rpc"]>[1] & object,
): Promise<Intake> {
  const { data, error } = await client
    .rpc("create_repair_intake", args as never)
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return data as Intake;
}

beforeAll(async () => {
  admin = createAdminClient();
  alice = await createTestUser(admin, "rep-alice");
  bob = await createTestUser(admin, "rep-bob");
  sam = await createTestUser(admin, "rep-sam");

  businessA = await registerBusiness(alice, "RLS Repairs Business A");
  businessB = await registerBusiness(bob, "RLS Repairs Business B");
  const { error } = await sam.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: "RLS Repairs Supplier S",
  });
  if (error) throw new Error(`register_supplier: ${error.message}`);

  repairA = await intake(alice.client, newCustomerIntake("+263771000001"));
  const { data: job } = await alice.client
    .from("repair_jobs")
    .select("customer_id, device_id")
    .eq("id", repairA.repair_job_id)
    .single();
  customerA = job!.customer_id;
  deviceA = job!.device_id;
});

afterAll(async () => {
  if (!admin) return;
  if (uploadedPaths.length > 0) {
    await admin.storage.from(BUCKET).remove(uploadedPaths);
  }
  await cleanup(admin, [alice, bob, sam].filter(Boolean));
});

describe("repair intake", () => {
  it("assigns a server-generated reference and records history and audit", async () => {
    expect(repairA.repair_reference).toBe("FD-00001");
    expect(repairA.already_existed).toBe(false);

    const { data: history } = await alice.client
      .from("repair_status_history")
      .select("from_status, to_status, changed_by")
      .eq("repair_job_id", repairA.repair_job_id);
    expect(history).toEqual([
      { from_status: null, to_status: "received", changed_by: alice.id },
    ]);

    const { data: audit } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", repairA.repair_job_id);
    expect(audit?.map((row) => row.action)).toContain("repair.created");
  });

  it("returns the same repair when the same form is submitted twice", async () => {
    const key = randomUUID();
    const args = newCustomerIntake("+263771000002", key);
    const [first, second] = await Promise.all([
      intake(alice.client, args),
      intake(alice.client, args),
    ]);
    expect(first.repair_job_id).toBe(second.repair_job_id);
    expect([first.already_existed, second.already_existed].sort()).toEqual([
      false,
      true,
    ]);
  });

  it("gives concurrent repairs unique, sequential references", async () => {
    const results = await Promise.all(
      [3, 4, 5].map((n) =>
        intake(alice.client, {
          p_intake_key: randomUUID(),
          p_reported_fault: `Concurrent ${n}`,
          p_customer_id: customerA,
          p_device_id: deviceA,
        }),
      ),
    );
    const references = results.map((r) => r.repair_reference).sort();
    expect(new Set(references).size).toBe(3);
    expect(references).toEqual(["FD-00003", "FD-00004", "FD-00005"]);
  });

  it("refuses a second customer with the same phone number", async () => {
    const { error } = await alice.client
      .rpc("create_repair_intake", newCustomerIntake("+263771000001"))
      .single();
    expect(error?.message).toBe("CUSTOMER_PHONE_EXISTS");

    const { error: insertError } = await alice.client.from("customers").insert({
      business_id: businessA,
      full_name: "Duplicate",
      phone: "+263771000001",
    });
    expect(insertError?.code).toBe("23505");
  });

  it("lets each business number its repairs independently", async () => {
    const bobRepair = await intake(
      bob.client,
      newCustomerIntake("+263771000001"),
    );
    expect(bobRepair.repair_reference).toBe("FD-00001");
  });

  it("is not available to suppliers or anonymous visitors", async () => {
    const { error } = await sam.client
      .rpc("create_repair_intake", newCustomerIntake("+263771000009"))
      .single();
    expect(error?.message).toBe("NO_BUSINESS");

    const anon = createAnonClient();
    const { error: anonError } = await anon
      .rpc("create_repair_intake", newCustomerIntake("+263771000009"))
      .single();
    expect(anonError).not.toBeNull();
  });
});

describe("cross-business isolation", () => {
  it("hides business A's records from business B", async () => {
    const tables = [
      ["customers", "id", customerA],
      ["devices", "id", deviceA],
      ["repair_jobs", "id", repairA.repair_job_id],
      ["repair_status_history", "repair_job_id", repairA.repair_job_id],
      ["repair_job_list", "id", repairA.repair_job_id],
      ["device_list", "id", deviceA],
    ] as const;
    // Untyped client: the typed one cannot express a loop over mixed
    // tables and views. RLS behaves identically.
    const untyped = bob.client as unknown as SupabaseClient;
    for (const [table, column, value] of tables) {
      const { data, error } = await untyped
        .from(table)
        .select("*")
        .eq(column, value);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
  });

  it("hides repair data from suppliers and anonymous visitors", async () => {
    const anon = createAnonClient();
    for (const client of [sam.client, anon]) {
      const { data } = await client.from("repair_jobs").select("id");
      expect(data ?? []).toEqual([]);
    }
  });

  it("stops business B changing business A's records", async () => {
    const { data: updated } = await bob.client
      .from("repair_jobs")
      .update({ diagnosis: "hijacked" })
      .eq("id", repairA.repair_job_id)
      .select("id");
    expect(updated).toEqual([]);

    const { data: customerUpdate } = await bob.client
      .from("customers")
      .update({ full_name: "hijacked" })
      .eq("id", customerA)
      .select("id");
    expect(customerUpdate).toEqual([]);
  });

  it("stops business B inserting into business A", async () => {
    const { error } = await bob.client.from("customers").insert({
      business_id: businessA,
      full_name: "Injected",
      phone: "+263771000099",
    });
    expect(error?.code).toBe("42501");

    const { error: noteError } = await bob.client.from("repair_notes").insert({
      business_id: businessA,
      repair_job_id: repairA.repair_job_id,
      body: "Injected",
    });
    expect(noteError?.code).toBe("42501");
  });

  it("stops business B linking its rows to business A's records", async () => {
    // Own business_id, but A's customer: the composite foreign key fails.
    const { error: deviceError } = await bob.client.from("devices").insert({
      business_id: businessB,
      customer_id: customerA,
      device_type: "phone",
      brand: "X",
      model: "Y",
    });
    expect(deviceError?.code).toBe("23503");

    const { error: noteError } = await bob.client.from("repair_notes").insert({
      business_id: businessB,
      repair_job_id: repairA.repair_job_id,
      body: "Injected",
    });
    expect(noteError?.code).toBe("23503");

    const { error: intakeError } = await bob.client
      .rpc("create_repair_intake", {
        p_intake_key: randomUUID(),
        p_reported_fault: "Using A's customer",
        p_customer_id: customerA,
        p_device_id: deviceA,
      })
      .single();
    expect(intakeError?.message).toBe("CUSTOMER_NOT_FOUND");
  });

  it("stops business B changing business A's repair status", async () => {
    const { error } = await bob.client.rpc("change_repair_status", {
      p_repair_job_id: repairA.repair_job_id,
      p_expected_status: "received",
      p_new_status: "diagnosing",
    });
    expect(error?.message).toBe("NOT_FOUND");
  });
});

describe("protected columns and tables", () => {
  it("does not let users set status or reference directly", async () => {
    const { error: statusError } = await alice.client
      .from("repair_jobs")
      .update({ status: "collected" } as never)
      .eq("id", repairA.repair_job_id);
    expect(statusError?.code).toBe("42501");

    const { error: referenceError } = await alice.client
      .from("repair_jobs")
      .update({ reference: "FD-99999" } as never)
      .eq("id", repairA.repair_job_id);
    expect(referenceError?.code).toBe("42501");
  });

  it("does not let users write status history or delete records", async () => {
    const { error } = await alice.client.from("repair_status_history").insert({
      business_id: businessA,
      repair_job_id: repairA.repair_job_id,
      to_status: "collected",
    } as never);
    expect(error?.code).toBe("42501");

    const { error: deleteError } = await alice.client
      .from("repair_jobs")
      .delete()
      .eq("id", repairA.repair_job_id);
    expect(deleteError?.code).toBe("42501");
  });

  it("matches the app's transition list to the database", async () => {
    const { data, error } = await alice.client
      .from("repair_status_transitions")
      .select("from_status, to_status");
    expect(error).toBeNull();
    const fromDb = (data ?? [])
      .map((t) => `${t.from_status}>${t.to_status}`)
      .sort();
    const fromApp = Object.entries(REPAIR_STATUS_TRANSITIONS)
      .flatMap(([from, tos]) => tos.map((to) => `${from}>${to}`))
      .sort();
    expect(fromDb).toEqual(fromApp);
  });
});

describe("status workflow", () => {
  it("enforces transitions, detects stale changes and closes the job", async () => {
    const job = await intake(alice.client, {
      p_intake_key: randomUUID(),
      p_reported_fault: "Workflow test",
      p_customer_id: customerA,
      p_device_id: deviceA,
      p_estimate_amount: 30,
    });
    const change = (expected: string, next: string, note?: string) =>
      alice.client.rpc("change_repair_status", {
        p_repair_job_id: job.repair_job_id,
        p_expected_status: expected as never,
        p_new_status: next as never,
        p_note: note,
      });

    expect((await change("received", "collected")).error?.message).toBe(
      "INVALID_STATUS_TRANSITION",
    );
    expect((await change("diagnosing", "in_repair")).error?.message).toBe(
      "STATUS_CHANGED",
    );

    for (const [from, to] of [
      ["received", "diagnosing"],
      ["diagnosing", "in_repair"],
      ["in_repair", "ready_for_collection"],
      ["ready_for_collection", "collected"],
    ]) {
      const { error } = await change(from!, to!, `to ${to}`);
      expect(error, `${from} -> ${to}`).toBeNull();
    }

    const { data: closed } = await alice.client
      .from("repair_jobs")
      .select("status, completed_at, collected_at")
      .eq("id", job.repair_job_id)
      .single();
    expect(closed?.status).toBe("collected");
    expect(closed?.completed_at).not.toBeNull();
    expect(closed?.collected_at).not.toBeNull();

    const { data: history } = await alice.client
      .from("repair_status_history")
      .select("to_status, note")
      .eq("repair_job_id", job.repair_job_id)
      .order("created_at");
    expect(history?.map((h) => h.to_status)).toEqual([
      "received",
      "diagnosing",
      "in_repair",
      "ready_for_collection",
      "collected",
    ]);

    const { error: editError } = await alice.client
      .from("repair_jobs")
      .update({ diagnosis: "after closing" })
      .eq("id", job.repair_job_id);
    expect(editError?.message).toBe("REPAIR_CLOSED");
  });

  it("audits estimate changes", async () => {
    await alice.client
      .from("repair_jobs")
      .update({ estimate_amount: 45.5 })
      .eq("id", repairA.repair_job_id);
    const { data } = await alice.client
      .from("audit_logs")
      .select("metadata")
      .eq("entity_id", repairA.repair_job_id)
      .eq("action", "repair.estimate_changed");
    expect(data?.[0]?.metadata).toMatchObject({ to_amount: 45.5 });
  });
});

describe("photo storage", () => {
  it("lets members upload and read photos in their own folder only", async () => {
    const path = `${businessA}/${repairA.repair_job_id}/${randomUUID()}.png`;
    const { error } = await alice.client.storage
      .from(BUCKET)
      .upload(path, PNG, { contentType: "image/png" });
    expect(error).toBeNull();
    uploadedPaths.push(path);

    const { data: own } = await alice.client.storage
      .from(BUCKET)
      .download(path);
    expect(own).not.toBeNull();

    const { data: stolen, error: bobError } = await bob.client.storage
      .from(BUCKET)
      .download(path);
    expect(stolen).toBeNull();
    expect(bobError).not.toBeNull();

    const { data: signed } = await bob.client.storage
      .from(BUCKET)
      .createSignedUrl(path, 60);
    expect(signed).toBeNull();
  });

  it("refuses uploads into another business's folder or to unknown repairs", async () => {
    const intoA = `${businessA}/${repairA.repair_job_id}/${randomUUID()}.png`;
    const { error } = await bob.client.storage
      .from(BUCKET)
      .upload(intoA, PNG, { contentType: "image/png" });
    expect(error).not.toBeNull();

    const unknownJob = `${businessA}/${randomUUID()}/${randomUUID()}.png`;
    const { error: unknownError } = await alice.client.storage
      .from(BUCKET)
      .upload(unknownJob, PNG, { contentType: "image/png" });
    expect(unknownError).not.toBeNull();

    const notUuid = `not-a-uuid/${randomUUID()}.png`;
    const { error: badPathError } = await alice.client.storage
      .from(BUCKET)
      .upload(notUuid, PNG, { contentType: "image/png" });
    expect(badPathError).not.toBeNull();
  });

  it("refuses files that are not allowed image types", async () => {
    const path = `${businessA}/${repairA.repair_job_id}/${randomUUID()}.html`;
    const { error } = await alice.client.storage
      .from(BUCKET)
      .upload(path, new TextEncoder().encode("<script>"), {
        contentType: "text/html",
      });
    expect(error).not.toBeNull();
  });

  it("checks attachment records point at the repair's own folder", async () => {
    const id = randomUUID();
    const { error } = await alice.client.from("repair_attachments").insert({
      id,
      business_id: businessA,
      repair_job_id: repairA.repair_job_id,
      storage_path: `${businessB}/${repairA.repair_job_id}/${id}.png`,
      file_name: "x.png",
      content_type: "image/png",
      size_bytes: PNG.byteLength,
    });
    expect(error?.code).toBe("23514");
  });
});
