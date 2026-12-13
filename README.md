# FixDesk

Multi-tenant repair-job management and parts-sourcing application for
independent phone and computer repair businesses (and participating parts
suppliers) in Zimbabwe.

> **Status: Phase 5B parts 1–3 (customer accounts, live updates, emails)
> implemented, awaiting testing.** Repair businesses manage customers,
> devices and repairs (Phase 3), source parts from suppliers (Phase 4),
> record deposits, payments and refunds with balances calculated from the
> records, and send customers a private, revocable tracking link (Phase 5).
> Customers can now create their own account and follow all their repairs
> in "My repairs"; tracking pages update themselves (Phase 5B part 1).
> Customers get an email when a repair changes stage (part 3). Customers can
> pay from their repair page (Pesepay first, then EcoCash, OneMoney,
> InnBucks, O'mari or bank transfer plus "I've paid"); shops can require a
> deposit before work starts, see when customers have read updates, and see
> a returning customer's previous repairs (parts 4–5, awaiting testing;
> **Pesepay not yet verified with a real payment**). Reports and settings
> are still clearly marked placeholders.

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

| Variable                               | Where            | Purpose                                                                                     |
| -------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server | Your Supabase project URL                                                                   |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Supabase **publishable** key (`sb_publishable_...`)                                         |
| `SITE_URL`                             | server only      | Base URL for auth-email links and tracking links. Optional in dev, **required in prod**     |
| `SUPABASE_SECRET_KEY`                  | server only      | RLS tests, signing customer photo URLs, delivering queued customer emails                   |
| `RESEND_API_KEY`                       | server only      | Resend key for stage-change emails. Without it emails stay queued                           |
| `EMAIL_FROM`                           | server only      | Sender. Default `FixDesk <onboarding@resend.dev>` delivers only to the Resend account owner |
| `CRON_SECRET`                          | server only      | Protects `/api/cron/deliver-emails` (retries). Empty = endpoint disabled                    |

Find the keys in Supabase under **Project Settings → API Keys**.

- `.env.local` is git-ignored. Never commit real keys.
- The publishable key is designed to be public; data protection comes from
  PostgreSQL Row Level Security, not from hiding the key.
- The secret key **bypasses RLS**. It must never get a `NEXT_PUBLIC_` prefix.
  In the app it is read in exactly one place, `lib/supabase/admin.ts`
  (`server-only`), for two jobs only: signing short-lived URLs for photos the
  database already approved for the customer, and delivering queued customer
  emails (`claim_email_notifications` / `finish_email_notification`, which
  only the service role may execute). Without it the app works, but shows no
  customer photos and sends no emails. Set it on the server (e.g. Vercel, as
  a non-public variable).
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
`RLS Repairs …` / `RLS Parts …` / `RLS Payments …` (with customers, repairs,
test photos, parts requests, quotations, payments and tracking links), and deletes them all afterwards (it reports an error if cleanup fails). Before the pilot,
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
  (customer updates appear on the tracking page).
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

## How payments work (Phase 5)

- **Recording** (Payments card on a repair): deposit, payment or refund;
  amount; method (cash, EcoCash, OneMoney, InnBucks, ZIPIT, card, bank
  transfer, other); optional transaction reference and staff-only notes.
  Payments are always in the repair's currency.
- **Balances** are never stored: the `repair_balances` view calculates paid
  (deposits + payments − refunds) and balance due (estimate − paid) from the
  payment records. Without an estimate, payments are accepted and the balance
  shows as unknown.
- **Consistency rules** (enforced by `record_payment` / `void_payment` with
  the repair row locked, so concurrent entries are checked one at a time):
  paid can never exceed the estimate; a refund can never exceed what was
  paid; cancelled repairs accept refunds only; the same transaction reference
  cannot be recorded twice for a method; a resubmitted form (same payment
  key) records once. A repair's currency is locked once it has payments, and
  its estimate cannot drop below the amount paid.
- **Corrections**: payments are never edited or deleted. The owner can
  **void** one with a reason; it stays in the list, struck through, and stops
  counting. Staff can record but not void. Every record and void is
  audit-logged (`payment.recorded`, `payment.voided`).
- **`/payments`** lists all payments with search (repair, customer,
  transaction reference) and filters (type, method, include voided).

## How customer tracking works (Phase 5)

- On a repair, **Create tracking link** generates 32 random bytes in the
  database (`create_tracking_link`) and stores only their **SHA-256 hash**.
  The link (`/track/<43-character token>`) is shown **once**, with Copy and
  **Send on WhatsApp** (pre-filled message to the customer). If it is lost,
  create a new link; the old one stops working (one active link per repair).
