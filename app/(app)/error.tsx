"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

/**
 * Error boundary for the application shell. Shows a generic message only:
 * error details, stack traces and database messages are never displayed.
 */
export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    // Visible in the browser console during development. A proper error
    // reporting service can be wired in before the pilot (Phase 7).
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed p-10 text-center"
    >
      <AlertTriangle className="size-8 text-destructive" aria-hidden="true" />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Something went wrong</h2>
        <p className="text-sm text-muted-foreground">
          This page could not be loaded. Please try again.
        </p>
      </div>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
