import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { formatDate } from "@/lib/format";

import { removeRepairFollower } from "../actions";
import { type RepairFollower } from "../queries";
import { LINKED_VIA_LABELS } from "../schemas";

/**
 * Shop side: customer accounts that can follow this repair in "My repairs".
 * Names only. Accounts that saved it from a tracking link can be removed
 * (e.g. a link sent to the wrong person); email matches follow the email
 * address on the customer's record.
 */
export function RepairFollowersList({
  repairJobId,
  followers,
}: {
  repairJobId: string;
  followers: RepairFollower[];
}) {
  if (followers.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No customer accounts follow this repair yet. Customers with a FixDesk
        account can save it from the tracking link, or see it automatically when
        the customer&apos;s email address matches their verified account.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 text-sm">
      {followers.map((follower) => (
        <li
          key={`${follower.user_id}-${follower.linked_via}`}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <span className="font-medium">{follower.full_name}</span>
            <span className="block text-xs text-muted-foreground">
              {LINKED_VIA_LABELS[follower.linked_via]}
              {follower.linked_via === "saved"
                ? ` on ${formatDate(follower.linked_at)}`
                : ""}
            </span>
          </span>
          {follower.linked_via === "saved" ? (
            <ConfirmActionButton
              action={removeRepairFollower.bind(
                null,
                repairJobId,
                follower.user_id,
              )}
              triggerVariant="ghost"
              title={`Remove ${follower.full_name}?`}
              description="This account will no longer see the repair in My repairs. They can save it again only with an active tracking link, so create a new link first if the old one went to the wrong person."
              confirmLabel="Remove"
              destructive
              successMessage="Customer account removed from this repair."
            >
              Remove
            </ConfirmActionButton>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
