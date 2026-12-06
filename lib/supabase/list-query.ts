import "server-only";

/**
 * Shared handling for paginated list queries.
 *
 * PostgREST answers a range past the last row with error PGRST103 (e.g. a
 * bookmarked "page 5" after records were removed). That is not a failure:
 * the page is simply empty.
 */

type ListError = { code?: string; message?: string } | null;

export type ListResult<T> = { rows: T[]; total: number };

export function listResult<T>(
  label: string,
  data: T[] | null,
  count: number | null,
  error: ListError,
): ListResult<T> {
  if (error) {
    if (error.code === "PGRST103") return { rows: [], total: count ?? 0 };
    console.error(`${label} query failed:`, error.code);
    throw new Error(`Could not load ${label}.`);
  }
  return { rows: data ?? [], total: count ?? 0 };
}

/** Throws a safe error for a failed single-record or detail query. */
export function assertQueryOk(label: string, error: ListError): void {
  if (error) {
    console.error(`${label} query failed:`, error.code);
    throw new Error(`Could not load ${label}.`);
  }
}
