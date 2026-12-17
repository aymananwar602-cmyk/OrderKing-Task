# Deploy

Supabase Cloud for data and sign-in, Vercel (or Render) for the API, Vercel for the dashboard, EAS for the Android app.
Do the steps in this order, because each one needs an address from the one before.

## 1. Supabase

1. Create a project. Pick a region close to the building.
2. Apply the migrations from `backend`:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote
   ```
3. **Authentication > URL Configuration**: set the site URL to the dashboard address and add
   `<dashboard address>/reset-password` to the redirect URLs. Also add
   `http://localhost:5173/reset-password` if you develop against this project.
4. **Authentication > Sessions / JWT**: set the access token expiry to `28800` seconds, one shift. The app signs
   people out when the token expires.
5. **Authentication > Email**: the built-in mail service only sends a few emails per hour. Add your own SMTP
   server before real people use it. Keep "Confirm email" on.
6. **First admin**: create an account in the mobile app, confirm the email, then run this in the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where email = '<your email>';
   ```
   Everyone else starts as cleaning staff. Rooms and schedules are added in the dashboard.

The hosted database starts empty. `npm run seed` refuses to run against it.

## 2. API on Vercel

Push this repository to GitHub. In Vercel import it, set the root directory to `backend`, keep the Fastify preset and add:

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key. Only here, never in the dashboard or the app. |
| `CORS_ORIGINS` | Dashboard address, without a slash at the end |
| `PASSWORD_RESET_REDIRECT_URL` | `<dashboard address>/reset-password` |
| `CLIENT_IP_HEADER` | `x-real-ip` |

Open `<API address>/health`. It answers `{"status":"ok"}`.

Two limits: an uploaded photo can be 4.5 MB at most, and the check for overdue rooms only runs while the API is
handling requests, so phone alerts can be late. The overdue status in the dashboard is always right. The server
below has neither limit.

### Or on Render

Render asks for a payment card, also for the free plan.

1. Push this repository to GitHub.
2. In Render choose **New > Blueprint** and pick the repository. `render.yaml` describes the service.
3. Fill in the values Render asks for:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `SUPABASE_ANON_KEY` | Publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Secret key. Only here, never in the dashboard or the app. |
   | `CORS_ORIGINS` | Dashboard address, without a slash at the end |
   | `PASSWORD_RESET_REDIRECT_URL` | `<dashboard address>/reset-password` |

4. Open `<API address>/health`. It answers `{"status":"ok"}`.

The free plan stops the service when nobody uses it. The next request then takes about a minute, and overdue
notifications pause until then. Use a paid plan for real use.

## 3. Dashboard on Vercel

Import the repository, set the root directory to `dashboard` and add:

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | API address |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable key |

Then put the final dashboard address into the API settings (`CORS_ORIGINS`, `PASSWORD_RESET_REDIRECT_URL`) and into the
Supabase URL configuration.

## 4. Mobile app

```bash
cd mobile
npx eas-cli login
npx eas-cli init
npx eas-cli env:create --environment preview --name EXPO_PUBLIC_API_URL --value <API address> --visibility plaintext
npx eas-cli build --profile preview --platform android
```

The result is an APK that installs directly on a phone.

## Develop against the hosted project

Put the project URL and the publishable key into `backend/supabase/hosted.json`, then run `npm run dev`. It
writes the `.env` files, opens `backend/.env` and waits until you have saved the secret key there. Docker is not
needed. To use a local Supabase instead, run `npm run setup -- --local` first.

## Before real people use it

- Check that the API address, the dashboard and the app all use HTTPS.
