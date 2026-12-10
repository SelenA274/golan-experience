# Golan Experience — Technical Handoff

**Audience:** Selen, Lana, Kinda, and anyone who continues the code.
**State on 3 Dec 2026:**
- MVP complete against the approved plan (`Golan_Experience_MVP_Plan_v2.md`).
- 20/20 automated tests pass.
- Runs locally only, with synthetic data.

Related documents:
- `README.md`: how to run, demo accounts, demo script
- `VALIDATION.md`: what was verified and what was not

---

## 1. Architecture in one picture

```
Browser (React SPA, Arabic/Hebrew RTL)
   │  fetch /api/*  (JSON, Bearer token for farmer/admin)
   ▼
Express server  ── server/app.js      routes, role checks, input validation
   │
   ├── server/rules.js   ← ALL business rules (BR-01…BR-16), pure functions + injected clock
   ├── server/auth.js    scrypt hashing, session tokens, requireRole middleware
   ▼
SQLite file  server/golan.db  (Node built-in node:sqlite, no DB server)
```

- **One process** serves both the API and the built client (`dist/`) on **port 3000**.
- **In development**, Vite serves the client on **:5173** and proxies `/api` to :3000 (see `vite.config.js`).

| Layer | Tech | Version |
|---|---|---|
| Runtime | Node.js (≥ 22.5 for `node:sqlite`) | tested on 24.15 |
| API | Express | 4.21 |
| DB | SQLite via `node:sqlite` (experimental; warning silenced in npm scripts) | built-in |
| UI | React 18 + React Router 6, Vite 5 | — |
| Map | Leaflet 1.9 + OpenStreetMap tiles (needs internet) | — |
| Tests | `node:test` + `fetch` against an in-memory DB | built-in |

---

## 2. Setup

Run these from the `golan-experience` folder:

```powershell
npm install
```

```powershell
npm run demo
```

`npm run demo` = seed + build + start → http://localhost:3000

| Command | Purpose |
|---|---|
| `npm run seed` | **Drops and recreates** all tables with synthetic data. All sessions are lost: logged-in users get a 401 once, then are logged out automatically. |
| `npm test` | 20 acceptance tests (in-memory DB; never touches `golan.db`) |
| `npm run server` | Start the API + `dist/` |
| `npm run dev:client` | Vite with hot reload (run `npm run server` alongside it) |
| `npm run build` | Build the client into `dist/` |

**Environment:** `PORT` (default 3000). There are no secrets or `.env` files. The demo accounts are listed in `README.md` and `server/seed.js`.

**Not in git** (`.gitignore`): `node_modules/`, `dist/`, `server/golan.db`.

---

## 3. Data model (`server/db.js`)

| Table | Key columns | Notes |
|---|---|---|
| `users` | `email` (unique), `password_hash` (`salt:hash`, scrypt), `role` ∈ farmer/admin | Admins exist only through the seed |
| `sessions` | `token` → `user_id` | No expiry; deleted on logout or reseed |
| `farms` | `owner_id`, `name_ar/he`, `village` (key), `lat/lng`, `price_per_kg`, `entry_fee`, `cherry_status` ∈ available/limited/finished, `is_open`, `status` ∈ pending/approved/rejected, `updated_at` | One farm per farmer. `updated_at` = "last updated" shown to visitors |
| `schedules` | `farm_id` (PK), `open_days` (JSON array 0=Sun…6=Sat), `open_time`, `close_time`, `slot_minutes`, `capacity`, `auto_accept`, `auto_enabled` | Slots are **computed**, never stored |
| `bookings` | `code` (`GE-<1000+id>`), `farm_id`, `date`, `start_time`, `end_time`, `people`, `name`, `phone` (normalized `05XXXXXXXX`), `status`, `auto`, `farmer_message`, `created_at`, `decided_at` | Index on `(farm_id, date, start_time)` |

**Dates:**
- `date` and the slot times are **local** (`YYYY-MM-DD`, `HH:MM`).
- `created_at`, `decided_at` and `updated_at` are **ISO UTC**.
- The server and the browser must run in the same time zone.

**Booking state machine** (enforced in `rules.js`):
```
create ──► confirmed (auto)      ──► cancelled_visitor | cancelled_farmer | attended | no_show
       └─► pending (manual)      ──► confirmed | rejected | expired (24 h or slot start) | cancelled_visitor
```
`pending` and `confirmed` **hold places** in the slot (BR-04).

---

