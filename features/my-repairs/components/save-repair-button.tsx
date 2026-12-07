"use client";

import { BookmarkPlus } from "lucide-react";
import { useState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { saveRepairFromLink } from "../actions";

/** Saves the repair behind a tracking link to the customer's account. */
export function SaveRepairButton({ token }: { token: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setPending(true);
    setError(null);
    try {
      const result = await saveRepairFromLink(token);
      // On success the action redirects to the saved repair.
      if (result && !result.ok) setError(result.message);
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      <FormAlert message={error} />
      <Button
        type="button"
        onClick={() => void save()}
        disabled={pending}
        className="w-full sm:w-auto"
      >
        <BookmarkPlus aria-hidden="true" />
        {pending ? "Saving…" : "Save to my account"}
      </Button>
    </div>
  );
}
