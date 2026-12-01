# Hajri

Attendance and salary register Android app (`app/`) and Node.js backend (`server/`) built for people who employ house workers (maid, cook, driver, nanny, guard) or business workers (shop helper, labourer, cleaner, delivery, office helper). One owner account manages all workers; workers do not log in.

## Features

- **Owner Account (PIN + Google Sign-In)**: Register or log in with mobile number + 6-digit numeric PIN (`bcryptjs` hashing, `30`-day JWT, rate-limited login) or **Continue with Google** (verified server-side against Google OAuth 2.0 via `google-auth-library`). Tokens persist securely in `expo-secure-store` on native or `localStorage` on Web. Includes explicit notice that PIN recovery is not available yet.
- **One-Tap Daily Register (`Today`)**:
  - Date header with Previous / Next arrows, calendar picker, and quick `Today` jump button.
  - Marked and pending worker counts, plus `All` / `House` / `Business` filter.
  - Large one-tap `Present`, `Half`, and `Absent` buttons per worker with instant optimistic update, automatic rollback on error, and an `Undo` bar.
  - `More` sheet for `Paid leave`, `Holiday`, `Clear`, quick money entry, or worker ledger.
  - `Mark remaining present` skips already-marked workers and weekly-off workers.
  - `Give holiday` worker picker asks for confirmation before overwriting existing marks.
- **Workers & Add/Edit Worker**:
  - Searchable active and left-workers lists displaying monthly salary (`₹1,25,000` Indian format) and next salary date.
  - Single-column form with House/Business selector, role chips + `Other`, whole-rupee salary input, cycle start day (`1–31`) with cycle preview in words (e.g. `5 Nov to 4 Dec`), `Start counting from` date picker, optional weekly off, and `Mark left`.
- **Worker Detail, Cycle Calendar & Payroll (`server/lib/salary.js`)**:
  - Cycle switcher bounded to valid employment cycles (`firstCycle` to `leftDate` / upcoming).
  - Sun–Sat register calendar with stamped letters (`P`, `½`, `A`, `L`, `H`), shaded weekly offs, tap-a-day attendance editing, and `Fill unmarked days Present`.
  - Line-by-line salary breakdown (`Expected salary` while running + earned up to today vs `Salary to pay` after cycle ends), advances and extras ledger, unmarked-days warning before payment, payment confirmation (`Cash` / `UPI` / `Bank`), negative-payable carry-forward (`Worker owes` if left), paid-cycle locking, and reopening the latest settlement.
- **WhatsApp-Friendly Salary Slip**: Shareable formatted summary via React Native `Share` (plus direct WhatsApp launcher when the worker has a mobile number saved).
- **Languages & Accessibility**: Complete **English**, **Hindi (`हिन्दी` with Mukta)**, and **Gujarati (`ગુજરાતી` with Mukta Vaani)** support, text-size toggle, minimum `48dp`/`56dp` touch targets, every screen with loading, empty (with next action), error (`Retry`), `5s` slow-server notice (`"Connecting to server. This can take about a minute."`), and `90s` request timeout.

## Tech Stack

- **Mobile App (`/app`)**: Expo (~58), React Native (JavaScript/JSX), React Navigation (Bottom Tabs + Native Stack), `expo-secure-store`, `@react-native-community/datetimepicker`, `@expo/vector-icons`, `@expo-google-fonts/mukta`, `@expo-google-fonts/mukta-vaani`, `@react-native-async-storage/async-storage`, React Native `StyleSheet` (`src/theme.js`, no UI kit).
- **Backend (`/server`)**: Node.js `22.13+`, Express, Mongoose, MongoDB Atlas, `bcryptjs`, `jsonwebtoken`, `express-rate-limit`, `helmet`, `cors`, `dotenv`, `node:test`.

## Setup

### 1. Server (`/server`)

```bash
cd server
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
```

Fill in `server/.env` with your MongoDB Atlas URI and JWT secret, then verify tests and start the API:

```bash
npm test
npm start
```

> `npm test` runs the full `node:test` salary rules and live MongoDB Atlas API/ownership suite against `hajri_test`.

### 2. Mobile App (`/app`)

```bash
cd app
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
```

