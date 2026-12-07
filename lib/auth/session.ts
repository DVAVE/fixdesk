import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { type OrganisationKind } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";
import { type Enums } from "@/types/database";

type MemberRole = Enums<"member_role">;

/**
 * Data Access Layer for authentication and tenancy.
 *
 * All server code that needs "who is this and which organisation are they
 * in?" must go through these functions. The organisation is always derived
 * from the verified session, never from a client-supplied ID.
 *
 * React `cache()` de-duplicates calls within a single request.
 */

export type CurrentUser = {
  id: string;
  email: string | null;
};

export type CurrentOrganisation = {
  kind: OrganisationKind;
  id: string;
  name: string;
  role: MemberRole;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  // getClaims() verifies the JWT; unlike getSession() it is safe to trust
  // on the server.
  const { data, error } = await supabase.auth.getClaims();

  if (error) {
    if (error.name === "AuthSessionMissingError") return null;
    console.error("Session verification failed:", error.name);
    throw new Error("Could not verify your session.");
  }

  const sub = data?.claims?.sub;
  if (!sub) return null;

  const email = data.claims.email;
  return { id: sub, email: typeof email === "string" ? email : null };
});

const getOrganisationForUser = cache(
  async (userId: string): Promise<CurrentOrganisation | null> => {
    const supabase = await createClient();

    // RLS limits these queries to the signed-in user's own memberships and
    // customer account; filtering by user_id narrows it to *their* row.
    const [businessResult, supplierResult, customerResult] = await Promise.all([
      supabase
        .from("business_members")
        .select("role, business:businesses!inner(id, name)")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("supplier_members")
        .select("role, supplier:suppliers!inner(id, name)")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("customer_accounts")
        .select(
          "user_id, profile:profiles!customer_accounts_user_id_fkey(full_name)",
        )
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    const lookupError =
      businessResult.error ?? supplierResult.error ?? customerResult.error;
    if (lookupError) {
      console.error("Organisation lookup failed:", lookupError.code);
      throw new Error("Could not load your organisation.");
    }

    if (businessResult.data) {
      const { role, business } = businessResult.data;
      return {
        kind: "repair_business",
        id: business.id,
        name: business.name,
        role,
      };
    }
    if (supplierResult.data) {
      const { role, supplier } = supplierResult.data;
      return { kind: "supplier", id: supplier.id, name: supplier.name, role };
    }
    if (customerResult.data) {
      // A customer account is a personal account: its "organisation" is
      // the person, and they own it.
      return {
        kind: "customer",
        id: customerResult.data.user_id,
        name: customerResult.data.profile?.full_name || "Customer",
        role: "owner",
      };
    }
    return null;
  },
);

/** Signed-in user, or redirect to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** The user's organisation, or null if they have not completed onboarding. */
export async function getCurrentOrganisation(): Promise<CurrentOrganisation | null> {
  const user = await requireUser();
  return getOrganisationForUser(user.id);
}

/**
 * Signed-in user plus their organisation. Redirects to /login when signed
 * out and to /onboarding when no organisation exists yet.
 */
export async function requireOrganisation(): Promise<{
  user: CurrentUser;
  organisation: CurrentOrganisation;
}> {
  const user = await requireUser();
  const organisation = await getOrganisationForUser(user.id);
  if (!organisation) redirect("/onboarding");
  return { user, organisation };
}
