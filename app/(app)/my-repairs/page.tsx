import { ChevronRight, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AutoRefresh } from "@/components/shared/auto-refresh";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { deviceDisplayName } from "@/features/devices/constants";
import { EmailUpdatesCard } from "@/features/my-repairs/components/email-updates-card";
import {
  getEmailUpdatesSetting,
  listMyRepairs,
} from "@/features/my-repairs/queries";
import { LINKED_VIA_LABELS } from "@/features/my-repairs/schemas";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { isRepairClosed } from "@/features/repairs/status";
import { CUSTOMER_STATUS_LABELS } from "@/features/tracking/constants";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "My repairs" };

/** Any non-zero digit means the decimal text is above zero. */
const isPositive = (amount: string | null) =>
  amount !== null && /[1-9]/.test(amount);

export default async function MyRepairsPage() {
  await requireNavAccess("/my-repairs");
  const user = await requireUser();
  const [repairs, emailUpdates] = await Promise.all([
    listMyRepairs(),
    getEmailUpdatesSetting(user.id),
  ]);

  const open = repairs.filter((repair) => !isRepairClosed(repair.status));
  const closed = repairs.filter((repair) => isRepairClosed(repair.status));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title="My repairs"
        description="Your devices at repair shops that use FixDesk. Status, updates and payments appear here as the shop records them."
      />

      {repairs.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title="No repairs yet"
          description={`Open the tracking link the repair shop sent you and choose "Save to my FixDesk account". Repairs also appear here automatically when the shop records your verified email address${user.email ? ` (${user.email})` : ""} on your customer details.`}
        />
      ) : (
        <>
          <RepairGroup title="In progress" repairs={open} />
          <RepairGroup title="Finished" repairs={closed} />
        </>
      )}

      <EmailUpdatesCard enabled={emailUpdates} email={user.email} />

      <AutoRefresh />
    </div>
  );
}

function RepairGroup({
  title,
  repairs,
}: {
  title: string;
  repairs: Awaited<ReturnType<typeof listMyRepairs>>;
}) {
  if (repairs.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby={`group-${title}`}>
      <h2 id={`group-${title}`} className="text-sm font-medium">
        {title}{" "}
        <span className="text-muted-foreground">({repairs.length})</span>
      </h2>
      <ul className="grid gap-3">
        {repairs.map((repair) => (
          <li key={repair.repair_job_id}>
            <Link
              href={`/my-repairs/${repair.repair_job_id}`}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="grid min-w-0 flex-1 gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">
                    {repair.reference}
                  </span>
                  <RepairStatusBadge
                    status={repair.status}
                    label={CUSTOMER_STATUS_LABELS[repair.status]}
                  />
                </div>
                <p className="truncate text-sm">
                  {deviceDisplayName({
                    brand: repair.device_brand,
                    model: repair.device_model,
                  })}{" "}
                  <span className="text-muted-foreground">
                    at {repair.business_name}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Received {formatDate(repair.received_at)}
                  {isPositive(repair.balance_due)
                    ? ` · Balance ${formatMoney(repair.balance_due, repair.currency)}`
                    : ""}
                  {` · ${LINKED_VIA_LABELS[repair.linked_via]}`}
                </p>
              </div>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
