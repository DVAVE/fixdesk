import { Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard } from "@/components/layout/auth-card";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AcceptInviteButton } from "@/features/settings/components/accept-invite-button";
import { getTeamInvite } from "@/features/settings/queries";
import { isInviteToken, joinPath } from "@/features/settings/tokens";
import { getCurrentOrganisation, getCurrentUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";

/**
 * Team invite link. Anyone with the link can see which business it is for;
 * joining needs an account that has no role yet. The token never leaves
 * this site (no-referrer, see next.config.ts) and proxy.ts rate limits it.
 */
export const metadata: Metadata = {
  title: "Join a team",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const KIND_LABELS = {
  repair_business: "repair business",
  supplier: "parts supplier",
} as const;

const CLOSED_MESSAGES = {
  not_found: "This invite link is not valid. Check that you copied all of it.",
  expired: "This invite link has expired.",
  revoked: "This invite link was cancelled.",
  used: "This invite link has already been used.",
} as const;

export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <AuthCard title="Join a team">
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <JoinInvite params={params} />
      </Suspense>
    </AuthCard>
  );
}

async function JoinInvite({
  params,
}: Pick<PageProps<"/join/[token]">, "params">) {
  const { token } = await params;
  const invite = isInviteToken(token)
    ? await getTeamInvite(token)
    : ({ state: "not_found" } as const);

  if (invite.state !== "ok") {
    return (
      <div className="grid gap-4 text-sm">
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            {CLOSED_MESSAGES[invite.state]} Ask the owner to send you a new
            link.
          </AlertDescription>
        </Alert>
        <Button asChild variant="outline">
          <Link href="/login">Go to log in</Link>
        </Button>
      </div>
    );
  }

  const user = await getCurrentUser();
  const next = encodeURIComponent(joinPath(token));
  // Only called when signed in (getCurrentOrganisation redirects otherwise).
  const organisation = user ? await getCurrentOrganisation() : null;

  return (
    <div className="grid gap-4 text-sm">
      <p>
        {invite.invited_by ? (
          <>
            <span className="font-medium">{invite.invited_by}</span> invited you
          </>
        ) : (
          "You have been invited"
        )}{" "}
        to join <span className="font-medium">{invite.organisation_name}</span>
        {invite.city ? ` in ${invite.city}` : ""} as a staff member of this{" "}
        {KIND_LABELS[invite.kind]} on FixDesk.
      </p>
      <p className="text-muted-foreground">
        This link works once and expires on {formatDate(invite.expires_at)}.
      </p>

      {!user ? (
        <div className="grid gap-2">
          <Button asChild>
            <Link href={`/signup?next=${next}`}>Create an account to join</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/login?next=${next}`}>I already have an account</Link>
          </Button>
        </div>
      ) : organisation ? (
        <div className="grid gap-3">
          <Alert>
            <Info aria-hidden="true" />
            <AlertDescription>
              You are logged in as {user.email ?? "an account"}, which is
              already set up for{" "}
              {organisation.kind === "customer"
                ? "following your own repairs"
                : organisation.name}
              . Each account has one role. Log out, then open this link again
              and join with a different account.
            </AlertDescription>
          </Alert>
          <SignOutButton />
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="text-muted-foreground">
            You will join as{" "}
            {user.email ?? "the account you are logged in with"}.
          </p>
          <AcceptInviteButton
            token={token}
            organisationName={invite.organisation_name}
          />
          <SignOutButton />
        </div>
      )}
    </div>
  );
}
