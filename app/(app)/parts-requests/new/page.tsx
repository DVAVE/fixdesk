import type { Metadata } from "next";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import {
  PartsRequestForm,
  type RepairOption,
} from "@/features/parts/components/parts-request-form";
import {
  getRepairForPartsRequest,
  listOpenRepairsForPicker,
  listPartsCategories,
} from "@/features/parts/queries";
import { deviceDisplayName } from "@/features/devices/constants";
import { isRepairClosed } from "@/features/repairs/status";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "New parts request" };

/**
 * New parts request. Opening it from a repair (?repair=…) links that repair
 * and prefills the device; the ID is only looked up through RLS, so another
 * business's ID finds nothing.
 */
export default async function NewPartsRequestPage({
  searchParams,
}: PageProps<"/parts-requests/new">) {
  const business = await requireNavAccess("/parts-requests");
  const params = await searchParams;
  const repairParam = firstParam(params.repair);

  const [categories, openRepairs, linkedRepair] = await Promise.all([
    listPartsCategories(),
    listOpenRepairsForPicker(business.id),
    repairParam ? getRepairForPartsRequest(business.id, repairParam) : null,
  ]);

  const repairs: RepairOption[] = openRepairs.flatMap((repair) =>
    repair.id && repair.reference
      ? [
          {
            id: repair.id,
            label: `${repair.reference} · ${deviceDisplayName({
              brand: repair.device_brand,
              model: repair.device_model,
            })} · ${repair.customer_name ?? ""}`,
            brand: repair.device_brand,
            model: repair.device_model,
          },
        ]
      : [],
  );

  // The linked repair may be older than the 200 most recent open repairs.
  if (
    linkedRepair &&
    !isRepairClosed(linkedRepair.status) &&
    !repairs.some((r) => r.id === linkedRepair.id)
  ) {
    repairs.unshift({
      id: linkedRepair.id,
      label: `${linkedRepair.reference} · ${deviceDisplayName(linkedRepair.device)}`,
      brand: linkedRepair.device.brand,
      model: linkedRepair.device.model,
    });
  }
  const initialRepairId =
    linkedRepair && !isRepairClosed(linkedRepair.status)
      ? linkedRepair.id
      : undefined;
  const backHref = initialRepairId
    ? `/repairs/${initialRepairId}`
    : "/parts-requests";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <BackLink
        href={backHref}
        label={initialRepairId ? "Back to repair" : "Parts requests"}
      />
      <PageHeader
        title="New parts request"
        description="Describe the part and choose which suppliers receive the request. A reference is assigned when you send it."
      />
      <PartsRequestForm
        categories={categories}
        repairs={repairs}
        initialRepairId={initialRepairId}
        cancelHref={backHref}
      />
    </div>
  );
}
