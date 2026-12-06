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
 * Phase 4 parts-sourcing isolation and business-rule tests
 * (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A (creates parts requests)
 *   bob    owns repair business B (must not reach A's requests or quotes)
 *   sue    owns supplier S1: screens + batteries
 *   sid    staff member of S1 (cannot change the supplier profile)
 *   tom    owns supplier S2: screens
 *   val    owns supplier S3: batteries only (not eligible for screens)
 */

let admin: TypedClient;
let alice: TestUser;
let bob: TestUser;
let sue: TestUser;
let sid: TestUser;
let tom: TestUser;
let val: TestUser;

let businessA: string;
let supplierS1: string;
let supplierS2: string;
let supplierS3: string;
let screens: string;
let batteries: string;
let repairA: string;
let repairB: string;

let requestId: string;
let quoteS1: string;
let quoteS2: string;

async function registerBusiness(user: TestUser, name: string) {
  const { data, error } = await user.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: name,
  });
  if (error || !data) throw new Error(`register_business: ${error?.message}`);
  return data;
}

async function registerSupplier(user: TestUser, name: string) {
  const { data, error } = await user.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: name,
  });
  if (error || !data) throw new Error(`register_supplier: ${error?.message}`);
  return data;
}

function profile(name: string, categoryIds: string[]) {
  return {
    p_name: name,
    p_phone: "+263772000000",
    p_city: "Bulawayo",
    p_delivers_nationwide: true,
    p_category_ids: categoryIds,
  };
}

async function setProfile(user: TestUser, name: string, categoryIds: string[]) {
  const { error } = await user.client.rpc(
    "update_supplier_profile",
    profile(name, categoryIds),
  );
  if (error) throw new Error(`update_supplier_profile: ${error.message}`);
}

async function intake(client: TypedClient, phone: string) {
  const { data, error } = await client
    .rpc("create_repair_intake", {
      p_intake_key: randomUUID(),
      p_reported_fault: "Cracked screen",
      p_customer_full_name: "RLS Parts Customer",
      p_customer_phone: phone,
      p_device_type: "phone",
      p_device_brand: "Samsung",
      p_device_model: "Galaxy A54",
    })
    .single();
  if (error || !data) throw new Error(`intake: ${error?.message}`);
  return data.repair_job_id;
}

function requestArgs(overrides: Record<string, unknown> = {}) {
  return {
    p_request_key: randomUUID(),
    p_category_id: screens,
    p_part_name: "Screen assembly",
    p_supplier_ids: [supplierS1, supplierS2],
    p_device_make: "Samsung",
    p_device_model: "Galaxy A54",
    p_quantity: 1,
    ...overrides,
  };
}

async function createRequest(
  client: TypedClient,
  overrides: Record<string, unknown> = {},
) {
  const { data, error } = await client
    .rpc("create_parts_request", requestArgs(overrides) as never)
    .single();
  if (error || !data)
    throw new Error(`create_parts_request: ${error?.message}`);
  return data as {
    parts_request_id: string;
    parts_request_reference: string;
    already_existed: boolean;
  };
}

function quoteArgs(partsRequestId: string, overrides = {}) {
  return {
    p_parts_request_id: partsRequestId,
    p_unit_price: 45.5,
    p_quantity: 1,
    p_part_condition: "new_compatible" as const,
    p_available_in_days: 1,
    p_warranty_days: 30,
    ...overrides,
  };
}

async function submitQuote(
  client: TypedClient,
  partsRequestId: string,
  overrides = {},
) {
  const { data, error } = await client
    .rpc("submit_supplier_quote", quoteArgs(partsRequestId, overrides))
    .single();
  if (error || !data)
    throw new Error(`submit_supplier_quote: ${error?.message}`);
  return data;
}

