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
 * Phase 6 part 2: team members and invite links (run: npm run test:rls).
 *
 * Cast:
 *   alice  owns repair business A (invites staff)
 *   sam    new account; joins A as staff, later removed
 *   olga   owns repair business B
 *   carl   customer account
 *   sue    owns supplier S; sid joins S as staff
 *   eve    new account that never gets in
 */

let admin: TypedClient;
let anon: TypedClient;
let alice: TestUser;
let sam: TestUser;
let olga: TestUser;
let carl: TestUser;
let sue: TestUser;
let sid: TestUser;
let eve: TestUser;
let businessA: string;
let supplierS: string;

async function invite(user: TestUser) {
  const { data, error } = await user.client.rpc("create_team_invite").single();
  if (error || !data) throw new Error(`invite: ${error?.message}`);
  return data;
}

async function lookup(token: string) {
  const { data, error } = await anon.rpc("get_team_invite", { p_token: token });
  if (error) throw new Error(`lookup: ${error.message}`);
  return data as { state: string; organisation_name?: string; kind?: string };
}

beforeAll(async () => {
  admin = createAdminClient();
  anon = createAnonClient();
  [alice, sam, olga, carl, sue, sid, eve] = await Promise.all([
    createTestUser(admin, "team-alice"),
    createTestUser(admin, "team-sam"),
    createTestUser(admin, "team-olga"),
    createTestUser(admin, "team-carl"),
    createTestUser(admin, "team-sue"),
    createTestUser(admin, "team-sid"),
    createTestUser(admin, "team-eve"),
  ]);
  const a = await alice.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Team Shop A",
  });
  if (a.error || !a.data) throw new Error(`A: ${a.error?.message}`);
  businessA = a.data;
  const b = await olga.client.rpc("register_business", {
    ...VALID_ORG,
    p_name: "RLS Team Shop B",
  });
  if (b.error) throw new Error(`B: ${b.error.message}`);
  const s = await sue.client.rpc("register_supplier", {
    ...VALID_ORG,
    p_name: "RLS Team Supplier",
  });
  if (s.error || !s.data) throw new Error(`S: ${s.error?.message}`);
  supplierS = s.data;
  const c = await carl.client.rpc("register_customer_account");
  if (c.error) throw new Error(`customer: ${c.error.message}`);
}, 120_000);

afterAll(async () => {
  if (!admin) return;
  await cleanup(admin, [alice, sam, olga, carl, sue, sid, eve].filter(Boolean));
}, 120_000);

describe("invite links", () => {
  let token: string;

  it("lets an owner create a single-use link that shows what it is for", async () => {
    const created = await invite(alice);
    token = created.invite_token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expiresInDays =
      (Date.parse(created.expires_at) - Date.now()) / 86_400_000;
    expect(expiresInDays).toBeGreaterThan(6.9);
    expect(expiresInDays).toBeLessThanOrEqual(7);

    expect(await lookup(token)).toMatchObject({
      state: "ok",
      kind: "repair_business",
      organisation_name: "RLS Team Shop A",
    });
    expect(await lookup("A".repeat(43))).toEqual({ state: "not_found" });
    expect(await lookup("not a token")).toEqual({ state: "not_found" });
  });

  it("never exposes the token hash", async () => {
    const { error } = await alice.client
      .from("team_invites")
      .select("token_hash" as "id");
    expect(error?.code).toBe("42501");
  });

  it("lets a new account join as staff, once", async () => {
    const joined = await sam.client.rpc("accept_team_invite", {
      p_token: token,
    });
    expect(joined.error).toBeNull();
    expect(joined.data).toBe("repair_business");

    // Double submit: same answer, nothing new.
    const again = await sam.client.rpc("accept_team_invite", {
      p_token: token,
    });
    expect(again.data).toBe("repair_business");

    const { data: members } = await admin
      .from("business_members")
      .select("user_id, role")
      .eq("business_id", businessA)
      .order("role");
    expect(members).toEqual([
      { user_id: alice.id, role: "owner" },
      { user_id: sam.id, role: "staff" },
    ]);

    expect(await lookup(token)).toEqual({ state: "used" });
    const late = await eve.client.rpc("accept_team_invite", { p_token: token });
    expect(late.error?.message).toBe("INVITE_NOT_ACTIVE");
  });

  it("refuses accounts that already have a role", async () => {
    const { invite_token } = await invite(alice);
    for (const user of [carl, olga, sue]) {
      const { error } = await user.client.rpc("accept_team_invite", {
        p_token: invite_token,
      });
      expect(error?.message).toBe("ALREADY_IN_ORGANISATION");
    }
    expect(await lookup(invite_token)).toMatchObject({ state: "ok" });
  });

  it("refuses cancelled and expired links", async () => {
    const cancelled = await invite(alice);
    expect(
      (
        await alice.client.rpc("revoke_team_invite", {
          p_invite_id: cancelled.invite_id,
        })
      ).error,
    ).toBeNull();
    expect(await lookup(cancelled.invite_token)).toEqual({ state: "revoked" });
    expect(
      (
        await eve.client.rpc("accept_team_invite", {
          p_token: cancelled.invite_token,
        })
      ).error?.message,
    ).toBe("INVITE_NOT_ACTIVE");

    const old = await invite(alice);
    await admin
      .from("team_invites")
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", old.invite_id);
    expect(await lookup(old.invite_token)).toEqual({ state: "expired" });
    expect(
      (
        await eve.client.rpc("accept_team_invite", {
          p_token: old.invite_token,
        })
      ).error?.message,
    ).toBe("INVITE_NOT_ACTIVE");
  });

  it("lets only owners create, see and cancel invites", async () => {
    for (const user of [sam, carl, eve]) {
      const { error } = await user.client.rpc("create_team_invite").single();
      expect(error?.message).toBe("NOT_OWNER");
    }
    expect((await anon.rpc("create_team_invite")).error).not.toBeNull();

    const { data: own } = await alice.client.from("team_invites").select("id");
    expect(own!.length).toBeGreaterThanOrEqual(4);
    for (const user of [sam, olga, sue]) {
      const { data } = await user.client.from("team_invites").select("id");
      expect(data).toEqual([]);
    }

    const target = own![0]!.id;
    for (const user of [sam, olga]) {
      const { error } = await user.client.rpc("revoke_team_invite", {
        p_invite_id: target,
      });
      expect(error?.message).toBe("NOT_FOUND");
    }
  });

  it("caps open invites at 10", async () => {
    let lastError: string | undefined;
    for (let i = 0; i < 12 && !lastError; i++) {
      const { error } = await alice.client.rpc("create_team_invite").single();
      lastError = error?.message;
    }
    expect(lastError).toBe("TOO_MANY_INVITES");
    const { data } = await alice.client
      .from("team_invites")
      .select("id")
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString());
    expect(data).toHaveLength(10);
  });
});

