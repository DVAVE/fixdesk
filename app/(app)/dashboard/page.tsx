import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { navSectionsFor } from "@/config/navigation";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { requireOrganisation } from "@/lib/auth/session";
import { HOME_PATHS, ORGANISATION_KIND_LABELS } from "@/lib/auth/types";

export const metadata: Metadata = { title: "Dashboard" };

const ROLE_LABELS = { owner: "Owner", staff: "Staff" } as const;

export default async function DashboardPage() {
  // Customers have no dashboard; "/" and post-login redirects land here.
  const { organisation: current } = await requireOrganisation();
  if (current.kind === "customer") redirect(HOME_PATHS.customer);

  const organisation = await requireNavAccess("/dashboard");

  const plannedModules = navSectionsFor(organisation.kind)
    .flatMap((section) => section.items)
    .filter((item) => item.status === "planned");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Overview for ${organisation.name}.`}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BarChart3
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
            <CardTitle>Business statistics</CardTitle>
          </div>
          <CardDescription>
            Statistics will appear here once real records exist (Phase 6). No
            figures are shown until then.
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your organisation</CardTitle>
            <CardDescription>Loaded from your FixDesk account.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="font-medium">{organisation.name}</dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Type</dt>
                <dd className="font-medium">
                  {ORGANISATION_KIND_LABELS[organisation.kind]}
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Your role</dt>
                <dd className="font-medium">
                  {ROLE_LABELS[organisation.role]}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming modules</CardTitle>
            <CardDescription>
              These sections are placeholders and do not work yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {plannedModules.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <item.icon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="flex-1 text-sm">{item.title}</span>
                    <Badge variant="secondary">Phase {item.phase.number}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
