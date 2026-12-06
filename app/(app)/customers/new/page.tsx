import type { Metadata } from "next";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { requireNavAccess } from "@/lib/auth/nav-access";

export const metadata: Metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requireNavAccess("/customers");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink href="/customers" label="Customers" />
      <PageHeader
        title="New customer"
        description="Each phone number can belong to one customer."
      />
      <Card>
        <CardContent>
          <CustomerForm mode="create" cancelHref="/customers" />
        </CardContent>
      </Card>
    </div>
  );
}
