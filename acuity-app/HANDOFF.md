# Acuitas™ — Technical Handoff Guide
**Behavioral Health Acuity Intelligence — inpatient to outpatient, powered by AcuiScale™**

---

> ### Start here (IT / Innovations)
> Three sections cover everything needed to bring Acuitas in-house:
> 1. **[Moving Acuitas to your internal GitHub](#moving-acuitas-to-your-internal-github)** — one copy-paste block of commands.
> 2. **[Going service-line wide: the shared database](#going-service-line-wide-the-shared-database)** — what to connect so every unit sees the same live data. **Google Cloud is not permitted at this health system**, so this section covers the approved-database path: the **Acuitas data service**, built and tested on Microsoft SQL Server and PostgreSQL.
> 3. **[Day-one checklist](#day-one-checklist)** — the whole job on one page, in order.
>
> Moving, building, hosting, evaluation, single sign-on and the shared database need no source code changes; every setting lives in `.env.production` (made from the commented template `.env.example`) and in the data service's application settings (`api/README.md`).
>
> For the security review, `docs/security/` holds the architecture, data inventory, access model, threat model, dependency scan, software bill of materials and accessibility results.

---

## What Is This

Acuitas™ is a real-time, predictive behavioral health acuity dashboard. It allows charge nurses and clinical staff to:
- Log shift acuity data per unit (census, points, staffing)
- View color-coded acuity status across an entire region
- Score patient acuity using the built-in AcuiCalc™ calculator
- Track staff deployments
- Generate trend reports
- **See where every unit is heading** over the next several shifts, with prediction ranges
- **Get a specific, ranked deployment plan** — who to move, from where, to where, and what it buys
- **Forecast census and volume** against nursing-driven caps before a unit runs over
- **Test what-if scenarios** — bed closures, call-outs, acuity surges — before they happen
- **Close the loop** — record the plans they act on, and see whether they were followed, whether they worked, and what they saved (Outcomes & ROI)
- **Forecast ED boarding** against the region's open beds, and **predict safety-event risk** by unit (Capacity & Safety)
- **Screen intensive outpatient (IOP) referrals** with AcuiStep™: eligibility, the right track, intake tasks and program census
- **Screen and route outpatient referrals** with AcuiPath™: two-tier screening, clinic and attending-vs-resident routing, a discharge bridge tracked against 7- and 30-day follow-up, PHQ-9 / GAD-7 measurement-based care, and placement outcomes
- Work under **role-based access** with a **hash-chained audit log**, and import census from the EHR via **FHIR R4**

The application is a **React single-page app** that builds to plain static files (HTML, CSS, JavaScript). It requires no application server — only a web server capable of serving static files.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend framework | React 18 + Vite 5 |
| Language | JavaScript (ES2022) |
| Styling | Inline styles (no CSS framework) |
| Shared database | Optional. **Acuitas data service** (`api/`) on Microsoft SQL Server, Azure SQL or PostgreSQL — see [the shared database](#going-service-line-wide-the-shared-database). Google Cloud Firestore remains as a reference option only |
| Build output | Static HTML/CSS/JS |
| Node.js required | v18 or higher, v20 recommended (build-time only) |

---

## Quick Start — Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start development server
npm run dev
# App available at http://localhost:5173/<base-path>/

# 3. Run the test suite (449 tests: forecasting, optimization, screening, outcomes,
#    follow-up, cost, capacity, safety, roles, audit chain, FHIR, and UI rendering)
npm test

# 4. Build for production
npm run build
# Output goes to ../acuity/ for the public site; set ACUITAS_OUT_DIR=dist
# in .env.production for an internal copy (see .env.example)
```

---

## Production Deployment

The build output is a folder of static files. Deploy them to any static file host:

- **Nginx / Apache** — copy build output to your web root
- **IIS** (Windows Server) — copy to wwwroot, enable SPA fallback
- **S3-compatible object storage** — enable static website hosting
- **Internal CDN / portal** — upload the files

### Important: Base Path

The base path is the URL path the app is served from. It is set in
`.env.production`, not in code:

```bash
ACUITAS_BASE=/            # app has its own hostname, e.g. https://acuitas.yourhospital.org/
ACUITAS_BASE=/acuitas/    # app sits under a path, e.g. https://intranet.yourhospital.org/acuitas/
```

With nothing set, it defaults to `/acuity/` — the public demonstration site. A
wrong base path shows as a blank page with every asset returning 404.

No server-side rewrite rules are needed: the app has a single page and no
client-side routes.

---

## Moving Acuitas to your internal GitHub

The developer provides Acuitas as a release package, `Acuitas-1.1-Release.zip`,
holding `acuitas-1.1.bundle` (a git repository in a single file),
`Acuitas-1.1-source.zip` (the same
source as plain files) and this guide. Either one gives Acuitas a repository of its own on
your internal GitHub (GitHub Enterprise, or any git server: GitLab, Azure
DevOps and Bitbucket take the same commands).

**Before you start:** create an **empty** repository on your internal git
server (no README, no license), for example `acuitas`. You need git and
Node.js 20 on the machine you run this from.

### Option A — from the git bundle (recommended)

Copy, paste, and replace the one URL on the last line:

```bash
git clone acuitas-1.1.bundle acuitas
cd acuitas
git push https://<your-internal-git>/<org>/acuitas.git main
```

That is the whole move. The internal repository now holds Acuitas with the app
at its root.

> If a fresh clone of the internal repository comes back empty, the server's
> default branch is still `master`: set the repository's default branch to
> `main` in its settings. GitHub, GitLab and Azure DevOps normally adopt the
> first branch pushed, so most servers need nothing.

### Option B — from the ZIP

Unzip `Acuitas-1.1-source.zip`, and from inside the folder:

```bash
git init -b main
git add .
git commit -m "Acuitas 1.1"
git push https://<your-internal-git>/<org>/acuitas.git main
```

### After the move — build it once to prove it works

```bash
git clone https://<your-internal-git>/<org>/acuitas.git
cd acuitas
cp .env.example .env.production    # leave it as-is for a first test build
npm ci
npm test                           # 449 tests should pass
npm run build                      # the site is now in dist/
```

`dist/` is the whole application: about 1 MB of static files. Copy it to any
internal web server — IIS, Nginx, Apache, Azure Static Web Apps, or an existing
intranet host. There is no application server, no runtime, and nothing to
install on the web server.

The included workflow (`.github/workflows/build.yml`) now runs the tests and
builds the site on every push, and keeps the built site as a downloadable
artifact. To have it build your real configuration, save the contents of your
`.env.production` as a repository secret named `ACUITAS_ENV`.

> Keep `.env.production` out of the repository; `.gitignore` already does.
> Its values identify your database project, and they belong in the build
> secret, not in the code history.

---

## Going service-line wide: the shared database

Out of the box Acuitas keeps its data in each browser ("local mode"). That
is right for a demo or training, but each person sees only their own entries.
For a whole service line, every unit, supervisor and clinician must read and
write the **same** data, live. That is the one thing to connect: a **shared
database**, plus **sign-in** so the database knows who each person is.

The "memory" Acuitas needs is this database. It does not need server RAM,
an application server or a data warehouse.

### Google Cloud is not permitted here

Acuitas originally shipped with one shared-database connection, **Google Cloud
Firestore**. This health system does not allow Google products for storage, so
Acuitas now includes its own route to the organization's database:

- **Evaluation and training need nothing.** Local mode keeps everything in the
  browser and opens no database connection.
- **Shared data uses the Acuitas data service** (`api/`). It is a small web API
  in front of the organization's **Microsoft SQL Server, Azure SQL or
  PostgreSQL** database. It runs as the API of an Azure Static Web App (with
  Microsoft Entra ID sign-in), as an Azure Function App, or as a Node.js server
  on-premises behind the organization's sign-in proxy.
- **No Google service is contacted.** Data-service builds contain no Firebase
  code, and the typefaces are bundled with the app instead of loading from
  Google Fonts.

### What the data service provides

| | |
|---|---|
| Database | Microsoft SQL Server 2016+, Azure SQL Database, or PostgreSQL 12+. Two tables and a sequence (`api/sql/`) |
| Sign-in | Microsoft Entra ID through Azure Static Web Apps, or any identity-aware proxy. The service never handles passwords |
| Roles | Directory groups map to Acuitas roles at sign-in. A signed-in user with no mapped group is a Viewer |
| Access rules | `firestore.rules`, ported line for line and checked on the server on every read and write (`api/src/core/rules.js`) |
| Audit log | Append-only in the service, in a database trigger and through least-privilege grants, and kept as one strict hash-chained sequence |
| Calibration | AcuiCalc™ calibration versions are append-only: a save adds exactly one version and can never alter an earlier one |
| Live updates | Each screen checks for changes every 4 seconds; your own saves appear at once |
| Tested on | Microsoft SQL Server 2022 and PostgreSQL 16, with the same behavior suite that runs in `npm test`, plus two-user browser tests on each |

Each collection listed under [Database / Backend](#database--backend) is stored
as rows of `(collection, id, JSON)`, so every feature, test and the audit chain
work as they do in local mode.

**Compliance.** The inpatient board holds only shift-level numbers (points,
staff, census) and no patient-level data. The outpatient modules (AcuiPath and
AcuiStep) hold screening scores, discharge dates and outcomes for each case,
labelled with a case or referral number, never a name or MRN. Because a referral
number can be traced back to a patient, have the privacy office decide how to
classify that data. The simplest course is to place the database inside the
controls the organization uses for PHI: encryption at rest, TLS in transit, the
standard backup policy, and an Azure subscription covered by the organization's
BAA with Microsoft. See `docs/security/`.

### Steps

Follow `api/README.md`:
1. Run the schema script and create a least-privilege login.
2. Choose hosting (Static Web Apps with Entra ID, or your own server behind a
   sign-in proxy).
3. Set the application settings.
4. Build the app with `VITE_BACKEND=api`.

Then run the "Confirm it works" checks in the day-one checklist.

### How big does it get?

Small. A shift entry is about 1 KB. A 10-unit service line logging two shifts
a day creates about 7,300 entries a year, roughly 7 MB, and with deployments,
the audit log, AcuiPath and AcuiStep records the total stays well under 100 MB a year.
No capacity planning is needed.

The load is driven by **reads**, not storage: each time someone opens Acuitas
it loads the shared history. Any database tier the organization already runs is
ample; a single small PostgreSQL or SQL Server instance covers a service line.

### Reference only: the built-in Google Cloud Firestore option

> **Not permitted at this health system.** Kept for reference, and for any
> organization that does allow Google Cloud. With Firestore, shared use works
> with no code changes.

#### What to connect

| Piece | What to use | Why |
|---|---|---|
| **Database** | **Google Cloud Firestore**, Native mode, one project owned by the organization, US region | It is what the app is built and tested on. Changes appear on every screen in real time. |
| **Sign-in** | **Firebase Authentication, upgraded to Identity Platform**, connected to your existing single sign-on (Microsoft Entra ID, Okta, or any OIDC / SAML provider) | People sign in with their normal hospital account; no new passwords. The Identity Platform upgrade is what enables SSO providers. |
| **Access control** | The included `firestore.rules`, deployed as-is | Enforces the seven Acuitas roles on the server, for every read and write; makes the audit log append-only. |
| **Roles** | The included `deploy/set-role.mjs` | Assigns each person's role (one at a time or from a CSV). |
| **Backups** | Firestore point-in-time recovery plus scheduled daily backups | Lets you restore if data is entered wrongly or deleted. |

One Firestore project serves the entire service line: every inpatient unit,
the ED, every AcuiPath outpatient clinic and the IOP. Units, clinics, programs
and IOP tracks are configured inside the app (Settings, and AcuiStep → Program
setup), not by adding databases.

**Compliance.** Acuitas is designed to run without PHI: shift-level numbers,
staffing and de-identified outpatient records. It is still confidential
operational data. Put the project under your organization's Google Cloud
agreement and, if you hold one, its Business Associate Agreement, and have
compliance confirm that Firestore and Identity Platform are covered services
for your use.

#### Set-up, step by step

1. **Create the project.** In the Firebase console, add a project (or add
   Firebase to an existing Google Cloud project your organization owns).
2. **Create the database.** Build → Firestore Database → Create → **Native
   mode**, US region. Turn on point-in-time recovery and a daily backup
   schedule.
3. **Turn on sign-in.** Build → Authentication → Get started → upgrade to
   **Identity Platform**. Under Sign-in method, add your SSO as an **OpenID
   Connect** or **SAML** provider. Note its provider id (for example
   `oidc.entra` or `saml.okta`). Register the redirect URL the console shows
   (`https://<project-id>.firebaseapp.com/__/auth/handler`) in your identity
   provider.
4. **Allow your web address.** Authentication → Settings → Authorized domains
   → add the hostname Acuitas will be served from.
5. **Register the web app.** Project settings → Your apps → Add app → Web.
   Copy the config object it shows.
6. **Fill in `.env.production`:**

   ```bash
   ACUITAS_BASE=/
   ACUITAS_OUT_DIR=dist
   VITE_FIREBASE_CONFIG={"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…"}
   VITE_AUTH_MODE=firebase
   VITE_AUTH_PROVIDER_ID=oidc.entra
   ```

7. **Deploy the access rules:**

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules --project <project-id>
   ```

8. **Build and publish:** `npm ci && npm test && npm run build`, then copy
   `dist/` to the web server.
9. **Assign roles.** Each person signs in once (that creates their account;
   until a role is assigned they are a read-only Viewer). Then:

   ```bash
   gcloud auth application-default login
   npm install --no-save firebase-admin
   node deploy/set-role.mjs --project <project-id> --file deploy/roles.csv
   ```

   Start from `deploy/roles.example.csv`. People sign out and back in to pick
   up a new role. `--list` shows everyone and their current role.
10. **Network.** If your network filters outbound traffic, allow
    `firestore.googleapis.com`, `identitytoolkit.googleapis.com`,
    `securetoken.googleapis.com` and `<project-id>.firebaseapp.com`.

**Important:** use `VITE_AUTH_MODE=firebase` with the shared database. The
security rules check the signed-in Firebase user, so the other sign-in modes
(local, gateway) cannot read or write a protected Firestore.

## Day-one checklist

**Move it in** (about an hour)
- [ ] Create an empty `acuitas` repository on the internal git server
- [ ] Run the three Option A commands (or Option B)
- [ ] `npm ci && npm test && npm run build` passes on a clean clone
- [ ] Copy `dist/` to an internal web server and open it (local mode, demo data)

**Make it service-line wide** (the approved shared database)
- [ ] IT chooses the database (SQL Server / Azure SQL, or PostgreSQL) and hosting (Static Web Apps with Entra ID, or own server behind a sign-in proxy); the privacy office confirms the data classification (`docs/security/`)
- [ ] Database created on the organization's infrastructure from `api/sql/`; least-privilege service login; backups and point-in-time recovery on; `npm run check-db` reports ready
- [ ] Single sign-on: Entra ID groups mapped to Acuitas roles in `ACUITAS_ROLE_MAP`
- [ ] Data service deployed with its application settings (`api/README.md`)
- [ ] `.env.production` filled in (`VITE_BACKEND=api`, gateway sign-in), and saved as the `ACUITAS_ENV` repository secret
- [ ] Rebuilt with the real settings and redeployed

**Confirm it works**
- [ ] Two people on two computers: a shift entry saved by one appears for the other within seconds
- [ ] A Viewer cannot save an entry; a Charge nurse can
- [ ] Settings → Audit log → **Verify chain** reports the chain intact
- [ ] Add every unit, the ED and the AcuiPath clinics in Settings
- [ ] Print the downtime kit (Help & Training → Downtime kit): a Shift Acuity Worksheet for every unit and the AcuiCalc™ zone card
- [ ] Set the IOP tracks, schedules and capacity in AcuiStep → Program setup (an administrator)
- [ ] An AcuiPath screen that recommends IOP appears in the AcuiStep intake queue after saving

---

## Changing the Access Password

The app is password-protected. The password is never stored in plain text — only its SHA-256 hash is in the source code.

> **What this gate is and is not.** It keeps casual visitors out of the
> interface. It is checked in the browser, so it is *not* an access control on
> the data: anyone who can reach a build configured against a real database can
> reach that database directly unless the database's own security rules stop
> them. Before any deployment holding real data, set server-side rules (Firestore
> Security Rules, or the equivalent in whatever backend replaces it) and put
> proper authentication in front of it.

To set a new password:

```bash
# Generate hash of your new password
node -e "const c=require('crypto'); console.log(c.createHash('sha256').update('YourNewPassword').digest('hex'))"
```

Then open `src/components/PasswordGate.jsx` and replace the hash near the top of the file:
```js
const EXPECTED_HASH = 'paste-your-new-hash-here'
```

Rebuild and redeploy.

---

## Sign-in, Roles & Audit

### Three sign-in modes, chosen at build time

| Mode | Set with | Who is signed in | Is it access control? |
|---|---|---|---|
| **local** (default) | nothing | After the access password, each person enters a name and picks a role | **No** — self-asserted. Shapes the interface and attributes the audit log. For evaluation and training. |
| **gateway** | `VITE_AUTH_MODE=gateway`, `VITE_IDENTITY_ENDPOINT=/.auth/me` | Your single sign-on in front of the static host (e.g. Microsoft Entra ID via Azure Static Web Apps built-in auth, or Okta / any IdP via an identity-aware proxy such as oauth2-proxy) | **Yes, end to end with the data service** — the gateway blocks unauthenticated users, roles come from IdP groups, and the data service enforces every role on the server. |
| **firebase** (Google; not permitted here) | `VITE_AUTH_MODE=firebase`, `VITE_AUTH_PROVIDER_ID=oidc.<name>` or `saml.<name>` | Firebase Authentication with your OIDC or SAML provider; role = custom claim `acuitasRole` | **Yes, end to end** — `firestore.rules` enforces every role on the server. |

At this health system, use **gateway** mode with the Acuitas data service
(`api/README.md`). In gateway and firebase
modes the shared access password is skipped (SSO replaces it).
The Firebase sign-in code is loaded only in firebase-mode builds; the public build
contains none of it (verified at build time).

| Variable | Purpose |
|---|---|
| `VITE_AUTH_MODE` | `local` (default), `gateway`, or `firebase` |
| `VITE_IDENTITY_ENDPOINT` | Gateway identity document. Understands Azure SWA `/.auth/me` and standard userinfo (`email`/`roles`/`groups`) |
| `VITE_SIGN_IN_URL` | Where "Sign in" goes in gateway mode (default `/.auth/login/aad`) |
| `VITE_ROLE_MAP` | JSON mapping your IdP groups to Acuitas roles, e.g. `{"BH-House-Sups":"supervisor"}`. Defaults: `acuitas-admin`, `acuitas-supervisor`, `acuitas-charge`, `acuitas-screener`, `acuitas-analyst`, `acuitas-viewer` |
| `VITE_AUTH_PROVIDER_ID` | Firebase / Identity Platform provider id, firebase mode only |

A signed-in user with no mapped role gets **Viewer** — never more.

### Roles

| Role | Does |
|---|---|
| Administrator | Everything, including settings, users, clinic configuration and the audit log |
| House supervisor | Deployments, recorded plans, scenarios, capacity & safety, FHIR import, removing records |
| Charge nurse | Shift entries, deployments, AcuiCalc™, safety events |
| Outpatient clinician | AcuiPath screening, AcuiStep IOP intake, discharge follow-up, PHQ-9 / GAD-7, outpatient outcomes |
| Quality & finance | Outcomes, calibration, cost rates, scenarios, audit log (read-mostly) |
| Unit staff | Staff deployed to a unit: the AcuiFlow™ staff view (zone, next groups, anonymous floor check, ask for a hand) and read-only boards |
| Viewer | Read-only boards and reports |

The full matrix lives in `src/lib/roles.js` and is shown in the app under Settings → People & access.

### AcuiCalc™ governed local calibration

Acuitas is an operational staffing tool, not a diagnostic test. Each health
system can tune AcuiCalc™ to match how its own nurses describe acuity, inside
guard rails that keep the measure consistent and testable (`src/lib/calibration.js`,
edited under Settings → AcuiCalc™ calibration):

- **Locked core.** The four domains (Observation Status, Behavioral Risk,
  Clinical Complexity, MASS Behavioral Severity) and every score-level
  description are frozen. No user, administrators included, can edit them.
- **Point values** move at most `WEIGHT_LIMIT_PCT` (default 0.25, i.e. ±25%)
  from the shipped default. Values outside the limit are rejected with the
  allowed range.
- **Zone cutoffs and responses.** GREEN/YELLOW cutoffs for inpatient units, EDs
  and pediatric EDs, and the action each zone triggers. Zones must stay in order
  with no gaps or overlaps. Shipped defaults are the production values
  (1.5/2.5, 24/40, 53/71). The ED starting point is the inpatient per-staff limits × 16 behavioral health staff (see `docs/cutoff-standard.md`).
- **One calibration per health system.** Every unit and ED uses it; per-unit
  overrides are gone. An ED only chooses which system zone set it reads
  (ED or Pediatric ED).
- **Change control.** Administrator only (`calibrate` permission), with a
  written reason and the frontline nurses who reviewed it. Each change is a new
  version (v1, v2, …) and an audit entry with the old and new values. The data
  service enforces all of this on the server, so it cannot be skipped by calling
  the API directly: only an Administrator, version numbers in order, the author
  is the signed-in person, a reason and reviewers are present, points within
  the limit, zones in order. Moving a unit between zone sets is audited unit by
  unit. On Firestore, `appConfig/acuiCalibration` is admin-only and append-only.
- **AcuiCalc™ instrument 2.** Inpatient acuity per staff = points ÷ (staff on
  shift − patients on 1:1), never below 1, because each 1:1 takes one staff
  member entirely. New Shift Entry records patients on 1:1. Observation every
  patient on a unit receives (routine Q15) is not scored. Each saved shift
  records `instrumentVersion`, and earlier shifts read as instrument 1,
  unchanged.
- **Cutoff evidence.** Charge nurses rate each shift Manageable, Strained or
  Unsafe before the zone is shown. Outcomes & ROI → Cutoff evidence tests each
  cutoff against those ratings by the contrasting-groups method (95% bootstrap
  intervals, AUC, weighted kappa). The full standard, with decision rules, is
  `docs/cutoff-standard.md`.
- **Versioned scores.** Each saved shift score stores `calibrationVersion` and
  the zones it was scored under; a later calibration never re-scores history.
  Scores saved before calibration existed are read as v1.
- **Reset** restores the shipped defaults as a new version.

### Audit log

Every change — shift entries, deployments, caps, locations, AcuiCalc™ calibrations, imports,
recorded plans, safety events, every AcuiPath and AcuiStep record, cost rates, sign-ins — is
written to an audit log: who, in which role, what, which record, when. Entries
form a **SHA-256 hash chain**; each stores the hash of the entry before it, so
editing or deleting any entry breaks the chain, and **Verify chain** (Settings)
reports the first break. Entries record field names and short values only, never
free-text notes. On a shared backend `firestore.rules` makes the log
**append-only** and requires the recorded actor to be the signed-in user.
Concurrent writers can produce two entries with the same sequence number; the
verifier reports these as forks, not tampering. A deployment needing a single
strict sequence should append server-side (e.g. a Cloud Function).

### Server-side security rules

`firestore.rules` (in this folder) is the access-control template:
per-collection read and write by role, an append-only audit log, and everything
else closed. The Acuitas data service enforces the same rules on the server
(`api/src/core/rules.js`, tested role by role), and with gateway sign-in each
person's role comes from their directory groups, so no role script is needed.

For reference, on Firestore the rules deploy with
`firebase deploy --only firestore:rules` (the included `firebase.json` points at
it) and each user's role is set with the included script:

```bash
node deploy/set-role.mjs --project <project-id> charge.rn@yourhospital.org charge
node deploy/set-role.mjs --project <project-id> --file deploy/roles.csv   # many at once
```

The script uses the Admin SDK (`setCustomUserClaims(uid, { acuitasRole })`);
see the comments at the top of `deploy/set-role.mjs`.

---

## The Predictive Engine

The Command Center tab forecasts each unit forward, estimates the chance it
breaches its thresholds, and computes where staff should go. Three files carry
all of it, and none of them touch the network:

| File | Responsibility |
|---|---|
| `src/lib/forecast.js` | Per-unit time-series forecasting and self-scoring |
| `src/lib/risk.js` | Breach probability, runway, drift detection, attribution |
| `src/lib/optimize.js` | Optimal staff allocation across units |

### How the forecast works

Each unit gets its own model fit to its own history — never a single model
imposed across the region:

1. **Shift-of-week pattern.** Additive offsets for each of the 14 weekly slots
   (7 days × AM/PM), estimated against a *locally* centered baseline so a unit's
   underlying trend is not misread as seasonality. Offsets are shrunk toward zero
   in proportion to how little evidence backs them, so one unusual Tuesday does
   not become "Tuesdays are bad."
2. **Damped trend.** Holt's linear method with a damping factor, so a three-shift
   climb projects forward realistically instead of off the top of the chart.
3. **Fitted parameters.** Smoothing constants are chosen per unit by minimizing
   one-step-ahead error, not hardcoded.
4. **Honest method selection.** The fitted model is compared by walk-forward
   backtest against two simple baselines — same shift last week, and the unit's
   recent median — and whichever actually scores best is the one used. On a unit
   whose acuity is pure noise, the simple rule wins and the app says so.
5. **Measured uncertainty.** Prediction ranges come from the unit's own past
   forecast errors at each horizon, not an assumed normal distribution.

Every unit card reports its method, its typical error, how many held-out shifts
that was measured on, and how it compares to the naive baseline.

### Data requirements

| History logged | What the app shows |
|---|---|
| 0–5 shifts | "Too little history to forecast" — no prediction, and it says why |
| 6–13 shifts | Forecast with wide ranges, marked low confidence |
| 14–27 shifts | Weekly pattern becomes usable; moderate confidence |
| 28+ shifts | Full confidence available if the unit is genuinely predictable |

Confidence reflects *usefulness*, not sophistication. A unit earns high
confidence either because the model explains its swings or because it is steady
enough to pin down tightly — and never simply for beating a weak baseline.

### How the deployment plan works

Staff allocation is solved **exactly**, by dynamic programming over the staffing
budget — not by a greedy "best next move" heuristic, which gets the answer wrong
whenever a unit needs several staff to climb out of RED and earns no credit for
the first one or two.

- Risk is weighted by patients exposed, so a 20-bed unit in RED outranks a 6-bed
  unit in the same state.
- Pulling staff off a unit is modeled as a negative allocation, so a donor is
  only tapped when the receiving unit's gain outweighs the donor's loss.
- Donors are never dropped below GREEN, and never below the staffing floor.
- **A unit must have a track record before it can donate.** Giving and receiving
  are deliberately asymmetric: any unit may *receive* staff, including one that
  opened yesterday, but a unit needs a full week on the board — 14 logged shifts
  by default — before Acuitas will pull staff off it. One quiet reading on a new
  unit is not evidence it will still be quiet next shift, and acuity moves with
  the day of the week, so a unit seen only across a few weekdays has never been
  observed on a Monday morning. When a unit is held back for this reason the
  board names it and says how many shifts it still needs, so a supervisor
  looking at a quiet unit knows it was skipped deliberately. Tune the bar with
  the `donorMinHistory` option (`DONOR_MIN_HISTORY` in `src/lib/optimize.js`).
- A per-move disruption cost stops the optimizer recommending churn for a
  rounding-error improvement.
- "Act on next shift" optimizes against the *forecast* rather than the current
  reading — moving staff before the surge lands.

### AcuiPath™ — the outpatient module

A second tab, **AcuiPath™**, extends Acuitas from inpatient units to the
outpatient continuum. Screening is **two-tier**, mirroring how intake actually
works:

1. **Tier 1 — nurse chart review (no patient contact).** A quick, conservative
   pass over the chart against an **editable list of red-flag triggers**
   (documented risk, recent hospitalization, active substance use, diagnostic
   uncertainty, forensic involvement, and so on). A completely clean review can
   be **placed directly** into a clinic and bypasses the deeper screen; **any one
   flag escalates** to Tier 2. The asymmetry is deliberate — over-referring to
   the in-depth screen is safe, under-referring is not. The trigger list is
   org-configurable, edited in the Caseload tab and stored under
   `bhai:apTier1Triggers`. Logic lives in `src/lib/tier1.js`.
2. **Tier 2 — in-depth screen (with a phone screen / patient discussion).** The
   full six-dimension screen (risk of harm, functional status, co-occurring
   complexity, environmental stress, support availability, treatment history &
   engagement), scored 1–5 for an adult or adolescent, plus a manual
   "diagnostic / treatment complexity" flag. It produces the operational outputs
   below.
3. **Who should see whom?** An assignment view matches the routable caseload to
   providers by role (prescriber / therapist), **clinic/program**, specialty,
   telehealth, **supervision level**, and open capacity, placing the most urgent
   patients first and reporting every patient it could not place with the reason.

**What the screen decides — and what it does not.** Per the intended design, the
screen decides only **(a) which outpatient clinic** the patient is routed to and
**(b) whether an attending must be the primary treating physician** (vs. a
resident being eligible). It deliberately **does not** screen patients into PHP
or IOP on complexity. PHP/IOP is surfaced **only as an advisory** when the overall
acuity composite crosses an adjustable threshold — never an automatic placement;
clinic routing still applies. A separate **acute-safety guard** (risk at/above an
adjustable threshold) pulls a case out of routine outpatient for urgent/same-day
evaluation; this is a safety floor, kept distinct from complexity routing.

**Adjustable thresholds.** The operational cut points are editable in the Caseload
tab (stored under `bhai:apThresholds`, defaults in `DEFAULT_AP_THRESHOLDS` in
`loc.js`): the risk and comorbidity levels that require an attending, the
manual-complexity flag, the acute-safety risk level, and the PHP/IOP advisory
composite. A service tunes these without a code change.

**Load balancing for equal distribution.** Each provider carries a current panel
size (`panelLoad`), and the assignment engine balances new patients toward the
**least-loaded** provider — measured on total load (existing panel + assigned this
run) — so patients spread evenly. The Caseload tab shows a **load-distribution
view**: per-provider bars (current panel vs. newly assigned) and a per-group
fairness read (attendings / staff / residents) with the load spread in each group.

**Clinic / program routing.** Each screen prominently recommends which clinic or
program the patient should go to (Therapy only, Medication management,
Neuromodulation, etc.). That list is **org-configurable** — edited in the
Caseload tab and stored under `bhai:opPrograms` — so a site can name its own
programs. A provider is tagged with the programs they staff, and a patient's
recommended program is a hard matching constraint.

**Symptom-driven program recommendation.** The screen also carries a current-
symptoms checklist (depressed mood, trauma/PTSD, active substance use, disordered
eating, psychotic symptoms, treatment-resistant depression, catatonia, perinatal
onset, and more). Each symptom points at a program *concept*, and the concept is
matched to whatever clinics the site has actually named — by keyword, so
"Neuromodulation", "TMS/ECT clinic" and "Interventional psychiatry" all satisfy
the neuromodulation concept. The most specialized concept wins (treatment-
resistant depression → Neuromodulation over plain depression → Therapy), the
driving symptoms are shown as the rationale, and when no configured clinic
matches the recommended concept the screen says so rather than guessing. The
logic is in `src/lib/programs.js` and is fully overridable by the clinician.

**Rating definitions are shown, not hidden.** Every dimension displays all five
anchor definitions with the selected level highlighted, so a rater sees exactly
what makes a reading a 4 versus a 3 on each standard.

**Academic / teaching model.** Providers carry a training level (attending,
fellow, staff, resident). The attending-vs-resident determination is made by the
Tier 2 screen from the configurable complexity rule above (risk ≥ threshold,
comorbidity ≥ threshold, or the manual complexity flag) and stored on the
patient; the assignment engine then routes any attending-required case away from
residents to an attending or independently-licensed non-trainee. For older
records or direct callers with no stored determination, `opmatch.js` falls back
to a risk-based rule (`ATTENDING_RISK_THRESHOLD`, default 3). A provider with no
training level set is treated as independent, so non-academic clinics need no
configuration.

**No patient-identifying information is required.** The case label is optional
and discourages names/MRNs; if left blank a non-identifying reference (e.g.
`Case 3F1A`) is generated. Nothing in the module needs PHI.

Three files carry the logic, all pure functions with no network use:

| File | Responsibility |
|---|---|
| `src/lib/tier1.js` | Tier 1 chart-review triage (red-flag triggers, direct-vs-escalate) |
| `src/lib/loc.js` | Level-of-care screening, band mapping, the safety net, and the operational outputs (attending rule, acute guard, PHP/IOP advisory) |
| `src/lib/opmatch.js` | Outpatient patient-to-provider assignment and load balancing |

**The safety net is the most important property.** A tool that only summed its
dimensions could route a patient with imminent suicide risk to "outpatient" if
the other five dimensions were mild. `loc.js` applies safety *floors*: an acute
single-dimension risk sets a minimum level the recommendation can exceed but
never fall below, and each floor is shown to the clinician with its reason. This
is covered heavily by tests.

**What it is not.** This is decision support a licensed clinician confirms or
overrides — never an autonomous determination. It is aligned to the concepts
behind LOCUS, CASII and ASAM, but it is an **original, unvalidated** scale: it
does not reproduce those copyrighted instruments and does not replace them where
a payer or regulation requires the real tool. The band cut points are a
transparent starting calibration, adjustable in `loc.js`, not empirically fitted.
The app states this on the screen.

**Data storage.** All AcuiPath data — patients, providers, clinics, triggers,
thresholds, discharges, PHQ-9/GAD-7 scores and outcomes — goes through the shared
store layer (`src/lib/store.js`, `src/lib/opData.js`). In local mode it stays in
the browser under the same keys AcuiPath always used (`bhai:opPatients`,
`bhai:opProviders`, …), so existing caseloads carry over. With a backend
configured, each record is its own document and syncs live across users, exactly
like shift entries.

**Discharge bridge (follow-up after hospitalization).** Inpatient discharges are
recorded de-identified and bridged into AcuiPath as priority cases — the
assignment engine places them ahead of routine referrals because their follow-up
clock is already running. Each discharge is tracked against the 7- and 30-day
windows of the HEDIS FUH measure; a visit on the discharge day does not count,
and a discharge enters a rate only once its window has closed. The worklist
orders open cases by urgency (unbooked → booked too late → booked in time →
missed-7). This is an operational approximation for driving follow-up, not a
certified HEDIS calculation: no diagnosis, age, enrollment or readmission logic;
exclusions are marked by hand. Logic: `src/lib/fuh.js`.

**Measurement-based care.** PHQ-9 and GAD-7 (free to reproduce; items as
published) are recorded per case and tracked over time: severity bands, response
(≥50% drop from a baseline ≥10), remission (<5), and meaningful worsening (≥5
points PHQ-9, ≥4 GAD-7). A positive PHQ-9 item 9 raises an urgent flag to
complete a suicide risk assessment; worsening or severe scores recommend a fresh
Tier 2 screen, which reopens the case in place. Incomplete questionnaires are
never scored. Logic: `src/lib/mbc.js`.

**Placement outcomes.** For each case: first visit attended, in care at 30
days, needed a higher level of care. Each outcome stores a snapshot of how the
case was placed (tier, attending-or-resident, clinic) so it still counts after
the case closes. Rates are broken down by tier, physician level and clinic, and
plain-language review prompts appear only when evidence clears a minimum sample
(8 per side) and gap (10 points) — e.g. Tier 1 direct placements stepping up
more often than fully screened cases. Prompts never change a setting.

The assignment engine is an honest **priority heuristic**, not a proven optimum
like the inpatient staff optimizer — outpatient matching trades off soft goals
(specialty fit, panel balance, continuity) with no single correct objective, so
it enforces the hard constraints exactly and prioritizes transparently rather
than claiming global optimality.

---

### AcuiFlow™ — keeping the unit's day flowing

AcuiFlow keeps each inpatient unit's day flowing and tells leaders how to help.
It is operational only and is not a record; clinical documentation stays in Epic.

**Three views of one shared document per hospital** (`src/components/AcuiFlow.jsx`):

| View | Who | What they do |
|---|---|---|
| Staff | Unit staff deployed to a unit (`staff` role), or the staff view opened from Staff Deployments | See their zone and the next groups, send an anonymous floor check (Calm, Tense, Escalating), ask for a hand, and see "Help on the way" when a leader takes it |
| Charge nurse | `charge` | Census, admissions (a count with a time), today's program (each group's time, lead by role, status, and a backup activity when it can't run), zone assignments by role |
| Leader | House supervisor and Administrator (`supervisor`, `admin`); Viewers and Quality & finance read it | Every unit's status, the reasons, and the asks they can take |

**Deployment hook.** Logging a deployment in Staff Deployments offers "Open
AcuiFlow for them", which opens the staff view for that unit and role label. A
person signed in with the `staff` role lands on the unit they were deployed to
today (matched on the name in today's deployment log).

**How a unit's status is set** (`src/lib/acuiflow.js`, `assessUnit`). Each signal
is YELLOW or RED. Any RED signal, or four YELLOW signals together, makes the unit
RED; one or more YELLOW makes it YELLOW.

| Signal | YELLOW | RED |
|---|---|---|
| Program gap in the next 2 hours | 1 group not running | 2 or more |
| Group later today with no lead | Any | — |
| Open stretch with nothing planned | 60 minutes or more | — |
| Admissions in the last 8 hours | 3 or more | 5 or more |
| Census | 90% of capacity | At capacity |
| Anonymous floor checks, last hour | 2 "tense" | Any "escalating" |
| Zone with nobody assigned | Any | — |
| Staff asked for a hand, last 30 minutes | Any | — |
| Acuitas acuity (today's AcuiCalc™ / AcuiScale™ zone) | YELLOW | RED |

The Acuitas signal comes from today's latest shift entry for the unit; its
staffing lever (staff needed to return to GREEN) becomes a leader ask.

**Calibration.** Every threshold above is part of the governed AcuiCalc™
calibration (Settings → AcuiCalc™ calibration → AcuiFlow™ thresholds):
Administrator only, with a reason and reviewers, versioned and audited, and
checked again by the data service. Versions saved before AcuiFlow read as its
shipped thresholds.

**Guardrails (do not change).** No field for patient names, rooms, diagnoses,
events, discharge status or attendance. Every value is chosen from a list or is
a count; people are named only by role label. The app drops any other field
when it reads the document, and the data service and Firestore rules refuse
it. Floor checks are anonymous and expire after 4 hours. Zone assignments and
the program clear each day.

**Storage.** `src/lib/acuiflowStore.js`: in local mode the browser; with a shared
backend, one record in the `acuiflow` collection, synced live. Each change reads
the latest document, applies one action and writes it back.

### AcuiStep™ — IOP screening and intake

`src/lib/iop.js` screens a referral to an intensive outpatient program in four
layers: hard stops that need a higher level (ideation with plan, imminent
violence, recent attempt without a safety plan, acute mania or psychosis,
withdrawal, medical instability, or need in the PHP band or above for a new
referral); intensity from the six AcuiPath dimensions, with step-downs from
inpatient or PHP judged for continuity; participation and willingness; and
logistics and coverage, which make the result conditional rather than changing
it. It returns one of five verdicts, an eight-criterion checklist, the matched
track, a treatment path, an intake task list (including Medicare's physician
certification where it applies), a target start date and a chart summary.
Tracks, schedules and capacity live in `appConfig/iopTracks` (administrators
edit them in Program setup); intakes in `iopIntakes`, with the same access rules
as the AcuiPath caseload. When an
AcuiPath Tier 2 screen recommends IOP, saving it sends the case to AcuiStep
(`sendToAcuiStep` in `iopData.js`): one intake per AcuiPath case, carrying the
six dimension scores, symptoms and latest PHQ-9 / GAD-7, with safety, stability
and readiness marked as not yet confirmed. An unfinished intake can never read
as fully eligible. It is
decision support aligned to LOCUS, CASII and ASAM Level 2.1 concepts, not those
instruments.

### The outcome loop (Outcomes & ROI)

`src/lib/outcomes.js`. Three loops, all computed from data the app already holds:

1. **Recorded plans.** "Record this plan" in the Command Center freezes the
   recommended moves and their predicted chance of RED for the target shift.
   Logged deployments for that shift say whether each move was followed (full /
   partial / none); the reading that comes in says whether the unit avoided RED.
   Followed moves are compared with unfollowed ones, each beside what Acuitas
   predicted for it, so the plan's own claims can be checked.
2. **Forecast calibration.** Each unit's history is replayed one shift at a
   time; every prediction uses only earlier shifts, exactly as the live engine
   would have. Reported: Brier score, skill against always predicting the unit's
   base rate, expected calibration error, and a reliability diagram. On the
   demonstration region the engine scores about 0.5 skill with a ~4% average gap
   between predicted and observed.
3. **Outpatient placements** — see AcuiPath above.

### Cost & ROI

`src/lib/cost.js`. Every rate is an input (Outcomes & ROI → Cost rates); defaults
are illustrative and labeled as such. Reported over 7/30/90 days: RED unit-shifts
× cost per RED shift, deployment labor by source (float, overtime, agency,
reassignment) × hourly rate, and ED boarding hours × cost per hour. Each
recommended plan shows its expected value: the summed drop in predicted RED
probability × cost per RED shift, against the new labor it adds. Reassignments
and a float pool already on shift add none (configurable for per-diem floats).
Realized value from followed plans is reported two ways: model-based, and
observed (followed vs unfollowed RED rates) once both sides have ≥5 outcomes.

### What-if planner

`src/lib/whatif.js`. Projects next shift under a scenario — staff added or
removed per unit, beds opened or closed against the census cap, a per-unit or
region-wide acuity multiplier, a different float pool — using the same forecasts,
breach probabilities and exact optimizer as the live plan, so baseline and
scenario differ only by the change. Shows per-unit stage, chance of RED and
chance over cap before → after, plus the plan the optimizer would recommend.

### Capacity & boarding

`src/lib/capacity.js`. Supply = each inpatient unit's census cap minus its
forecast census, summed. Demand = forecast BH patients boarding in the ED, from
the ED's own logged history (ED shift entries carry optional `bhArrivals`,
`boarders` and `boardingHours`). For each of the next six shifts: open beds,
boarders, status (OK / tight under 2 beds / boarding), the probability demand
exceeds open beds (empirical error of the ED forecast, treating beds as fixed),
and expected boarding hours.

### Safety-event risk

`src/lib/safety.js`. Safety events (assault on staff, staff injury,
patient-to-patient assault, restraint, seclusion, behavioral code, self-harm,
elopement) are logged by unit, date, shift and type only. Each is matched to the
acuity stage of that unit-shift, giving an event rate per stage and relative risk
vs GREEN. Next-shift risk per unit = Σ P(stage) × rate(stage) from the unit's
forecast, with P(at least one) from a Poisson model.

### FHIR census import

`src/lib/fhir.js`, Settings → FHIR census import. Reads a FHIR R4 Bundle, counts
in-progress inpatient Encounters (class IMP / ACUTE) by current Location, matches
Locations to Acuitas units by an explicit saved mapping or exact name, and
applies the census to entries already logged for the chosen shift — or pre-fills
it on New Shift Entry for units with no entry yet. No other data from the bundle
is kept. A live feed is an interface-engine export of the same bundle each shift,
or `Encounter?status=in-progress&_include=Encounter:location` against the EHR's
FHIR API.

### Privacy posture

There is **no external model service, no vendor AI API, and no patient data in
transit**. Every forecast, probability, and recommendation is computed in the
browser from data the app already holds. This is a deliberate architectural
choice for a clinical tool: it keeps the system auditable, keeps PHI inside your
network, and means the predictive features carry no additional BAA, vendor
review, or data-egress burden.

### Demonstration mode

The Command Center has a "Show me with demo data" toggle that builds a synthetic
seven-unit region in memory for demonstrations and training. It is generated in
the browser, **never written to the database**, never mixed with live entries,
and disappears when toggled off. Every synthetic record is stamped `demo: true`.

---

## Database / Backend

### Connection is supplied at build time

Nothing is hardcoded. A build chooses its backend with one setting:

```bash
VITE_BACKEND=api npm run build        # the Acuitas data service (approved databases)
npm run build                         # local mode (demonstration)
```

The data service reads its database connection from its own application
settings (`ACUITAS_DB`, `ACUITAS_DB_CONNECTION`; see `api/README.md`), never
from the browser build. The Firestore reference option still reads
`VITE_FIREBASE_CONFIG`.

This matters for two reasons. A build carries no credentials and no project
identifier, so the compiled bundle never reveals which institution it belongs
to. And each environment points at its own database by changing one variable,
with no source edit.

### Local mode — what happens with no config

**With no backend configured the app runs entirely in the browser.** Every
shift entry, deployment and census cap is kept in that browser's local storage
and nothing is transmitted anywhere. No database connection is opened at all.

This is the mode the public demonstration build runs in, and it is the right
mode for training or evaluation: each person gets a working sandbox of their
own, and no one can reach anyone else's data. It is *not* suitable for real use
across a unit, because nothing is shared between browsers or devices.

The mode is decided in:

```
src/lib/backend/index.js
```

### The data, for any backend

**Collections** (each stored as rows of `collection`, `id` and the record as JSON):

| Collection | What it stores |
|---|---|
| `appState/main` | Locations list + acuity thresholds (single document) |
| `entries` | One document per shift entry (ED entries may carry `bhArrivals`, `boarders`, `boardingHours`) |
| `deployments` | One document per staff deployment (with `source`: float / overtime / agency / internal) |
| `locationCaps` | Live census cap per location |
| `planLog` | Recorded deployment plans for the outcome loop |
| `safetyEvents` | Safety events — unit, date, shift, type, severity |
| `opPatients`, `opProviders` | AcuiPath caseload and provider panel |
| `opDischarges`, `opAssessments`, `opOutcomes` | Discharge bridge, PHQ-9/GAD-7 scores, placement outcomes |
| `iopIntakes` | AcuiStep IOP intakes: screening answers, verdict, track, task progress and status |
| `acuiflow` | AcuiFlow™: one shared document per hospital (`acuiflow_v1`) holding unit counts, today's program, zone assignments by role label, anonymous floor checks and requests for a hand. No patient information; the data service refuses any other field |
| `auditLog` | Hash-chained audit entries (append-only under the rules) |
| `appConfig/{key}` | Shared settings: `acuiCalibration` (versioned AcuiCalc™ calibration), `opPrograms`, `apThresholds`, `apTier1Triggers`, `costRates`, `censusPrefill`, `fhirLocationMap`, `iopTracks` |

All documents are plain JSON. Field names are documented in `src/lib/model.js`
and in each module under `src/lib/`. In local mode the same data lives in the
browser under `bhai:`-prefixed keys.

### Swapping the Backend

Every database call in the app goes through one module, `src/lib/backend/`:
- `index.js` chooses the backend at build time and is the only interface the
  rest of the app uses;
- `apiBackend.js` is the Acuitas data service client;
- `firebaseBackend.js` is the Firestore reference option. Builds that do not use
  Firebase swap it for a stub (`vite.config.js`), so they neither contain nor
  need the Firebase library. To build the Firestore option, first run
  `npm install firebase@^12.14.0`.

A different backend means one new file beside these, implementing the same
eight functions. Nothing else in the app changes.

---

## Receiving Updates

Each new version arrives as a release package, the same way the first one did.

1. From the folder that contains your working copy (a clone of the internal
   repository named `acuitas`), unzip the new `Acuitas-<version>-source.zip`;
   it unpacks into `acuitas/` and overwrites the files in place. Run
   `git add -A` so any file a release removes is removed too.
2. Review what changed with `git diff --cached`, then commit and push it.
3. Rebuild and redeploy (`npm ci && npm test && npm run build`).

No database migrations are required for UI/feature updates. Backend schema
changes (if any) will be documented with each release. Rolling back is
redeploying the previous build.

**Release 1.1 (AcuiStep).** Adds one collection, `iopIntakes`, and one shared
setting, `appConfig/iopTracks`. No existing data changes. If you already run the
shared database on 1.0, **redeploy the rules** after updating
(`firebase deploy --only firestore:rules`): the 1.0 rules close every collection
they do not name, so AcuiStep intakes cannot be saved until the 1.1 rules are
live. New installations deploy the 1.1 rules as part of set-up.

---

## File Structure

```
acuitas/
├── src/
│   ├── App.jsx                  # Main app shell, routing, shared-data sync
│   ├── components/
│   │   ├── AcuityCalculator.jsx # AcuiCalc™ two-step scoring tool
│   │   ├── AcuitasLogo.jsx      # Brand logo component
│   │   ├── CalibrationPanel.jsx # AcuiCalc™ calibration editor, version badge, history
│   │   ├── acuipath/            # AcuiPath views: DischargeBridge, MbcPanel, OpOutcomes
│   │   ├── CapacitySafety.jsx   # ED boarding outlook and safety-event risk
│   │   ├── charts.jsx           # Small accessible SVG chart kit
│   │   ├── CommandCenter.jsx    # Predictive forecasts, risk, deployment plan, plan recording
│   │   ├── Deployments.jsx      # Staff deployment tracking
│   │   ├── ErrorBoundary.jsx    # Error handling wrapper
│   │   ├── Governance.jsx       # People & access, audit log, FHIR census import
│   │   ├── HelpGuide.jsx        # Built-in help, training and FAQ
│   │   ├── IdentityGate.jsx     # Sign-in: local identity picker, SSO sign-in screen
│   │   ├── IntroVideo.jsx       # Animated welcome slideshow
│   │   ├── LevelOfCare.jsx      # AcuiPath™ two-tier screening, caseload & view switcher
│   │   ├── AcuiStep.jsx         # AcuiStep™ IOP intake, live verdict, queue, census, setup
│   │   ├── Outcomes.jsx         # Outcomes & ROI: plan adherence, calibration, cost
│   │   ├── PasswordGate.jsx     # Login screen (SHA-256 auth)
│   │   ├── Reports.jsx          # Trend reports & data table
│   │   ├── Settings.jsx         # Admin settings panel
│   │   ├── SettingsLock.jsx     # Settings PIN screen
│   │   ├── ShiftEntryForm.jsx   # New shift entry form
│   │   ├── StatusBoard.jsx      # Region-wide acuity overview
│   │   ├── WhatIf.jsx           # What-if scenario planner
│   │   ├── __tests__/           # Screen rendering tests
│   │   └── ui.jsx               # Shared UI components & theme
│   └── lib/
│       ├── __tests__/           # Engine tests (449 tests in all, 24 files, including the data service)
│       ├── audit.js             # Hash-chained audit log
│       ├── calibration.js       # AcuiCalc™ governed calibration: limits, zones, versions
│       ├── capacity.js          # ED boarding vs open-bed outlook
│       ├── cost.js              # Cost rates, spend, plan value, realized value
│       ├── demoData.js          # Synthetic demo region and de-identified samples
│       ├── fhir.js              # FHIR R4 census import
│       ├── backend/             # The only path to shared data: local, data service, or Firestore
│       ├── firebaseAuth.js      # Firebase sign-in (firebase-mode builds only)
│       ├── fuh.js               # Discharge bridge, 7/30-day follow-up
│       ├── identity.js          # Sign-in mode and identity loading
│       ├── iop.js               # AcuiStep™ IOP eligibility, track match, plan and tasks
│       ├── iopData.js           # AcuiStep™ data hooks and sample intakes
│       ├── forecast.js          # Time-series forecasting & backtesting
│       ├── mbc.js               # PHQ-9 / GAD-7 scoring, trends, re-screen triggers
│       ├── model.js             # Acuity scoring logic, thresholds, seed data
│       ├── opData.js            # AcuiPath data hooks, sample loading
│       ├── outcomes.js          # Outcome loop: plans, calibration, OP outcomes
│       ├── optimize.js          # Exact staff-allocation optimizer
│       ├── risk.js              # Breach probability, drift, attribution
│       ├── roles.js             # Roles, permissions, IdP role mapping
│       ├── safety.js            # Safety events, rates by stage, next-shift risk
│       ├── store.js             # Synced collections (local or shared backend) + audit sink
│       ├── tier1.js             # AcuiPath Tier 1 chart-review triage
│       ├── loc.js               # AcuiPath level-of-care screen & operational outputs
│       ├── opmatch.js           # AcuiPath assignment & load balancing
│       ├── programs.js          # AcuiPath symptom → clinic/program recommendation
│       ├── stateShapes.js       # US state SVG map shapes
│       ├── storage.js           # localStorage helpers
│       └── whatif.js            # Scenario projection and re-optimization
├── api/                         # Acuitas data service (shared database): see api/README.md
│   ├── sql/                     # Schema for SQL Server / Azure SQL and PostgreSQL
│   ├── src/core/                # Access rules, identity, request handling
│   ├── src/repo/                # SQL Server, PostgreSQL and in-memory stores
│   └── test/                    # Behavior suite, run against every store
├── docs/security/               # Security & architecture packet for IT review
├── staticwebapp.config.json     # Azure Static Web Apps: Entra ID sign-in, roles, headers
├── public/
│   └── assets/                  # Logo SVGs, OG image
├── .github/workflows/build.yml  # CI: test + build (runs once this is its own repository)
├── deploy/
│   ├── set-role.mjs             # Give people their Acuitas role (Firebase custom claim)
│   └── roles.example.csv        # Template for assigning many roles at once
├── .env.example                 # Every build setting, commented — copy to .env.production
├── firebase.json                # Points the Firebase CLI at firestore.rules
├── firestore.rules              # Server-side access control template (Firebase)
├── index.html                   # App entry point
├── vite.config.js               # Build configuration (reads ACUITAS_BASE / ACUITAS_OUT_DIR)
└── package.json                 # Dependencies
```

---

## Contact & Updates

All source code changes are managed through version control.  
Contact the developer to request changes, new features, or a new deployment package.

*Acuitas™ — Acuity You Can Act On.™*
