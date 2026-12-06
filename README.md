# FixDesk

Multi-tenant repair-job management and parts-sourcing application for
independent phone and computer repair businesses (and participating parts
suppliers) in Zimbabwe.

> **Status: Phase 4 (parts sourcing) implemented and tested; awaiting owner
> approval.** Repair businesses manage customers, devices and repairs
> (Phase 3) and can now send parts requests to suppliers that stock the part,
> compare their quotations and accept one. Suppliers maintain their profile
> and categories, see only requests sent to them, and submit, revise or
> withdraw quotations. Payments, tracking and reports are still clearly
> marked placeholders.

---

## Tech stack

| Area          | Choice                                                             |
| ------------- | ------------------------------------------------------------------ |
| Framework     | Next.js 16.5 (App Router, Turbopack, Cache Components)             |
| Language      | TypeScript 5.9 (`strict`)                                          |
| UI            | React 19.3, Tailwind CSS 4.3, shadcn/ui (Radix base), Lucide icons |
| Forms         | React Hook Form 7 + Zod 4 (validated in the browser and on server) |
| Backend       | Supabase (PostgreSQL, Auth, Storage) via `@supabase/ssr`           |
| Database CLI  | Supabase CLI 3 (migrations, type generation)                       |
| Tests         | Vitest 5 (unit tests + RLS integration tests)                      |
| Quality tools | ESLint 10 (`eslint-config-next`), Prettier 3                       |

Also used: TanStack Table 9 (data tables) and Sonner (toast notifications).

> **Note on Next.js 16:** this version differs from many tutorials.
> `middleware.ts` is now `proxy.ts`, error boundaries receive `retry` instead of
> `reset`, Tailwind is loaded through a Turbopack loader rather than PostCSS,
> and with Cache Components any code that reads cookies (the session) must
> render inside `<Suspense>`. The version-matched documentation ships in
> `node_modules/next/dist/docs/`, so check it before copying older examples.

---

## Prerequisites

- Node.js **22.12 or newer** (developed on Node 24)
- npm 10+
- A Supabase project (free tier is fine)

## First-time setup

### 1. Install and configure environment variables

```bash
cd fixdesk
npm install
cp .env.example .env.local     # Windows PowerShell: Copy-Item .env.example .env.local
```

