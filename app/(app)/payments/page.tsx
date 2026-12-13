import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { PaymentsTable } from "@/features/payments/components/payments-table";
import {
  isPaymentKind,
  isPaymentMethod,
  PAYMENT_KIND_LABELS,
  PAYMENT_KINDS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
} from "@/features/payments/constants";
import { PaymentNoticesList } from "@/features/payments/components/payment-notices-list";
import {
  listPaymentNotices,
  listPayments,
  type PaymentKindFilter,
  type PaymentMethodFilter,
} from "@/features/payments/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam, normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  searchParams,
}: PageProps<"/payments">) {
  const business = await requireNavAccess("/payments");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const kindParam = firstParam(params.kind);
  const methodParam = firstParam(params.method);
  const kind: PaymentKindFilter = isPaymentKind(kindParam) ? kindParam : "all";
  const method: PaymentMethodFilter = isPaymentMethod(methodParam)
    ? methodParam
    : "all";
  const includeVoided = firstParam(params.voided) === "include";
  const page = parsePage(params.page);

  const [{ rows, total }, pendingNotices] = await Promise.all([
    listPayments({
      businessId: business.id,
      search,
      kind,
      method,
      includeVoided,
      page,
    }),
    listPaymentNotices(business.id),
  ]);

  const filtered =
    Boolean(search) || kind !== "all" || method !== "all" || includeVoided;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Deposits, payments and refunds recorded against repairs. Record new payments on the repair's page."
      />

      {pendingNotices.length > 0 ? (
        <section
          aria-labelledby="notices-heading"
          className="grid gap-3 rounded-xl border border-warning/40 bg-warning/5 p-4"
        >
          <div>
            <h2 id="notices-heading" className="font-semibold">
              Customers say they paid ({pendingNotices.length})
            </h2>
            <p className="text-sm text-muted-foreground">
              Check your EcoCash, bank or other statement for each reference,
              then confirm it (this records the payment) or reject it.
            </p>
          </div>
          <PaymentNoticesList notices={pendingNotices} showRepair />
        </section>
      ) : null}

      <ListSearch
        action="/payments"
        defaultValue={search}
        placeholder="Search by repair reference, customer or transaction reference"
        label="Search payments"
        hasFilters={filtered}
      >
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <div className="sm:w-40">
            <NativeSelect
              name="kind"
              defaultValue={kind}
              aria-label="Filter by type"
            >
              <option value="all">All types</option>
              {PAYMENT_KINDS.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_KIND_LABELS[value]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="sm:w-44">
            <NativeSelect
              name="method"
              defaultValue={method}
              aria-label="Filter by method"
            >
              <option value="all">All methods</option>
              {PAYMENT_METHODS.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_METHOD_LABELS[value]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="sm:w-44">
            <NativeSelect
              name="voided"
              defaultValue={includeVoided ? "include" : ""}
              aria-label="Voided payments"
            >
              <option value="">Hide voided</option>
              <option value="include">Include voided</option>
            </NativeSelect>
          </div>
        </div>
      </ListSearch>

      {rows.length > 0 ? (
        <PaymentsTable rows={rows} />
      ) : filtered ? (
        <EmptyState
          icon={Wallet}
          title="No matching payments"
          description="No payments match these filters. Try another search or filter."
          action={
            <Button asChild variant="outline">
              <Link href="/payments">Clear filters</Link>
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No payments yet"
          description="Open a repair and record a deposit or payment in its Payments section. Every payment you record appears here."
          action={
            <Button asChild>
              <Link href="/repairs">Go to repairs</Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Wallet}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/payments">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/payments"
        params={{
          q: search || undefined,
          kind: kind === "all" ? undefined : kind,
          method: method === "all" ? undefined : method,
          voided: includeVoided ? "include" : undefined,
        }}
        page={page}
        total={total}
        noun={{ singular: "payment", plural: "payments" }}
      />
    </div>
  );
}
