import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AutoRefresh } from "@/components/shared/auto-refresh";
import { BackLink } from "@/components/shared/back-link";
import { RemoveMyRepairButton } from "@/features/my-repairs/components/remove-my-repair-button";
import { getMyRepair } from "@/features/my-repairs/queries";
import { RepairStatusView } from "@/features/tracking/components/repair-status-view";
import { requireNavAccess } from "@/lib/auth/nav-access";

export const metadata: Metadata = { title: "Repair" };

/**
 * One of the customer's repairs. Same customer-safe view as the public
 * tracking page, but it keeps working after the tracking link expires or is
 * replaced, and refreshes itself while open.
 */
export default async function MyRepairPage({
  params,
}: PageProps<"/my-repairs/[repairId]">) {
  await requireNavAccess("/my-repairs");
  const { repairId } = await params;

  const repair = await getMyRepair(repairId);
  if (!repair) notFound();

  return (
    <div className="mx-auto grid w-full max-w-xl gap-4">
      <BackLink href="/my-repairs" label="My repairs" />
      <RepairStatusView
        view={repair}
        target={{ via: "account", repairJobId: repairId }}
      />
      <AutoRefresh />
      <p className="text-center text-xs text-muted-foreground">
        {repair.linked_via === "saved"
          ? "You saved this repair from the shop's tracking link."
          : "This repair appears because the shop recorded your email address."}
      </p>
      {repair.linked_via === "saved" ? (
        <div className="flex justify-center">
          <RemoveMyRepairButton
            repairJobId={repairId}
            reference={repair.repair.reference}
          />
        </div>
      ) : null}
    </div>
  );
}
