# Hajri

Offline-first attendance and salary register Android app for employers managing house workers (maid, cook, driver, nanny, guard) and business workers (shop helper, labourer, cleaner, delivery, office helper).

Runs completely in **Guest Mode** with **no login wall** and **all data saved locally on the device** (`@react-native-async-storage/async-storage`).

## Features

- **No Login Required**: Opens directly into the daily attendance register as a Guest. Everything stays on your phone and works offline.
- **One-Tap Daily Register (`Today`)**: Date navigation with Prev/Next arrows and calendar picker, live marked/pending counts, All / House / Business filter, one-tap **Present / Half / Absent**, **More** sheet for **Paid leave / Holiday / Clear**, **Mark remaining present** (never overwrites existing marks and skips weekly-off workers), **Give holiday** worker picker with overwrite confirmation, instant optimistic updates, and an **Undo** bar.
- **Worker Management (`Workers` & `Add/Edit Worker`)**: Searchable active and left-workers lists showing monthly salary and next salary date; single-column Add/Edit form with House/Business toggle, role chips + Other, whole-rupee salary input, cycle start day (`1–31`) with cycle range preview, `Start counting from` date picker, optional weekly off, and **Mark as left**.
- **Worker Detail & Register Calendar**: Cycle switcher, continuous Sun–Sat register calendar with stamped letters (`P`, `½`, `A`, `L`, `H`), shaded weekly offs, tap-a-day attendance editing, `32sp` bold salary summary (`Expected salary` while running vs `Salary to pay` after cycle end, or `Worker owes`), line-by-line working breakdown, advance/extra entries, unmarked-days warning before payment, past payments history, and reopening the latest settlement.
- **Mark as Paid**: Payment confirmation with Cash / UPI / Bank method selection, payment date picker, and automatic negative-payable carry-forward (or `Worker owes` if left).
- **WhatsApp-Friendly Salary Slip**: Shareable plain-text salary breakdown via React Native `Share`.
- **Languages**: Full **English**, **Hindi (`हिन्दी`)**, and **Gujarati (`ગુજરાતી` with Mukta Vaani)** support.

## Repository Structure

```text
hajri/
├── app/                # Expo Go React Native app (JavaScript + JSX)
│   ├── App.jsx         # Root app entry component with Mukta fonts
│   ├── index.js        # Expo root component registration
│   ├── src/
│   │   ├── api/        # On-device request wrapper (client.js)
│   │   ├── components/ # Shared UI components and modals (*.jsx)
│   │   ├── context/    # LanguageContext.jsx (persisted in AsyncStorage)
│   │   ├── local/      # UTC date math, all 13 salary rules, AsyncStorage persistence
│   │   ├── navigation/ # Native stack + bottom tabs (RootNavigator.jsx)
│   │   ├── screens/    # Today, Workers, Form, Detail, MarkPaid, Settings (*.jsx)
│   │   ├── utils/      # Indian rupee formatting, date helpers, salary slip builder
│   │   ├── strings.js  # English, Hindi, Gujarati strings
│   │   └── theme.js    # Paper-register theme tokens and Mukta / Mukta Vaani fonts
│   ├── app.json        # Expo Go config (Hajri, Android package com.jaintulya.hajri)
│   └── package.json
└── .gitignore
```

## Setup & Run in Expo Go

```powershell
cd app
npm install
npx expo start --go
```

Install **Expo Go** on your Android or iPhone, make sure both your PC and phone are on the same Wi-Fi (or run `npx expo start --go --tunnel` if on different networks), and scan the QR code printed in the terminal.
