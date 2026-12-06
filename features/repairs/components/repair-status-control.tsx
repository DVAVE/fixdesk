"use client";

import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { changeRepairStatus } from "../actions";
import {
  isRepairClosed,
  nextRepairStatuses,
  REPAIR_STATUS_DESCRIPTIONS,
  REPAIR_STATUS_LABELS,
  type RepairStatus,
} from "../status";

const NOTE_MAX = 500;

/**
 * Moves a repair to its next status. Only transitions allowed from the
 * current status are offered; the database checks them again and rejects a
 * change if the status moved on since this page was loaded.
 */
export function RepairStatusControl({
  repairJobId,
  currentStatus,
}: {
  repairJobId: string;
  currentStatus: RepairStatus;
}) {
  const options = nextRepairStatuses(currentStatus);
  const [selected, setSelected] = useState<RepairStatus | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This repair is closed. Its status can no longer change.
      </p>
    );
  }

  async function submit() {
    if (!selected) return;
    setError(null);
    setPending(true);
    try {
      const result = await changeRepairStatus({
        repairJobId,
        expectedStatus: currentStatus,
        newStatus: selected,
        note,
      });
      if (result.ok) {
        toast.success(`Status changed to ${REPAIR_STATUS_LABELS[selected]}.`);
        setSelected(null);
        setNote("");
      } else {
        setError(result.fieldErrors?.note?.[0] ?? result.message);
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) {
      setError("Choose the new status.");
      return;
    }
    if (note.trim().length > NOTE_MAX) {
      setError(`The note must be ${NOTE_MAX} characters or fewer.`);
      return;
    }
    // Closing a repair cannot be undone, so ask first.
    if (isRepairClosed(selected)) {
      setConfirmOpen(true);
      return;
    }
    void submit();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={error} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Move to</legend>
        {options.map((status) => (
          <label
            key={status}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              selected === status
                ? "border-primary bg-accent"
                : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="newStatus"
              value={status}
              checked={selected === status}
              onChange={() => setSelected(status)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">
                {REPAIR_STATUS_LABELS[status]}
              </span>
              <span className="text-xs text-muted-foreground">
                {REPAIR_STATUS_DESCRIPTIONS[status]}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <TextareaField
        id="status-note"
        label="Note for the history (optional)"
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        description="Internal. Explains why the status changed."
      />

      <Button type="submit" disabled={pending || !selected}>
        {pending ? "Updating…" : "Update status"}
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Mark as {selected ? REPAIR_STATUS_LABELS[selected] : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This closes the repair. Its details and status can no longer be
              changed afterwards. Notes and photos can still be added.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              variant={selected === "cancelled" ? "destructive" : "default"}
              onClick={() => void submit()}
            >
              Yes, close the repair
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