## 4. Business rules → code map (`server/rules.js`)

| Rule | Function | Test |
|---|---|---|
| BR-03 slots from schedule | `generateSlots`, `slotsForDate` | AC-06 |
| BR-04/06 places left, Full | `slotUsage`, `slotsForDate`, `createBooking` | AC-06, AC-08 |
| BR-05/16 hybrid auto-accept | `createBooking` (`auto_used + people ≤ auto_accept`) | AC-07, BR-05, BR-16 |
| BR-07 24 h expiry | `expirePending` (lazy, at the start of every rule call) | AC-14 |
| BR-08/15 farmer actions | `farmerAction` + `TRANSITIONS` table | AC-11, AC-12, AC-15 |
| BR-09 visitor cancel | `visitorCancel` | AC-13 |
| BR-10 14-day window, past dates | `dateBlockReason` | AC-08 |
| BR-11 validation, phone | `createBooking`, `normalizePhone` | AC-08, BR-11 |
| BR-12 freshness | `isStale`, `touchFarm` | AC-05 |
| AC-20 KPIs | `bookingStats`, `kpis` | AC-20 |
| BR-01/02 visibility, ownership | `app.js` (`status = 'approved'`, `myFarm`, `requireRole`) | AC-01, AC-16, AC-17 |

**Constants** (top of `rules.js`): `BOOKING_WINDOW_DAYS = 14`, `PENDING_EXPIRY_HOURS = 24`, `STALE_HOURS = 48`, `COMMISSION_PER_PERSON = 5`.

**Errors:**
- Rule functions throw `RuleError(code, httpStatus)`.
- `app.js` returns it as `{ "error": "<code>" }`.
- The client translates `err_<code>` in `i18n.jsx`. **A new error code needs a translation in both languages**; otherwise the generic message is shown.

---

## 5. API reference

**Public (visitor)**
| Method & path | Body / query | Returns |
|---|---|---|
| `GET /api/meta` | — | server `today`, `now` |
| `GET /api/farms` | `?date&village&cherry` | `{ farms[], villages[] }`. With `date`: only farms with ≥ 1 free slot, plus `freeSlots` and `freePlaces` |
| `GET /api/farms/:id` | — | farm (approved only) |
| `GET /api/farms/:id/slots` | `?date` | `{ date, reason, slots[{start,end,capacity,left,state}] }` (state: available/full/past) |
| `POST /api/bookings` | `{farmId,date,start,people,name,phone,groupType?,notes?}` | 201 + public booking (`code`, `status`) |
| `POST /api/bookings/lookup` | `{code, phone}` | public booking (POST so the phone is not in the URL) |
| `POST /api/bookings/cancel` | `{code, phone}` | public booking |

**Auth**
| `POST /api/auth/login` `{email,password}` → `{token,user}` · `POST /api/auth/register` `{name,email,password,farm{…}}` → creates farmer + **pending** farm, logs in · `GET /api/auth/me` · `POST /api/auth/logout` |
|---|

**Farmer** (header `Authorization: Bearer <token>`, role farmer — only their own farm)
| `GET/PUT /api/my/farm` · `POST /api/my/farm/confirm` ("still correct") · `PUT /api/my/schedule` · `GET /api/my/bookings` (adds `slotStarted`, `slotEnded`) · `POST /api/my/bookings/:id/{accept|reject|cancel|attended|no_show}` `{message?}` · `GET /api/my/summary` |
|---|

**Admin** (role admin)
| `GET /api/admin/farms` · `POST /api/admin/farms/:id/{approve|reject}` · `GET /api/admin/kpis` |
|---|

Status codes: 400 validation · 401 not logged in / bad credentials · 403 wrong role · 404 not found **or not yours** · 409 conflict (full, invalid transition, slot started).

---

## 6. Frontend map (`client/src`)