beforeAll(async () => {
  admin = createAdminClient();
  [alice, bob, sue, sid, tom, val] = await Promise.all([
    createTestUser(admin, "parts-alice"),
    createTestUser(admin, "parts-bob"),
    createTestUser(admin, "parts-sue"),
    createTestUser(admin, "parts-sid"),
    createTestUser(admin, "parts-tom"),
    createTestUser(admin, "parts-val"),
  ]);

  businessA = await registerBusiness(alice, "RLS Parts Business A");
  await registerBusiness(bob, "RLS Parts Business B");
  supplierS1 = await registerSupplier(sue, "RLS Parts Supplier S1");
  supplierS2 = await registerSupplier(tom, "RLS Parts Supplier S2");
  supplierS3 = await registerSupplier(val, "RLS Parts Supplier S3");

  // There is no staff-invite flow yet, so the staff membership is created
  // with the admin client.
  const { error: staffError } = await admin
    .from("supplier_members")
    .insert({ supplier_id: supplierS1, user_id: sid.id, role: "staff" });
  if (staffError) throw new Error(`staff member: ${staffError.message}`);

  const { data: categories, error } = await alice.client
    .from("parts_categories")
    .select("id, slug");
  if (error || !categories) throw new Error(`categories: ${error?.message}`);
  screens = categories.find((c) => c.slug === "screens")!.id;
  batteries = categories.find((c) => c.slug === "batteries")!.id;

  repairA = await intake(alice.client, "+263771100001");
  repairB = await intake(bob.client, "+263771100002");
});

afterAll(async () => {
  if (!admin) return;
  await cleanup(admin, [alice, bob, sue, sid, tom, val].filter(Boolean));
});

describe("parts categories", () => {
  it("are readable by signed-in users only and cannot be changed", async () => {
    expect(screens).toBeTruthy();
    expect(batteries).toBeTruthy();

    const { data: anonRows } = await createAnonClient()
      .from("parts_categories")
      .select("id");
    expect(anonRows ?? []).toEqual([]);

    const { error } = await alice.client
      .from("parts_categories")
      .insert({ slug: "hacked", name: "Hacked" } as never);
    expect(error?.code).toBe("42501");
  });
});

describe("supplier profile", () => {
  it("lets the owner set categories and operating area in one call", async () => {
    await setProfile(sue, "RLS Parts Supplier S1", [screens, batteries]);
    await setProfile(tom, "RLS Parts Supplier S2", [screens]);
    await setProfile(val, "RLS Parts Supplier S3", [batteries]);

    const { data } = await sue.client
      .from("supplier_parts_categories")
      .select("category_id")
      .eq("supplier_id", supplierS1);
    expect(data?.map((row) => row.category_id).sort()).toEqual(
      [screens, batteries].sort(),
    );

    const { data: supplier } = await sue.client
      .from("suppliers")
      .select("city, delivers_nationwide")
      .eq("id", supplierS1)
      .single();
    expect(supplier).toEqual({ city: "Bulawayo", delivers_nationwide: true });
  });

  it("refuses staff, businesses and unknown categories", async () => {
    const staff = await sid.client.rpc(
      "update_supplier_profile",
      profile("Renamed", [screens]),
    );
    expect(staff.error?.message).toBe("NOT_OWNER");

    const business = await alice.client.rpc(
      "update_supplier_profile",
      profile("Renamed", [screens]),
    );
    expect(business.error?.message).toBe("NO_SUPPLIER");

    const unknown = await sue.client.rpc(
      "update_supplier_profile",
      profile("RLS Parts Supplier S1", [randomUUID()]),
    );
    expect(unknown.error?.message).toBe("CATEGORY_NOT_FOUND");
  });

  it("does not let a supplier add categories to another supplier", async () => {
    const { error } = await sue.client
      .from("supplier_parts_categories")
      .insert({ supplier_id: supplierS3, category_id: screens });
    expect(error?.code).toBe("42501");
  });
});