- **Turn off** revokes a link immediately. Links also expire 90 days after
  creation, or 14 days after the repair is collected or cancelled.
- The **public page** needs no account. It calls `get_repair_tracking`, the
  only function signed-out visitors may use, which returns customer-safe
  fields only: shop name and contact, reference, device, reported problem,
  status and history (no staff notes or names), customer updates, photos
  marked "customer can see", estimate, payments (type, method, amount, date)
  and balance. It never returns the customer's details, serial number,
  diagnosis, intake condition, internal notes/photos, payment references or
  notes. Revoked and expired links show only the shop's contact details.
- Protection: the token is unguessable (256-bit); `/track/*` responses send
  `Referrer-Policy: no-referrer` (the token never leaks to WhatsApp, phone or
  photo hosts), `X-Robots-Tag: noindex` and `Cache-Control: no-store`; no
  cookies are read or set there; each server instance allows 30 tracking
  requests per minute per IP (best effort, in memory; platform rate limits
  are planned for Phase 7). The shop sees how often a link was opened
  (counted per visit: repeat loads within 30 minutes count once).
- **Live updates**: the tracking page and the My repairs pages re-fetch
  their data every 15 seconds while the tab is visible
  (`components/shared/auto-refresh.tsx`), so stage changes appear without
  reloading.

## How customer accounts work (Phase 5B)

- **One role per account**: during setup (`/onboarding`) a new account
  chooses Repair business, Parts supplier or **Customer**. The database
  refuses a second role (`ALREADY_REGISTERED`).
- A customer sees a repair in **My repairs** (`/my-repairs`) when either:
  - they **saved** it: "Save to my FixDesk account" on the tracking page →
    `/my-repairs/add?token=…` → `save_repair_from_link` (only an
    **active** link works; holding it is the proof). Saved repairs stay
    after the link expires or is replaced. Signed-out visitors go through
    log-in / sign-up / setup and come back to the save page (`?next=`); or
  - it is booked under the **same customer record** (same shop) as a repair
    they saved: once one repair is saved, all of that customer's repairs
    there, past and future, appear automatically (`linked_via = 'customer'`).
    Book returning clients by picking the existing customer at intake; or
  - the shop recorded the same email address on the customer's details and
    the account's email is **verified** (matched automatically).
- All three get every customer feature (payments, "I've paid", seen
  receipts, stage emails); `private.customer_repair_access` is the single rule.
- Customers have **no table access** to repair data. `list_my_repairs` and
  `get_my_repair` (security definer) return the same customer-safe view as
  the public tracking page (`private.repair_customer_view`).
- The shop sees **Customer accounts following** on the repair page (names
  only, never emails) and can remove an account linked by a saved link
  (e.g. a link sent to the wrong person: also create a new link). Removing
  unlinks the account from the whole customer record. Email matches follow
  the email on the customer's record.
- A customer can remove a saved or customer-linked repair, which unlinks
  them from that customer record at that shop; customers have no dashboard
  and get 404 on business pages.
- Do not book different people under one shared customer record (e.g.
  "Walk-in"): anyone linked to it would see all of its repairs.

## How customer emails work (Phase 5B)

- Every status change (and the first "received" step at intake) queues one
  email per customer account that follows the repair and has email updates
  on (`email_notifications`, filled by a database trigger in the same
  transaction as the change).
- Right after the change, the app sends that repair's queue through
  **Resend** (`lib/email`). `/api/cron/deliver-emails` (protected by
  `CRON_SECRET`) retries anything left over. Temporary failures are retried
  after 1, 4, 16 and 64 minutes; refusals (e.g. an invalid address) stop at
  once. After quick successive changes, only the latest stage is emailed.
- Emails contain only customer-safe details (shop name and phone,
  reference, device, customer-facing status) and a link to the repair in My
  repairs. Customers turn emails on or off on the My repairs page.
- The shop sees the outcome per follower on the repair page.
- **Without a verified domain**, the Resend test sender delivers only to the
  address of the Resend account owner. Verify a domain in Resend and set
  `EMAIL_FROM` before the pilot.

## How customer payments work (Phase 5B)

- **The shop's repair page is live**: every 10 s (while the tab is visible)
  it calls `repair_activity_stamp` (security invoker, a fingerprint of
  notices, payments, notes, seen receipts, photos, status, tracking views,
  followers and emails) and re-renders only when it changed, so photos are
  not reloaded and half-typed forms are kept. A new "I've paid" notice or
  Pesepay payment also pops up with a "View" button.

- **Payment settings** (owner only; staff can view): EcoCash, OneMoney,
  InnBucks, O'mari and bank-transfer details, and the shop's Pesepay keys.
  Keys go straight into Supabase Vault (encrypted); only the last four
  characters of the integration key are ever shown, and only the server
  (service role) can read them back.
