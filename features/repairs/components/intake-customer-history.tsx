"use client";

import { History } from "lucide-react";
import { useEffect, useState } from "react";

import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { listIntakeHistory } from "../actions";
import { type CustomerRepairRow } from "../queries";
import { PreviousRepairsList } from "./previous-repairs-list";

type HistoryState =
  | { status: "loading" }
  | { status: "ready"; repairs: CustomerRepairRow[] }
  | { status: "error"; message: string };

/**
 * On the New repair form: the returning customer's earlier repairs. The new
 * repair is always a separate ticket; these open in their own pages.
 * Remount with key={customerId} to load another customer.
 */
export function IntakeCustomerHistory({ customerId }: { customerId: string }) {
  const [state, setState] = useState<HistoryState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    listIntakeHistory(customerId)
      .then((result) => {
        if (cancelled) return;
        setState(
          result.ok
            ? { status: "ready", repairs: result.data }
            : { status: "error", message: result.message },
        );
      })
      .catch(() => {
        if (!cancelled) {
          setState({ status: "error", message: NETWORK_ERROR_MESSAGE });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  return (
    <div className="grid gap-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <History className="size-4 text-muted-foreground" aria-hidden="true" />
        Previous repairs
        {state.status === "ready" && state.repairs.length > 0
          ? ` (${state.repairs.length})`
          : ""}
      </p>
      {state.status === "loading" ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Loading previous repairs…
        </p>
      ) : state.status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          {state.message}
        </p>
      ) : (
        <>
          <PreviousRepairsList
            repairs={state.repairs}
            emptyText="No earlier repairs for this customer."
          />
          {state.repairs.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Saving this form creates a new, separate repair ticket.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
