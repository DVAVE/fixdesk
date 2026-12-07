import type { Metadata } from "next";
import Link from "next/link";

import { BackLink } from "@/components/shared/back-link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { deviceDisplayName } from "@/features/devices/constants";
import { SaveRepairButton } from "@/features/my-repairs/components/save-repair-button";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { TrackingNotice } from "@/features/tracking/components/repair-status-view";
import {
  CUSTOMER_STATUS_LABELS,
  isTrackingToken,
} from "@/features/tracking/constants";
import { getTrackingView } from "@/features/tracking/queries";
import { requireOrganisation } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = {
  title: "Save repair",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/**
 * "Save to my FixDesk account", reached from the public tracking page.
 * Signed-out visitors are sent to log in (or sign up) first and come back
 * here afterwards. Only customer accounts can save repairs.
 */
export default async function AddMyRepairPage({
  searchParams,
}: PageProps<"/my-repairs/add">) {
  const { organisation } = await requireOrganisation();
  const token = firstParam((await searchParams).token) ?? "";

  if (organisation.kind !== "customer") {
    return (
      <Shell>
        <TrackingNotice
          title="Use a customer account to save repairs"
          body={`You are logged in as ${organisation.name}, a business account. To follow your own repairs, log out and create a separate customer account.`}
        />
      </Shell>
    );
  }

  if (!isTrackingToken(token)) {
    return (
      <Shell>
        <TrackingNotice
          icon="link"
          title="This link is not valid"
          body="Open the full tracking link from the repair shop's message, then choose “Save to my FixDesk account”."
        />
      </Shell>
    );
  }

  const view = await getTrackingView(token);
  if (view.state !== "ok") {
    return (
      <Shell>
        <TrackingNotice
          icon={view.state === "not_found" ? "link" : "alert"}
          title={
            view.state === "not_found"
              ? "This link is not valid"
              : "This link no longer works"
          }
          body={
            view.state === "not_found"
              ? "Check that you opened the full link from the repair shop's message."
              : "The tracking link has expired or been turned off, so the repair cannot be saved from it. Ask the shop for a new link."
          }
        />
      </Shell>
    );
  }

  const { repair, business } = view;
  return (
    <Shell>
      <Card>
        <CardHeader>
          <CardDescription>{business.name}</CardDescription>
          <CardTitle className="text-xl">
            <h1>
              Save repair <span className="font-mono">{repair.reference}</span>?
            </h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground">Device</dt>
              <dd className="font-medium">
                {deviceDisplayName({
                  brand: repair.device_brand,
                  model: repair.device_model,
                })}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground">Received</dt>
              <dd className="font-medium">{formatDate(repair.received_at)}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <RepairStatusBadge
                  status={repair.status}
                  label={CUSTOMER_STATUS_LABELS[repair.status]}
                />
              </dd>
            </div>
          </dl>
          <p className="text-muted-foreground">
            Saved repairs stay in My repairs even after the tracking link
            expires, so you can follow every stage in one place. The shop can
            see that your account follows this repair.
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <SaveRepairButton token={token} />
            <Button asChild variant="ghost">
              <Link href={`/track/${token}`} prefetch={false}>
                Not now
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4">
      <BackLink href="/my-repairs" label="My repairs" />
      {children}
    </div>
  );
}
