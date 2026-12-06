"use client";

import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { addPartsRequestRecipients } from "../actions";
import type { EligibleSupplier } from "../queries";
import { SupplierChecklist } from "./supplier-checklist";

/** Sends an open request to more suppliers that stock its category. */
export function AddRecipientsForm({
  partsRequestId,
  suppliers,
}: {
  partsRequestId: string;
  suppliers: EligibleSupplier[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected.length === 0) {
      setError("Choose at least one supplier.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await addPartsRequestRecipients({
        partsRequestId,
        supplierIds: selected,
      });
      if (result.ok) {
        toast.success(
          result.data === 1
            ? "Request sent to 1 more supplier."
            : `Request sent to ${result.data} more suppliers.`,
        );
        setSelected([]);
      } else {
        setError(result.message);
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={error} />
      <SupplierChecklist
        id="moreSupplierIds"
        legend="Other suppliers for this category"
        suppliers={suppliers}
        selected={selected}
        onChange={setSelected}
        disabled={pending}
      />
      <Button
        type="submit"
        variant="outline"
        disabled={pending || selected.length === 0}
        className="sm:justify-self-start"
      >
        {pending ? "Sending…" : "Send to chosen suppliers"}
      </Button>
    </form>
  );
}