Set `EXPO_PUBLIC_API_URL` in `app/.env` to your server URL (use your computer's LAN IP such as `http://192.168.1.10:4000` when testing on a real phone), then launch Expo:

```bash
npx expo start
```

## Environment Variables

| Location | Variable | Description | Example |
| :--- | :--- | :--- | :--- |
| `server/.env` | `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/hajri?retryWrites=true&w=majority` |
| `server/.env` | `JWT_SECRET` | Random secret key for signing 30-day JWTs | `replace-with-a-long-random-secret` |
| `server/.env` | `PORT` | HTTP server listen port | `4000` |
| `server/.env` | `GOOGLE_CLIENT_ID` | Comma-separated Google OAuth Client IDs (Web + Android) | `<web-id>,<android-id>` |
| `app/.env` | `EXPO_PUBLIC_API_URL` | Base URL of the Hajri backend server | `https://hajri-api.onrender.com` |
| `app/.env` | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Web Client ID for Chrome sign-in | `<web-id>.apps.googleusercontent.com` |
| `app/.env` | `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Google Android Client ID (`com.jaintulya.hajri` + SHA-1) for APK | `<android-id>.apps.googleusercontent.com` |

> Real `.env` files and `node_modules/` are excluded by the root `.gitignore`. Never commit secrets into `.env.example`.

## API Endpoints

All endpoints return JSON and format errors cleanly as `{ "message": "..." }`. All `/api/*` routes except `/api/auth/register`, `/api/auth/login`, and `/api/auth/google` require `Authorization: Bearer <token>` and isolate data strictly by the logged-in `ownerId`.

### Health
- `GET /health` — Service status, current server `Asia/Kolkata` date (`YYYY-MM-DD`), and uptime (outside `/api`).

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register an owner account (`name`, 10-digit `mobile`, 6-digit `pin`). Returns `{ token, user }`.
- `POST /api/auth/login` — Rate-limited owner login (`mobile`, `pin`). Returns `{ token, user }`.
- `POST /api/auth/google` — Verify Google `idToken` or `accessToken` against `GOOGLE_CLIENT_ID` and sign in or create the owner account. Returns `{ token, user }`.
- `GET /api/auth/me` — Fetch the authenticated owner profile.

### Workers (`/api/workers`)
- `GET /api/workers` — List owner workers (optional `?category=house|business`).
- `POST /api/workers` — Create a worker (`name`, `mobile`, `category`, `role`, `monthlySalary`, `cycleStartDay`, `startDate`, `weeklyOff`).
- `GET /api/workers/:id` — Fetch a single worker.
- `PUT /api/workers/:id` — Update worker details (locks `startDate` & `cycleStartDay` after the first settlement; prevents shrinking `startDate` past existing records).
- `POST /api/workers/:id/left` — Set `leftDate` and prune any attendance after `leftDate`.

### Daily Attendance (`/api/today`, `/api/attendance`)
- `GET /api/today?date=YYYY-MM-DD` — Workers employed on that date, their status, locked status, and daily counts (`?category=` optional).
- `PUT /api/attendance` — Mark single day (`workerId`, `date`, `status`: `present | half | absent | paid_leave | holiday`).
- `DELETE /api/attendance?workerId=...&date=YYYY-MM-DD` — Clear a single day's attendance mark.
- `POST /api/attendance/bulk` — Bulk-mark attendance (`date`, `status`, optional `workerIds` or `category`, `overwrite`, `skipWeeklyOff`) returning `previous` marks for Undo.

### Cycle, Money Entries & Settlements (`/api/workers/:id/*`, `/api/entries`, `/api/settlements`)
- `GET /api/workers/:id/cycle?date=YYYY-MM-DD` — Cycle range, day register grid, advances/extras entries, full salary calculation summary, paid state, and settlement action flags.
- `POST /api/workers/:id/entries` — Add an `advance` or `extra` whole-rupee entry (`type`, `amount`, `date`, `note`).
- `DELETE /api/entries/:id` — Delete an entry in an unpaid cycle (rejects carried-forward entries linked to a settlement).
- `GET /api/workers/:id/settlements` — List past settlements for a worker.
- `POST /api/workers/:id/settlements` — Mark the oldest unpaid cycle as paid (`cycleStart`, `method`: `cash | upi | bank`, `paidOn`), creating a carried advance on the next cycle's first day when payable is negative for an active worker.
- `DELETE /api/settlements/:id` — Reopen the latest settlement and remove any advance carried forward from it.

## Deployment

### Backend Deployment (Render / Railway / Node Host)
- Repo includes a [render.yaml](render.yaml) blueprint (`rootDir: server`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /health`).
- Environment variables: `MONGODB_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, and platform `PORT`.
- Express configures `app.set('trust proxy', 1)` for rate limiting behind reverse proxies and exposes `GET /health` for health checks.

### Android APK Preview Build (EAS)
- Android package identifier in [app/app.json](app/app.json): `com.jaintulya.hajri`
- Create an **Android** OAuth Client ID in Google Cloud Console using package `com.jaintulya.hajri` and your EAS keystore SHA-1 from `https://expo.dev/accounts/jaintulya/projects/hajri/credentials` (or `npx eas credentials -p android`), then add `GOOGLE_CLIENT_ID=<web-id>,<android-id>` on your backend and set EAS environment variables (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`).
- EAS `preview` profile in [app/eas.json](app/eas.json) builds a standalone installable `.apk`:

```bash
cd app
npx eas build -p android --profile preview
```

## Screenshots

| Screen | Placeholder |
| :--- | :--- |
| Login & Register (6-digit PIN) | `![Login and Register Screen](docs/screenshots/01-auth-placeholder.png)` |
| Today Attendance Register (1-tap + Undo) | `![Today Register Screen](docs/screenshots/02-today-placeholder.png)` |
| Workers List & Add/Edit Form | `![Workers Screen](docs/screenshots/03-workers-placeholder.png)` |
| Worker Detail Calendar & Salary Working | `![Worker Detail Screen](docs/screenshots/04-worker-detail-placeholder.png)` |
| Mark as Paid & WhatsApp Salary Slip | `![Mark as Paid and Share Slip](docs/screenshots/05-settlement-slip-placeholder.png)` |
| Settings (English / Hindi / Gujarati) | `![Settings Screen](docs/screenshots/06-settings-placeholder.png)` |
