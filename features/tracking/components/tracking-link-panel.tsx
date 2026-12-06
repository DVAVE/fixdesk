"use client";

import { Check, Copy, Link2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatDateTime } from "@/lib/format";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { createTrackingLink, revokeTrackingLink } from "../actions";
import { trackingShareMessage, whatsAppUrl } from "../constants";
import type { LatestTrackingLink } from "../queries";

type TrackingLinkPanelProps = {
  repairJobId: string;
  reference: string;
  businessName: string;
  customerName: string;
  customerPhone: string;
  latest: LatestTrackingLink | null;
  /** Collected or cancelled more than 14 days ago: no new links. */
  canCreate: boolean;
};

const STATE_BADGES = {
  active: <Badge className="bg-success/10 text-success">Active</Badge>,
  expired: <Badge variant="secondary">Expired</Badge>,
  revoked: <Badge variant="secondary">Turned off</Badge>,
} as const;

/**
 * Create, share and turn off the customer's tracking link. A new link is
 * shown once (only its hash is stored); after leaving the page the shop
 * creates a new link if the customer needs it again.
 */
export function TrackingLinkPanel({
  repairJobId,
  reference,
  businessName,
  customerName,
  customerPhone,
  latest,
  canCreate,
}: TrackingLinkPanelProps) {
  const [created, setCreated] = useState<{ url: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const active = latest?.state === "active" ? latest : null;

  async function create() {
    setPending(true);
    setError(null);
    setCopied(false);
    try {
      const result = await createTrackingLink(repairJobId);
      if (result.ok) {
        setCreated({ url: result.data.url });
        toast.success("Tracking link created.");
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
    ? trackingShareMessage({
        customerName,
        businessName,
        reference,
        url: created.url,
      })
    : "";

  return (
    <div className="grid gap-4 text-sm">
      <FormAlert message={error} />

      {created && active ? (
        <div className="grid gap-3 rounded-lg border border-primary/40 bg-accent p-3">
          <p className="font-medium">
            Send this link to the customer now. For security it is shown only
            once.
          </p>
          <div className="flex gap-2">
            <Input
              readOnly
              value={created.url}
              aria-label="Tracking link"
              className="font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void copy(created.url)}
              aria-label="Copy link"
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
              href={whatsAppUrl(customerPhone, shareMessage)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle aria-hidden="true" />
              Send on WhatsApp
            </a>
          </Button>
        </div>
      ) : null}

      {latest ? (
        <dl className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Latest link</dt>
            <dd>{STATE_BADGES[latest.state]}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Created</dt>
            <dd>{formatDateTime(latest.created_at)}</dd>
          </div>
          {latest.state === "active" ? (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Expires</dt>
              <dd>{formatDate(latest.expires_at)}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Opened</dt>
            <dd>
              {latest.view_count === 0
                ? "Not yet"
                : `${latest.view_count} ${latest.view_count === 1 ? "time" : "times"}, last ${formatDateTime(latest.last_viewed_at)}`}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-muted-foreground">
          Give the customer a private link to follow this repair: status,
          updates you mark &ldquo;customer can see&rdquo;, photos and payments.
          They never see internal notes.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!canCreate ? (
          <p className="text-muted-foreground">
            This repair was closed more than 14 days ago, so new tracking links
            cannot be created.
          </p>
        ) : active ? (
          <ConfirmActionButton
            action={async () => {
              const result = await createTrackingLink(repairJobId);
              if (result.ok) setCreated({ url: result.data.url });
              return result;
            }}
            title="Create a new link?"
            description="The current link will stop working. Send the new link to the customer."
            confirmLabel="Create new link"
            successMessage="New tracking link created."
          >
            <Link2 aria-hidden="true" />
            New link
          </ConfirmActionButton>
        ) : (
          <Button
            type="button"
            onClick={() => void create()}
            disabled={pending}
          >
            <Link2 aria-hidden="true" />
            {pending ? "Creating…" : "Create tracking link"}
          </Button>
        )}
        {active ? (
          <ConfirmActionButton
            action={async () => {
              const result = await revokeTrackingLink(active.id);
              if (result.ok) setCreated(null);
              return result;
            }}
            title="Turn off this link?"
            description="The customer will no longer be able to open it. You can create a new link at any time."
            confirmLabel="Turn off link"
            destructive
            successMessage="Tracking link turned off."
          >
            Turn off
          </ConfirmActionButton>
        ) : null}
      </div>
    </div>
  );
}