describe("supplier directory", () => {
  it("lists only suppliers that stock the category, to businesses only", async () => {
    const { data, error } = await alice.client.rpc("list_parts_suppliers", {
      p_category_id: screens,
    });
    expect(error).toBeNull();
    const ids = (data ?? []).map((row) => row.supplier_id);
    expect(ids).toEqual(expect.arrayContaining([supplierS1, supplierS2]));
    expect(ids).not.toContain(supplierS3);

    const supplierCall = await sue.client.rpc("list_parts_suppliers", {
      p_category_id: screens,
    });
    expect(supplierCall.error?.message).toBe("NO_BUSINESS");

    const anonCall = await createAnonClient().rpc("list_parts_suppliers", {
      p_category_id: screens,
    });
    expect(anonCall.error).not.toBeNull();
  });
});

describe("creating parts requests", () => {
  it("creates a request with a server reference, recipients and an audit log", async () => {
    const created = await createRequest(alice.client, {
      p_repair_job_id: repairA,
    });
    requestId = created.parts_request_id;
    expect(created.parts_request_reference).toBe("PR-00001");
    expect(created.already_existed).toBe(false);

    const { data: recipients } = await alice.client
      .from("parts_request_recipients")
      .select("supplier_id")
      .eq("parts_request_id", requestId);
    expect(recipients?.map((r) => r.supplier_id).sort()).toEqual(
      [supplierS1, supplierS2].sort(),
    );

    const { data: audit } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", requestId);
    expect(audit?.map((row) => row.action)).toContain("parts_request.created");
  });

  it("returns the same request when the form is submitted twice, even concurrently", async () => {
    const key = randomUUID();
    const [first, second] = await Promise.all([
      createRequest(alice.client, { p_request_key: key }),
      createRequest(alice.client, { p_request_key: key }),
    ]);
    expect(first.parts_request_id).toBe(second.parts_request_id);
    expect([first.already_existed, second.already_existed].sort()).toEqual([
      false,
      true,
    ]);
  });

  it("rejects ineligible, missing or foreign references", async () => {
    const call = (overrides: Record<string, unknown>) =>
      alice.client
        .rpc("create_parts_request", requestArgs(overrides) as never)
        .single();

    expect((await call({ p_supplier_ids: [supplierS3] })).error?.message).toBe(
      "SUPPLIER_NOT_ELIGIBLE",
    );
    expect((await call({ p_supplier_ids: [] })).error?.message).toBe(
      "NO_RECIPIENTS",
    );
    expect((await call({ p_repair_job_id: repairB })).error?.message).toBe(
      "REPAIR_NOT_FOUND",
    );
    expect((await call({ p_category_id: randomUUID() })).error?.message).toBe(
      "CATEGORY_NOT_FOUND",
    );
    expect((await call({ p_quantity: 0 })).error?.code).toBe("23514");
  });

  it("refuses suppliers, anonymous callers and direct inserts", async () => {
    const supplier = await sue.client
      .rpc("create_parts_request", requestArgs() as never)
      .single();
    expect(supplier.error?.message).toBe("NO_BUSINESS");

    const anon = await createAnonClient()
      .rpc("create_parts_request", requestArgs() as never)
      .single();
    expect(anon.error).not.toBeNull();

    const direct = await alice.client.from("parts_requests").insert({
      business_id: businessA,
      reference: "PR-99999",
      category_id: screens,
      part_name: "Direct insert",
      request_key: randomUUID(),
    } as never);
    expect(direct.error?.code).toBe("42501");
  });
});

