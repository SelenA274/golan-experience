# Golan Experience — MVP

*Know before you drive, and book before you go.*

A web platform where visitors see up-to-date information about Golan cherry-picking farms and book a picking time slot. Farmers define their slots and capacity, approve bookings and mark attendance. An admin approves farms before they go public.

Course project — Software Product Delivery and Project Management, Kinneret Academic College.
Team: **Selen Amasha** (Frontend/UI) · **Lana Safadi** (Backend/DB) · **Kinda Abu Shaheen** (QA/Docs).

> ⚠️ **All data is synthetic.** Farms, people and phone numbers are fictional. The season is simulated around the current date so the demo works in any month.

---

## Run it

You need **Node.js 22.5 or newer** (tested on Node 24). There is no database server to install: SQLite is built into Node.

```powershell
npm install
```

```powershell
npm run demo
```

Then open **http://localhost:3000**.

`npm run demo` = reset the synthetic data + build the client + start the server.

| Command | What it does |
|---|---|
| `npm run seed` | Reset the database to the demo data |
| `npm test` | Run the 20 automated acceptance tests |
| `npm run server` | Start the API + built client on port 3000 |
| `npm run dev:client` | Vite dev server on port 5173 with hot reload (run `npm run server` in a second terminal) |

### Demo accounts (test values only)
| Role | Email | Password |
|---|---|---|
| Admin | `admin@golan.test` | `admin1234` |
| Farmer (auto-accept on) | `farmer1@golan.test` | `demo1234` |
| Farmer (all bookings manual) | `farmer5@golan.test` | `demo1234` |
| Farmers 2–9 | `farmer2@golan.test` … `farmer9@golan.test` | `demo1234` |

`farmer9` owns the farm that is **waiting for admin approval**.

### Online demo (Render)
The app is deployed on Render's free plan using [`render.yaml`](render.yaml). Two things to know:
- After ~15 minutes without visitors the server sleeps; the **first visit can take about a minute** to wake it.
- Every start re-creates the synthetic data (dated around today), so bookings made online **disappear when the server restarts**. This is intended for a demo.

---

## 5-minute demo script

1. **Visitor (V1):** open the home page and pick a date. Only farms with free slots remain. Note the orange "last updated" on stale farms. Switch to 🗺 Map.
2. **Farm profile (V2):** open *بستان الوادي* and pick tomorrow. The first slot shows **Full**.
3. **Book (V3→V4):** pick a free slot and book 5 people. It is auto-confirmed and you get a code `GE-…`.
4. **Pending:** at *حاكورة ستّي* (auto-accept off), any booking becomes **Pending**.
5. **My booking (V5):** enter the code + phone to see the status, cancel, or open WhatsApp.
6. **Farmer (F2→F5):** log in as `farmer5`. See the pending requests, then accept one. In the *Attendance* tab, mark Attended / No-show for past slots.
7. **Schedule (F4):** change the capacity or auto-accept places. The slot preview updates.
8. **Language:** switch עברית ↔ عربي in the header.
9. **Admin (A1/A2):** log in as admin, approve the pending farm, then open **KPIs**.

---

## Structure

```
server/
  db.js        SQLite schema (users, sessions, farms, schedules, bookings)
  rules.js     ALL business rules BR-01…BR-16 (slots, capacity, auto-accept, expiry, cancel, attendance, KPIs)
  app.js       REST API + role checks (farmer / admin) + ownership
  auth.js      scrypt password hashing, session tokens
  seed.js      synthetic demo data
  tests/       automated acceptance tests (node:test)
client/src/
  pages/visitor/  V1 FarmList · V2 FarmProfile (+FarmMap) · V3 BookingForm · V4 BookingDone · V5 MyBooking
  pages/farmer/   F1 Login/Register · F2 Dashboard · F3 FarmEdit · F4 Schedule · F5 Bookings
  pages/admin/    A1 AdminFarms · A2 AdminKpis
  i18n.jsx        Arabic + Hebrew texts (RTL)
```

## Key technical decisions

| Decision | Why |
|---|---|
| **Node `node:sqlite`** instead of a DB server or native driver | Zero install, one file, easy to reset; enough for a pilot |
| **All rules in `rules.js`** with an injected clock | One place to read and defend the logic. Tests can "jump 24 h" to prove expiry |
| **Pending requests hold places; lazy expiry** (checked on every request) | No background job needed; BR-04 / BR-07 |
| **No visitor accounts** — code + phone | D4. Lookup uses POST so the phone never appears in a URL |
| **scrypt** (built-in) instead of bcrypt | No native compilation on Windows; same purpose |
| **Small custom i18n** instead of `react-i18next` | Two languages, both RTL; fewer dependencies |
| **Leaflet + OpenStreetMap** | Free, no API key (map tiles need internet) |
| **WhatsApp `wa.me` link** instead of SMS | Free; SMS / push are paid services (Future) |
