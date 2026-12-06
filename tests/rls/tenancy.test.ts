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
 * Cross-tenant isolation tests for Phase 2 (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A
 *   bob    owns repair business B
 *   sam    owns supplier S
 *   carol  has no organisation (used for registration edge cases)
 */

let admin: TypedClient;
let alice: TestUser;
let bob: TestUser;
let sam: TestUser;
let carol: TestUser;
let businessA: string;
let businessB: string;
let supplierS: string;

async function register(
  user: TestUser,
  kind: "business" | "supplier",
  name: string,
) {
  const fn = kind === "business" ? "register_business" : "register_supplier";
  const { data, error } = await user.client.rpc(fn, {
    ...VALID_ORG,
    p_name: name,
  });
  if (error || !data) throw new Error(`${fn} failed: ${error?.message}`);
  return data;
}

beforeAll(async () => {
  admin = createAdminClient();
  alice = await createTestUser(admin, "alice");
  bob = await createTestUser(admin, "bob");
  sam = await createTestUser(admin, "sam");
  carol = await createTestUser(admin, "carol");

  businessA = await register(alice, "business", "RLS Test Business A");
  businessB = await register(bob, "business", "RLS Test Business B");
  supplierS = await register(sam, "supplier", "RLS Test Supplier S");
});

afterAll(async () => {
  if (admin) await cleanup(admin, [alice, bob, sam, carol].filter(Boolean));
});

describe("profiles", () => {
  it("are created automatically on sign-up with the given name", async () => {
    const { data, error } = await alice.client
      .from("profiles")
      .select("id, full_name")
      .eq("id", alice.id)
      .single();
    expect(error).toBeNull();
    expect(data?.full_name).toBe("RLS Test alice");
  });

  it("only expose the user's own profile to non-teammates", async () => {
    const { data, error } = await alice.client.from("profiles").select("id");
    expect(error).toBeNull();
    expect(data?.map((p) => p.id)).toEqual([alice.id]);
  });

  it("cannot be edited by another user", async () => {
    const { data } = await alice.client
      .from("profiles")
      .update({ full_name: "Hacked" })
      .eq("id", bob.id)
      .select("id");
    expect(data).toEqual([]);

    const { data: bobProfile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", bob.id)
      .single();
    expect(bobProfile?.full_name).toBe("RLS Test bob");
  });
});

describe("business isolation", () => {
  it("a business member sees only their own business", async () => {
    const { data, error } = await alice.client.from("businesses").select("id");
    expect(error).toBeNull();
    expect(data?.map((b) => b.id)).toEqual([businessA]);
  });

  it("cannot read another business by ID", async () => {
    const { data, error } = await alice.client
      .from("businesses")
      .select("id, name")
      .eq("id", businessB);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("cannot update another business", async () => {
    const { data } = await alice.client
      .from("businesses")
      .update({ name: "Hacked" })
      .eq("id", businessB)
      .select("id");
    expect(data).toEqual([]);

    const { data: b } = await admin
      .from("businesses")
      .select("name")
      .eq("id", businessB)
      .single();
    expect(b?.name).toBe("RLS Test Business B");
  });

  it("an owner can update permitted fields of their own business", async () => {
    const { data, error } = await alice.client
      .from("businesses")
      .update({ city: "Bulawayo" })
      .eq("id", businessA)
      .select("city");
    expect(error).toBeNull();
    expect(data).toEqual([{ city: "Bulawayo" }]);
  });

  it("cannot change protected columns such as created_by", async () => {
    const { error } = await alice.client
      .from("businesses")
      .update({ created_by: bob.id })
      .eq("id", businessA);
    expect(error?.code).toBe("42501");
  });

  it("cannot insert a business directly (registration function only)", async () => {
    const { error } = await alice.client
      .from("businesses")
      .insert({ name: "Sneaky", phone: "+263771234567", city: "Harare" });
    expect(error?.code).toBe("42501");
  });

  it("cannot delete a business", async () => {
    const { error } = await alice.client
      .from("businesses")
      .delete()
      .eq("id", businessA);
    expect(error?.code).toBe("42501");
    const { data } = await admin
      .from("businesses")
      .select("id")
      .eq("id", businessA);
    expect(data).toHaveLength(1);
  });

  it("cannot add themselves to another business", async () => {
    const { error } = await alice.client
      .from("business_members")
      .insert({ business_id: businessB, user_id: alice.id, role: "owner" });
    expect(error?.code).toBe("42501");
  });

  it("sees only their own business's membership rows", async () => {
    const { data, error } = await alice.client
      .from("business_members")
      .select("business_id");
    expect(error).toBeNull();
    expect(data?.map((m) => m.business_id)).toEqual([businessA]);
  });
});

describe("supplier isolation", () => {
  it("suppliers cannot see repair businesses", async () => {
    const { data: businesses } = await sam.client
      .from("businesses")
      .select("id");
    const { data: members } = await sam.client
      .from("business_members")
      .select("id");
    expect(businesses).toEqual([]);
    expect(members).toEqual([]);
  });

  it("repair businesses cannot see suppliers (until Phase 4 adds quotation visibility)", async () => {
    const { data: suppliers } = await alice.client
      .from("suppliers")
      .select("id");
    const { data: members } = await alice.client
      .from("supplier_members")
      .select("id");
    expect(suppliers).toEqual([]);
    expect(members).toEqual([]);
  });

  it("a supplier sees its own supplier record", async () => {
    const { data } = await sam.client.from("suppliers").select("id");
    expect(data?.map((s) => s.id)).toEqual([supplierS]);
  });
});

describe("audit logs", () => {
  it("owners see their own organisation's registration entry only", async () => {
    const { data: aliceLogs } = await alice.client
      .from("audit_logs")
      .select("business_id, action");
    expect(aliceLogs).toEqual([
      { business_id: businessA, action: "business.registered" },
    ]);

    const { data: samLogs } = await sam.client
      .from("audit_logs")
      .select("supplier_id, action");
    expect(samLogs).toEqual([
      { supplier_id: supplierS, action: "supplier.registered" },
    ]);
  });

  it("cannot be written directly", async () => {
    const { error } = await alice.client.from("audit_logs").insert({
      action: "business.fake",
      entity_type: "business",
      business_id: businessA,
    });
    expect(error?.code).toBe("42501");
  });
});

describe("registration rules", () => {
  it("refuses a second organisation for the same account", async () => {
    const asBusiness = await alice.client.rpc("register_business", {
      ...VALID_ORG,
      p_name: "Second",
    });
    const asSupplier = await alice.client.rpc("register_supplier", {
      ...VALID_ORG,
      p_name: "Second",
    });
    expect(asBusiness.error?.message).toBe("ALREADY_REGISTERED");
    expect(asSupplier.error?.message).toBe("ALREADY_REGISTERED");
  });

  it("rejects invalid values via database constraints", async () => {
    const { error } = await carol.client.rpc("register_business", {
      p_name: "Carol Repairs",
      p_phone: "not-a-phone",
      p_city: "Harare",
    });
    expect(error?.code).toBe("23514");
  });

  it("creates exactly one organisation when the form is double-submitted", async () => {
    const args = { ...VALID_ORG, p_name: "RLS Test Carol Repairs" };
    const results = await Promise.all([
      carol.client.rpc("register_business", args),
      carol.client.rpc("register_business", args),
    ]);
    const successes = results.filter((r) => !r.error);
    const failures = results.filter((r) => r.error);
    expect(successes).toHaveLength(1);
    expect(failures[0]?.error?.message).toBe("ALREADY_REGISTERED");

    const { data } = await admin
      .from("business_members")
      .select("id")
      .eq("user_id", carol.id);
    expect(data).toHaveLength(1);
  });
});

describe("signed-out (anon) access", () => {
  const anon = () => createAnonClient();

  it("cannot read any tenant table", async () => {
    for (const table of [
      "profiles",
      "businesses",
      "business_members",
      "suppliers",
      "supplier_members",
      "audit_logs",
    ] as const) {
      const { data, error } = await anon().from(table).select("id");
      // Privileges are revoked for anon, so PostgREST reports permission denied.
      expect(error?.code, `anon access to ${table}`).toBe("42501");
      expect(data).toBeNull();
    }
  });

  it("cannot call the registration functions", async () => {
    const { error } = await anon().rpc("register_business", {
      ...VALID_ORG,
      p_name: "Anon",
    });
    expect(error).not.toBeNull();
  });
});

describe("private helpers", () => {
  it("are not callable through the Data API", async () => {
    // `private` is not an exposed schema, so this must fail.
    const { error } = await alice.client
      .schema("private" as "public")
      .rpc(
        "is_business_member" as "register_business",
        { p_business_id: businessB } as never,
      );
    expect(error).not.toBeNull();
  });
});
