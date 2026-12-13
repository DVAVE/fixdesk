import {
  BarChart3,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  Smartphone,
  Store,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for application navigation.
 *
 * `status` drives the "Planned" badge in the sidebar and the placeholder page
 * content. When a module is actually built and tested, change its status to
 * "available" and replace its placeholder page with the real feature.
 *
 * Each section has an audience. The sidebar hides sections meant for the
 * other organisation type, and pages enforce the same rule on the server
 * (lib/auth/nav-access.ts).
 */

export type ModuleStatus = "available" | "planned";

export type BuildPhase = {
  number: number;
  name: string;
};

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  status: ModuleStatus;
  phase: BuildPhase;
  /** One-line summary shown on the placeholder page. */
  summary: string;
  /** Capabilities planned for this module, taken from the project brief. */
  plannedCapabilities: readonly string[];
};

/**
 * Who a section is for: everyone, businesses and suppliers
 * ("organisation"), or one account type.
 */
export type NavAudience =
  "all" | "organisation" | "repair_business" | "supplier" | "customer";

type AccountKind = "repair_business" | "supplier" | "customer";

/** Whether an account type may see a section / open its pages. */
export function audienceIncludes(
  audience: NavAudience,
  kind: AccountKind,
): boolean {
  if (audience === "all") return true;
  if (audience === "organisation") return kind !== "customer";
  return audience === kind;
}

export type NavSection = {
  label: string;
  audience: NavAudience;
  items: readonly NavItem[];
};

const PHASES = {
  foundation: { number: 1, name: "Project foundation" },
  tenancy: { number: 2, name: "Authentication and tenancy" },
  repairs: { number: 3, name: "Repair management" },
  parts: { number: 4, name: "Parts sourcing" },
  payments: { number: 5, name: "Tracking and payments" },
  reporting: { number: 6, name: "Reporting and quality" },
} as const satisfies Record<string, BuildPhase>;