- **Deposit gate**: on the repair page any member can ask for a deposit (up
  to the estimate); only the owner can lower or waive it. Until net payments
  cover it, the database refuses to move the repair from received /
  diagnosing / awaiting approval to awaiting parts or in repair
  (`PAYMENT_REQUIRED`). Cancelling is always allowed.
- **Customer's "Pay for your repair"** (tracking page and My repairs):
  choose deposit or full balance, then **Pay online now** (Pesepay, shown
  first when on) or another way (details with copy buttons, the repair
  reference as payment reference). If Pesepay fails or is off, the other
  options open automatically.
- **Pesepay**: the server creates a transaction row, asks Pesepay for a
  checkout page and sends the customer there. On return (`/pay/<id>`) and on
  Pesepay's result call (`/api/pesepay/result`) the server asks Pesepay for
  the status itself, checks amount, currency and reference, and records the
  payment exactly once (method "Pesepay (online)").
  **Not yet verified against the live Pesepay API**: Pesepay offers only
  live keys, so confirm with one small real payment after saving keys. The
  protocol follows Pesepay's official SDKs and is unit-tested against a
  simulated Pesepay.
- **"I've paid"**: the customer sends method, amount and transaction
  reference (max 3 pending per repair). The shop sees these on the repair
  page and the Payments page, then **confirms** (records the payment, which
  can unlock the deposit gate) or **rejects** with a reason the customer
  sees.
- **Seen receipts**: when a customer's page has been on screen for two
  seconds, their unseen customer updates are marked seen; the shop sees
  "Seen by customer …" or "Not seen yet" under each update.
- **Returning customers**: every repair is its own ticket. The repair page
  lists the customer's other repairs, and the New repair form shows them as
  soon as an existing customer is picked.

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
│  │  ├─ dashboard/            Figures and to-do lists (Phase 6)
│  │  ├─ repairs/, customers/, devices/        Repair management (Phase 3)
│  │  ├─ parts-requests/                       Parts requests and quotations (Phase 4)
│  │  ├─ supplier/requests, quotations, profile  Supplier portal (Phase 4)
│  │  ├─ payments/                             Payments list (Phase 5)
│  │  └─ reports/, settings/                   Reports and settings (Phase 6)
│  ├─ track/[token]/           Public customer tracking page (Phase 5)
│  ├─ join/[token]/            Team invite page (Phase 6)
│  ├─ layout.tsx, not-found.tsx, globals.css   ("/" redirect is in next.config.ts)
├─ features/
│  ├─ auth/, onboarding/       Sign-in, sign-up, organisation registration
│  ├─ customers/, devices/, repairs/   Repair management
│  ├─ parts/                   Parts requests: schemas, queries, actions, quote comparison
│  ├─ suppliers/               Supplier portal: profile, quotations
│  ├─ payments/                Payments: record, void, list, balances
│  ├─ tracking/                Tracking links and the public tracking view
│  ├─ reports/                 Dashboard and report figures
│  └─ settings/                Profile, password, business details, team invites
├─ components/
│  ├─ ui/                      shadcn/ui primitives
│  ├─ forms/                   TextField, FormAlert
│  ├─ layout/                  Sidebar, nav, header, auth card, sign-out
│  └─ shared/                  PageHeader, ModulePlaceholder
├─ config/                     navigation.ts (nav + audiences), site.ts
├─ lib/
│  ├─ auth/                    session.ts (DAL), nav-access.ts, redirect.ts, types.ts
│  ├─ supabase/                client.ts, server.ts, proxy.ts, errors.ts,
│  │                           public.ts (anon, cookie-less), admin.ts (photo signing only)
│  ├─ validation/phone.ts      Zimbabwe-aware phone normalisation (E.164)
│  └─ env.ts, site-url.ts, rate-limit.ts, action-result.ts, utils.ts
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
- Payments and tracking links have no direct write grants; the token hash
  column is not readable through the API at all. Signed-out visitors can call
  exactly one function (`get_repair_tracking`); the Supabase security advisor
  lists it as an anon-callable SECURITY DEFINER function, which is
  intentional.
- Team invite tokens: only a SHA-256 hash is stored and the column is not
  readable through the API; `get_team_invite` is callable signed out (the
  advisor lists it as anon-callable SECURITY DEFINER, intentionally) and
  returns only the organisation name, city and inviter's name.
