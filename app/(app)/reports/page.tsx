import { Ban, CheckCircle2, Clock, Inbox, PackageCheck } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PAYMENT_METHOD_LABELS } from "@/features/payments/constants";
import { DailyChart } from "@/features/reports/components/daily-chart";
import { DateRangeFilter } from "@/features/reports/components/date-range-filter";
import { StatCard } from "@/features/reports/components/stat-card";
import { formatTurnaround, plural } from "@/features/reports/format";
import { getBusinessReport } from "@/features/reports/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { todayInZimbabwe } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { resolveDateRange } from "@/lib/reports/date-range";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "Reports" };

/**
 * Basic business reports for a chosen period. Every figure is counted by
 * the database from the business's own records (RLS), in Zimbabwe time.
 */
export default async function ReportsPage({
  searchParams,
}: PageProps<"/reports">) {
  const business = await requireNavAccess("/reports");
  const params = await searchParams;
  const range = resolveDateRange({
    range: firstParam(params.range),
    from: firstParam(params.from),
    to: firstParam(params.to),
  });
  const report = await getBusinessReport(business.id, range.from, range.to);
  const today = todayInZimbabwe();

  const maxBrand = Math.max(...report.top_brands.map((b) => b.count), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`${range.label}. Counted from your repair, payment and parts records.`}
      />

      <DateRangeFilter basePath="/reports" range={range} today={today} />

      <section aria-labelledby="repairs-heading" className="grid gap-3">
        <h2
          id="repairs-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          Repairs
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label="Received"
            value={report.repairs.received}
            icon={Inbox}
          />
          <StatCard
            label="Finished"
            value={report.repairs.completed}
            hint="Marked ready for collection"
            icon={CheckCircle2}
          />
          <StatCard
            label="Collected"
            value={report.repairs.collected}
            icon={PackageCheck}
          />
          <StatCard label="Cancelled" value={report.cancelled} icon={Ban} />
          <StatCard
            label="Average time to finish"
            value={formatTurnaround(report.repairs.avg_turnaround_hours)}
            hint="Intake to ready, for repairs finished in this period"
            icon={Clock}
          />
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Repairs received per day</CardTitle>
          <CardDescription>
            {report.daily.length > 92
              ? "Shown per week for long periods."
              : "Hover over or select a day for its figures."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DailyChart days={report.daily} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Money</CardTitle>
            <CardDescription>
              Payments recorded in this period, voided ones left out. Each
              currency is counted separately.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {report.money.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No payments were recorded in this period.
              </p>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Currency</TableHead>
                      <TableHead className="text-right">Received</TableHead>
                      <TableHead className="text-right">Refunded</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.money.map((row) => (
                      <TableRow key={row.currency}>
                        <TableCell>
                          {row.currency}
                          <span className="block text-xs text-muted-foreground">
                            {plural(row.count, "payment")}
                          </span>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">
                          {formatMoney(row.received, row.currency)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">
                          {formatMoney(row.refunded, row.currency)}
                        </TableCell>
                        <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
                          {formatMoney(row.net, row.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="grid gap-2">
                  <h3 className="text-sm font-medium">By payment method</h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">Payments</TableHead>
                        <TableHead className="text-right">Net</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.money_by_method.map((row) => (
                        <TableRow key={`${row.currency}-${row.method}`}>
                          <TableCell>
                            {PAYMENT_METHOD_LABELS[row.method]}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            {row.count}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            {formatMoney(row.net, row.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Devices received by brand</CardTitle>
              <CardDescription>The five most common brands.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.top_brands.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No repairs were received in this period.
                </p>
              ) : (
                <ul className="grid gap-3">
                  {report.top_brands.map((row) => (
                    <li key={row.brand} className="grid gap-1 text-sm">
                      <span className="flex justify-between gap-2">
                        <span>{row.brand}</span>
                        <span className="tabular-nums">
                          {plural(row.count, "repair")}
                        </span>
                      </span>
                      <span
                        className="block h-2 rounded-full bg-muted"
                        aria-hidden="true"
                      >
                        <span
                          className="block h-2 rounded-full bg-primary"
                          style={{ width: `${(row.count / maxBrand) * 100}%` }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Parts sourcing</CardTitle>
              <CardDescription>
                Parts requests you sent to suppliers in this period.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">Requests</dt>
                  <dd className="text-xl font-semibold">
                    {report.parts.requests}
                  </dd>
                </div>
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">Quotations</dt>
                  <dd className="text-xl font-semibold">
                    {report.parts.quotes}
                  </dd>
                </div>
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">Accepted</dt>
                  <dd className="text-xl font-semibold">
                    {report.parts.accepted}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
