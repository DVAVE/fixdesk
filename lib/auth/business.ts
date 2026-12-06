import "server-only";

import {
  type CurrentOrganisation,
  type CurrentUser,
  requireOrganisation,
} from "@/lib/auth/session";

export type BusinessContext = {
  user: CurrentUser;
  business: CurrentOrganisation & { kind: "repair_business" };
};

/**
 * For Server Functions that only repair businesses may call. Returns null
 * for suppliers so the action can return a normal error result. The business
 * ID comes from the verified session, never from the request; RLS checks it
 * again in the database.
 */
export async function getBusinessContext(): Promise<BusinessContext | null> {
  const { user, organisation } = await requireOrganisation();
  if (organisation.kind !== "repair_business") return null;
  return {
    user,
    business: organisation as CurrentOrganisation & {
      kind: "repair_business";
    },
  };
}

export const NOT_A_BUSINESS_MESSAGE = "Only repair businesses can do this.";
