"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { cn } from "@/lib/utils";

/** How often an open page re-fetches its server data. */
export const AUTO_REFRESH_SECONDS = 15;

/**
 * Keeps a server-rendered page up to date: re-fetches its data every
 * AUTO_REFRESH_SECONDS while the tab is visible, and straight away when the
 * customer comes back to the tab. Hidden tabs do not poll.
 *
 * router.refresh() re-renders Server Components without losing client
 * state (scroll position, open forms).
 */
export function AutoRefresh({
  seconds = AUTO_REFRESH_SECONDS,
  className,
}: {
  seconds?: number;
  className?: string;
}) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;

    const start = () => {
      if (timer === undefined) {
        timer = setInterval(() => router.refresh(), seconds * 1000);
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
        router.refresh();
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
  }, [router, seconds]);

  return (
    <p
      className={cn(
        "flex items-center justify-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <RefreshCw className="size-3.5" aria-hidden="true" />
      This page updates automatically.
    </p>
  );
}
