"use client";

import { BellOff, BellRing } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { setEmailUpdates } from "../actions";

/** Customer setting: email me when a repair changes stage. */
export function EmailUpdatesCard({
  enabled,
  email,
}: {
  enabled: boolean;
  email: string | null;
}) {
  const [pending, setPending] = useState(false);

  async function toggle() {
    setPending(true);
    try {
      const result = await setEmailUpdates(!enabled);
      if (result.ok) {
        toast.success(
          enabled ? "Email updates turned off." : "Email updates turned on.",
        );
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  const Icon = enabled ? BellRing : BellOff;
  return (
    <section
      id="email-updates"
      aria-labelledby="email-updates-title"
      className="flex scroll-mt-20 flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center"
    >
      <Icon
        className="hidden size-5 shrink-0 text-muted-foreground sm:block"
        aria-hidden="true"
      />
      <div className="grid flex-1 gap-0.5">
        <h2 id="email-updates-title" className="text-sm font-medium">
          Email updates are {enabled ? "on" : "off"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {enabled
            ? `We email ${email ?? "you"} when one of your repairs moves to a new stage.`
            : "You will not get emails about your repairs. This page still shows every update."}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => void toggle()}
        disabled={pending}
      >
        {pending ? "Saving…" : enabled ? "Turn off" : "Turn on"}
      </Button>
    </section>
  );
}