describe("team list", () => {
  it("shows the team to members, with emails for owners only", async () => {
    const { data: ownerView, error } =
      await alice.client.rpc("list_team_members");
    expect(error).toBeNull();
    expect(
      ownerView!.map((m) => ({ id: m.user_id, role: m.role, email: m.email })),
    ).toEqual([
      { id: alice.id, role: "owner", email: alice.email },
      { id: sam.id, role: "staff", email: sam.email },
    ]);

    const { data: staffView } = await sam.client.rpc("list_team_members");
    expect(staffView!.map((m) => m.email)).toEqual([null, null]);
    expect(staffView!.map((m) => m.full_name)).toEqual([
      "RLS Test team-alice",
      "RLS Test team-sam",
    ]);

    const { data: otherShop } = await olga.client.rpc("list_team_members");
    expect(otherShop!.map((m) => m.user_id)).toEqual([olga.id]);

    expect((await carl.client.rpc("list_team_members")).error?.message).toBe(
      "NOT_FOUND",
    );
  });
});

describe("removing staff", () => {
  it("only the owner removes staff; owners cannot be removed", async () => {
    expect(
      (await sam.client.rpc("remove_team_member", { p_user_id: alice.id }))
        .error?.message,
    ).toBe("NOT_OWNER");
    expect(
      (await alice.client.rpc("remove_team_member", { p_user_id: alice.id }))
        .error?.message,
    ).toBe("CANNOT_REMOVE_OWNER");
    expect(
      (await alice.client.rpc("remove_team_member", { p_user_id: olga.id }))
        .error?.message,
    ).toBe("NOT_FOUND");
  });

  it("removes staff and their access", async () => {
    // Staff can read the shop's data while a member.
    const before = await sam.client.from("businesses").select("id");
    expect(before.data).toEqual([{ id: businessA }]);

    const { error } = await alice.client.rpc("remove_team_member", {
      p_user_id: sam.id,
    });
    expect(error).toBeNull();

    const after = await sam.client.from("businesses").select("id");
    expect(after.data).toEqual([]);
    const { data: audits } = await admin
      .from("audit_logs")
      .select("action")
      .eq("business_id", businessA)
      .like("action", "team.%");
    expect(audits!.map((a) => a.action).sort()).toEqual(
      expect.arrayContaining([
        "team.invite_accepted",
        "team.invite_created",
        "team.invite_revoked",
        "team.member_removed",
      ]),
    );
  });
});

describe("supplier teams", () => {
  it("works the same way for suppliers", async () => {
    const { invite_token } = await invite(sue);
    expect(await lookup(invite_token)).toMatchObject({
      state: "ok",
      kind: "supplier",
      organisation_name: "RLS Team Supplier",
    });
    const joined = await sid.client.rpc("accept_team_invite", {
      p_token: invite_token,
    });
    expect(joined.data).toBe("supplier");
    const { data } = await admin
      .from("supplier_members")
      .select("user_id, role")
      .eq("supplier_id", supplierS)
      .eq("user_id", sid.id);
    expect(data).toEqual([{ user_id: sid.id, role: "staff" }]);
    expect(
      (await sid.client.rpc("create_team_invite").single()).error?.message,
    ).toBe("NOT_OWNER");
  });
});
