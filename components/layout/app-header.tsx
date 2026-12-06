import { Suspense } from "react";

import { HeaderTitle } from "@/components/layout/header-title";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader({ organisationName }: { organisationName: string }) {
  return (
    <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6">
      <SidebarTrigger className="-ml-1" aria-label="Toggle navigation" />
      <Separator
        orientation="vertical"
        className="mr-1 data-vertical:h-4 data-vertical:self-center"
      />
      <div className="min-w-0 flex-1">
        <Suspense fallback={null}>
          <HeaderTitle />
        </Suspense>
      </div>
      <span className="hidden max-w-[40%] truncate text-sm text-muted-foreground sm:inline">
        {organisationName}
      </span>
    </header>
  );
}
