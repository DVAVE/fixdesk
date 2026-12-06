"use client";

import { usePathname } from "next/navigation";

import { findNavItem } from "@/config/navigation";

/** Current section name for the top bar. Must be rendered in Suspense. */
export function HeaderTitle() {
  const pathname = usePathname();
  const item = findNavItem(pathname);
  return (
    <span className="truncate text-sm font-medium">{item?.title ?? ""}</span>
  );
}
