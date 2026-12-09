import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { navSectionsFor } from "@/config/navigation";
import { listAttentionRepairs } from "@/features/repairs/queries";
import { BusinessDashboard } from "@/features/reports/components/business-dashboard";
import { DateRangeFilter } from "@/features/reports/components/date-range-filter";
import { SupplierDashboard } from "@/features/reports/components/supplier-dashboard";
import {
  getBusinessReport,
  getSupplierReport,
} from "@/features/reports/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { requireOrganisation } from "@/lib/auth/session";
import { HOME_PATHS } from "@/lib/auth/types";
import { formatDate, todayInZimbabwe } from "@/lib/format";
import { resolveDateRange } from "@/lib/reports/date-range";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  // Customers have no dashboard; "/" and post-login redirects land here.
  const { organisation: current } = await requireOrganisation();
  if (current.kind === "customer") redirect(HOME_PATHS.customer);

  const organisation = await requireNavAccess("/dashboard");
  const today = todayInZimbabwe();

  const plannedModules = navSectionsFor(organisation.kind)
    .flatMap((section) => section.items)
    .filter((item) => item.status === "planned");

  let content;
  if (organisation.kind === "supplier") {
    const params = await searchParams;
    const range = resolveDateRange(
      {
        range: firstParam(params.range),
        from: firstParam(params.from),
        to: firstParam(params.to),
      },
      { fallback: "30d" },
    );
    const report = await getSupplierReport(
      organisation.id,
      range.from,
      range.to,
    );
    content = (
      <>
        <DateRangeFilter basePath="/dashboard" range={range} today={today} />
        <SupplierDashboard report={report} range={range} />
      </>
    );
  } else {
    const monthStart = `${today.slice(0, 8)}01`;
    const [todayReport, monthReport, attention] = await Promise.all([
      getBusinessReport(organisation.id, today, today),
      getBusinessReport(organisation.id, monthStart, today),
      listAttentionRepairs(organisation.id, today),
    ]);
    content = (
      <BusinessDashboard
        today={todayReport}
        month={monthReport}
        attention={attention}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`${organisation.name} · ${formatDate(today)}`}
      />

      {content}

      {plannedModules.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Coming next</CardTitle>
            <CardDescription>
              These sections are being built and do not work yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {plannedModules.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <item.icon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="flex-1 text-sm">{item.title}</span>
                    <Badge variant="secondary">Phase {item.phase.number}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
