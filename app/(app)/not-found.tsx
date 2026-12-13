import { SearchX } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * "Not found" inside the signed-in area (a deleted repair, another shop's
 * record, or a page for the other account type), keeping the sidebar so
 * people can carry on.
 */
export default function AppNotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed p-10 text-center">
      <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">This page could not be found</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The record may have been removed, or it is not available to your
          account.
        </p>
      </div>
      <Button asChild>
        <Link href="/dashboard">Go to dashboard</Link>
      </Button>
    </div>
  );
}
