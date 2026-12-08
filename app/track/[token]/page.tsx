import { BookmarkPlus, Clock, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/shared/auto-refresh";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import {
  RepairStatusView,
  ShopContactCard,
  TrackingNotice,
} from "@/features/tracking/components/repair-status-view";
import { getTrackingView } from "@/features/tracking/queries";
import { formatDate } from "@/lib/format";

/**
 * Public repair tracking page for customers ("/track/<token>").
 *
 * No sign-in: the unguessable token in the URL is the credential. The page
 * runs as the anonymous database role and shows only what
 * public.get_repair_tracking() returns (customer-safe fields). proxy.ts
 * rate-limits these URLs and next.config.ts sets no-referrer / noindex /
 * no-store headers so the token does not leak.
 *
 * The page refreshes itself while open, so customers see stage changes
 * without reloading. Customers with a FixDesk account can save the repair
 * to "My repairs".
 */

export const metadata: Metadata = {
  title: "Repair status",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function TrackPage({ params }: PageProps<"/track/[token]">) {
  return (
    <div className="min-h-svh bg-muted/40 px-4 py-6 sm:py-10">
      <div className="mx-auto grid w-full max-w-xl gap-4">
        <Suspense fallback={<TrackingSkeleton />}>
          <Tracking params={params} />
        </Suspense>
        <footer className="pt-2 text-center text-xs text-muted-foreground">
          Repair tracking by {siteConfig.name}. This page is private to you:
          please don&apos;t share the link.
        </footer>
      </div>
    </div>
  );
}

async function Tracking({
  params,
}: Pick<PageProps<"/track/[token]">, "params">) {
  const { token } = await params;
  const view = await getTrackingView(token);

  switch (view.state) {
    case "not_found":
      return (
        <TrackingNotice
          icon="link"
          title="This link is not valid"
          body="Check that you opened the full link from the repair shop's message. If it still does not work, ask the shop to send a new link."
        />
      );
    case "revoked":
      return (
        <>
          <TrackingNotice
            title="This link has been turned off"
            body="The repair shop has replaced or turned off this link. Contact them for a new one. If you saved this repair to your FixDesk account, you can still follow it there."
          >
            <Button asChild variant="outline">
              <Link href="/my-repairs">Open My repairs</Link>
            </Button>
          </TrackingNotice>
          <ShopContactCard business={view.business} />
        </>
      );
    case "expired":
      return (
        <>
          <TrackingNotice
            title="This link has expired"
            body="Tracking links stop working a while after a repair is finished. Contact the repair shop if you need help."
          />
          <ShopContactCard business={view.business} />
        </>
      );
    case "ok":
      return (
        <>
          <RepairStatusView
            view={view}
            target={{ via: "link", token }}
            actions={
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/my-repairs/add?token=${encodeURIComponent(token)}`}
                  prefetch={false}
                >
                  <BookmarkPlus aria-hidden="true" />
                  Save to my FixDesk account
                </Link>
              </Button>
            }
          />
          <AutoRefresh />
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />
            This link works until {formatDate(view.expires_at)}.
          </p>
        </>
      );
  }
}

function TrackingSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Loading your repair…</span>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Wrench className="size-4" aria-hidden="true" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
