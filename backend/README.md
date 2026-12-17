# Backend

REST API for the Cleaning Plan Manager, together with the Supabase migrations and seed data.

## Setup

You need Node.js 22 or newer and Docker Desktop.

```bash
npm install
npm run db:start     # local Supabase with all migrations
npm run setup:env    # writes .env here, in /dashboard and in /mobile
npm run seed         # test accounts, 12 rooms on 2 floors, a week of scans with one missed cleaning
npm run dev          # http://localhost:4000
```

- API documentation: http://localhost:4000/docs
- Supabase Studio: http://127.0.0.1:44323
- Emails, such as password resets: http://127.0.0.1:44324

`setup:env` keeps existing `.env` files. Use `npm run setup:env -- --force` to overwrite them, for example
when your computer's network address has changed. To fill them in by hand, copy `.env.example` to `.env`
and take the keys from `npx supabase status`.

To start over with fresh data, run `npm run db:reset`, then `npm run seed`. Seed again on the day of a
demo, so that "today" has scans.

### Ports

This project uses ports 44320 to 44330 instead of the Supabase defaults, so it runs next to any other local
Supabase project without touching it. Change them in `supabase/config.jsonc`, then run
`npm run setup:env -- --force`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the API and restarts it on changes |
| `npm run build`, `npm start` | Compiles and runs the production version |
| `npm test` | Runs the tests against the local Supabase |
| `npm run typecheck` | Checks types |
| `npm run db:start`, `db:stop`, `db:reset` | Controls the local Supabase |

## Routes

Errors always look like `{ "statusCode": 404, "error": "Not Found", "message": "Room not found" }`.

| Route | Access | |
| --- | --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/forgot-password` | Public | |
| `GET /auth/me` | Signed in | Profile with role |
| `GET /rooms/my` | Signed in | Today's rooms with status |
| `GET /rooms`, `POST /rooms`, `PATCH /rooms/:id` | Admin | `regenerate_qr: true` replaces the code |
| `POST /rooms/:id/schedules`, `PATCH /schedules/:id` | Admin | |
| `POST /scans`, `POST /scans/sync` | Signed in | Idempotent on `scan_id` |
| `POST /scans/:id/photo` | Signed in | Own scans only |
| `GET /scans/my` | Signed in | Paginated |
| `GET /scans` | Admin | Filter by room, staff and period |
| `GET /reports/overdue`, `GET /reports/proof` | Admin | Proof as PDF or CSV |
| `GET /audit/verify` | Admin | |
| `GET /reports/summary`, `GET /staff` | Admin | Added for the dashboard |
| `POST /push-tokens`, `DELETE /push-tokens` | Signed in | Added for push notifications |

## Structure

```
src/
  config/     environment variables, checked at start
  lib/        Supabase clients, errors, shared schemas
  plugins/    authentication and error handling
  modules/    routes, with a service where there is more than a query
  jobs/       overdue push notifications
scripts/      seed and setup
supabase/     config and migrations: schema, functions, security
test/         API, security and notification tests
```

## Decisions worth knowing

- **Role in the JWT.** The role lives in `app_metadata.role`, which users cannot edit. A trigger copies it
  from `profiles`, and anything other than `admin` counts as staff. A changed role applies from the next
  token, so after promoting someone, have them sign in again.
- **Making someone an admin.** Registration always creates staff. Change `role` in the `profiles` table in
  Supabase Studio.
- **Service role.** Used for three things only: QR tokens on admin routes, the private photo bucket, and
  background jobs. Everything else runs as the signed-in user.
- **Matching a scan with the plan.** A scan counts for a planned cleaning from 30 minutes before its window
  opens. After the window closes it counts as late. Any other scan of the room is stored as extra.
- **Anyone can cover for a colleague.** The QR code proves presence, so staff may confirm a room that is
  assigned to someone else. The proof shows who really scanned it.
- **Time zone.** Windows are wall-clock times in `app_settings.timezone`, which is `Africa/Cairo`.

## Known limits

- A cleaning window cannot cross midnight.
- Changing the time or the person of a schedule also changes how its past missed cleanings are shown.
  Confirmed scans never change.
- The PDF uses a Latin font. Use the CSV export for rooms or people with Arabic names.
