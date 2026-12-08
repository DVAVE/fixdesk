import { CreditCard, Info, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PaymentMethodCard } from "@/features/payment-settings/components/payment-method-card";
import { PesepaySettingsForm } from "@/features/payment-settings/components/pesepay-settings-form";
import { getPaymentSettings } from "@/features/payment-settings/queries";
import { PAYABLE_METHODS } from "@/features/payments/constants";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Payment settings" };

/**
 * How customers pay the shop: Pesepay online payments (first choice on the
 * customer's page) and the details for EcoCash, OneMoney, InnBucks, O'mari
 * and bank transfers. Owners change these; staff can see them.
 */
export default async function PaymentSettingsPage() {
  const business = await requireNavAccess("/payment-settings");
  const canEdit = business.role === "owner";
  const { methods, pesepay } = await getPaymentSettings(business.id);
  const saved = new Map(methods.map((method) => [method.method, method]));

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Payment settings"
        description="Choose how customers can pay for repairs from their tracking page or FixDesk account."
      />

      {!canEdit ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Only the owner can change these</AlertTitle>
          <AlertDescription>
            You can see what customers are shown. Ask the business owner to make
            changes.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-5 text-primary" aria-hidden="true" />
            Pesepay online payments
            {pesepay.configured ? (
              <span
                className={
                  pesepay.enabled
                    ? "rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
                    : "rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                }
              >
                {pesepay.enabled ? "On" : "Off"}
              </span>
            ) : null}
          </CardTitle>
          <CardDescription>
            Customers pay with EcoCash, OneMoney, InnBucks or card on
            Pesepay&apos;s page, and the payment is recorded on the repair
            automatically once Pesepay confirms it.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {canEdit ? (
            <PesepaySettingsForm status={pesepay} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {pesepay.configured
                ? `Pesepay is set up and ${pesepay.enabled ? "on" : "off"}.`
                : "Pesepay is not set up."}
            </p>
          )}
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>
              Keys are encrypted in the database (Supabase Vault) and used only
              by the FixDesk server. Whether Pesepay accepts them is only known
              on the first real payment, so try a small payment after saving.
              {pesepay.updatedAt
                ? ` Last changed ${formatDateTime(pesepay.updatedAt)}.`
                : ""}
            </span>
          </p>
        </CardContent>
      </Card>

      <section aria-labelledby="manual-heading" className="grid gap-3">
        <div>
          <h2 id="manual-heading" className="text-lg font-semibold">
            Other ways to pay
          </h2>
          <p className="text-sm text-muted-foreground">
            Customers see these details with copy buttons, pay you directly,
            then tap &quot;I&apos;ve paid&quot;. You confirm the payment on the
            repair page.
          </p>
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {PAYABLE_METHODS.map((method) => (
            <PaymentMethodCard
              key={method}
              method={method}
              saved={saved.get(method) ?? null}
              canEdit={canEdit}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
