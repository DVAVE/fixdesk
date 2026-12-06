import { Construction } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getNavItem } from "@/config/navigation";
import { requireNavAccess } from "@/lib/auth/nav-access";

type ModulePlaceholderProps = {
  /** href registered in config/navigation.ts */
  href: string;
};

/**
 * Honest placeholder for a module that has not been built yet. It describes
 * what is planned and deliberately contains no buttons, forms or sample data.
 * Access follows the same organisation-type rule the real module will use.
 */
export async function ModulePlaceholder({ href }: ModulePlaceholderProps) {
  await requireNavAccess(href);
  const item = getNavItem(href);

  return (
    <div className="space-y-6">
      <PageHeader title={item.title} description={item.summary} />

      <Card className="border-dashed">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Construction
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
            <CardTitle>Not built yet</CardTitle>
            <Badge variant="secondary">
              Planned &middot; Phase {item.phase.number}: {item.phase.name}
            </Badge>
          </div>
          <CardDescription>
            This page is a navigation placeholder. Nothing here reads or saves
            data yet.
          </CardDescription>
        </CardHeader>
        {item.plannedCapabilities.length > 0 ? (
          <CardContent>
            <h2 className="mb-2 text-sm font-medium">Planned capabilities</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {item.plannedCapabilities.map((capability) => (
                <li key={capability}>{capability}</li>
              ))}
            </ul>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
