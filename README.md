# Nexora AI

An account-based business, practical learning, and personal productivity workspace built with Next.js App Router, TypeScript, PostgreSQL, and Drizzle ORM.

## Access and data integrity

- `/` shows the product overview to visitors and the private dashboard to signed-in members. `/home` is always public.
- Public browsing does not create users, sessions, business transactions, enrollments, activity, or conversations. There is no guest-account provisioning endpoint.
- `/courses` shows only published course records from PostgreSQL. Course exercises and explicitly labeled worked examples are curriculum, not customer activity. The library can be browsed without registration.
- Registration asks for the member's own name, email, password, and product choices. It creates an empty private account, preferences, and the Free subscription. It does not generate a company, customer, identity photo, sale, task, project, enrollment, or achievement.
- Sign-in, password recovery, role checks, HTTP-only sessions, and owner-scoped database queries protect private pages and APIs. Password recovery uses the saved one-time recovery code; there is no claim of email delivery or verified identity.
- Legacy temporary preview sessions cannot authenticate. User avatars display initials derived from the registered name. No fixture data is bundled into the application.

## Operational features

**Business OS:** owner-scoped inventory, supplier contacts, purchase receipts, FIFO acquisition-cost layers, stock movements, sales, operating expenses, and customer history. Financial commands are atomic and idempotent. Partial returns and cancellations retain the original sale and create dated credit documents. Gross profit means net sales less documented net COGS, not sales less operating expenses. Periods use Indian business dates (Asia/Kolkata), money uses integer paise, and unknown historical costs are never replaced with invented margins. Read [Business OS operations and costing](docs/BUSINESS_OS.md).

**Academy:** published curriculum, enrollment, instructions, worked examples, exercises, hints, and server-checked knowledge questions. Lesson completions, streaks, and course records come from saved submissions. A completion record documents activity only; it is not accreditation or independent skills verification. Community posts are visible to signed-in members only after explicit publishing approval.

**Personal workspace:** tasks, due dates, notes, projects, milestones, submissions, source references, and approved memory. Workflow runs are manual, require approval, read private records, and save a real note. No external messages or payments are sent.

**Workspace reports:** task lists, period-specific ledger totals, and learning progress are direct calculations from stored records. The document reader reads validated UTF-8 `.txt`, `.md`, or `.csv` files up to 60 KB in the browser, preserves line references, and displays matching passages. Download a report or explicitly save it as a note. The research notebook keeps user-provided references and excerpts together. It does not pretend to fetch or verify sources.

**Nexora Intelligence:** owner-scoped evidence queries calculate ledger totals, equal-window trends, inventory stock and valuation, tasks, projects, and learning progress. Live answers use a server-configured OpenAI or Anthropic adapter and are validated before display. Numerical business values come from server-rendered evidence references. Inspect saved calculation receipts and explicit estimate assumptions. A model may propose only a local task or report note; a separate owner-confirmed, idempotent approval creates it. Financial, destructive, and external actions are not exposed. Workspace sharing is opt-in, and saved history remains accessible without a provider. See [Intelligence configuration, boundaries, and testing](docs/INTELLIGENCE.md).

**Billing:** only the available Free plan is public. Paid checkout, payment collection, and external integrations are not enabled. There are no simulated purchases or upgrade confirmations. Administrators can manage the current request allowance, review support, manage catalog publication, and revoke sessions. No administrator password or account is supplied by default.

## Setup

1. Install dependencies with `npm install` and configure a server-only `DATABASE_URL`.
2. Apply the schema with `npx drizzle-kit push`.
3. Run `npx next typegen`, `npm exec tsc -- --noEmit --pretty false`, and `npm run build`.
4. Before launch, give the application its own restricted database role with `scripts/create-app-role.sql` and use it as `DATABASE_URL`; keep the owner role in `MIGRATION_DATABASE_URL` only. Until then the Netlify preflight check prints a warning about the privileged role.
5. Use the platform-managed runtime to start the deployment. `/api/health` checks PostgreSQL connectivity. Deploy behind HTTPS and arrange deployment-specific backups and monitoring.

## Testing without polluting real data

`node tests/browser-smoke.mjs` is read-only: it verifies anonymous access, published catalog navigation, registration gates, and mobile layouts without creating an account.

After a production build, `node tests/run-isolated.mjs` creates a uniquely named PostgreSQL test database and a temporary loopback test server. Integration tests run exclusively against it, including account ownership, empty new accounts, stock reconciliation, assessment checks, recovery, provider-free behavior, and registered-user browsing. The runner removes its server and database afterward. It needs database creation privileges in a development environment; do not grant those privileges to a production runtime user.

Browser checks use Playwright Chromium (`npx playwright install --with-deps chromium`). Tests that write data refuse to run directly against the main preview port. Never add test identities or transactions to a customer database.

For the grounded assistant and approval boundary, run `node tests/intelligence-contracts.mjs` after building. Both provider protocols use test-only transports in disposable databases, not simulated production replies.

Business accounting acceptance: `NEXORA_SUITE=business node tests/run-isolated.mjs` checks receiving, FIFO across layers, retry protection, original-cost returns, customer isolation, margin coverage, audit receipts, and mobile workflows in a disposable database.

## Account access, launch, and installation

Public onboarding: `/start`. Sign in at `/login`, create a private account at `/signup`, and install from `/install` on supported devices. Top-level and embedded sessions are handled separately. The app checks its HTTP-only session cookie before redirecting; registration commits user, profile, subscription, and session atomically. Recovery codes can be downloaded, safely replaced after password confirmation, and used to reset the password without pretending to send email.

The public sitemap is `/sitemap.xml`; crawler policy is `/robots.txt`; `/api/ready` checks the expected database columns without disclosing records. Netlify deployment requires a permanent authorized project and a hosted PostgreSQL database. Hosting readiness is not a completed deployment. See [Netlify launch and search ownership](docs/LAUNCH_AND_SEARCH.md) and the [sourced business development assessment](docs/BUSINESS_DEVELOPMENT.md).

`NEXORA_SUITE=access node tests/run-isolated.mjs` exercises the real account form in a cross-site embedded browser and normal mobile tab, resource limits, recovery, new-session verification, private access, clean database provisioning, and safe PWA offline behavior. It uses a disposable database and removes all temporary identities. `node tests/public-interface.mjs` remains read-only against the published preview.


## Google sign-in setup

Nexora keeps its existing email/password authentication and adds Google OAuth.

1. In Google Cloud Console, create an OAuth 2.0 Client ID with application type **Web application**.
2. Add your deployed site's origin to **Authorized JavaScript origins** (for example `https://your-domain.vercel.app`).
3. Add this exact **Authorized redirect URI**: `https://your-domain.vercel.app/api/auth/google/callback`.
4. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to your local `.env.local` and to the Vercel project's Environment Variables.
5. Deploy again. Never commit `.env.local` or paste OAuth secrets into source files.

For local testing, add `http://localhost:3000` as an authorized origin and
`http://localhost:3000/api/auth/google/callback` as an authorized redirect URI.
Set the same two OAuth environment variables in `.env.local`.

Apply the new database migration (`drizzle/20261217_google_auth.sql`) before
using Google sign-in on an existing database. If provisioning a fresh database,
the updated `deployment/fresh-schema.sql` already includes the Google subject
column. The migration is additive and preserves existing accounts.
