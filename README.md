# Hajri

Attendance and salary register app for employers managing house workers (maid, cook, driver, nanny, guard) and business workers (shop helper, labourer, cleaner, delivery, office helper). Workers do not log in; one owner manages all workers, marks daily attendance in one tap, records advances and extras, tracks salary cycles, settles payments, and shares WhatsApp-friendly salary slips.

## Features

- **Guest Mode & Local Device Storage (Default)**: Opens directly into the daily register without any login wall, saving all workers, attendance, advances, extras, and payments locally on the phone (`@react-native-async-storage/async-storage`) so it works completely offline.
- **Optional Cloud Backend & Owner Auth (`/server`)**: Express + Mongoose API with **Google Sign-In** (`POST /api/auth/google`) and **Mobile + 6-digit PIN** (`bcryptjs` hashed PINs, 30-day JWTs, rate-limited login) when `EXPO_PUBLIC_USE_REMOTE_SERVER=true` is enabled.
- **One-Tap Daily Register (`Today`)**: Date navigation with Prev/Next arrows and calendar picker, live marked/pending counts, All / House / Business filter, one-tap **Present / Half / Absent**, **More** sheet for **Paid leave / Holiday / Clear**, **Mark remaining present** (never overwrites existing marks and skips weekly-off workers), **Give holiday** worker picker with overwrite confirmation, instant optimistic updates with rollback on error, and an **Undo** bar.
- **Worker Management (`Workers` & `Add/Edit Worker`)**: Searchable active and left-workers lists showing monthly salary and next salary date; single-column Add/Edit form with House/Business toggle, role chips + Other, whole-rupee salary input, cycle start day (`1–31`) with cycle range preview, `Start counting from` date picker, optional weekly off, and **Mark as left**.
- **Worker Detail & Register Calendar**: Cycle switcher, continuous Sun–Sat register calendar with stamped letters (`P`, `½`, `A`, `L`, `H`), shaded weekly offs, tap-a-day attendance editing, `32sp` bold salary summary (`Expected salary` while running vs `Salary to pay` after cycle end, or `Worker owes`), line-by-line working breakdown, advance/extra entries, Rule 8 unmarked-days warning before payment, past payments history, and reopening only the latest settlement.
- **Mark as Paid**: Payment confirmation with Cash / UPI / Bank method selection, payment date picker, and automatic negative-payable carry-forward (or `Worker owes` if left).
- **WhatsApp-Friendly Salary Slip**: Shareable plain-text salary breakdown via React Native `Share`.
- **Languages**: Full **English**, **Hindi (`हिन्दी`)**, and **Gujarati (`ગુજરાતી` with Mukta Vaani)** support.
- **Offline & Cold-Start Resilience**: Slow-server notice after 5 seconds (`"Connecting to server. This can take about a minute."`), 90-second abort timeout, pull-to-refresh, and Retry states with zero crashes when offline.

## Repository Structure

```text
hajri/
├── app/                # Expo React Native Android app (JavaScript)
│   ├── src/
│   │   ├── api/        # Fetch client (5s slow notice, 90s timeout)
│   │   ├── components/ # Shared UI components and modals
│   │   ├── context/    # AuthContext and LanguageContext
│   │   ├── navigation/ # Native stack + bottom tabs
│   │   ├── screens/    # Register, Login, Today, Workers, Form, Detail, MarkPaid, Settings
│   │   ├── utils/      # Indian rupee formatting, UTC date helpers, salary slip builder
│   │   ├── strings.js  # English, Hindi, Gujarati strings
│   │   └── theme.js    # Paper-register theme tokens and Mukta / Mukta Vaani font weights
│   ├── app.json        # Android package com.jaintulya.hajri
│   ├── eas.json        # Preview APK build profile
│   └── .env.example
├── server/             # Node 22.13+ Express + Mongoose API (JavaScript)
│   ├── lib/            # dates.js (UTC + Asia/Kolkata), salary.js (rules 1–13), validators.js
│   ├── middleware/     # JWT auth middleware
│   ├── models/         # User, Worker, Attendance, Entry, Settlement
│   ├── routes/         # auth, workers, today, attendance, workerFinance, entries, settlements
│   ├── tests/          # node:test unit & integration suites
│   ├── app.js          # Express app (trust proxy = 1, GET /health, /api router)
│   ├── index.js        # Server entrypoint
│   └── .env.example
├── render.yaml         # Render web service blueprint for /server
└── .gitignore
```

## Setup

### Mobile App (`/app` - Works Offline Out of the Box)

```powershell
cd app
npm install
npx expo start
```

Scan the QR code in Expo Go on your Android phone. Everything saves locally on your device.

### Optional Backend (`/server` for Cloud Sync & Auth)

Requirements: Node.js `22.13+` and a MongoDB database (local MongoDB or MongoDB Atlas).

```powershell
cd server
npm install
copy .env.example .env
```

