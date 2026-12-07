/**
 * Auth/tenancy types that are safe to import from Client Components
 * (lib/auth/session.ts is server-only).
 *
 * Every account has exactly one role: it owns or works for a repair
 * business, owns or works for a parts supplier, or is a customer.
 */
export type OrganisationKind = "repair_business" | "supplier" | "customer";

export const ORGANISATION_KIND_LABELS: Record<OrganisationKind, string> = {
  repair_business: "Repair business",
  supplier: "Parts supplier",
  customer: "Customer",
};

/** Where each account type lands after signing in or finishing setup. */
export const HOME_PATHS: Record<OrganisationKind, string> = {
  repair_business: "/dashboard",
  supplier: "/dashboard",
  customer: "/my-repairs",
};
