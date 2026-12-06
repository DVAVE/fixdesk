"use client";

import { Loader2, Search, UserRound } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { formatPhone } from "@/lib/format";

import { searchIntakeCustomers } from "../actions";

export type PickedCustomer = { id: string; full_name: string; phone: string };

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; results: PickedCustomer[] }
  | { status: "error"; message: string };

/**
 * Finds an existing customer by name or phone number. Results come from a
 * Server Function, so RLS limits them to the user's own business.
 */
export function CustomerPicker({
  onPick,
}: {
  onPick: (customer: PickedCustomer) => void;
}) {
  const inputId = useId();
  const statusId = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ status: "idle" });

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setState({ status: "loading" });
      try {
        const result = await searchIntakeCustomers(term);
        if (cancelled) return;
        setState(
          result.ok
            ? { status: "done", results: result.data }
            : { status: "error", message: result.message },
        );
      } catch {
        if (!cancelled) {
          setState({
            status: "error",
            message: "Could not search. Check your connection.",
          });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const showResults = query.trim().length >= 2;

  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="text-sm font-medium">
        Find a customer
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={inputId}
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (event.target.value.trim().length < 2) {
              setState({ status: "idle" });
            }
          }}
          placeholder="Name or phone number"
          autoComplete="off"
          aria-describedby={statusId}
          className="pl-9"
        />
      </div>

      <p
        id={statusId}
        className="text-xs text-muted-foreground"
        aria-live="polite"
      >
        {!showResults
          ? "Type at least 2 characters."
          : state.status === "loading"
            ? "Searching…"
            : state.status === "error"
              ? state.message
              : state.status === "done"
                ? state.results.length === 0
                  ? "No customers found. Add them as a new customer below."
                  : `${state.results.length} found`
                : ""}
      </p>

      {showResults && state.status === "loading" ? (
        <Loader2
          className="size-4 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
      ) : null}

      {showResults && state.status === "done" && state.results.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {state.results.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => onPick(customer)}
                className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
              >
                <UserRound
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium">
                    {customer.full_name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatPhone(customer.phone)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
