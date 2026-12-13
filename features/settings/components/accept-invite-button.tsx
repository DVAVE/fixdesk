"use client";

import { useState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { acceptTeamInvite } from "../actions";

/** Joins the team; on success the action redirects to the dashboard. */
export function AcceptInviteButton({
  token,
  organisationName,
}: {
  token: string;
  organisationName: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setPending(true);
    setError(null);
    try {
      const result = await acceptTeamInvite(token);
      // On success the action redirects.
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
      <Button type="button" onClick={() => void accept()} disabled={pending}>
        {pending ? "Joining…" : `Join ${organisationName}`}
      </Button>
    </div>
  );
}
