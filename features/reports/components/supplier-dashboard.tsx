import { ClipboardList, FileText, Inbox, Trophy } from "lucide-react";

import { type DateRange } from "@/lib/reports/date-range";

import { type SupplierReport } from "../schemas";
import { MoneyLines } from "./money-lines";
import { StatCard } from "./stat-card";

/** Win rate as a whole percentage, or "—" before any quote was sent. */
function winRate(won: number, sent: number) {
  return sent === 0 ? "—" : `${Math.round((won / sent) * 100)}%`;
}

/** Supplier dashboard: requests waiting for a quote, then the chosen period. */
export function SupplierDashboard({
  report,
  range,
}: {
  report: SupplierReport;
  range: DateRange;
}) {
  return (
    <div className="grid gap-6">
      <section aria-labelledby="now-heading" className="grid gap-3">
        <h2
          id="now-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          Right now
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            label="Waiting for your quotation"
            value={report.awaiting_quote}
            hint={
              report.awaiting_quote > 0
                ? "Open requests you have not quoted on"
                : "You have quoted on every open request"
            }
            icon={ClipboardList}
            tone={report.awaiting_quote > 0 ? "warning" : "default"}
            href="/supplier/requests"
          />
        </div>
      </section>

      <section aria-labelledby="period-heading" className="grid gap-3">
        <h2
          id="period-heading"
          className="text-sm font-medium text-muted-foreground"
        >
          {range.label}
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Requests received"
            value={report.requests_received}
            icon={Inbox}
          />
          <StatCard
            label="Quotations sent"
            value={report.quotes_sent}
            icon={FileText}
            href="/supplier/quotations"
          />
          <StatCard
            label="Quotations won"
            value={report.quotes_won}
            hint={`Win rate ${winRate(report.quotes_won, report.quotes_sent)}`}
            icon={Trophy}
            tone={report.quotes_won > 0 ? "success" : "default"}
          />
          <StatCard
            label="Value of quotations won"
            value={<MoneyLines amounts={report.won_value} />}
          />
        </div>
      </section>
    </div>
  );
}
