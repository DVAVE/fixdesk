"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, LockOpen } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { type CurrencyCode, formatMoney } from "@/lib/money";

import { setRepairDeposit } from "../actions";
import {
  type SetDepositInput,
  setDepositSchema,
  type SetDepositValues,
} from "../schemas";

/**
 * The deposit gate: while a deposit is outstanding the repair cannot move
 * on to awaiting parts / in repair. Members set or raise it; the owner can
 * lower or waive it.
 */
export function DepositControl({
  repairJobId,
  currency,
  depositRequired,
  depositOutstanding,
  editable,
  isOwner,
  hasEstimate,
}: {
  repairJobId: string;
  currency: CurrencyCode;
  depositRequired: string | null;
  /** Still to pay before work can start, or null. */
  depositOutstanding: string | null;
  /** Only before work starts. */
  editable: boolean;
  isOwner: boolean;
  hasEstimate: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SetDepositInput, unknown, SetDepositValues>({
    resolver: zodResolver(setDepositSchema),
    defaultValues: { repairJobId, amount: depositRequired ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: SetDepositInput) {
    setFormError(null);
    try {
      const result = await setRepairDeposit(values);
      if (result.ok) {
        const waived = !values.amount || !/[1-9]/.test(values.amount);
        toast.success(waived ? "Deposit waived." : "Deposit saved.");
        setEditing(false);
      } else {
        setFormError(applyServerErrors(result, form.setError, ["amount"]));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  }

  const onSubmit = form.handleSubmit(() => submit(form.getValues()));
  const canLower = isOwner || depositRequired === null;

  return (
    <div className="grid gap-3 rounded-lg border bg-background p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          {depositOutstanding ? (
            <Lock
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
          ) : (
            <LockOpen
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          )}
          <div className="grid gap-0.5">
            <span className="font-medium">
              {depositRequired
                ? `Deposit required: ${formatMoney(depositRequired, currency)}`
                : "No deposit required"}
            </span>
            <span className="text-xs text-muted-foreground">
              {depositOutstanding
                ? `${formatMoney(depositOutstanding, currency)} still to pay. The repair can't move to awaiting parts or in repair until it is paid${isOwner ? " or waived" : ""}.`
                : depositRequired
                  ? "Paid. Work can go ahead."
                  : editable
                    ? "Ask for a deposit before starting work, if you need one."
                    : "Work has started."}
            </span>
          </div>
        </div>
        {editable && !editing ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
            disabled={!hasEstimate}
            title={hasEstimate ? undefined : "Set an estimate first"}
          >
            {depositRequired ? "Change" : "Ask for a deposit"}
          </Button>
        ) : null}
      </div>
      {editable && !hasEstimate ? (
        <p className="text-xs text-muted-foreground">
          Set an estimate first; the deposit can&apos;t be more than the
          estimate.
        </p>
      ) : null}

      {editing ? (
        <form onSubmit={onSubmit} noValidate className="grid gap-3">
          <FormAlert message={formError} />
          <TextField
            id="deposit-amount"
            label={`Deposit (${currency})`}
            inputMode="decimal"
            autoComplete="off"
            description={
              canLower
                ? undefined
                : "Only the owner can lower or remove a deposit."
            }
            error={errors.amount?.message}
            {...form.register("amount")}
          />
          <div className="flex flex-wrap justify-end gap-2">
            {depositRequired && isOwner ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={isSubmitting}
                onClick={() => void submit({ repairJobId, amount: "" })}
              >
                Waive deposit
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save deposit"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
