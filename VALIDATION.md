# Golan Experience MVP — Validation Report (Phase 5)

**Date:** 3 Dec 2026 · **Build:** local, synthetic data · **Checked against:** approved plan `Golan_Experience_MVP_Plan_v2.md`

**How it was checked:**
- **(T) Automated test:** `npm test` → **20 / 20 passed**.
- **(B) Browser check:** done by the AI partner in a real browser on desktop and at 375 px mobile width.
- **(—)** Implemented but not exercised end to end.

Nothing below is claimed as working without a T or a B.

---

## 1. Acceptance criteria

| AC | Requirement | Status | Evidence | Notes |
|---|---|---|---|---|
| AC-01 | Only approved farms listed | ✅ Working | T, B | Pending farm hidden until approved |
| AC-02 | Filters | 🟡 Partial evidence | T (date), — (village, cherry) | The date filter is tested. The village and cherry-status filters are implemented but were not run in a test or the browser |
| AC-03 | Farm profile fields | ✅ Working | B | Prices, fee, hours, days, cherry status, last updated, WhatsApp, mini-map |
| AC-04 | Map marker → profile | 🟡 Partial evidence | B (markers render), — (click) | Markers and tiles render. Click-to-open was not exercised. Tiles need internet |
| AC-05 | Freshness highlight + "still correct" | ✅ Working | T, B | Orange highlight on farms > 48 h; dashboard reminder shown |
| AC-06 | Slots, places left, Full | ✅ Working | T, B | "Full" slot visible at farm 1 tomorrow |
| AC-07 | Hybrid auto-accept | ✅ Working | T, B | Browser booking of 5 was auto-confirmed |
| AC-08 | Validation | ✅ Working | T, B | Invalid phone shows a translated error |
| AC-09 | Unique booking code | ✅ Working | T, B | `GE-1424` shown on the confirmation |
| AC-10 | Lookup by code + phone | ✅ Working | T, B | A wrong phone is rejected (T) |
| AC-11 | Farmer accept / reject | ✅ Working | T, B (accept) | Reject uses a browser prompt for the message; not clicked in the browser |
| AC-12 | Farmer cancel + message | ✅ Working (API) | T | The UI button uses a browser prompt; not clicked in the browser |
| AC-13 | Visitor cancel before slot only | ✅ Working (API) | T | The UI button uses a confirm dialog; not clicked in the browser |
| AC-14 | 24 h expiry frees places | ✅ Working | T | Expiry runs on every request (no background job) |
| AC-15 | Attended / No-show after slot | ✅ Working (API) | T | UI buttons appear in the *Attendance* tab; not clicked in the browser |
| AC-16 | Auth + ownership | ✅ Working | T | Wrong password → 401; other farm's booking → 404; farmer → admin API → 403 |
| AC-17 | Admin approval | ✅ Working | T, B | Approval screen seen; approve click covered by T |
| AC-18 | Arabic ↔ Hebrew, RTL | 🟡 Partial | B | The switch works on all screens visited. **The texts were written by AI and need a native-speaker review**, especially the Arabic dialect and Hebrew wording |
| AC-19 | Mobile 375 px | 🟡 Partial | B | Home and profile have no horizontal overflow; slot picker moved above the info on mobile. The booking form and farmer screens were not checked on mobile |
| AC-20 | KPI view | ✅ Working | T, B | Admin KPI page with targets and a synthetic-data warning |

**Summary:** 16 ✅ working (3 of them verified only through the API, not by clicking the UI) · 4 🟡 partial evidence · 0 ❌ missing.
**Release gate (plan §7):** *not yet fully met* — the 🟡 items need a manual run by Kinda before the demo.

---

## 2. KPIs — what can be measured now vs. in a real pilot

