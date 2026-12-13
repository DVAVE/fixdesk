import "server-only";

import { z } from "zod";

import { type OrganisationKind } from "@/lib/auth/types";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

/** The signed-in user's own profile (RLS: own row only for writes). */
export async function getMyProfile(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.error("Loading profile failed:", error.code);
    throw new Error("Could not load your profile.");
  }
  return { fullName: data?.full_name ?? "", phone: data?.phone ?? null };
}

export async function getBusinessDetails(businessId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select("name, phone, city, address, email")
    .eq("id", businessId)
    .single();
  if (error) {
    console.error("Loading business details failed:", error.code);
    throw new Error("Could not load the business details.");
  }
  return data;
}

export type TeamMember = {
  userId: string;
  fullName: string;
  role: "owner" | "staff";
  joinedAt: string;
  /** Only returned to owners. */
  email: string | null;
};

export async function listTeamMembers(): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_team_members");
  if (error) {
    console.error("Loading team failed:", error.code, error.message);
    throw new Error("Could not load your team.");
  }
  return data.map((m) => ({
    userId: m.user_id,
    fullName: m.full_name,
    role: m.role,
    joinedAt: m.joined_at,
    email: m.email ?? null,
  }));
}

export type PendingInvite = {
  id: string;
  createdAt: string;
  expiresAt: string;
  createdBy: string | null;
};

/** Open invites for the owner's organisation (RLS: owners only). */
export async function listPendingInvites(
  kind: Exclude<OrganisationKind, "customer">,
  organisationId: string,
): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("team_invites")
    .select("id, created_at, expires_at, created_by")
    .eq(
      kind === "repair_business" ? "business_id" : "supplier_id",
      organisationId,
    )
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading invites failed:", error.code);
    throw new Error("Could not load your invite links.");
  }
  return data.map((i) => ({
    id: i.id,
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    createdBy: i.created_by,
  }));
}

const teamInviteSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("ok"),
    kind: z.enum(["repair_business", "supplier"]),
    organisation_name: z.string(),
    city: z.string().nullable(),
    invited_by: z.string().nullable(),
    expires_at: z.string(),
  }),
  z.object({ state: z.enum(["not_found", "expired", "revoked", "used"]) }),
]);

export type TeamInvite = z.infer<typeof teamInviteSchema>;

/** Public look-up of an invite link (runs as anon, like the tracking page). */
export async function getTeamInvite(token: string): Promise<TeamInvite> {
  const { data, error } = await createPublicClient().rpc("get_team_invite", {
    p_token: token,
  });
  if (error) {
    console.error("Invite look-up failed:", error.code);
    throw new Error("Could not check this invite link.");
  }
  return teamInviteSchema.parse(data);
}
