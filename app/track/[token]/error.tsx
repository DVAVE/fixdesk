"use client";

import { CircleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** Shown when the tracking page cannot load (e.g. the database is down). */
export default function TrackError({ retry }: { retry: () => void }) {
  return (
    <div className="min-h-svh bg-muted/40 px-4 py-10">
      <Card className="mx-auto w-full max-w-xl">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted">
            <CircleAlert
              className="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <CardTitle className="text-xl">
            <h1>We couldn&apos;t load your repair</h1>
          </CardTitle>
          <CardDescription>
            This is usually temporary. Please try again in a moment.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button type="button" onClick={() => retry()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