| KPI | Now (MVP) | Needs a real pilot |
|---|---|---|
| Potential platform revenue (attended × ₪5) | ✅ Calculated (demo: ₪6,095) — **synthetic, not a result** | Real value |
| Requests answered within 24 h (≥ 90 %) | ✅ Calculated (demo: 67 %) | Real farmer behavior |
| Farms updated within 48 h (≥ 80 %) | ✅ Calculated (demo: 75 %) | Real farmer behavior |
| No-show rate | ✅ Calculated (demo: 18 %) | Real rate → decides whether a deposit is needed |
| Visitor finds and books in < 2 min (80 %+) | ⚠️ Can be tested now with 5–10 classmates (usability test) | — |
| Participating farms (20+) | ❌ | ✅ |
| Fewer phone calls for farmers (−50 %) | ❌ | ✅ Needs a baseline + farmer survey |
| Farm revenue from platform visitors | ❌ | ✅ Needs farmer reporting |

The demo numbers come from a random generator. They show that the KPI **pipeline** works, not that the product works.

---

## 3. Weaknesses discovered while building

1. **Manual approval is the weakest link.** In the demo data, only 67 % of manual requests are answered within 24 h. If farmers don't answer, places stay blocked for up to 24 h. → Recommend farmers keep auto-accept **on** with a sensible number.
2. **Pending requests block places** (BR-04). This is correct for fairness, but a farm with auto-accept off can look "Full" while nobody is confirmed.
3. **Changing the schedule doesn't touch existing bookings.** If a farmer lowers the capacity below what is already booked, existing bookings stay. The slot shows 0 left. No warning is shown to the farmer.
4. **No phone verification.** Anyone can make fake bookings that block slots until the farmer cancels them.
5. **No notifications.** The visitor must open "My booking" to see a decision, and the farmer must open the dashboard to see new requests or the stale reminder.
6. **Booking codes are sequential** (`GE-1001`, `GE-1002`…). Lookup still needs the matching phone, so this is acceptable for an MVP.
7. **Basic dialogs.** Reject and cancel messages use the browser's prompt and confirm, not styled dialogs.

## 4. Decisions changed during the build (record in the change log)

| Change | Reason |
|---|---|
| bcrypt → **scrypt** (built into Node) | Avoids native compilation; same security purpose |
| react-i18next → **small custom i18n** | Fewer dependencies for two RTL languages |
| The farm list shows **all dates** by default | When today's slots are over, a "today" default showed almost nothing |
| Slot picker **above** farm info on mobile | The core journey comes first on small screens |
| Farm photos → **color cover** | Photo upload was not in the plan; no real photos exist |
| Village is a **fixed list** (+ "other") | Clean filters and translations |

## 5. Limitations (honest list)

- Local only: not deployed, single SQLite file, no backups.
- The season is simulated around today's date (it's December).
- Sessions never expire; no password reset; admins are created only by the seed.
- Server and browser must be in the same time zone.
- Map tiles need internet. Without it, the map is empty but everything else works.
- `npm audit` reports advisories in **dev-only** dependencies (Vite dev server). Not used in `npm run demo`.

## 6. Next steps

1. **Kinda:** run the 🟡 items manually; add the results to the acceptance matrix.
2. **Native review** of all Arabic and Hebrew texts (`client/src/i18n.jsx`).
3. **Usability test** with 5–10 classmates: time to find and book a slot (KPI < 2 min).
4. **Validate with real farmers:** would they keep auto-accept on? Would they pay ₪5 per visitor from season 2?
5. Put the code in the team **GitHub repo** and track the items above as Issues on the Projects board (syllabus §7).
6. Update the slides: product change (booking), new stakeholder and partner view, financial KPI, change log, demo.
7. Future backlog: WhatsApp/SMS notifications, phone OTP, deposit + online payment (together), visitor accounts, English UI.

---

*AI Use Log:* the code, tests, seed data and this report were drafted by an AI assistant (Claude) from the team's approved plan. The browser checks were run by the AI. The team must review, run and be able to explain every part before the defense (syllabus §8).
