import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

import { removeRepairFollower } from "../actions";
import { type FollowerEmailStatus, type RepairFollower } from "../queries";
import { LINKED_VIA_LABELS } from "../schemas";

/** Last status email to a follower, in words. */
function EmailStatusLine({ status }: { status?: FollowerEmailStatus }) {
  if (!status) return null;
  let text: string;
  switch (status.status) {
    case "sent":
      text = `Emailed about the latest stage, ${formatDateTime(status.at)}`;
      break;
    case "pending":
    case "sending":
      text = "Email about the latest stage is being sent";
      break;
    case "failed":
      // Resend refuses recipients other than its account owner until a
      // sending domain is verified.
      text = status.error?.startsWith("resend_403")
        ? "Email not delivered: the email service only sends to its owner until a domain is set up"
        : status.willRetry
          ? "Email not delivered yet; it will be retried"
          : "Email could not be delivered to this customer's address";
      break;
    default:
      return null;
  }
  return (
    <span
      className={cn(
        "block text-xs",
        status.status === "failed" ? "text-warning" : "text-muted-foreground",
      )}
    >
      {text}
    </span>
  );
}

/**
 * Shop side: customer accounts that can follow this repair in "My repairs".
 * Names only. Accounts that saved it from a tracking link can be removed
 * (e.g. a link sent to the wrong person); email matches follow the email
 * address on the customer's record.
 */
export function RepairFollowersList({
  repairJobId,
  followers,
  emailStatus,
}: {
  repairJobId: string;
  followers: RepairFollower[];
  /** Latest stage-change email per follower (by user id). */
  emailStatus: Map<string, FollowerEmailStatus>;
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
            <EmailStatusLine status={emailStatus.get(follower.user_id)} />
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
