import Link from "next/link";

import { deviceDisplayName } from "@/features/devices/constants";
import { formatDate } from "@/lib/format";

import { type CustomerRepairRow } from "../queries";
import { RepairStatusBadge } from "./repair-status-badge";

/**
 * A returning customer's other repairs. Each is a separate ticket with its
 * own page (status, payments, notes, photos, tracking link).
 */
export function PreviousRepairsList({
  repairs,
  emptyText = "This is the customer's first repair with you.",
}: {
  repairs: CustomerRepairRow[];
  emptyText?: string;
}) {
  if (repairs.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="grid gap-2">
      {repairs.map((repair) => (
        <li key={repair.id}>
          <Link
            href={`/repairs/${repair.id}`}
            className="grid gap-1 rounded-lg border bg-background px-3 py-2 text-sm transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-medium">{repair.reference}</span>
              {repair.status ? (
                <RepairStatusBadge status={repair.status} />
              ) : null}
            </span>
            <span className="text-xs text-muted-foreground">
              {deviceDisplayName({
                brand: repair.device_brand ?? "",
                model: repair.device_model ?? "",
              })}{" "}
              · {repair.received_at ? formatDate(repair.received_at) : ""}
            </span>
            <span className="line-clamp-1 text-xs">
              {repair.reported_fault}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
