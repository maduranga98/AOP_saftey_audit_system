# AOP Safety Audit

Area Ownership Program safety audits for one cement plant. Auditors score each sub-area monthly on a
0–1 scale with remarks and photos. Every score below 1 becomes a corrective action, which the safety
officer closes with what was done, who fixed it and photo proof. The safety officer also manages setup,
users, the dashboard and Excel exports.

Web app (installable PWA, works offline) · React + TypeScript + Tailwind · Firebase (Auth, Firestore,
Storage, Functions, Hosting).

## Entry links

Live app: **https://safety-audit-app.web.app** (Firebase Hosting site `safety-audit-app`).

| Link | Who | Role claim |
| --- | --- | --- |
| [safety-audit-app.web.app/audit](https://safety-audit-app.web.app/audit) | Auditors | `auditor` |
| [safety-audit-app.web.app/admin](https://safety-audit-app.web.app/admin) | Safety officer | `admin` |
| [safety-audit-app.web.app/admin/setup](https://safety-audit-app.web.app/admin/setup) | New safety officer account (setup code) | - |

Every link the app hands out (Users → sign-in links, audit Share, password reset emails) uses
`VITE_APP_URL`, so it stays correct when the app runs on localhost or a preview channel.

- **Safety officers** sign in at `/admin` with **email + password** (Forgot password sends a reset email).
- **Auditors** sign in at `/audit` with **employee number + 6-digit PIN**.
  Behind the scenes `EMP1024` is the Firebase Auth user `emp1024@aop.internal`.
- There is no open sign-up. **Safety officer accounts** are created at `/admin/setup` with the setup code,
  as many times as needed (test accounts, the real safety officer, a replacement). Signed-in safety
  officers add everyone else (and other safety officers) on the Users page, which also has copyable
  sign-in links to send to staff.
- **Area owners and managers do not sign in.** Their names are typed on each sub-area (Areas → sub-area)
  and copied onto every audit and corrective action.
- Any account can be marked **Test**. The Overview flags test accounts still active so they can be
  switched off before go-live.

## Project layout

```
src/
  contexts/     AuthContext (session + role claims), ConfigContext (setup data, 2 docs)
  lib/          firebase init, identity, scoring, callables, local IndexedDB (drafts/outbox)
  components/   AppShell, SyncBar, RequireRole, pickers, UI kit
  pages/        audit/, area/, admin/, auth/
functions/src/  Cloud Functions: registerSafetyOfficer, createUser, updateUser, resetCredential, onAuditVoided
scripts/seed.mjs  import of plant setup (+ optional safety officer)
seed/aop-seed.json  areas, sub-areas, contractors, observations from the current workbook
firestore.rules, storage.rules, firestore.indexes.json
```

## Plant presentation check

Every audit has two parts: the **safety audit** and the **plant presentation check** (criteria in
`src/lib/presentation.ts`). The auditor can do them in either order, but the audit cannot be submitted until
both are complete. Each part is scored on its own (sum of scores / applicable items); the presentation score
never changes the safety audit %, and only safety audit findings raise corrective actions. Safety officers see
them separately: Audits has a Safety audit / Plant presentation switch, and the audit page has a tab for each.
Audits submitted before this feature have no `presentation` and show "-".

## Install, notifications and email

- **Install as a phone app:** the app is a PWA. In Chrome an **Install app** button appears on the sign-in page,
  the home page and in the notification panel (iPhone: Share, then Add to Home Screen). It then opens full
  screen and works offline.
- **Sign-in:** the sign-in page has a role switch (Auditor / Safety officer).
- **In-app notifications:** the bell in the header. Safety officers are notified when an audit is submitted;
  auditors when a corrective action they raised is closed.
- **Phone notifications (push):** each person turns them on in the bell panel. Needs a Web Push key:
  Firebase console, Project settings, Cloud Messaging, Web Push certificates, Generate key pair. Put it in
  `VITE_FIREBASE_VAPID_KEY` (and the GitHub secret of the same name), then redeploy hosting.
- **Email:** sent over SMTP from a plant mailbox (defaults are Microsoft 365 / Outlook).
  1. Copy `functions/.env.example` lines into `functions/.env` (`SMTP_USER`, optional `SMTP_HOST`, `MAIL_FROM`, `APP_URL`).
  2. `firebase functions:secrets:set SMTP_PASS` and paste the mailbox password (an app password if the mailbox uses MFA).
  3. `firebase deploy --only functions,firestore`
  4. Settings, Email notifications, Send test.

  Add owner and manager email addresses on each sub-area; every submitted audit is then emailed to them
  automatically. Safety officers can also press **Email** on any audit to send it to anyone. The mailbox must have
  SMTP sign-in enabled; if the Microsoft 365 tenant has switched off basic SMTP sign-in, use another SMTP
  provider or a mailbox on a tenant that allows it.

## Dashboard

`/admin` is the analytics dashboard. It reads the last 6 months of audits once (about one read per audit) and
filters by month and area in the browser; open corrective actions use a single count query. Plant figures give
every sub-area equal weight (a sub-area audited twice in a month counts as its average); voided audits are left out.

- **KPIs:** safety audit score, plant presentation score (both with change vs last month), audit coverage,
  findings, open corrective actions.
- **Charts:** 6-month trend (safety vs presentation, with the green target line) and a green / amber / red /
  not-audited split of sub-areas.
- **Marks table:** group by sub-area, area or area manager (group marks = average of audited sub-areas) and sort by
  safety marks, presentation marks, area manager, name or findings, ascending or descending. Sub-areas with no
  audit always sort last. Sub-area and area rows link to the filtered Audits list.

## Data model

| Path | Holds |
| --- | --- |
| `config/main` | Areas, sub-areas (owner/manager ids, contractors), contractor list, people directory, colour bands |
| `config/checklists` | `lists: { [subAreaId]: Observation[] }` |
| `users/{uid}` | Employee no, name, roles, active (written by functions only) |
| `audits/{auditId}` | One audit with a copy of every observation text, score, remark, photos *(phase 2)*. Also holds `presentation`: the plant presentation check (5 criteria from the PCW-H2 check sheet) with its own items and totals |
| `actions/{auditId_obsId}` | One corrective action per score below 1 *(phase 3)* |
| `notifications/{id}` | In-app notification for one user (written by functions) |
| `devices/{hash}` | Phone push token and its user (functions only) |
| `summaries/{YYYY-MM}` | Monthly roll-up for the dashboard *(phase 5)* |

All setup data is two documents, so every app open costs about 2 reads and the full checklist set is on
the device for offline audits.

## Setup

### 1. Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com).
2. Upgrade to the **Blaze** plan and add a **US$1 budget alert** (Google Cloud console → Billing →
   Budgets). Storage and Functions need Blaze; normal use stays inside the free quotas.
3. **Authentication** → Sign-in method → enable **Email/Password**.
4. **Firestore** → create database in **asia-south1** (Mumbai), production mode.
5. **Storage** → create the default bucket in **us-central1** (free quota region).
6. Project settings → add a **Web app**, copy its config.

### 2. Local setup

```bash
npm install
npm --prefix functions install
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc     # set your project id
cp .env.example .env                   # paste the web app config
```

The app uses the named Firestore database **`aop-safety-audit-system`** (see `firebase.json`). The same ID is
set in `.env` (`VITE_FIRESTORE_DATABASE_ID`), `functions/.env` (`FIRESTORE_DATABASE_ID`) and the GitHub
workflows. Change all four together if the database changes.

### GitHub Actions secrets

The hosting workflows build the app, so add these repository secrets (Settings → Secrets and variables →
Actions) with the values from `.env`: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
`VITE_FIREBASE_APP_ID`. Merges to `main` deploy hosting; rules and functions are deployed with the CLI.

### 3. Deploy rules, indexes and functions

```bash
firebase deploy --only firestore,storage,functions
```

On the first functions deploy the CLI asks for **`ADMIN_SETUP_CODE`**: choose a code of **at least 12
characters**. It is saved in `functions/.env.<project-id>` (git-ignored). Anyone with it can create a
safety officer account at `/admin/setup`, so keep it private. After 10 wrong codes in an hour the page
locks for the rest of the hour.

To change the code (e.g. at handover), edit `functions/.env.<project-id>` and run
`firebase deploy --only functions`.

### 4. Import the plant setup

Project settings → Service accounts → **Generate new private key**, save it as
`scripts/service-account.json` (git-ignored). Then:

```bash
GOOGLE_APPLICATION_CREDENTIALS=scripts/service-account.json \
npm run seed -- --project <project-id> --database aop-safety-audit-system
```

Re-running is safe: existing setup is skipped unless you pass `--force`.

### 5. Create safety officer accounts

Open `https://safety-audit-app.web.app/admin/setup`, enter name, email, password and the setup code. Tick **Test
account** for your own testing logins. Repeat for the real safety officer. (Alternatively pass
`--admin-email`, `--admin-name` and `--admin-password` to the seed script.)

### 6. Authorized domain for password reset emails

Firebase console → **Authentication → Settings → Authorized domains → Add domain** →
`safety-audit-app.web.app`. Without it, reset emails still send but their "Continue" button won't
return to the app.

### 7. Run and deploy the app

```bash
npm run dev          # local, http://localhost:5173/admin
npm run deploy       # build + firebase deploy (hosting, rules, functions)
```

### Emulators (optional)

```bash
firebase emulators:start
npm run seed -- --project demo-aop --emulator --admin-email so@example.com --admin-password password123
VITE_USE_EMULATORS=true npm run dev
```

## Build phases

- [x] **1. Foundation**: auth, roles, links, rules, user functions, PWA shell, workbook import, owner/manager assignment
- [x] **2. Auditor app**: scoring form, device drafts, photo compression, outbox sync
- [x] **3. Corrective actions**: one per score below 1, closed by the safety officer with photo proof
- [x] **4. Safety officer admin**: observation and contractor editor, audit list, view and share
- [ ] **5. Dashboard and export**: summary functions, charts, Excel export in the current layout
- [ ] **6. Site test and handover**

## Notes on the imported workbook

- 34 areas, 43 sub-areas, 29 contractors, 829 observations.
- *General administrative area*, observation 13 was blank in the workbook and was skipped.
- *Palletizer warehouse*, observation 20 was marked NA as its full score; it is imported as a normal
  observation (NA is chosen per audit).
- Sub-areas with no contractor listed: Shift room, Maintenance Stores, Old electrical room, Main Electrical Sub.
- Contractor names were normalised (e.g. "Tasma man power" → Tasma Man Power, "Aponse" → Aponsu).
  "RE" in Contractor yard is kept as written.
