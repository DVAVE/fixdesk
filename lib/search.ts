/**
 * Helpers for list pages: search terms and pagination from URL parameters.
 *
 * Search terms end up inside PostgREST filter strings (`or=(a.ilike.*x*,...)`)
 * where commas, parentheses, quotes and wildcards have special meaning. They
 * are reduced to letters, digits, spaces and a few safe punctuation marks
 * before use, so user input cannot change the structure of the filter.
 */

export const PAGE_SIZE = 20;
const MAX_PAGE = 1000;
const MAX_SEARCH_LENGTH = 80;

type SearchParamValue = string | string[] | undefined;

/** First value of a search parameter (Next.js may give an array). */
export function firstParam(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** A filter-safe search term, or "" when there is nothing to search for. */
export function normaliseSearchTerm(value: SearchParamValue): string {
  const raw = firstParam(value) ?? "";
  return raw
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[^\p{L}\p{N}\s+\-.'@]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * When a search term looks like (part of) a phone number, returns the digits
 * to match against stored E.164 numbers. "0771 234" and "+263 771 234" both
 * become "771234", which matches "+263771234567". Returns null for terms
 * that are not phone-like or are too short to be useful.
 */
export function phoneSearchDigits(term: string): string | null {
  if (!/^[+\d\s\-().]+$/.test(term)) return null;
  let digits = term.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("263")) digits = digits.slice(3);
  digits = digits.replace(/^0+/, "");
  return digits.length >= 3 ? digits : null;
}

/** 1-based page number from the URL, clamped to a sensible range. */
export function parsePage(value: SearchParamValue): number {
  const page = Number.parseInt(firstParam(value) ?? "1", 10);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, MAX_PAGE);
}

/** Inclusive row range for Supabase .range(). */
export function pageRange(page: number): { from: number; to: number } {
  const from = (page - 1) * PAGE_SIZE;
  return { from, to: from + PAGE_SIZE - 1 };
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}
