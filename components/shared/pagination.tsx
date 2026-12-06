import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PAGE_SIZE, pageCount } from "@/lib/search";

type PaginationProps = {
  basePath: string;
  /** Current filters to keep when changing page. */
  params: Record<string, string | undefined>;
  page: number;
  total: number;
  noun: { singular: string; plural: string };
};

function hrefFor(
  basePath: string,
  params: PaginationProps["params"],
  page: number,
) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function Pagination({
  basePath,
  params,
  page,
  total,
  noun,
}: PaginationProps) {
  const pages = pageCount(total);
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row"
    >
      <p>
        {total === 0
          ? `No ${noun.plural}`
          : `Showing ${first}–${last} of ${total} ${total === 1 ? noun.singular : noun.plural}`}
      </p>
      {pages > 1 ? (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefFor(basePath, params, page - 1)} rel="prev">
                <ChevronLeft aria-hidden="true" />
                Previous
              </Link>
            </Button>
          ) : null}
          <span aria-current="page">
            Page {Math.min(page, pages)} of {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={hrefFor(basePath, params, page + 1)} rel="next">
                Next
                <ChevronRight aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
