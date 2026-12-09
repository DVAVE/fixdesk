import Link from "next/link";

import { deviceDisplayName } from "@/features/devices/constants";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { type AttentionRepair } from "@/features/repairs/queries";
import { formatDate } from "@/lib/format";

/** A short list of repairs that need action, each linking to its page. */
export function AttentionList({
  repairs,
  empty,
  detail,
}: {
  repairs: AttentionRepair[];
  empty: string;
  /** Second line for each repair, e.g. "Promised 3 Dec 2026". */
  detail: (repair: AttentionRepair) => string;
}) {
  if (repairs.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="grid gap-2">
      {repairs.map((repair) => (
        <li key={repair.id}>
          <Link
            href={`/repairs/${repair.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="grid min-w-0 gap-0.5">
              <span className="font-medium">
                <span className="font-mono">{repair.reference}</span> ·{" "}
                {repair.customer_name}
              </span>
              <span className="text-xs text-muted-foreground">
                {deviceDisplayName({
                  brand: repair.device_brand,
                  model: repair.device_model,
                })}{" "}
                · {detail(repair)}
              </span>
            </span>
            {repair.status ? (
              <RepairStatusBadge status={repair.status} />
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export const promisedDetail = (repair: AttentionRepair) =>
  `Promised ${formatDate(repair.promised_at)}`;
export const receivedDetail = (repair: AttentionRepair) =>
  `Received ${formatDate(repair.received_at)}`;
