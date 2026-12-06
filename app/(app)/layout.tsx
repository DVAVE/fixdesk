import { type ReactNode, Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireOrganisation } from "@/lib/auth/session";

/**
 * Shell for the signed-in application area (route group "(app)", which does
 * not appear in URLs).
 *
 * Every request re-verifies the session and organisation on the server
 * (requireOrganisation): signed-out users go to /login, users without an
 * organisation go to /onboarding. Data access is additionally enforced by
 * RLS in PostgreSQL.
 *
 * The session read happens inside <Suspense> (required with Cache
 * Components), so a skeleton shell renders while it resolves.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user, organisation } = await requireOrganisation();

  return (
    <SidebarProvider>
      <AppSidebar
        kind={organisation.kind}
        organisationName={organisation.name}
        userEmail={user.email}
      />
      <SidebarInset>
        <AppHeader organisationName={organisation.name} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[90rem]">{children}</div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="hidden w-64 shrink-0 border-r bg-sidebar p-4 md:block">
        <Skeleton className="h-8 w-40" />
        <div className="mt-8 space-y-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-6 w-full" />
          ))}
        </div>
      </div>
      <div className="flex-1">
        <div className="h-16 border-b" />
        <div className="space-y-4 p-4 sm:p-6 lg:p-8">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </div>
  );
}
