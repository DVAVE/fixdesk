import { Info, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { removeTeamMember } from "@/features/settings/actions";
import { BusinessDetailsForm } from "@/features/settings/components/business-details-form";
import { InvitePanel } from "@/features/settings/components/invite-panel";
import { PasswordForm } from "@/features/settings/components/password-form";
import { ProfileForm } from "@/features/settings/components/profile-form";
import {
  getBusinessDetails,
  getMyProfile,
  listPendingInvites,
  listTeamMembers,
  type TeamMember,
} from "@/features/settings/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { requireUser } from "@/lib/auth/session";
import { formatDate, formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const organisation = await requireNavAccess("/settings");
  const user = await requireUser();
  const isOwner = organisation.role === "owner";
  const team = organisation.kind !== "customer" ? organisation.kind : null;

  const [profile, business, members, invites] = await Promise.all([
    getMyProfile(user.id),
    organisation.kind === "repair_business"
      ? getBusinessDetails(organisation.id)
      : null,
    team ? listTeamMembers() : null,
    team && isOwner ? listPendingInvites(team, organisation.id) : null,
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Settings"
        description={
          team
            ? "Your own account, your business details and your team."
            : "Your account details and password."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Your account</h2>
          </CardTitle>
          <CardDescription>
            Logged in as{" "}
            <span className="font-medium text-foreground">
              {user.email ?? "an account without email"}
            </span>
            . Your email is used to log in and cannot be changed here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            defaultValues={{
              fullName: profile.fullName,
              phone: profile.phone ? formatPhone(profile.phone) : "",
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Password</h2>
          </CardTitle>
          <CardDescription>
            After changing it, you stay logged in here and every other phone or
            computer is logged out.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>

      {business ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Business details</h2>
            </CardTitle>
            <CardDescription>
              Shown to customers on tracking pages and emails, and to suppliers
              you send parts requests to.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {!isOwner ? (
              <Alert>
                <Info aria-hidden="true" />
                <AlertDescription>
                  Only the owner can change the business details.
                </AlertDescription>
              </Alert>
            ) : null}
            <BusinessDetailsForm
              canEdit={isOwner}
              defaultValues={{
                name: business.name,
                phone: formatPhone(business.phone),
                city: business.city,
                address: business.address ?? "",
                email: business.email ?? "",
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {team === "supplier" ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Supplier details</h2>
            </CardTitle>
            <CardDescription>
              Your contact details, location and the parts you supply are on the
              supplier profile page.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/supplier/profile">
                <Store aria-hidden="true" />
                Open supplier profile
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {members ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Team</h2>
            </CardTitle>
            <CardDescription>
              Staff can do the day-to-day work. Only the owner can change the
              business details and manage the team.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <TeamList
              members={members}
              currentUserId={user.id}
              canRemove={isOwner}
            />
            {invites ? (
              <InvitePanel
                organisationName={organisation.name}
                invites={invites}
                memberNames={Object.fromEntries(
                  members.map((m) => [m.userId, m.fullName || "Owner"]),
                )}
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function TeamList({
  members,
  currentUserId,
  canRemove,
}: {
  members: TeamMember[];
  currentUserId: string;
  canRemove: boolean;
}) {
  return (
    <ul
      className="divide-y rounded-lg border text-sm"
      aria-label="Team members"
    >
      {members.map((member) => {
        const name = member.fullName || "Unnamed member";
        return (
          <li
            key={member.userId}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-3"
          >
            <span className="grid min-w-0 gap-0.5">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {name}
                {member.userId === currentUserId ? (
                  <span className="font-normal text-muted-foreground">
                    (you)
                  </span>
                ) : null}
                <Badge
                  variant={member.role === "owner" ? "default" : "secondary"}
                >
                  {member.role === "owner" ? "Owner" : "Staff"}
                </Badge>
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {member.email ? `${member.email} · ` : ""}
                {member.role === "owner" ? "Since" : "Joined"}{" "}
                {formatDate(member.joinedAt)}
              </span>
            </span>
            {canRemove && member.role === "staff" ? (
              <ConfirmActionButton
                action={removeTeamMember.bind(null, member.userId)}
                triggerVariant="ghost"
                title={`Remove ${name} from the team?`}
                description="They lose access straight away. Their past work (repairs, notes and payments they recorded) stays in your records. You can invite them again later."
                confirmLabel="Remove"
                destructive
                successMessage={`${name} was removed from the team.`}
              >
                Remove
              </ConfirmActionButton>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
