import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard } from "@/components/layout/auth-card";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Skeleton } from "@/components/ui/skeleton";
import { RegisterOrganisationForm } from "@/features/onboarding/components/register-organisation-form";
import { getCurrentOrganisation } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up your business" };

export default function OnboardingPage() {
  return (
    <AuthCard
      wide
      title="Set up your business"
      description="Tell us about your business. You will be its owner on FixDesk."
    >
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <OnboardingGate />
      </Suspense>
    </AuthCard>
  );
}

/** Signed-in users who already have an organisation go to the dashboard. */
async function OnboardingGate() {
  const organisation = await getCurrentOrganisation(); // redirects if signed out
  if (organisation) redirect("/dashboard");
  return (
    <div className="grid gap-4">
      <RegisterOrganisationForm />
      <SignOutButton className="border-t pt-4" />
    </div>
  );
}