describe("who can see a parts request", () => {
  it("shows it to recipients only, never to other suppliers or businesses", async () => {
    const read = (client: TypedClient) =>
      client.from("parts_requests").select("id").eq("id", requestId);

    expect((await read(alice.client)).data).toHaveLength(1);
    expect((await read(sue.client)).data).toHaveLength(1);
    expect((await read(sid.client)).data).toHaveLength(1);
    expect((await read(tom.client)).data).toHaveLength(1);
    expect((await read(val.client)).data).toEqual([]);
    expect((await read(bob.client)).data).toEqual([]);
    expect((await read(createAnonClient())).data ?? []).toEqual([]);
  });

  it("never reveals the linked repair or its customer to suppliers", async () => {
    const { data: jobs } = await sue.client
      .from("repair_jobs")
      .select("id")
      .eq("id", repairA);
    expect(jobs).toEqual([]);

    const { data: customers } = await sue.client.from("customers").select("id");
    expect(customers).toEqual([]);
  });

  it("lets each side read the other's profile only once connected", async () => {
    const { data: business } = await sue.client
      .from("businesses")
      .select("name")
      .eq("id", businessA);
    expect(business).toEqual([{ name: "RLS Parts Business A" }]);

    const { data: unrelated } = await val.client
      .from("businesses")
      .select("id")
      .eq("id", businessA);
    expect(unrelated).toEqual([]);

    const { data: supplier } = await alice.client
      .from("suppliers")
      .select("name")
      .eq("id", supplierS1);
    expect(supplier).toEqual([{ name: "RLS Parts Supplier S1" }]);

    const { data: notContacted } = await bob.client
      .from("suppliers")
      .select("id")
      .in("id", [supplierS1, supplierS2, supplierS3]);
    expect(notContacted).toEqual([]);
  });

  it("limits the supplier request list to the supplier's own rows", async () => {
    const { data: s1Rows } = await sue.client
      .from("supplier_request_list")
      .select("id, supplier_id, business_name");
    expect(s1Rows?.every((row) => row.supplier_id === supplierS1)).toBe(true);
    expect(s1Rows?.map((row) => row.id)).toContain(requestId);
    expect(s1Rows?.[0]?.business_name).toBe("RLS Parts Business A");

    const { data: s3Rows } = await val.client
      .from("supplier_request_list")
      .select("id");
    expect(s3Rows).toEqual([]);
  });
});

describe("quotations", () => {
  it("lets recipients submit, calculating the total in the database", async () => {
    const first = await submitQuote(sue.client, requestId, {
      p_unit_price: 22.75,
      p_quantity: 2,
    });
    quoteS1 = first.supplier_quote_id;
    expect(first.quote_revision).toBe(1);

    const { data } = await sue.client
      .from("supplier_quotes")
      .select("total_price, status")
      .eq("id", quoteS1)
      .single();
    expect(data).toEqual({ total_price: 45.5, status: "submitted" });

    quoteS2 = (await submitQuote(tom.client, requestId, { p_unit_price: 39 }))
      .supplier_quote_id;
  });

  it("refuses suppliers the request was not sent to", async () => {
    const { error } = await val.client
      .rpc("submit_supplier_quote", quoteArgs(requestId))
      .single();
    expect(error?.message).toBe("NOT_FOUND");
  });

  it("never shows one supplier another supplier's quotation", async () => {
    const { data: s1 } = await sue.client
      .from("supplier_quotes")
      .select("id")
      .eq("parts_request_id", requestId);
    expect(s1?.map((row) => row.id)).toEqual([quoteS1]);

    const { data: s2 } = await tom.client
      .from("supplier_quotes")
      .select("id")
      .eq("parts_request_id", requestId);
    expect(s2?.map((row) => row.id)).toEqual([quoteS2]);

    const { data: s3 } = await val.client.from("supplier_quotes").select("id");
    expect(s3).toEqual([]);

    const { data: viaList } = await sue.client
      .from("supplier_request_list")
      .select("quote_id")
      .eq("id", requestId);
    expect(viaList).toEqual([{ quote_id: quoteS1 }]);
  });

  it("shows all quotations to the requesting business only", async () => {
    const { data: a } = await alice.client
      .from("supplier_quotes")
      .select("id")
      .eq("parts_request_id", requestId);
    expect(a?.map((row) => row.id).sort()).toEqual([quoteS1, quoteS2].sort());

    const { data: b } = await bob.client
      .from("supplier_quotes")
      .select("id")
      .eq("parts_request_id", requestId);
    expect(b).toEqual([]);
  });

  it("blocks direct inserts and updates", async () => {
    const insert = await tom.client.from("supplier_quotes").insert({
      parts_request_id: requestId,
      business_id: businessA,
      supplier_id: supplierS2,
      unit_price: 1,
      quantity: 1,
      part_condition: "used",
    } as never);
    expect(insert.error?.code).toBe("42501");

    const update = await sue.client
      .from("supplier_quotes")
      .update({ unit_price: 1 } as never)
      .eq("id", quoteS1);
    expect(update.error?.code).toBe("42501");
  });

  it("revises in place, increments the revision and rejects sub-cent prices", async () => {
    const revised = await submitQuote(sue.client, requestId, {
      p_unit_price: 21,
      p_quantity: 2,
    });
    expect(revised.supplier_quote_id).toBe(quoteS1);
    expect(revised.quote_revision).toBe(2);

    const { error } = await sue.client
      .rpc(
        "submit_supplier_quote",
        quoteArgs(requestId, { p_unit_price: 1.005 }),
      )
      .single();
    expect(error?.message).toBe("INVALID_INPUT");
  });

  it("serialises concurrent submissions by the same supplier", async () => {
    const second = await createRequest(alice.client, {
      p_supplier_ids: [supplierS1],
    });
    const results = await Promise.all([
      submitQuote(sue.client, second.parts_request_id, { p_unit_price: 10 }),
      submitQuote(sue.client, second.parts_request_id, { p_unit_price: 11 }),
    ]);
    expect(results[0].supplier_quote_id).toBe(results[1].supplier_quote_id);
    expect(results.map((r) => r.quote_revision).sort()).toEqual([1, 2]);
  });
});

