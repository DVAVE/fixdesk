/**
 * Auth/tenancy types that are safe to import from Client Components
 * (lib/auth/session.ts is server-only).
 */
export type OrganisationKind = "repair_business" | "supplier";

export const ORGANISATION_KIND_LABELS: Record<OrganisationKind, string> = {
  repair_business: "Repair business",
  supplier: "Parts supplier",
};
