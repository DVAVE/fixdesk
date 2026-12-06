import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";

export const metadata: Metadata = { title: "Payments" };

// Placeholder: not built yet. See config/navigation.ts for the planned phase.
export default function PaymentsPage() {
  return <ModulePlaceholder href="/payments" />;
}
