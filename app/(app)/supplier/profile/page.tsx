import { Info } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { listPartsCategories } from "@/features/parts/queries";
import { SupplierProfileForm } from "@/features/suppliers/components/supplier-profile-form";
import { getSupplierProfile } from "@/features/suppliers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Supplier profile" };

export default async function SupplierProfilePage() {
  const supplier = await requireNavAccess("/supplier/profile");
  const [profile, categories] = await Promise.all([
    getSupplierProfile(supplier.id),
    listPartsCategories(),
  ]);
  const canEdit = supplier.role === "owner";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Supplier profile"
        description="The parts you supply and where you operate decide which requests you receive."
      />

      {!canEdit ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            Only the account owner can change the supplier profile.
          </AlertDescription>
        </Alert>
      ) : profile.categoryIds.length === 0 ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            Choose at least one parts category. Until you do, repair businesses
            cannot send you requests.
          </AlertDescription>
        </Alert>
      ) : null}

      <SupplierProfileForm
        categories={categories}
        canEdit={canEdit}
        defaultValues={{
          name: profile.name,
          // Shown as "+263 77 123 4567"; the schema normalises it back.
          phone: formatPhone(profile.phone),
          city: profile.city,
          address: profile.address ?? "",
          email: profile.email ?? "",
          contactPerson: profile.contact_person ?? "",
          deliversNationwide: profile.delivers_nationwide,
          categoryIds: profile.categoryIds,
        }}
      />
    </div>
  );
}
