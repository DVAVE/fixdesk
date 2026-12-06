"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { findNavItem, navSectionsFor } from "@/config/navigation";
import { type OrganisationKind } from "@/lib/auth/types";

type NavProps = {
  /** Organisation type of the signed-in user; decides visible sections. */
  kind: OrganisationKind;
};

type NavLinksProps = NavProps & {
  /** href of the active item, or null when the path is not yet known. */
  activeHref: string | null;
};

function NavLinks({ kind, activeHref }: NavLinksProps) {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <>
      {navSectionsFor(kind).map((section) => (
        <SidebarGroup key={section.label}>
          <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {section.items.map((item) => {
                const isActive = item.href === activeHref;
                const isPlanned = item.status === "planned";
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={
                        isPlanned ? `${item.title} (planned)` : item.title
                      }
                    >
                      <Link
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          // On mobile the sidebar is an overlay sheet: close it
                          // after navigating so the page is visible.
                          if (isMobile) setOpenMobile(false);
                        }}
                      >
                        <item.icon aria-hidden="true" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                    {isPlanned ? (
                      <SidebarMenuBadge className="text-[10px] font-normal text-muted-foreground uppercase">
                        Planned
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

/** Navigation with active-route highlighting. Must be rendered in Suspense. */
export function NavMain({ kind }: NavProps) {
  const pathname = usePathname();
  return (
    <NavLinks kind={kind} activeHref={findNavItem(pathname)?.href ?? null} />
  );
}

/**
 * Same links without active state. Used as the Suspense fallback so the
 * sidebar can be prerendered even on routes with dynamic segments.
 */
export function NavMainFallback({ kind }: NavProps) {
  return <NavLinks kind={kind} activeHref={null} />;
}
