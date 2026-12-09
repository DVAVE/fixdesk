import {
  AlarmClock,
  BarChart3,
  CheckCircle2,
  HandCoins,
  Inbox,
  PackageSearch,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { type AttentionRepair } from "@/features/repairs/queries";

import { formatTurnaround } from "../format";
import { type BusinessReport } from "../schemas";
import {
  AttentionList,
  promisedDetail,
  receivedDetail,
} from "./attention-list";
import { MoneyLines } from "./money-lines";
import { StatCard } from "./stat-card";

const sumValues = (record: Record<string, number | undefined>) =>
  Object.values(record).reduce<number>((sum, n) => sum + (n ?? 0), 0);

const netAmounts = (report: BusinessReport) =>
  report.money.map((m) => ({ currency: m.currency, amount: m.net }));

/**
 * Repair business dashboard: what needs doing right now, today's activity,
 * this month so far, and the repairs that need attention. Every figure
 * comes from the database; nothing is estimated or made up.
 */
export function BusinessDashboard({
  today,
  month,
  attention,
}: {
  today: BusinessReport;
  month: BusinessReport;
  attention: { overdue: AttentionRepair[]; ready: AttentionRepair[] };
}) {
  const openNow = sumValues(today.open_by_status);
  const readyNow = today.open_by_status.ready_for_collection ?? 0;

  return (
    <div className="grid gap-6">
      <section aria-labelledby="now-heading" className="grid gap-3">
        <h2
          id="now-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          Right now
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Open repairs"
            value={openNow}
            hint="Not yet collected or cancelled"
            icon={Wrench}
            href="/repairs"
          />
          <StatCard
            label="Ready for collection"
            value={readyNow}
            hint={readyNow > 0 ? "Let these customers know" : "Nothing waiting"}
            icon={CheckCircle2}
            tone={readyNow > 0 ? "success" : "default"}
            href="/repairs?status=ready_for_collection"
          />
          <StatCard
            label="Overdue"
            value={today.overdue}
            hint="Past the promised date, not finished"
            icon={AlarmClock}
            tone={today.overdue > 0 ? "warning" : "default"}
            href="#needs-attention"
          />
          <StatCard
            label={`"I've paid" to check`}
            value={today.pending_notices}
            hint={
              today.pending_notices > 0
                ? "Check your statement, then confirm"
                : "No payments waiting for you"
            }
            icon={HandCoins}
            tone={today.pending_notices > 0 ? "warning" : "default"}
            href="/payments"
          />
        </div>
      </section>

      <section aria-labelledby="today-heading" className="grid gap-3">
        <h2
          id="today-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          Today
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Repairs received"
            value={today.repairs.received}
            icon={Inbox}
          />
          <StatCard
            label="Repairs finished"
            value={today.repairs.completed}
            hint={`${today.repairs.collected} collected`}
            icon={CheckCircle2}
          />
          <StatCard
            label="Money in (after refunds)"
            value={<MoneyLines amounts={netAmounts(today)} />}
            icon={Wallet}
            href="/payments"
          />
          <StatCard
            label="Still owed on open repairs"
            value={
              <MoneyLines
                amounts={today.outstanding.map((o) => ({
                  currency: o.currency,
                  amount: o.amount,
                }))}
              />
            }
            hint="Estimate minus what was paid"
            icon={HandCoins}
          />
        </div>
      </section>

      <section aria-labelledby="month-heading" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="month-heading"
            className="text-sm font-medium text-muted-foreground"
          >
            This month so far
          </h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/reports">
              <BarChart3 aria-hidden="true" />
              Full reports
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Repairs received" value={month.repairs.received} />
          <StatCard label="Repairs finished" value={month.repairs.completed} />
          <StatCard
            label="Money in (after refunds)"
            value={<MoneyLines amounts={netAmounts(month)} />}
          />
          <StatCard
            label="Average time to finish"
            value={formatTurnaround(month.repairs.avg_turnaround_hours)}
            hint="From intake to ready for collection"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2" id="needs-attention">
        <Card className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Overdue repairs</CardTitle>
            <CardDescription>
              Past the promised date and not finished, oldest promise first.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AttentionList
              repairs={attention.overdue}
              empty="No overdue repairs."
              detail={promisedDetail}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Waiting for collection</CardTitle>
            <CardDescription>
              Finished repairs the customer has not collected yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AttentionList
              repairs={attention.ready}
              empty="No repairs are waiting for collection."
              detail={receivedDetail}
            />
          </CardContent>
        </Card>
      </div>

      {today.parts.open > 0 ? (
        <StatCard
          label="Open parts requests"
          value={today.parts.open}
          hint="Waiting for supplier quotations or your choice"
          icon={PackageSearch}
          href="/parts-requests"
        />
      ) : null}
    </div>
  );
}
