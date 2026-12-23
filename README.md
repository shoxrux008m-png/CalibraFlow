# CalibraFlow

A calibration management workspace for small laboratories. Track equipment, client organizations, calibration records, certificates, and upcoming due dates in a responsive web application.

![CalibraFlow dashboard with synthetic equipment and calibration statuses](docs/dashboard.png)

## Features

- Dashboard with overdue, due-soon, and active equipment counts
- Client directory and searchable equipment register with archive and restore
- Immutable calibration history with reasoned voiding
- Private PDF certificates, short-lived download links, and equipment QR codes
- Owner, staff, and read-only client access
- Laboratory isolation through PostgreSQL row-level security and composite foreign keys
- Audit events, backup scripts, and deployment guidance

## Technology

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router |
| Backend | Supabase Auth, PostgreSQL, Storage, Edge Functions |
| Interface | CSS, Lucide icons, QR Code React |
| Testing | Node.js test runner, PGlite |
| Hosting | Cloudflare Pages configuration |

## Run locally

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

Open the address printed by Vite. Without Supabase credentials, the application runs in demo mode with synthetic data stored in the browser. The sidebar offers a read-only client preview. PDF uploads and real authentication require Supabase.

## Connect Supabase

1. Create a dedicated Supabase project and disable public sign-ups.
2. Apply the migration in `supabase/migrations` and deploy the `certificates` Edge Function using the Supabase CLI.
3. Create users and laboratory memberships through the Supabase dashboard.
4. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

The full setup, synthetic seed, live security tests, backup, restore, and Cloudflare Pages instructions are in [README.uz.md](README.uz.md).

## Verify

```sh
npm test
npm run build
```

The local suite exercises the migration in an isolated PostgreSQL instance, role and tenant boundaries, certificate ownership after equipment transfer, voiding, date boundaries, PDF validation, snapshot restoration, and page rendering. A separate opt-in script tests a deployed synthetic Supabase project.

## Security and data handling

Application tables use row-level security. Certificate uploads go through an authenticated Edge Function that validates file size, MIME type, and the PDF signature. Storage is private, and authorized users receive links valid for 60 seconds. Calibration records retain the client assigned at creation.

The demo uses synthetic records. Before handling real documents, determine consent, retention, storage region, and malware-scanning requirements. The PDF signature check does not provide malware scanning. Hosted deployment and end-to-end Supabase tests require a configured project.

## Project structure

```text
src/                   React application and domain rules
supabase/migrations/   Database schema and access policies
supabase/functions/    Authenticated certificate service
scripts/               Backup, restore, seed, and live test utilities
tests/                 Local automated tests
docs/                  Dashboard screenshot
```
