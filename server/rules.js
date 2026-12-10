// Business rules of the approved MVP plan (BR-01 … BR-16).
// Every function takes ctx = { db, now } where now() returns the current Date.
// Injecting the clock lets the tests simulate "24 hours later" or "after the slot ended".
import { tx } from './db.js';

export const BOOKING_WINDOW_DAYS = 14;   // BR-10
export const PENDING_EXPIRY_HOURS = 24;  // BR-07
export const STALE_HOURS = 48;           // BR-12
export const COMMISSION_PER_PERSON = 5;  // D14 — potential commission (₪), not charged in the pilot
const ACTIVE = ['pending', 'confirmed']; // statuses that hold places (BR-04)
const HOUR = 3600 * 1000;

export class RuleError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// ---------- time helpers (local time) ----------
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const slotDate = (date, hhmm) => new Date(`${date}T${hhmm}:00`);
const iso = (d) => d.toISOString();
const isValidYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(slotDate(s, '00:00').getTime());

// ---------- phone (BR-11) ----------
/** Israeli mobile: 05XXXXXXXX, also accepts +9725…, spaces and dashes. Returns normalized or null. */
export function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  let p = raw.replace(/[\s-]/g, '');
  if (p.startsWith('+972')) p = '0' + p.slice(4);
  else if (p.startsWith('972')) p = '0' + p.slice(3);
  return /^05\d{8}$/.test(p) ? p : null;
}

// ---------- schedule & slots (BR-03, BR-04, BR-06, BR-10) ----------
export function getSchedule(db, farmId) {
  const s = db.prepare('SELECT * FROM schedules WHERE farm_id = ?').get(farmId);
  if (!s) return null;
  return { ...s, open_days: JSON.parse(s.open_days), auto_enabled: !!s.auto_enabled };
}

export function generateSlots(schedule) {
  const slots = [];
  const close = toMin(schedule.close_time);
  for (let t = toMin(schedule.open_time); t + schedule.slot_minutes <= close; t += schedule.slot_minutes) {
    slots.push({ start: toHHMM(t), end: toHHMM(t + schedule.slot_minutes) });
  }
  return slots;
}

/** Why a date can't be booked, or null if it can. */
export function dateBlockReason(ctx, farm, schedule, date) {
  if (!isValidYmd(date)) return 'invalid_date';
  if (farm.status !== 'approved') return 'farm_unavailable';
  if (!farm.is_open || farm.cherry_status === 'finished') return 'farm_closed';
  const today = ymd(ctx.now());
  const last = ymd(addDays(ctx.now(), BOOKING_WINDOW_DAYS));
  if (date < today) return 'date_in_past';
  if (date > last) return 'date_out_of_window';
  if (!schedule.open_days.includes(slotDate(date, '00:00').getDay())) return 'closed_that_day';
  return null;
}

function slotUsage(db, farmId, date, start) {
  return db.prepare(`
    SELECT COALESCE(SUM(people), 0) AS taken,
           COALESCE(SUM(CASE WHEN status = 'confirmed' AND auto = 1 THEN people ELSE 0 END), 0) AS auto_used
    FROM bookings
    WHERE farm_id = ? AND date = ? AND start_time = ? AND status IN ('pending','confirmed')`).get(farmId, date, start);
}

/** Slots of one day with places left. Empty list + reason when the day isn't bookable. */
export function slotsForDate(ctx, farm, date) {
  expirePending(ctx);
  const schedule = getSchedule(ctx.db, farm.id);
  const reason = dateBlockReason(ctx, farm, schedule, date);
  if (reason) return { date, reason, slots: [] };
  const now = ctx.now();
  const slots = generateSlots(schedule).map(({ start, end }) => {
    const { taken } = slotUsage(ctx.db, farm.id, date, start);
    const left = Math.max(0, schedule.capacity - taken);
    const started = slotDate(date, start) <= now;
    return { start, end, capacity: schedule.capacity, left, state: started ? 'past' : left === 0 ? 'full' : 'available' };
  });
  return { date, reason: null, slots };
}

// ---------- expiry (BR-07) ----------
export function expirePending(ctx) {
  const now = ctx.now();
  const pending = ctx.db.prepare(`SELECT id, date, start_time, created_at FROM bookings WHERE status = 'pending'`).all();
  const stmt = ctx.db.prepare(`UPDATE bookings SET status = 'expired', updated_at = ? WHERE id = ?`);
  for (const b of pending) {
    const tooOld = now - new Date(b.created_at) >= PENDING_EXPIRY_HOURS * HOUR;
    const slotStarted = slotDate(b.date, b.start_time) <= now;
    if (tooOld || slotStarted) stmt.run(iso(now), b.id);
  }
}

