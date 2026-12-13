"use client";

import { useEffect } from "react";

import "./globals.css";

/**
 * Last-resort error page, used only if the root layout itself fails. It
 * replaces the whole document, so it renders its own <html> and <body> and
 * shows no error details.
 */
export default function GlobalError({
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
    <html lang="en">
      <body className="min-h-svh bg-background font-sans text-foreground antialiased">
        <title>Something went wrong · FixDesk</title>
        <main
          role="alert"
          className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
        >
          <h1 className="text-2xl font-semibold tracking-tight">
            Something went wrong
          </h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            FixDesk could not be loaded. This is usually temporary: check your
            internet connection and try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
