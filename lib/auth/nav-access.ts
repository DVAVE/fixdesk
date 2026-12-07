import "server-only";

import { notFound } from "next/navigation";

import { audienceIncludes, getNavAudience } from "@/config/navigation";
import {
  type CurrentOrganisation,
  requireOrganisation,
} from "@/lib/auth/session";

/**
 * Server-side page guard: the signed-in user's organisation type must match
 * the audience of the page's navigation section. A supplier opening
 * /repairs (or a repair business opening /supplier/...) gets a 404, so the
 * page's existence is not confirmed.
 *
 * This guards pages; data is additionally protected by RLS.
 */
export async function requireNavAccess(
  href: string,
): Promise<CurrentOrganisation> {
  const { organisation } = await requireOrganisation();
  const audience = getNavAudience(href);
  if (!audienceIncludes(audience, organisation.kind)) notFound();
  return organisation;
}
