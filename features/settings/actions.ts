"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionResult, validationFailure } from "@/lib/action-result";
import { requireOrganisation, requireUser } from "@/lib/auth/session";
import { HOME_PATHS } from "@/lib/auth/types";
import { getSiteUrl } from "@/lib/site-url";
import { authErrorMessage, databaseErrorMessage } from "@/lib/supabase/errors";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { toNullable, uuidSchema } from "@/lib/validation/fields";

import {
  businessDetailsSchema,
  passwordChangeSchema,
  profileSchema,
} from "./schemas";
import { isInviteToken } from "./tokens";

/**
 * Settings and team actions. Who may do what is enforced in the database
 * (RLS and the team functions); the checks here only give clearer messages.
 */

const ownerOnly = (): ActionResult<never> => ({
  ok: false,
  message: databaseErrorMessage({ code: "P0001", message: "NOT_OWNER" }),
});

const recordNotFound = (): ActionResult<never> => ({
  ok: false,
  message: databaseErrorMessage({ code: "P0001", message: "NOT_FOUND" }),
});

const NO_TEAM_MESSAGE = "Customer accounts do not have a team.";

/** Your name and phone number. */
export async function updateProfile(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: toNullable(parsed.data.phone),
    })
    .eq("id", user.id)
    .select("id");

  if (error || data.length === 0) {
    console.error("Profile update failed:", error?.code ?? "no rows");
    return {
      ok: false,
      message: error
        ? databaseErrorMessage(error)
        : "Your profile could not be saved.",
    };
  }

  refresh();
  return { ok: true, data: undefined };
}

/**
 * Changes the password after checking the current one, then signs out the
 * account's other sessions (other phones and computers). This device stays
 * signed in.
 */
export async function changePassword(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  if (!user.email) {
    return { ok: false, message: "This account has no email address." };
  }

  // Check the current password on a separate, cookie-less client so the
  // browser's session is not replaced. The extra session is closed at once.
  const checker = createPublicClient();
  const check = await checker.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (check.error) {
    if (check.error.code === "invalid_credentials") {
      return {
        ok: false,
        message: "Please correct the highlighted fields.",
        fieldErrors: {
          currentPassword: ["Your current password is incorrect."],
        },
      };
    }
    return { ok: false, message: authErrorMessage(check.error) };
  }
  if (check.data.user.id !== user.id) {
    // Should be impossible (same email); refuse rather than guess.
    await checker.auth.signOut({ scope: "local" });
    return { ok: false, message: "Your password could not be checked." };
  }
  await checker.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (error) {
    console.error("Password change failed:", error.code);
    return { ok: false, message: authErrorMessage(error) };
  }

  const others = await supabase.auth.signOut({ scope: "others" });
  if (others.error) {
    // The password is changed; only the sign-out of other devices failed.
    console.error("Signing out other sessions failed:", others.error.code);
  }
  return { ok: true, data: undefined };
}

/** The repair business's name and contact details (owner only). */
export async function updateBusinessDetails(
  input: unknown,
): Promise<ActionResult> {
  const { organisation } = await requireOrganisation();
  if (organisation.kind !== "repair_business") {
    return { ok: false, message: "Only repair businesses can do this." };
  }
  if (organisation.role !== "owner") return ownerOnly();

  const parsed = businessDetailsSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const values = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .update({
      name: values.name,
      phone: values.phone,
      city: values.city,
      address: toNullable(values.address),
      email: toNullable(values.email),
    })
    .eq("id", organisation.id)
    .select("id");

  if (error) {
    console.error("Business update failed:", error.code);
    return { ok: false, message: databaseErrorMessage(error) };
  }
  // RLS hides the row from non-owners, so "no rows" means not allowed.
  if (data.length === 0) return ownerOnly();

  refresh();
  return { ok: true, data: undefined };
}

/**
 * Creates a single-use invite link. The full link is returned once: only a
 * hash of the token is stored.
 */
export async function createTeamInvite(): Promise<
  ActionResult<{ id: string; url: string; expiresAt: string }>
> {
  const { organisation } = await requireOrganisation();
  if (organisation.kind === "customer") {
    return { ok: false, message: NO_TEAM_MESSAGE };
  }
  if (organisation.role !== "owner") return ownerOnly();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_team_invite").single();
  if (error) {
    console.error("Creating invite failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return {
    ok: true,
    data: {
      id: data.invite_id,
      url: `${getSiteUrl()}/join/${data.invite_token}`,
      expiresAt: data.expires_at,
    },
  };
}

export async function revokeTeamInvite(
  inviteId: string,
): Promise<ActionResult> {
  await requireOrganisation();
  const id = uuidSchema.safeParse(inviteId);
  if (!id.success) return recordNotFound();

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_team_invite", {
    p_invite_id: id.data,
  });
  if (error) {
    console.error("Cancelling invite failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}

/** Removes a staff member. Their access ends immediately. */
export async function removeTeamMember(userId: string): Promise<ActionResult> {
  await requireOrganisation();
  const id = uuidSchema.safeParse(userId);
  if (!id.success) return recordNotFound();

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_team_member", {
    p_user_id: id.data,
  });
  if (error) {
    console.error("Removing team member failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  refresh();
  return { ok: true, data: undefined };
}

/** Joins the invite's business or supplier as staff, then opens the app. */
export async function acceptTeamInvite(token: string): Promise<ActionResult> {
  await requireUser();
  if (!isInviteToken(token)) {
    return {
      ok: false,
      message: databaseErrorMessage({
        code: "P0001",
        message: "INVITE_NOT_ACTIVE",
      }),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_team_invite", {
    p_token: token,
  });
  if (error) {
    console.error("Accepting invite failed:", error.code, error.message);
    return { ok: false, message: databaseErrorMessage(error) };
  }

  redirect(
    data === "supplier" ? HOME_PATHS.supplier : HOME_PATHS.repair_business,
  );
}
