import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";

export const metadata: Metadata = { title: "Reports" };

// Placeholder: not built yet. See config/navigation.ts for the planned phase.
export default function ReportsPage() {
  return <ModulePlaceholder href="/reports" />;
}
