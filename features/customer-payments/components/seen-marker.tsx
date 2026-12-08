"use client";

import { useEffect } from "react";

import { markUpdatesSeen } from "../actions";
import { type PaymentTarget } from "../schemas";

const VISIBLE_FOR_MS = 2000;

/**
 * Tells the shop the customer has seen its updates: only after the page has
 * been on screen in a real browser for a moment, so link previews and
 * background tabs don't count as "seen". Renders nothing.
 */
export function SeenMarker({
  target,
  latestUpdateAt,
}: {
  target: PaymentTarget;
  /** Re-runs when a new update arrives while the page is open. */
  latestUpdateAt: string;
}) {
  const key = target.via === "link" ? target.token : target.repairJobId;

  useEffect(() => {
    let timer: number | undefined;
    const start = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        timer = window.setTimeout(() => {
          void markUpdatesSeen(
            target.via === "link"
              ? { via: "link", token: key }
              : { via: "account", repairJobId: key },
          ).catch(() => undefined);
        }, VISIBLE_FOR_MS);
      }
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
    };
  }, [target.via, key, latestUpdateAt]);

  return null;
}
