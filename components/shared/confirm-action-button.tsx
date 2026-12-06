"use client";

import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { type ActionResult } from "@/lib/action-result";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

type ConfirmActionButtonProps = {
  /**
   * A Server Function with its arguments already bound (e.g.
   * `cancelPartsRequest.bind(null, id)` in a Server Component).
   */
  action: () => Promise<ActionResult<unknown>>;
  /** Content of the button that opens the dialog. */
  children: ReactNode;
  triggerVariant?: "default" | "outline" | "destructive" | "ghost";
  triggerClassName?: string;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  successMessage: string;
};

/**
 * A button that asks for confirmation before running an action that cannot
 * be undone, then reports the outcome with a toast.
 */
export function ConfirmActionButton({
  action,
  children,
  triggerVariant = "outline",
  triggerClassName,
  title,
  description,
  confirmLabel,
  cancelLabel = "Go back",
  destructive = false,
  successMessage,
}: ConfirmActionButtonProps) {
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      const result = await action();
      if (result.ok) toast.success(successMessage);
      else toast.error(result.message);
    } catch {
      toast.error(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          disabled={pending}
          className={triggerClassName}
        >
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
