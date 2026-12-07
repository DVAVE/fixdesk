"use client";

import { useRouter } from "next/navigation";

import { ConfirmActionButton } from "@/components/shared/confirm-action-button";

import { removeMyRepair } from "../actions";

/** Removes a repair the customer saved from a link, then goes back. */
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
      description="It will no longer appear in My repairs. You can save it again later from the shop's tracking link while the link is still active."
      confirmLabel="Remove"
      destructive
      successMessage="Repair removed from your account."
    >
      Remove from my account
    </ConfirmActionButton>
  );
}
