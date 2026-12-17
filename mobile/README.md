# Mobile app

App for cleaning staff. Expo SDK 58, React Native and TypeScript.

## Setup

Start the [backend](../backend) first. Its `npm run setup:env` writes the `.env` file with your computer's
network address.

```bash
npm install
npx expo start
```

Open it with Expo Go on a phone in the same Wi-Fi, then sign in with `staff@cleanplan.test` and
`CleanPlan-2026`.

**"No connection to the server"?** Open `http://<your computer's address>:4000/health` in the phone's
browser. If that does not load, allow Node.js through the Windows firewall for private networks, and check
the address in `.env`. Restart Expo after changing `.env`.

## Offline scans

1. The scan is written to the phone with its own ID and the time of scanning (`src/lib/scan-queue.ts`).
2. The app sends the queue when the connection returns, when it comes to the foreground, and every 20
   seconds while something is waiting.
3. The server stores each ID once, so a retry after a lost answer is harmless.
4. Photos follow after their scan. A scan that the server refuses for good, for example because the QR code
   was replaced, shows up in History with the reason.

Scans belong to the person who made them. They stay on the phone after signing out and are sent when that
person signs in again.

## Session

The JWT is kept in Expo SecureStore. When it expires, the app signs out by itself. While the phone is
offline this waits until the connection is back, because nobody could sign in again in a basement without
network, and the cleaning would be lost.

## Push notifications

The app and the backend are ready for alerts about overdue rooms, but Expo Go on Android cannot receive
remote notifications. To try them:

1. Run `npx eas-cli init`. It adds your project ID to `app.json`.
2. For Android, add Firebase credentials as described in the Expo documentation.
3. Create a development build with `npx eas-cli build --profile development` and install it.

## Scripts and structure

`npm test` checks the offline queue, the status rules and QR parsing. `npm run typecheck` checks types.

```
src/
  app/          screens, one file per route
  components/   glass panels, window panes, buttons, fields
  lib/          API client, session, scan queue, sync, theme
test/           rules that must hold offline
```
