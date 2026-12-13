import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard } from "@/components/layout/auth-card";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Skeleton } from "@/components/ui/skeleton";
import { RegisterOrganisationForm } from "@/features/onboarding/components/register-organisation-form";
import { isJoinPath } from "@/features/settings/tokens";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { getCurrentOrganisation } from "@/lib/auth/session";
import { HOME_PATHS } from "@/lib/auth/types";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "Set up your account" };

export default function OnboardingPage({
  searchParams,
}: PageProps<"/onboarding">) {
  return (
    <AuthCard
      wide
      title="Set up your account"
      description="Choose how you will use FixDesk. Each account has one role."
    >
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <OnboardingGate searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

/** Signed-in users who already finished setup go to their home page. */
async function OnboardingGate({
  searchParams,
}: Pick<PageProps<"/onboarding">, "searchParams">) {
  const organisation = await getCurrentOrganisation(); // redirects if signed out
  const nextParam = firstParam((await searchParams).next);
  if (organisation) {
    redirect(safeRedirectPath(nextParam, HOME_PATHS[organisation.kind]));
  }
  // Only same-site paths are passed on; the action validates again.
  const next = nextParam ? safeRedirectPath(nextParam, "") : "";
  // Invited staff skip business set-up: the invite page lets them join.
  if (isJoinPath(next)) redirect(next);
  return (
    <div className="grid gap-4">
      <RegisterOrganisationForm next={next || undefined} />
      <SignOutButton className="border-t pt-4" />
    </div>
  );
}
