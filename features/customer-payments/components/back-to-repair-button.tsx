"use client";

import { ArrowLeft } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

import { PAY_RETURN_STORAGE_KEY } from "../constants";

/** Only same-site repair pages are accepted as the way back. */
function readReturnPath(): string | null {
  try {
    const path = window.sessionStorage.getItem(PAY_RETURN_STORAGE_KEY);
    return path && /^\/(track|my-repairs)\/[A-Za-z0-9_-]+$/.test(path)
      ? path
      : null;
  } catch {
    return null;
  }
}

const subscribe = () => () => undefined;

/**
 * Back to the repair the customer paid for. The path was kept in this tab
 * before going to Pesepay, so the tracking link is never sent to Pesepay.
 */
export function BackToRepairButton() {
  const path = useSyncExternalStore(subscribe, readReturnPath, () => null);
  return (
    <Button asChild>
      <a href={path ?? "/my-repairs"}>
        <ArrowLeft aria-hidden="true" />
        {path ? "Back to your repair" : "Go to My repairs"}
      </a>
    </Button>
  );
}
