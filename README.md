# Cleaning Plan Manager

A cleaning counts only when someone stands in the room and scans its QR code. This repository holds the
whole system: a phone app for cleaning staff, the API, and a dashboard for admins.

| Folder | What it is | Built with |
| --- | --- | --- |
| [`/mobile`](mobile) | App for cleaning staff, works offline | Expo SDK 58, React Native, TypeScript |
| [`/backend`](backend) | REST API, database migrations, seed data | Fastify 5, Zod, Supabase, TypeScript |
| [`/dashboard`](dashboard) | Admin dashboard | React, Vite, Tailwind CSS 4, TypeScript |

## Live

- Dashboard: https://order-king-task.vercel.app
- API: https://cleaning-plan-api.vercel.app ([docs](https://cleaning-plan-api.vercel.app/docs))
- Mobile app: `npm run phone`, then scan the code with Expo Go

After a change, `npm run deploy:api` and `npm run deploy:dashboard` publish it.

## Videos

- Walkthrough (4 to 5 minutes): _add link_
- Strength showcase (2 to 3 minutes): _add link_

## Run everything

You need Node.js 22 or newer, Docker Desktop (running), and Expo Go on your phone.

**One command**, from this folder:

```bash
npm run dev
```

It installs everything, starts Supabase, connects the projects, adds test data, and opens the dashboard and a
browser preview of the mobile app. In VS Code, **Terminal > Run Build Task** (Ctrl+Shift+B) does the same with
a separate terminal for each project.

**By hand:**

```bash
# 1. Database and API
cd backend
npm install
npm run db:start      # starts local Supabase and applies the migrations
npm run setup:env     # writes .env for all three projects
npm run seed          # rooms, schedules, staff and a week of scans
npm run dev           # http://localhost:4000, API docs at /docs

# 2. Dashboard, in a second terminal
cd dashboard
npm install
npm run dev           # http://localhost:5173

# 3. Mobile app, in a third terminal
cd mobile
npm install
npx expo start        # scan the code with Expo Go, phone and computer on the same Wi-Fi
```

The local Supabase uses its own ports (44320 to 44330), so it can run next to your other projects.

To put it online, follow [DEPLOY.md](DEPLOY.md).

## Test accounts

**Live project.** It holds demo data: 13 rooms on 2 floors with schedules, and a week of scans with one missed
cleaning (Meeting room Delta, 15 December 2026). The passwords come with the submission, not in this repository.

| Role | Email | Where |
| --- | --- | --- |
| Admin | `pexabo9492@daastore.com` | [Dashboard](https://order-king-task.vercel.app) |
| Cleaning staff | `nivabe7070@keyoils.com` | Mobile app |

**Local database**, filled by `npm run seed`:

| Role | Email | Password | Where |
| --- | --- | --- | --- |
| Admin | `admin@cleanplan.test` | `CleanPlan-2026` | Dashboard |
| Cleaning staff | `staff@cleanplan.test` | `CleanPlan-2026` | Mobile app |

## Try the main flow

1. Open **Rooms & schedules** in the dashboard and keep a QR code of one of the staff member's rooms on screen.
   Pick one whose window is open now, for example the Kitchen between 14:00 and 20:00.
2. Sign in to the app as staff, then switch the phone to airplane mode.
3. Scan the code and confirm. The room turns clean with a "Pending sync" badge.
4. Switch airplane mode off. The badge disappears by itself and the dashboard shows the scan.
5. Open **Proof trail**, filter by that room and export the PDF.

## How it works

**One path for every scan.** The app writes each scan to the phone before it sends it, also when it is
online. The scan ID is created on the phone and is the primary key in the database, so sending the same
scan twice can never create a second cleaning.

**One source for due, done and overdue.** A single SQL function expands schedules into planned cleanings
and matches them with scans. The app, the dashboard, the reports and the notifications all read from it.

**A log that notices changes.** A database trigger writes an audit entry for each scan. Every entry
contains the hash of the one before it and a snapshot of the scan, so a changed, removed or inserted
record breaks the chain. `GET /audit/verify` recomputes it.

**Two locks on the data.** The API checks the role in the JWT, then queries the database as that user, so
row level security applies as well. Staff cannot read QR tokens at all, which means nobody can fetch a
code and "scan" a room from home.

## What is covered

Everything in the brief, plus the three bonus points: live updates with Supabase Realtime, push
notifications for overdue rooms, and dark and light themes in both apps.
