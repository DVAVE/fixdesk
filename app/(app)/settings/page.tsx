import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/shared/module-placeholder";

export const metadata: Metadata = { title: "Settings" };

// Placeholder: not built yet. See config/navigation.ts for the planned phase.
export default function SettingsPage() {
  return <ModulePlaceholder href="/settings" />;
}
