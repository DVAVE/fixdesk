import { Wrench } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { NavMain, NavMainFallback } from "@/components/layout/nav-main";
import { SignOutButton } from "@/components/layout/sign-out-button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  HOME_PATHS,
  ORGANISATION_KIND_LABELS,
  type OrganisationKind,
} from "@/lib/auth/types";

type AppSidebarProps = {
  kind: OrganisationKind;
  organisationName: string;
  userEmail: string | null;
};

export function AppSidebar({
  kind,
  organisationName,
  userEmail,
}: AppSidebarProps) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href={HOME_PATHS[kind]}>
                <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <Wrench className="size-4" aria-hidden="true" />
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-semibold">
                    {organisationName}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {ORGANISATION_KIND_LABELS[kind]}
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <Suspense fallback={<NavMainFallback kind={kind} />}>
          <NavMain kind={kind} />
        </Suspense>
      </SidebarContent>

      <SidebarFooter className="group-data-[collapsible=icon]:hidden">
        {userEmail ? (
          <p
            className="truncate px-2 text-xs text-muted-foreground"
            title={userEmail}
          >
            {userEmail}
          </p>
        ) : null}
        <SignOutButton />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