Edit `server/.env` with your values, then test or start the server:

```powershell
npm test
npm start
```

To connect the app to the remote server instead of local storage, copy `app/.env.example` to `app/.env` and set `EXPO_PUBLIC_USE_REMOTE_SERVER=true` and `EXPO_PUBLIC_API_URL`.

## Environment Variables

### Server (`server/.env`)

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `PORT` | No (default `4000`) | Port the Express server listens on | `4000` |
| `MONGODB_URI` | Yes | MongoDB Atlas or local MongoDB URI | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/hajri` |
| `JWT_SECRET` | Yes | Secret key used to sign 30-day JWT tokens | `long-random-secret` |
| `GOOGLE_WEB_CLIENT_ID` | Optional | Google OAuth Web Client ID for verifying Google Sign-In tokens | `123-abc.apps.googleusercontent.com` |
| `GOOGLE_ANDROID_CLIENT_ID` | Optional | Google OAuth Android Client ID for verifying Google Sign-In tokens | `123-xyz.apps.googleusercontent.com` |

### App (`app/.env`)

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Yes | Base URL of the Hajri backend server | `https://hajri-api.onrender.com` |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Optional | Android OAuth Client ID (`com.jaintulya.hajri`) for Continue with Google | `123-xyz.apps.googleusercontent.com` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Optional | Web OAuth Client ID for Continue with Google | `123-abc.apps.googleusercontent.com` |

## API Endpoints

Health check (outside `/api`):
- `GET /health` — Returns `{ status, today, dbConnected }`

Authentication (`/api/auth`):
- `POST /api/auth/register` — Create owner account (`name`, `mobile`, `pin`), returns `{ token, user }`
- `POST /api/auth/login` — Rate-limited login (`mobile`, `pin`), returns `{ token, user }`
- `POST /api/auth/google` — Verify Google `idToken` / `accessToken` and return `{ token, user }`
- `GET /api/auth/me` — Authenticated owner profile (Bearer token required)

All endpoints below require `Authorization: Bearer <token>` and filter every query by the logged-in `ownerId`:

Workers (`/api/workers`):
- `GET /api/workers` — List owner's workers (optional `?category=house|business&search=...`)
- `POST /api/workers` — Add a worker
- `GET /api/workers/:id` — Get worker details
- `PUT /api/workers/:id` — Update worker (`startDate` and `cycleStartDay` locked after first settlement)
- `POST /api/workers/:id/left` — Record worker's leaving date (`leftDate`)

Daily Register & Attendance:
- `GET /api/today?date=YYYY-MM-DD` — Active workers on `date`, their attendance status, weekly-off status, cycle lock state, and counts
- `PUT /api/attendance` — Mark single worker attendance (`workerId`, `date`, `status`)
- `DELETE /api/attendance` — Clear attendance mark (`workerId`, `date` via query or JSON body)
- `POST /api/attendance/bulk` — Bulk mark (`date`, `status`, optional `workerIds`, `category`, `overwrite`, `skipWeeklyOff`)

Cycles, Money Entries & Settlements:
- `GET /api/workers/:id/cycle?date=YYYY-MM-DD` — Cycle bounds, day-by-day register, entries, salary summary, and payment/reopen flags
- `POST /api/workers/:id/entries` — Add an `advance` or `extra` entry (`amount`, `date`, `note`)
- `DELETE /api/entries/:id` — Delete an entry in an unpaid cycle (carried-forward advances require reopening the settlement)
- `GET /api/workers/:id/settlements` — List worker's settled cycles
- `POST /api/workers/:id/settlements` — Mark the oldest unpaid cycle as paid (`cycleStart`, `method`, `paidOn`)
- `DELETE /api/settlements/:id` — Reopen the latest settlement and remove any carried-forward advance

## Deployment

### Backend on Render
1. Push this repository to GitHub (`.gitignore` excludes `.env` and `node_modules`).
2. Create a new Render Web Service (or Blueprint using [render.yaml](render.yaml)) with root directory `server`, build command `npm install`, start command `npm start`, and health check path `/health`.
3. Set `MONGODB_URI` (MongoDB Atlas) and `JWT_SECRET` in Render environment variables.

### Android APK with EAS Build
1. Install EAS CLI and log in:
   ```powershell
   npm install -g eas-cli
   eas login
   ```
2. Set `EXPO_PUBLIC_API_URL` in your EAS environment / `app/.env` to your deployed HTTPS backend URL.
3. Build the installable preview APK from `app/`:
   ```powershell
   cd app
   eas build -p android --profile preview
   ```

## Screenshots

| Today Register | Workers List | Worker Calendar & Salary | Mark as Paid |
| --- | --- | --- | --- |
| ![Today Register](docs/screenshots/today.png) | ![Workers List](docs/screenshots/workers.png) | ![Worker Detail](docs/screenshots/worker-detail.png) | ![Mark as Paid](docs/screenshots/mark-paid.png) |
