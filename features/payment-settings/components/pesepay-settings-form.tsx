"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { savePesepaySettings } from "../actions";
import { type PesepayStatus } from "../queries";
import {
  PESEPAY_SETTINGS_FIELDS,
  type PesepaySettingsInput,
  pesepaySettingsSchema,
  type PesepaySettingsValues,
} from "../schemas";

/**
 * Pesepay keys and the on/off switch. The keys are write-only: they are
 * never shown again after saving (password fields, autocomplete off).
 */
export function PesepaySettingsForm({ status }: { status: PesepayStatus }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [changingKeys, setChangingKeys] = useState(!status.configured);
  const form = useForm<PesepaySettingsInput, unknown, PesepaySettingsValues>({
    resolver: zodResolver(pesepaySettingsSchema),
    defaultValues: {
      enabled: status.configured ? status.enabled : true,
      integrationKey: "",
      encryptionKey: "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const enabled = useWatch({ control: form.control, name: "enabled" });

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await savePesepaySettings(values);
      if (result.ok) {
        toast.success(
          values.enabled
            ? "Pesepay saved. Customers can now pay online."
            : "Pesepay saved. Online payments are switched off.",
        );
        form.reset({
          enabled: values.enabled,
          integrationKey: "",
          encryptionKey: "",
        });
        setChangingKeys(false);
      } else {
        setFormError(
          applyServerErrors(result, form.setError, PESEPAY_SETTINGS_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <label className="flex items-start gap-3 rounded-lg border bg-background p-3">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-primary"
          {...form.register("enabled")}
        />
        <span className="grid gap-0.5">
          <span className="text-sm font-medium">
            Offer &quot;Pay online now&quot; to customers
          </span>
          <span className="text-xs text-muted-foreground">
            Shown first on the customer&apos;s repair page. If Pesepay is down,
            customers are offered your other payment options instead.
          </span>
        </span>
      </label>

      {changingKeys ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="pesepay-integration-key"
            label="Integration key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            description={
              status.configured
                ? "Leave blank to keep the saved key."
                : "From your Pesepay merchant dashboard."
            }
            error={errors.integrationKey?.message}
            {...form.register("integrationKey")}
          />
          <TextField
            id="pesepay-encryption-key"
            label="Encryption key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            description={
              status.configured
                ? "Leave blank to keep the saved key."
                : "32 characters, from the same page."
            }
            error={errors.encryptionKey?.message}
            {...form.register("encryptionKey")}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3 text-sm">
          <span>
            Keys saved
            {status.keyHint ? (
              <>
                {" "}
                (integration key ending{" "}
                <span className="font-mono">{status.keyHint}</span>)
              </>
            ) : null}
            . They are stored encrypted and never shown again.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setChangingKeys(true)}
          >
            Replace keys
          </Button>
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving…"
            : status.configured
              ? "Save Pesepay settings"
              : enabled
                ? "Save keys and turn on"
                : "Save keys"}
        </Button>
      </div>
    </form>
  );
}
