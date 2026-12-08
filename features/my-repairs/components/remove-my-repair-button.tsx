"use client";

import { useRouter } from "next/navigation";

import { ConfirmActionButton } from "@/components/shared/confirm-action-button";

import { removeMyRepair } from "../actions";

/**
 * Unlinks the customer's account from this shop's customer record (removes
 * every repair that reached them through a saved link), then goes back.
 */
export function RemoveMyRepairButton({
  repairJobId,
  reference,
}: {
  repairJobId: string;
  reference: string;
}) {
  const router = useRouter();
  return (
    <ConfirmActionButton
      action={async () => {
        const result = await removeMyRepair(repairJobId);
        if (result.ok) router.replace("/my-repairs");
        return result;
      }}
      title={`Remove repair ${reference}?`}
      description="This repair, and the shop's other repairs booked under the same customer record, will no longer appear in My repairs (unless the shop recorded your email address). You can link them again from an active tracking link."
      confirmLabel="Remove"
      destructive
      successMessage="Repair removed from your account."
    >
      Remove from my account
    </ConfirmActionButton>
  );
}