- Not yet implemented: password reset ("forgot password"), email change,
  platform-level rate limiting (only Supabase Auth's limits and the in-memory
  `/track` and `/join` limits today; note `get_repair_tracking` can also be called directly through the
  Supabase API, where only the token's unguessability protects it), cleanup
  of photo files whose database record failed to be removed (logged when it
  happens; rare).

## How the dashboard and reports work (Phase 6)

- `public.business_report(business, from, to)` and
  `public.supplier_report(supplier, from, to)` (SECURITY INVOKER, so RLS
  limits them to the caller's own records) count everything in the
  database. Dates are calendar days in Zimbabwe time; ranges up to 366 days.
- Money is grouped per currency (USD and ZiG are never added) and returned
  as decimal text; voided payments are left out; "net" = payments and
  deposits minus refunds.
- **Dashboard** (repair business): right now (open, ready for collection,
  overdue, "I've paid" to check), today, this month so far, overdue and
  waiting-for-collection lists. **Suppliers**: requests waiting for a
  quote, then requests, quotes sent, quotes won and their value for a
  chosen period.
- **Reports** (`/reports`): presets (today, 7/30 days, this/last month) or
  custom dates in the URL (shareable); repairs received/finished/collected/
  cancelled, average time to finish, per-day chart (per week past 92 days,
  with a table view), money by currency and method, top brands, parts.

## How settings and teams work (Phase 6)

- **Settings** (`/settings`, every account): your name and phone, and your
  password. Changing the password needs the current one (checked on a
  separate, cookie-less client), then logs out every other session of the
  account; this device stays logged in. Email changes are not offered yet.
- **Business details**: the owner edits them (RLS allows owners only; staff
  see them read-only). Suppliers keep using the Supplier profile page.
- **Team**: everyone in a business or supplier sees the team; only the
  owner sees email addresses (`list_team_members`). The owner creates
  invite links (`create_team_invite`): single use, valid 7 days, at most 10
  open at once. Only a hash of the token is stored, so a link is shown once;
  it can be shared by copy or WhatsApp. The owner can cancel open links and
  remove staff (access ends immediately; their past work stays). The owner
  cannot be removed.
- **Joining** (`/join/<token>`, public, rate limited, no-referrer,
  noindex): shows the business name, city and who invited them. Signed-out
  visitors sign up or log in and come straight back (business set-up is
  skipped). `accept_team_invite` refuses accounts that already have a role
  (each account has one role), and used, cancelled or expired links.
- All team changes are written to the audit log.

## Quality review (Phase 6 part 3, 2026-12-13)

- **Error and empty states**: every screen has an error page with "Try
  again" (`app/error.tsx` outside the signed-in area, `app/(app)/error.tsx`
  inside it, `app/track/[token]/error.tsx`, and `app/global-error.tsx` if the
  root layout itself fails); no error details are ever shown. "Not found"
  inside the app keeps the sidebar (`app/(app)/not-found.tsx`). Lists have
  empty states for "nothing yet" and "no matches".
- **RLS review** of the live database: all 28 tables have RLS; all 6 views
  are `security_invoker`; `anon` has no table or view privileges; writes are
  limited to listed columns; all 89 functions pin `search_path`; only 5
  functions are callable signed out, all intentionally: the 4 token-based
  customer functions (tracking page, "I've paid", Pesepay, seen receipts)
  and `get_team_invite`; server-only functions (email delivery, Pesepay
  credentials) are not callable by any user. The two read policies on
  `businesses` and on `suppliers` were merged into one each (same access,
  faster: migration `20261213120000_merge_read_policies.sql`). Supabase
  security advisor: only the intended warnings above plus "leaked password
  protection" (a paid-plan Auth setting). Performance advisor: clean.
- **Responsive check**: every page, as owner, supplier, customer, new
  account and signed out, at 360 px, 768 px and 1280 px (108 page views):
  no sideways scrolling and no error screens. Fixed on the way: the content
  area beside the sidebar widened on tablets (now `min-w-0`; the shell also
  had a `<main>` inside a `<main>`), search/filter rows and the report date
  filter now wrap, and photo tiles no longer overlap the delete button.

## Roadmap

1. **Project foundation** (done)
2. **Authentication and tenancy** (done)
3. **Repair management** (done)
4. **Parts sourcing** (done)
5. **Tracking and payments** (done)
   - 5B: customer accounts, live updates, stage-change emails, customer
     payments (Pesepay + manual + "I've paid"), deposit gate, seen
     receipts, photo viewer, previous repairs (implemented, awaiting
     testing; Pesepay needs one small live payment to verify)
6. **Reporting and quality** (done, awaiting testing)
   - Part 1: dashboard statistics and Reports with date filters
   - Part 2: settings (profile, password, business details, team invites
     by link)
   - Part 3: error/empty states, RLS review, responsive checks
7. Deployment: Vercel + production Supabase, pilot release
