"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { checkRepairActivity } from "../actions";

/** How often the open repair page asks whether anything changed. */
export const LIVE_CHECK_SECONDS = 10;

/** Something worth a pop-up when it first appears (e.g. "I've paid"). */
export type LiveAlert = { id: string; message: string };

/** Element the pop-up's "View" button scrolls to. */
export const PAYMENT_NOTICES_ANCHOR = "payment-notices";

/**
 * Keeps the shop's repair page live. Every LIVE_CHECK_SECONDS while the tab
 * is visible (and straight away when the user comes back to it) it asks the
 * server for the repair's activity fingerprint and re-renders the page only
 * when it changed, so photos are not reloaded and nothing flickers for
 * nothing. router.refresh() keeps what staff are typing in open forms.
 *
 * New alerts (a customer says they paid, a Pesepay payment arrived) also pop
 * up, so staff don't have to watch the page.
 */
export function LiveRepairUpdates({
  repairJobId,
  stamp,
  alerts,
  className,
}: {
  repairJobId: string;
  /** Fingerprint taken on the server BEFORE the page data was read. */
  stamp: string | null;
  alerts: LiveAlert[];
  className?: string;
}) {
  const router = useRouter();
  const stampRef = useRef(stamp);
  const seenAlertsRef = useRef<Set<string> | null>(null);

  // Fresh server data: compare future checks against it.
  useEffect(() => {
    stampRef.current = stamp;
  }, [stamp]);

  // Pop up alerts that were not on the page before (not on first load).
  useEffect(() => {
    const seen = seenAlertsRef.current;
    if (seen === null) {
      seenAlertsRef.current = new Set(alerts.map((alert) => alert.id));
      return;
    }
    for (const alert of alerts) {
      if (seen.has(alert.id)) continue;
      seen.add(alert.id);
      toast.info(alert.message, {
        duration: 15_000,
        action: {
          label: "View",
          onClick: () =>
            document
              .getElementById(PAYMENT_NOTICES_ANCHOR)
              ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        },
      });
    }
  }, [alerts]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let busy = false;

    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await checkRepairActivity(repairJobId);
        if (
          result.ok &&
          result.data !== null &&
          result.data !== stampRef.current
        ) {
          // Remember it now so the next check doesn't refresh again while
          // this refresh is still loading.
          stampRef.current = result.data;
          router.refresh();
        }
      } catch {
        // Offline or the server is restarting: try again next time.
      } finally {
        busy = false;
      }
    };

    const start = () => {
      if (timer === undefined) {
        timer = setInterval(check, LIVE_CHECK_SECONDS * 1000);
      }
    };
    const stop = () => {
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void check();
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [repairJobId, router]);

  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <RefreshCw className="size-3.5" aria-hidden="true" />
      Updates automatically when the customer pays or reads your updates.
    </p>
  );
}
