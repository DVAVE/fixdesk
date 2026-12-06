import type { Metadata } from "next";

import { AuthCard } from "@/components/layout/auth-card";
import { SignUpForm } from "@/features/auth/components/signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Create your account"
      description="For repair businesses and parts suppliers."
    >
      <SignUpForm />
    </AuthCard>
  );
}