describe("accepting a quotation", () => {
  it("refuses a stale revision and a withdrawn quotation", async () => {
    const stale = await alice.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS1,
      p_expected_revision: 1,
    });
    expect(stale.error?.message).toBe("QUOTE_CHANGED");

    const withdraw = await tom.client.rpc("withdraw_supplier_quote", {
      p_supplier_quote_id: quoteS2,
    });
    expect(withdraw.error).toBeNull();

    const withdrawn = await alice.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS2,
      p_expected_revision: 2,
    });
    expect(withdrawn.error?.message).toBe("QUOTE_NOT_AVAILABLE");

    // A withdrawn quotation can be submitted again while the request is open.
    const resubmitted = await submitQuote(tom.client, requestId, {
      p_unit_price: 38,
    });
    expect(resubmitted.supplier_quote_id).toBe(quoteS2);
    expect(resubmitted.quote_revision).toBe(3);
  });

  it("refuses other businesses and suppliers", async () => {
    const otherBusiness = await bob.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS1,
      p_expected_revision: 2,
    });
    expect(otherBusiness.error?.message).toBe("NOT_FOUND");

    const supplier = await sue.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS1,
      p_expected_revision: 2,
    });
    expect(supplier.error?.message).toBe("NOT_FOUND");

    const withdrawOther = await sue.client.rpc("withdraw_supplier_quote", {
      p_supplier_quote_id: quoteS2,
    });
    expect(withdrawOther.error?.message).toBe("NOT_FOUND");
  });

  it("accepts exactly one quotation and closes the request", async () => {
    const { error } = await alice.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS1,
      p_expected_revision: 2,
    });
    expect(error).toBeNull();

    const { data: quotes } = await alice.client
      .from("supplier_quotes")
      .select("id, status")
      .eq("parts_request_id", requestId);
    const statusById = Object.fromEntries(
      (quotes ?? []).map((row) => [row.id, row.status]),
    );
    expect(statusById).toEqual({
      [quoteS1]: "accepted",
      [quoteS2]: "not_selected",
    });

    const { data: request } = await alice.client
      .from("parts_requests")
      .select("status")
      .eq("id", requestId)
      .single();
    expect(request?.status).toBe("accepted");

    const { data: audit } = await alice.client
      .from("audit_logs")
      .select("action")
      .eq("entity_id", requestId);
    expect(audit?.map((row) => row.action)).toContain(
      "parts_request.quote_accepted",
    );
  });

  it("locks the request after acceptance", async () => {
    const again = await alice.client.rpc("accept_supplier_quote", {
      p_supplier_quote_id: quoteS2,
      p_expected_revision: 4,
    });
    expect(again.error?.message).toBe("REQUEST_NOT_OPEN");

    const late = await tom.client
      .rpc("submit_supplier_quote", quoteArgs(requestId))
      .single();
    expect(late.error?.message).toBe("REQUEST_NOT_OPEN");

    const withdraw = await sue.client.rpc("withdraw_supplier_quote", {
      p_supplier_quote_id: quoteS1,
    });
    expect(withdraw.error?.message).toBe("REQUEST_NOT_OPEN");

    const cancel = await alice.client.rpc("cancel_parts_request", {
      p_parts_request_id: requestId,
    });
    expect(cancel.error?.message).toBe("REQUEST_NOT_OPEN");
  });
});