Fill in `.env.local` (see [Environment variables](#environment-variables)).

### 2. Link the Supabase CLI to your project (one time)

```bash
npx supabase login                           # opens a browser to authorise the CLI
npx supabase link --project-ref <project-ref>
```

`<project-ref>` is the subdomain of your Supabase URL
(`https://<project-ref>.supabase.co`). `link` asks for your **database
password** (Supabase → Project Settings → Database). Type it yourself; never
commit it.

### 3. Apply the database migrations

```bash
npm run db:push      # applies supabase/migrations/*.sql to the linked project
npm run db:types     # regenerates types/database.ts from the live schema
```

### 4. Configure Supabase Auth (dashboard)

- **Authentication → URL Configuration**
  - Site URL: `http://localhost:3000` (your production URL later)
  - Redirect URLs: add `http://localhost:3000/**`
- **Email template: leave the default for now.** Supabase only allows editing
  email templates once custom SMTP is configured. The default "Confirm sign
  up" link works with `/auth/confirm`, with one limitation: the user must open
  the email **in the same browser they signed up in**.

- **Before the pilot (Phase 7):** configure custom SMTP (Authentication →
  Emails → Set up SMTP; e.g. Resend or Brevo). Supabase's built-in sender is
  limited to a few emails per hour. Then change the Confirm sign up link to

  ```
  {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/onboarding
  ```

  so confirmation links work on any device or browser.

### 5. Run

```bash
npm run dev
```

Open <http://localhost:3000>. Signed-out visitors are sent to `/login`.

## Environment variables

| Variable                               | Where            | Purpose                                                                  |
| -------------------------------------- | ---------------- | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server | Your Supabase project URL                                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Supabase **publishable** key (`sb_publishable_...`)                      |
| `SITE_URL`                             | server only      | Base URL for links in auth emails. Optional in dev, **required in prod** |
| `SUPABASE_SECRET_KEY`                  | tests only       | Used **only** by `npm run test:rls`. Never in the app, never on Vercel   |

Find the keys in Supabase under **Project Settings → API Keys**.

- `.env.local` is git-ignored. Never commit real keys.
- The publishable key is designed to be public; data protection comes from
  PostgreSQL Row Level Security, not from hiding the key.
- The secret key **bypasses RLS**. It must never get a `NEXT_PUBLIC_` prefix
  and is not referenced anywhere under `app/`, `components/`, `features/` or
  `lib/`.
- `NEXT_PUBLIC_*` values are inlined at **build time**. After changing them,
  restart `npm run dev` or rebuild.

## Scripts

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm run dev`       | Start the development server (Turbopack)                        |
| `npm run build`     | Production build (also enforces prerender rules)                |
| `npm run start`     | Serve the production build                                      |
| `npm run lint`      | ESLint                                                          |
| `npm run typecheck` | Generate route types, then `tsc --noEmit`                       |
| `npm run format`    | Format all files with Prettier                                  |
| `npm test`          | Unit tests (no network)                                         |
| `npm run test:rls`  | RLS isolation tests against the linked Supabase project         |
| `npm run db:push`   | Apply pending migrations to the linked Supabase project         |
| `npm run db:types`  | Regenerate `types/database.ts` from the linked project's schema |
| `npm run check`     | lint + typecheck + format check + unit tests                    |

### About the RLS tests

There is no local Supabase (no Docker), so `npm run test:rls` runs against the
**real linked project**. It creates throwaway users named
`fixdesk-rls-test+…@example.com`, organisations named `RLS Test …` /
`RLS Repairs …` / `RLS Parts …` (with customers, repairs, test photos, parts
requests and quotations), and deletes them all afterwards (it reports an error if cleanup fails). Before the pilot,
use a **separate development Supabase project** for this.

## How repair management works (Phase 3)

- **Intake** (`/repairs/new`, built for phones): find a returning customer by
  name or phone, or add a new one; pick one of their devices or add a new one;
  record the fault. The database function `create_repair_intake` creates
  customer + device + repair in one transaction. Each form carries an
  `intake_key`, so a double tap or a retry after a dropped connection returns
  the same repair instead of creating two.
- **References** (`FD-00001`, …) come from a per-business counter in the
  database, incremented atomically. They are never computed in the browser.
- **Statuses**: received → diagnosing → awaiting approval / awaiting parts →
  in repair → ready for collection → collected (or cancelled). Allowed moves
  live in `repair_status_transitions`; only `change_repair_status` can change
  a status. It rejects invalid moves, rejects stale changes (someone else
  changed it first), records history and writes an audit log. Collected and
  cancelled repairs are read-only.
- **Notes** are append-only and marked _internal_ or _customer update_
  (customer updates will appear on the Phase 5 tracking page).
- **Photos** are resized in the browser (max 2048 px JPEG), checked on the
  server by their actual bytes (JPEG/PNG/WebP only, max 4 MB), and stored in
  the private `repair-attachments` bucket under `<business>/<repair>/`.
  Storage policies only let members of that business read, upload or delete
  them; pages show them through one-hour signed URLs. Max 20 per repair.
- **Money** is `numeric(12,2)` in the database and a validated decimal string
  in forms; there is no floating-point arithmetic in the app. Currencies: USD
  and ZiG (ZWG).
- Devices never store PINs, passcodes or account passwords.

## How parts sourcing works (Phase 4)

- **Categories** (`parts_categories`) are a fixed platform list (screens,
  batteries, charging ports, …) created by the migration. Users cannot edit
  them; new categories are added with a new migration.
- **Supplier profile** (`/supplier/profile`): the owner chooses the categories
  they supply, their town and whether they deliver to other towns
  (`update_supplier_profile`, one transaction). Staff can view it but not
  change it. A supplier with no categories cannot receive requests.
- **Parts request** (`/parts-requests/new`, or **Request a part** on a
  repair): category, part, quantity, preferred condition, needed-by date,
  device make/model and notes, optionally linked to an open repair. The
  business picks recipients from the suppliers that stock the category (same
  town first). `create_parts_request` validates everything and creates the
  request, its `PR-00001`-style reference and the recipients in one
  transaction; a request key makes double submits create one request.
  Suppliers never see the customer's details.
- **Quotations**: a supplier sees a request only if it was sent to it, and
  sees only its own quotation. `submit_supplier_quote` creates or revises it
  (price per unit, currency, quantity, condition, days until ready, warranty,
  notes); the total is calculated by the database. Every change increments a
  revision. `withdraw_supplier_quote` withdraws it; it can be resubmitted
  while the request is open.
- **Compare and accept** (`/parts-requests/[id]`): quotations side by side,
  sortable by price, speed or warranty, with the lowest unit price per
  currency and the fastest highlighted (no currency conversion).
  `accept_supplier_quote` takes the revision the business saw: if the supplier
  changed or withdrew the quotation in the meantime it refuses, so the
  business never accepts a price it did not see. Accepting closes the request
  and marks the other quotations _not selected_. The supplier's contact
  details are then shown.
- Businesses can **send an open request to more suppliers** or **cancel** it.
- All state changes lock the request row, check its state and write an audit
  log (`parts_request.*`, `supplier_quote.*`).

## How authentication and tenancy work

```
Browser ──► proxy.ts ──► (app)/layout.tsx ──► page ──► Supabase (RLS)
            refreshes     requireOrganisation()        PostgreSQL decides
            session;      re-verifies the session      which rows exist
            redirects     and loads the user's         for this user
            signed-out    organisation; redirects
            users         to /login or /onboarding
```

- **proxy.ts** is a convenience layer only (session refresh + redirects).
- **lib/auth/session.ts** is the Data Access Layer: the only place that
  decides "who is this user and which organisation are they in". The
  organisation always comes from the verified session, never from a
  browser-supplied ID.
- **lib/auth/nav-access.ts** blocks repair-business pages for suppliers and
  vice-versa (404).
- **PostgreSQL RLS** is the real boundary: even a bug in the app cannot return
  another organisation's rows.
- Organisations are created only by the database functions
  `register_business` / `register_supplier`, which also create the owner
  membership and an audit-log entry in one transaction. One account belongs to
  one organisation (MVP rule).

## Project structure

```
fixdesk/
├─ app/
│  ├─ (auth)/login, signup     Sign-in and sign-up pages
│  ├─ auth/confirm/route.ts    Landing route for email confirmation links
│  ├─ onboarding/              Register a repair business or supplier
│  ├─ (app)/                   Signed-in area (route group, not in URLs)
│  │  ├─ layout.tsx            Verifies session + organisation, renders shell
│  │  ├─ dashboard/            Organisation overview (no business figures yet)
│  │  ├─ repairs/, customers/, devices/        Repair management (Phase 3)
│  │  ├─ parts-requests/                       Parts requests and quotations (Phase 4)
│  │  ├─ supplier/requests, quotations, profile  Supplier portal (Phase 4)
│  │  └─ payments/, reports/, settings/        Placeholders ("Not built yet")
│  ├─ layout.tsx, not-found.tsx, globals.css   ("/" redirect is in next.config.ts)
├─ features/
│  ├─ auth/, onboarding/       Sign-in, sign-up, organisation registration
│  ├─ customers/, devices/, repairs/   Repair management
│  ├─ parts/                   Parts requests: schemas, queries, actions, quote comparison
│  └─ suppliers/               Supplier portal: profile, quotations
├─ components/
│  ├─ ui/                      shadcn/ui primitives
│  ├─ forms/                   TextField, FormAlert
│  ├─ layout/                  Sidebar, nav, header, auth card, sign-out
│  └─ shared/                  PageHeader, ModulePlaceholder
├─ config/                     navigation.ts (nav + audiences), site.ts
├─ lib/
│  ├─ auth/                    session.ts (DAL), nav-access.ts, redirect.ts, types.ts
│  ├─ supabase/                client.ts, server.ts, proxy.ts, errors.ts
│  ├─ validation/phone.ts      Zimbabwe-aware phone normalisation (E.164)
│  └─ env.ts, site-url.ts, action-result.ts, utils.ts
├─ supabase/
│  ├─ config.toml              Supabase CLI config
│  └─ migrations/              Version-controlled SQL migrations
├─ tests/
│  ├─ unit/                    Pure logic tests
│  └─ rls/                     Database isolation tests (real project)
├─ types/database.ts           Supabase types (regenerate with npm run db:types)
└─ proxy.ts                    Session refresh + optimistic redirects
```

### Conventions

- **Feature code** lives in `features/<feature>/`: `schemas.ts` (Zod),
  `actions.ts` (Server Functions, which re-validate all input), and
  `components/`. Route files in `app/` stay thin.
- **Server Components by default.** Add `"use client"` only for interactivity.
- **Errors:** never show raw database/auth errors to users; map them with
  `lib/supabase/errors.ts`.
- **Database changes** are new files in `supabase/migrations/`, never edits to
  applied migrations.
- **Navigation:** when a module is built, set its `status` to `"available"` in
  `config/navigation.ts` and replace its placeholder page.

## Design system

- Colours, radius and fonts are CSS variables in `app/globals.css`, exposed as
  Tailwind utilities (`bg-primary`, `text-muted-foreground`, `bg-success/10`…).
- Status colours `success`, `warning`, `info`, `destructive` are reserved for
  repair/payment status indicators.
- Values follow `docs/design-system.md`: Inter, the specified palette (light
  and dark tokens), 40 px controls, 64 px top bar, 1440 px content width.
- Shared building blocks: `components/forms/*` (labelled, accessible fields),
  `components/shared/data-table.tsx` (TanStack Table), `empty-state`,
  `list-search` (server-side search via GET), `pagination`,
  `components/ui/alert-dialog` (confirmations) and Sonner toasts.
- Add shadcn components with `npx shadcn add <component>`, then
  `npm run format`.

## Security notes (current state)

- Every tenant table has RLS; signed-out (`anon`) users have no table access.
- Users can only change specific columns (column-level grants), e.g. not
  `created_by`.
- Security-definer helpers live in a `private` schema not exposed by the API.
- Open-redirect protection on `?next=` parameters (`lib/auth/redirect.ts`).
- Baseline security headers in `next.config.ts`. A Content-Security-Policy is
  planned before the pilot (Phase 7).
- Repair data: every child row references its parent with a composite foreign
  key including `business_id`, so it can never point at another business's
  customer, device or repair. Status, reference and author columns cannot be
  set by users. History and audit rows are written only by database functions.
- Photo storage: private bucket, folder-per-business policies, server-side
  file-type detection, size and per-repair limits.
- Parts sourcing: requests, recipients and quotations have no direct write
  grants; every change goes through a database function that derives the
  organisation from the session. Quotations can only exist for a recipient
  (foreign key to `parts_request_recipients`), and RLS shows each supplier
  only its own quotations. Businesses and suppliers see each other's contact
  details only once a request connects them.
- Not yet implemented: password reset, team invitations, rate limiting beyond
  Supabase Auth's built-in limits, cleanup of photo files whose database
  record failed to be removed (logged when it happens; rare).

## Roadmap

1. **Project foundation** (done)
2. **Authentication and tenancy** (done)
3. **Repair management** (done)
4. **Parts sourcing** (implemented and tested; awaiting approval)
5. Tracking and payments: secure tracking links, deposits, balances
6. Reporting and quality: real dashboard statistics, settings, RLS review
7. Deployment: Vercel + production Supabase, pilot release