export const navSections: readonly NavSection[] = [
  {
    label: "Workspace",
    audience: "organisation",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        status: "available",
        phase: PHASES.foundation,
        summary:
          "What needs doing now, today's activity and this month's figures.",
        plannedCapabilities: [],
      },
    ],
  },
  {
    label: "Repair business",
    audience: "repair_business",
    items: [
      {
        title: "Repairs",
        href: "/repairs",
        icon: Wrench,
        status: "available",
        phase: PHASES.repairs,
        summary: "Create and track repair jobs from intake to collection.",
        plannedCapabilities: [
          "Create repair jobs with server-generated unique references",
          "Record diagnosis, estimates and deposits",
          "Update repair status with a full status history",
          "Add internal notes and customer-facing updates",
          "Attach device photos (Supabase Storage)",
        ],
      },
      {
        title: "Customers",
        href: "/customers",
        icon: Users,
        status: "available",
        phase: PHASES.repairs,
        summary: "Register customers and view their repair history.",
        plannedCapabilities: [
          "Register customers with validated phone numbers",
          "List and search customers",
          "View each customer's devices and repairs",
        ],
      },
      {
        title: "Devices",
        href: "/devices",
        icon: Smartphone,
        status: "available",
        phase: PHASES.repairs,
        summary: "Record customer devices brought in for repair.",
        plannedCapabilities: [
          "Register devices against a customer",
          "Record make, model and identifying details (never PINs or passwords)",
          "View repair history per device",
        ],
      },
      {
        title: "Parts requests",
        href: "/parts-requests",
        icon: Package,
        status: "available",
        phase: PHASES.parts,
        summary: "Request replacement parts and compare supplier quotations.",
        plannedCapabilities: [
          "Create parts requests linked to repair jobs",
          "Send requests to suppliers that stock the category",
          "Compare received quotations side by side",
          "Accept one quotation per request",
        ],
      },
      {
        title: "Payments",
        href: "/payments",
        icon: Wallet,
        status: "available",
        phase: PHASES.payments,
        summary: "Record deposits and payments against repair jobs.",
        plannedCapabilities: [
          "Record deposits and subsequent payments",
          "Calculate outstanding balances from payment records",
          "Prevent duplicate or inconsistent payment entries",
        ],
      },
      {
        title: "Payment settings",
        href: "/payment-settings",
        icon: CreditCard,
        status: "available",
        phase: PHASES.payments,
        summary: "How customers can pay you: Pesepay and manual options.",
        plannedCapabilities: [
          "Pesepay online payments (keys stored encrypted)",
          "EcoCash, OneMoney, InnBucks, O'mari and bank details for customers",
        ],
      },
      {
        title: "Reports",
        href: "/reports",
        icon: BarChart3,
        status: "available",
        phase: PHASES.reporting,
        summary: "Basic business reports built from real repair data.",
        plannedCapabilities: [
          "Dashboard statistics from real database data",
          "Date-range filters",
          "Repair volume and revenue summaries",
        ],
      },
    ],
  },
  {
    label: "Supplier portal",
    audience: "supplier",
    items: [
      {
        title: "Open requests",
        href: "/supplier/requests",
        icon: ClipboardList,
        status: "available",
        phase: PHASES.parts,
        summary: "Parts requests made available to your supplier business.",
        plannedCapabilities: [
          "View parts requests you are eligible to quote on",
          "Filter by parts category and location",
        ],
      },
      {
        title: "My quotations",
        href: "/supplier/quotations",
        icon: FileText,
        status: "available",
        phase: PHASES.parts,
        summary: "Submit and manage your quotations.",
        plannedCapabilities: [
          "Submit quotations on eligible requests",
          "Update or withdraw quotations",
          "View quotation history and outcomes",
        ],
      },
      {
        title: "Supplier profile",
        href: "/supplier/profile",
        icon: Store,
        status: "available",
        phase: PHASES.parts,
        summary: "Your supplier business details and parts categories.",
        plannedCapabilities: [
          "Maintain business profile and contact details",
          "Choose parts categories you supply",
          "Set your operating location",
        ],
      },
    ],
  },
  {
    label: "Customer",
    audience: "customer",
    items: [
      {
        title: "My repairs",
        href: "/my-repairs",
        icon: Smartphone,
        status: "available",
        phase: PHASES.payments,
        summary: "Follow your repairs at every shop that uses FixDesk.",
        plannedCapabilities: [
          "See all your repairs in one place",
          "Live status, updates, photos and payments",
          "Save a repair from the shop's tracking link",
        ],
      },
    ],
  },
  {
    label: "Account",
    audience: "all",
    items: [
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
        status: "available",
        phase: PHASES.reporting,
        summary: "Your account, password, business details and team.",
        plannedCapabilities: [
          "Edit business or supplier profile",
          "Manage team members and roles",
          "Account and sign-in settings",
        ],
      },
    ],
  },
];

const allNavItems = navSections.flatMap((section) => section.items);

/** Sections visible to an organisation type. */
export function navSectionsFor(kind: AccountKind): readonly NavSection[] {
  return navSections.filter((section) =>
    audienceIncludes(section.audience, kind),
  );
}

/** Audience of the section that contains `href`. */
export function getNavAudience(href: string): NavAudience {
  const section = navSections.find((s) =>
    s.items.some((item) => item.href === href),
  );
  if (!section) {
    throw new Error(`No navigation entry is registered for "${href}".`);
  }
  return section.audience;
}

/** Finds the nav item for a path, matching nested routes (e.g. /repairs/123). */
export function findNavItem(pathname: string): NavItem | undefined {
  return allNavItems
    .filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Looks up a nav item by exact href. Throws if the registry is out of sync. */
export function getNavItem(href: string): NavItem {
  const item = allNavItems.find((navItem) => navItem.href === href);
  if (!item) {
    throw new Error(`No navigation entry is registered for "${href}".`);
  }
  return item;
}
