"use client";

import { Check, Copy, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { whatsAppUrl } from "@/features/tracking/constants";
import { formatDate, formatDateTime } from "@/lib/format";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { createTeamInvite, revokeTeamInvite } from "../actions";
import type { PendingInvite } from "../queries";
import { INVITE_VALID_DAYS, MAX_OPEN_INVITES } from "../schemas";

type InvitePanelProps = {
  organisationName: string;
  invites: PendingInvite[];
  /** user_id → name, for "created by". */
  memberNames: Record<string, string>;
};

/**
 * Owner-only: create single-use invite links and cancel open ones. A new
 * link is shown once (only its hash is stored).
 */
export function InvitePanel({
  organisationName,
  invites,
  memberNames,
}: InvitePanelProps) {
  const [createdInvite, setCreatedInvite] = useState<{
    id: string;
    url: string;
  } | null>(null);
  const created = createdInvite?.url ?? null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setPending(true);
    setError(null);
    setCopied(false);
    try {
      const result = await createTeamInvite();
      if (result.ok) {
        setCreatedInvite({ id: result.data.id, url: result.data.url });
        toast.success("Invite link created.");
      } else {
        setError(result.message);
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy. Select the link and copy it manually.");
    }
  }

  const shareMessage = created
    ? `You're invited to join ${organisationName} on FixDesk. Open this link to create your account and join the team (it works once): ${created}`
    : "";
  const atLimit = invites.length >= MAX_OPEN_INVITES;

  return (
    <div className="grid gap-4 text-sm">
      <p className="text-muted-foreground">
        Invite someone who works with you. They open the link, create an account
        (or log in) and join as staff. Each link works once and expires after{" "}
        {INVITE_VALID_DAYS} days.
      </p>

      <FormAlert message={error} />

      {created ? (
        <div className="grid gap-3 rounded-lg border border-primary/40 bg-accent p-3">
          <p className="font-medium">
            Send this link to the person you are inviting. For security it is
            shown only once.
          </p>
          <div className="flex gap-2">
            <Input
              readOnly
              value={created}
              aria-label="Invite link"
              className="font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void copy(created)}
              aria-label="Copy invite link"
            >
              {copied ? (
                <Check aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
            </Button>
          </div>
          <Button asChild>
            <a
              href={whatsAppUrl(null, shareMessage)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle aria-hidden="true" />
              Send on WhatsApp
            </a>
          </Button>
        </div>
      ) : null}

      <div>
        <Button
          type="button"
          variant={created ? "outline" : "default"}
          onClick={() => void create()}
          disabled={pending || atLimit}
        >
          <Link2 aria-hidden="true" />
          {pending
            ? "Creating…"
            : created
              ? "Create another invite link"
              : "Create invite link"}
        </Button>
        {atLimit ? (
          <p className="mt-2 text-muted-foreground">
            You have {MAX_OPEN_INVITES} open links. Cancel one to create
            another.
          </p>
        ) : null}
      </div>

      {invites.length > 0 ? (
        <section aria-labelledby="open-invites-heading" className="grid gap-2">
          <h3 id="open-invites-heading" className="font-medium">
            Open invite links ({invites.length})
          </h3>
          <ul className="divide-y rounded-lg border">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span className="grid gap-0.5">
                  <span>
                    Created {formatDateTime(invite.createdAt)}
                    {invite.createdBy && memberNames[invite.createdBy]
                      ? ` by ${memberNames[invite.createdBy]}`
                      : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Not used yet · expires {formatDate(invite.expiresAt)}
                  </span>
                </span>
                <ConfirmActionButton
                  action={async () => {
                    const result = await revokeTeamInvite(invite.id);
                    if (result.ok && createdInvite?.id === invite.id) {
                      setCreatedInvite(null);
                    }
                    return result;
                  }}
                  triggerVariant="ghost"
                  title="Cancel this invite link?"
                  description="Nobody will be able to join with it. You can create a new link at any time."
                  confirmLabel="Cancel link"
                  cancelLabel="Keep link"
                  destructive
                  successMessage="Invite link cancelled."
                >
                  Cancel link
                </ConfirmActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