| Area | Files | Notes |
|---|---|---|
| Shell | `App.jsx` | Routes, `AuthProvider` (token in `localStorage`), `RequireRole`, header. Visitor links are hidden for farmer/admin and on farmer auth pages |
| API | `api.js` | `api()` throws `ApiError(code)`; date helpers; `waLink()` |
| i18n | `i18n.jsx` | `ar` / `he` dictionaries, `t()`, village names, `fmtDate` (Latin digits). The default language is Arabic, saved in `localStorage.lang` |
| Shared UI | `components.jsx` | `CherryBadge`, `Freshness` (stale highlight), `StatusBadge`, `ErrorBox`, `Field`, `Stat` |
| Visitor | `pages/visitor/*` | V1 `FarmList` (filters in the URL query), V2 `FarmProfile`, `FarmMap`, V3 `BookingForm`, V4 `BookingDone` (gets the booking via router state), V5 `MyBooking` |
| Farmer | `pages/farmer/*` | `Login`, `Register` + `FarmFields` (shared form), `Dashboard`, `FarmEdit`, `Schedule` (live slot preview), `Bookings` (tabs: pending / upcoming / attendance / history) |
| Admin | `pages/admin/*` | `AdminFarms`, `AdminKpis` |
| Styles | `styles.css` | CSS variables at the top; mobile rules under `@media (max-width: 760px)` |

**Adding a UI text:** add the key to **both** `ar` and `he` in `i18n.jsx`. A missing key falls back to Arabic, then to the key name.

---

## 7. Common changes — where to make them

| Change | Where |
|---|---|
| Change the 24 h / 48 h / 14-day / ₪5 values | Constants at the top of `server/rules.js` (+ the texts in `i18n.jsx` that mention them) |
| New farm field | `db.js` schema → `validateFarm` + `UPDATE` in `app.js` → `publicFarm` → `FarmFields.jsx` → profile/list display → `seed.js` |
| New booking status | `db.js` CHECK → `TRANSITIONS` in `rules.js` → `StatusBadge` + `st_*` texts → `ORDER/COLORS` in `AdminKpis.jsx` |
| New village | `villages` in both dictionaries in `i18n.jsx` |
| New API error | `throw new RuleError('code', status)` + `err_code` in both languages |
| Schema change | No migrations exist: change `db.js`, then run `npm run seed` (this **wipes data**). Add real migrations before any real pilot |

---

## 8. Known issues and technical debt (prioritized)

| # | Issue | Risk | Suggested fix |
|---|---|---|---|
| 1 | No DB migrations; `seed` drops everything | Data loss once real data exists | Versioned migrations before the pilot |
| 2 | Sessions never expire; no password reset; no rate limiting on login | Security | Session TTL, reset flow, login throttling |
| 3 | No phone verification for bookings | Fake bookings block slots | SMS/WhatsApp OTP (paid → Future) |
| 4 | Changing the schedule does not re-check existing bookings | Capacity below what is already booked; orphaned bookings if slot times change | Warn the farmer and list the affected bookings |
| 5 | Expiry is lazy (runs on requests) | Fine for now; KPIs computed between requests may be a little stale | Periodic job if needed |
| 6 | Booking codes are sequential | Low (lookup needs the phone) | Random codes |
| 7 | Browser `prompt`/`confirm` for messages and cancel | UX | Styled modal |
| 8 | `node:sqlite` is experimental | API may change in future Node versions | Pin the Node version, or move to Postgres for production |
| 9 | Same time zone required for server and client | Wrong slot times if deployed abroad | Store an explicit `Asia/Jerusalem` zone |
| 10 | Dev-only `npm audit` advisories (Vite 5) | Dev server only | Upgrade Vite when convenient |
| 11 | No CORS / HTTPS config | Fine locally | Configure when deploying |
| 12 | Texts are AI-written | Wording quality | Native-speaker review |

**Open verification items** (from `VALIDATION.md`): AC-02 village/cherry filters, AC-04 map click, AC-18 language review, AC-19 mobile on the booking form and farmer screens. Also the UI clicks for cancel, reject and attendance (covered only by the API tests).

---

## 9. Suggested next steps (for the GitHub Projects board)

1. Push the code to the team repo and create Issues from §8 and the open verification items.
2. Kinda: manual run of the 🟡 acceptance items, then update `VALIDATION.md`.
3. Native-language review of `i18n.jsx`.
4. Usability test (KPI: book in < 2 min) with 5–10 classmates.
5. Before any real pilot: migrations (#1), security basics (#2), deployment on a free host with HTTPS.

## 10. Ownership

| Area | Owner | Backup |
|---|---|---|
| `server/*` (rules, API, DB, auth) | Lana | Kinda |
| `client/src/*` (screens, i18n, styles) | Selen | Lana |
| `server/tests/*`, `README.md`, `VALIDATION.md`, `HANDOFF.md`, seed data review | Kinda | Selen |

*AI Use Log:* this codebase and document were drafted by an AI assistant (Claude) from the team-approved plan. The team owns the review and must be able to explain every part (syllabus §8).
