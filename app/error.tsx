"use client";

import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/**
 * Error page for screens outside the signed-in shell (log in, sign up,
 * set-up, team invites, payment return). The signed-in area and the
 * tracking page have their own. No error details are shown.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      role="alert"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted">
        <CircleAlert
          className="size-6 text-muted-foreground"
          aria-hidden="true"
        />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        This page could not be loaded. This is usually temporary: check your
        internet connection and try again.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => retry()}>
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/login">Go to log in</Link>
        </Button>
      </div>
    </main>
  );
}