describe("recipients and cancellation", () => {
  it("adds more eligible suppliers to an open request, skipping duplicates", async () => {
    const created = await createRequest(alice.client, {
      p_supplier_ids: [supplierS1],
    });
    const id = created.parts_request_id;

    const added = await alice.client.rpc("add_parts_request_recipients", {
      p_parts_request_id: id,
      p_supplier_ids: [supplierS1, supplierS2],
    });
    expect(added.data).toBe(1);

    const ineligible = await alice.client.rpc("add_parts_request_recipients", {
      p_parts_request_id: id,
      p_supplier_ids: [supplierS3],
    });
    expect(ineligible.error?.message).toBe("SUPPLIER_NOT_ELIGIBLE");

    const foreign = await bob.client.rpc("add_parts_request_recipients", {
      p_parts_request_id: id,
      p_supplier_ids: [supplierS2],
    });
    expect(foreign.error?.message).toBe("NOT_FOUND");

    // Cancelling: only the owning business, only while open.
    const bobCancel = await bob.client.rpc("cancel_parts_request", {
      p_parts_request_id: id,
    });
    expect(bobCancel.error?.message).toBe("NOT_FOUND");

    const cancel = await alice.client.rpc("cancel_parts_request", {
      p_parts_request_id: id,
    });
    expect(cancel.error).toBeNull();

    const afterCancel = await alice.client.rpc("add_parts_request_recipients", {
      p_parts_request_id: id,
      p_supplier_ids: [supplierS2],
    });
    expect(afterCancel.error?.message).toBe("REQUEST_NOT_OPEN");

    const quoteAfterCancel = await tom.client
      .rpc("submit_supplier_quote", quoteArgs(id))
      .single();
    expect(quoteAfterCancel.error?.message).toBe("REQUEST_NOT_OPEN");
  });

  it("refuses a closed repair", async () => {
    const closedRepair = await intake(alice.client, "+263771100003");
    const { error: statusError } = await alice.client.rpc(
      "change_repair_status",
      {
        p_repair_job_id: closedRepair,
        p_expected_status: "received",
        p_new_status: "cancelled",
      },
    );
    expect(statusError).toBeNull();

    const { error } = await alice.client
      .rpc(
        "create_parts_request",
        requestArgs({ p_repair_job_id: closedRepair }) as never,
      )
      .single();
    expect(error?.message).toBe("REPAIR_CLOSED");
  });

  it("counts recipients and live quotations in the business list", async () => {
    const { data } = await alice.client
      .from("parts_request_list")
      .select("reference, recipient_count, quote_count, repair_reference")
      .eq("id", requestId)
      .single();
    expect(data).toEqual({
      reference: "PR-00001",
      recipient_count: 2,
      quote_count: 1, // accepted only; the other is not_selected
      repair_reference: "FD-00001",
    });
  });
});
