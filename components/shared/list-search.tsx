import { Search } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ListSearchProps = {
  /** Page the form submits to, e.g. "/customers". */
  action: string;
  defaultValue: string;
  placeholder: string;
  label: string;
  /** Extra controls submitted with the search (e.g. a status filter). */
  children?: ReactNode;
  /** True when any filter is active, to offer a "Clear" link. */
  hasFilters: boolean;
};

/**
 * Search form for list pages. A plain GET form: it works without
 * JavaScript, the URL is shareable, and the server does the filtering.
 */
export function ListSearch({
  action,
  defaultValue,
  placeholder,
  label,
  children,
  hasFilters,
}: ListSearchProps) {
  return (
    <form
      action={action}
      method="get"
      role="search"
      // Wraps when the filters don't fit beside the search box (tablets
      // with the sidebar open); one line on wide screens.
      className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
    >
      <div className="relative flex-1 sm:min-w-64">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={placeholder}
          aria-label={label}
          maxLength={80}
          className="pl-9"
        />
      </div>
      {children}
      <div className="flex gap-2">
        <Button type="submit" variant="outline" className="flex-1 sm:flex-none">
          Search
        </Button>
        {hasFilters ? (
          <Button asChild variant="ghost" className="flex-1 sm:flex-none">
            <Link href={action}>Clear</Link>
          </Button>
        ) : null}
      </div>
    </form>
  );
}
