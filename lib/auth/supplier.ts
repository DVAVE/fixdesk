import "server-only";

import {
  type CurrentOrganisation,
  type CurrentUser,
  requireOrganisation,
} from "@/lib/auth/session";

export type SupplierContext = {
  user: CurrentUser;
  supplier: CurrentOrganisation & { kind: "supplier" };
};

/**
 * For Server Functions that only parts suppliers may call. Returns null for
 * repair businesses so the action can return a normal error result. The
 * supplier ID comes from the verified session; the database functions derive
 * it again from auth.uid().
 */
export async function getSupplierContext(): Promise<SupplierContext | null> {
  const { user, organisation } = await requireOrganisation();
  if (organisation.kind !== "supplier") return null;
  return {
    user,
    supplier: organisation as CurrentOrganisation & { kind: "supplier" },
  };
}

export const NOT_A_SUPPLIER_MESSAGE = "Only parts suppliers can do this.";