// ---------- visitor booking (BR-04 … BR-06, BR-10, BR-11) ----------
const GROUP_TYPES = ['family', 'friends', 'couple', 'school', 'organized', 'other'];

export function createBooking(ctx, input) {
  const { db } = ctx;
  const farm = db.prepare('SELECT * FROM farms WHERE id = ?').get(Number(input.farmId));
  if (!farm || farm.status !== 'approved') throw new RuleError('farm_unavailable', 404);

  const name = String(input.name ?? '').trim();
  if (name.length < 2 || name.length > 80) throw new RuleError('invalid_name');
  const phone = normalizePhone(input.phone);
  if (!phone) throw new RuleError('invalid_phone');
  const people = Number(input.people);
  if (!Number.isInteger(people) || people < 1) throw new RuleError('invalid_people');
  const groupType = GROUP_TYPES.includes(input.groupType) ? input.groupType : 'other';
  const notes = String(input.notes ?? '').trim().slice(0, 500);

  expirePending(ctx);
  const schedule = getSchedule(db, farm.id);
  const reason = dateBlockReason(ctx, farm, schedule, input.date);
  if (reason) throw new RuleError(reason);
  const slot = generateSlots(schedule).find((s) => s.start === input.start);
  if (!slot) throw new RuleError('slot_not_found');
  if (slotDate(input.date, slot.start) <= ctx.now()) throw new RuleError('slot_started');

  return tx(db, () => {
    const { taken, auto_used } = slotUsage(db, farm.id, input.date, slot.start);
    const left = schedule.capacity - taken;
    if (left <= 0) throw new RuleError('slot_full', 409);
    if (people > left) throw new RuleError('not_enough_places', 409);

    // BR-05: confirm automatically while the auto-accept places of this slot are not used up.
    const auto = schedule.auto_enabled && auto_used + people <= schedule.auto_accept;
    const status = auto ? 'confirmed' : 'pending';
    const now = iso(ctx.now());
    const res = db.prepare(`
      INSERT INTO bookings (farm_id, date, start_time, end_time, people, name, phone, group_type, notes, status, auto, created_at, decided_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(farm.id, input.date, slot.start, slot.end, people, name, phone, groupType, notes, status, auto ? 1 : 0, now, auto ? now : null, now);
    const id = Number(res.lastInsertRowid);
    const code = `GE-${1000 + id}`;
    db.prepare('UPDATE bookings SET code = ? WHERE id = ?').run(code, id);
    return publicBooking(db, getBooking(db, id));
  });
}

export function getBooking(db, id) {
  return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
}

/** What the visitor may see about their booking (V4, V5). */
export function publicBooking(db, b) {
  const farm = db.prepare('SELECT id, name_ar, name_he, village, phone FROM farms WHERE id = ?').get(b.farm_id);
  return {
    code: b.code, status: b.status, date: b.date, start: b.start_time, end: b.end_time,
    people: b.people, name: b.name, groupType: b.group_type, notes: b.notes,
    farmerMessage: b.farmer_message, auto: !!b.auto, createdAt: b.created_at, farm,
  };
}

function findByCodeAndPhone(db, code, rawPhone) {
  const phone = normalizePhone(rawPhone);
  const b = db.prepare('SELECT * FROM bookings WHERE code = ?').get(String(code ?? '').trim().toUpperCase());
  // Same answer for "wrong code" and "wrong phone" so codes can't be probed.
  if (!b || !phone || b.phone !== phone) throw new RuleError('booking_not_found', 404);
  return b;
}

export function lookupBooking(ctx, code, phone) {
  expirePending(ctx);
  return publicBooking(ctx.db, findByCodeAndPhone(ctx.db, code, phone));
}

// BR-09: visitor cancels before the slot starts.
export function visitorCancel(ctx, code, phone) {
  expirePending(ctx);
  const b = findByCodeAndPhone(ctx.db, code, phone);
  if (!ACTIVE.includes(b.status)) throw new RuleError('cannot_cancel', 409);
  if (slotDate(b.date, b.start_time) <= ctx.now()) throw new RuleError('slot_started', 409);
  ctx.db.prepare(`UPDATE bookings SET status = 'cancelled_visitor', updated_at = ? WHERE id = ?`).run(iso(ctx.now()), b.id);
  return publicBooking(ctx.db, getBooking(ctx.db, b.id));
}

// ---------- farmer actions (BR-02, BR-08, BR-15) ----------
const TRANSITIONS = {
  accept:   { from: ['pending'],   to: 'confirmed',        decides: true },
  reject:   { from: ['pending'],   to: 'rejected',         decides: true },
  cancel:   { from: ['confirmed'], to: 'cancelled_farmer' },
  attended: { from: ['confirmed'], to: 'attended',         afterSlot: true },
  no_show:  { from: ['confirmed'], to: 'no_show',          afterSlot: true },
};

export function farmerAction(ctx, farmId, bookingId, action, message = '') {
  expirePending(ctx);
  const t = TRANSITIONS[action];
  if (!t) throw new RuleError('unknown_action');
  const b = getBooking(ctx.db, Number(bookingId));
  if (!b || b.farm_id !== farmId) throw new RuleError('booking_not_found', 404); // other farms' bookings are invisible
  if (!t.from.includes(b.status)) throw new RuleError('invalid_transition', 409);
  const now = ctx.now();
  if (t.afterSlot && slotDate(b.date, b.end_time) > now) throw new RuleError('slot_not_ended', 409);
  if (action === 'accept' && slotDate(b.date, b.start_time) <= now) throw new RuleError('slot_started', 409);
  ctx.db.prepare(`UPDATE bookings SET status = ?, farmer_message = ?, updated_at = ?, decided_at = COALESCE(?, decided_at) WHERE id = ?`)
    .run(t.to, String(message ?? '').trim().slice(0, 300) || b.farmer_message, iso(now), t.decides ? iso(now) : null, b.id);
  return getBooking(ctx.db, b.id);
}

// ---------- freshness (BR-12) ----------
export function isStale(farm, now) {
  return now - new Date(farm.updated_at) > STALE_HOURS * HOUR;
}

export function touchFarm(ctx, farmId) {
  ctx.db.prepare('UPDATE farms SET updated_at = ? WHERE id = ?').run(iso(ctx.now()), farmId);
}

// ---------- KPIs (AC-20) ----------
function countBy(rows, key) {
  return rows.reduce((acc, r) => ({ ...acc, [r[key]]: (acc[r[key]] ?? 0) + r.n }), {});
}

export function bookingStats(ctx, farmId = null) {
  expirePending(ctx);
  const where = farmId ? 'WHERE farm_id = ?' : '';
  const args = farmId ? [farmId] : [];
  const byStatus = countBy(ctx.db.prepare(`SELECT status, COUNT(*) AS n FROM bookings ${where} GROUP BY status`).all(...args), 'status');
  const attendedPeople = ctx.db.prepare(`SELECT COALESCE(SUM(people),0) AS p FROM bookings ${where ? where + ' AND' : 'WHERE'} status = 'attended'`).get(...args).p;
  const attended = byStatus.attended ?? 0;
  const noShow = byStatus.no_show ?? 0;

  // Manual requests that got an answer (accepted/rejected) or ran out of time (expired).
  const manual = ctx.db.prepare(`
    SELECT created_at, decided_at, status FROM bookings
    ${where ? where + ' AND' : 'WHERE'} auto = 0 AND (decided_at IS NOT NULL OR status = 'expired')`).all(...args);
  const answeredIn24h = manual.filter((b) => b.decided_at && new Date(b.decided_at) - new Date(b.created_at) <= PENDING_EXPIRY_HOURS * HOUR).length;

  return {
    total: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byStatus,
    attendedPeople,
    noShowRate: attended + noShow ? noShow / (attended + noShow) : null,
    manualAnswered24hRate: manual.length ? answeredIn24h / manual.length : null,
    manualDecisions: manual.length,
    potentialCommission: attendedPeople * COMMISSION_PER_PERSON,
  };
}

export function kpis(ctx) {
  const farms = ctx.db.prepare('SELECT * FROM farms').all();
  const approved = farms.filter((f) => f.status === 'approved');
  const fresh = approved.filter((f) => !isStale(f, ctx.now())).length;
  return {
    farms: {
      total: farms.length,
      approved: approved.length,
      pending: farms.filter((f) => f.status === 'pending').length,
      freshRate: approved.length ? fresh / approved.length : null,
    },
    bookings: bookingStats(ctx),
    commissionPerPerson: COMMISSION_PER_PERSON,
  };
}
