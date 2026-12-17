# Dashboard

Admin dashboard of the Cleaning Plan Manager. React, Vite, TypeScript and Tailwind CSS.

## Setup

Start the [backend](../backend) first. Its `npm run setup:env` writes the `.env` file for this project too.

```bash
npm install
npm run dev     # http://localhost:5173
```

To fill in `.env` by hand, copy `.env.example`. The Supabase key is the public one, never the service key.

Sign in with `admin@cleanplan.test` and `CleanPlan-2026`. Staff accounts are turned away.

## Pages

- **Dashboard**: today's figures, the last scans as they happen, and the building itself. Every room is a
  window that is clear, foggy or dirty, depending on its state.
- **Rooms & schedules**: add and edit rooms, plan cleanings, assign staff, print or replace QR codes.
- **Proof trail**: all scans with their audit entry, overdue and missed cleanings, PDF and CSV export.
- **Reset password**: opens from the reset email, for staff as well.

## How data flows

Sign-in and live updates use Supabase directly. All other data comes from the API through TanStack Query
(`src/lib/queries.ts`). Supabase Realtime announces new scans and the affected queries reload. Without that
connection the page refreshes every 30 seconds and says so.

`npm run build` creates the production version in `dist`. `npm run typecheck` checks types.
