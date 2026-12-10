// Automated acceptance tests for the business rules (owner: Kinda — QA).
// Each test names the AC / BR it proves. A fake clock lets us jump in time.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { hashPassword } from '../auth.js';
import { createApp } from '../app.js';
import {
  createBooking, lookupBooking, visitorCancel, farmerAction, slotsForDate, expirePending,
  isStale, touchFarm, bookingStats, normalizePhone,
} from '../rules.js';

const START = new Date('2027-06-01T07:00:00'); // a Tuesday in cherry season, local time
const DAY = '2027-06-02';                       // tomorrow
let ctx;
let clock;
let farmA;
let farmB;

function setup() {
  const db = openDb(':memory:');
  clock = new Date(START);
  ctx = { db, now: () => new Date(clock) };
  const ts = START.toISOString();
  const mkFarm = (email, name, status = 'approved') => {
    const u = db.prepare(`INSERT INTO users (email, password_hash, role, name, created_at) VALUES (?, ?, 'farmer', ?, ?)`).run(email, hashPassword('demo1234'), name, ts);
    const f = db.prepare(`INSERT INTO farms (owner_id, name_ar, village, phone, status, updated_at, created_at) VALUES (?, ?, 'majdal_shams', '0500000001', ?, ?, ?)`)
      .run(Number(u.lastInsertRowid), name, status, ts, ts);
    const id = Number(f.lastInsertRowid);
    // 08:00–16:00, 2-hour slots, capacity 30, first 15 places auto-accepted
    db.prepare(`INSERT INTO schedules (farm_id, open_days, open_time, close_time, slot_minutes, capacity, auto_accept, auto_enabled) VALUES (?, '[0,1,2,3,4,5,6]', '08:00', '16:00', 120, 30, 15, 1)`).run(id);
    return db.prepare('SELECT * FROM farms WHERE id = ?').get(id);
  };
  farmA = mkFarm('a@golan.test', 'Farm A');
  farmB = mkFarm('b@golan.test', 'Farm B');
  db.prepare(`INSERT INTO users (email, password_hash, role, name, created_at) VALUES ('admin@golan.test', ?, 'admin', 'Admin', ?)`).run(hashPassword('admin1234'), ts);
}

const book = (people, extra = {}) => createBooking(ctx, {
  farmId: farmA.id, date: DAY, start: '08:00', people, name: 'Visitor', phone: '0501234567', ...extra,
});
const errCode = (fn) => { try { fn(); } catch (e) { return e.code; } return null; };
const advanceHours = (h) => { clock = new Date(+clock + h * 3600 * 1000); };

beforeEach(setup);

test('AC-06 / BR-03: slots follow the schedule and show places left', () => {
  const day = slotsForDate(ctx, farmA, DAY);
  assert.deepEqual(day.slots.map((s) => s.start), ['08:00', '10:00', '12:00', '14:00']);
  book(10);
  assert.equal(slotsForDate(ctx, farmA, DAY).slots[0].left, 20);
});

test('AC-07 / BR-05: hybrid acceptance — 10 and 5 auto-confirmed, next 4 pending', () => {
  assert.equal(book(10).status, 'confirmed');
  assert.equal(book(5).status, 'confirmed');
  assert.equal(book(4).status, 'pending');
});

test('BR-05: a big group that does not fit the auto places waits in full', () => {
  book(10);
  const b = book(8); // 10 + 8 > 15
  assert.equal(b.status, 'pending');
  assert.equal(b.auto, false);
});

test('BR-16: auto-accept turned off → every booking is pending', () => {
  ctx.db.prepare('UPDATE schedules SET auto_enabled = 0 WHERE farm_id = ?').run(farmA.id);
  assert.equal(book(2).status, 'pending');
});

test('AC-06 / BR-04 / BR-06: pending holds places; full slot cannot be booked', () => {
  book(15);            // confirmed
  book(15);            // pending — still holds 15 places
  const slot = slotsForDate(ctx, farmA, DAY).slots[0];
  assert.equal(slot.left, 0);
  assert.equal(slot.state, 'full');
  assert.equal(errCode(() => book(1)), 'slot_full');
});

test('AC-08: more people than places left is rejected', () => {
  book(15);
  book(10);
  assert.equal(errCode(() => book(6)), 'not_enough_places');
});

test('AC-08 / BR-11: validation of required fields', () => {
  assert.equal(errCode(() => book(2, { name: '' })), 'invalid_name');
  assert.equal(errCode(() => book(2, { phone: '12345' })), 'invalid_phone');
  assert.equal(errCode(() => book(0)), 'invalid_people');
  assert.equal(errCode(() => book(2, { date: '2027-05-30' })), 'date_in_past');
  assert.equal(errCode(() => book(2, { date: '2027-06-20' })), 'date_out_of_window'); // > 14 days
  assert.equal(errCode(() => book(2, { start: '09:00' })), 'slot_not_found');
});

test('BR-11: phone normalisation', () => {
  assert.equal(normalizePhone('050-123 4567'), '0501234567');
  assert.equal(normalizePhone('+972501234567'), '0501234567');
  assert.equal(normalizePhone('0212345678'), null);
});

test('AC-09 / AC-10: unique code; lookup needs the right phone', () => {
  const a = book(2);
  const b = book(2);
  assert.match(a.code, /^GE-\d+$/);
  assert.notEqual(a.code, b.code);
  assert.equal(lookupBooking(ctx, a.code, '050-1234567').code, a.code);
  assert.equal(errCode(() => lookupBooking(ctx, a.code, '0509999999')), 'booking_not_found');
});

test('AC-11: farmer accepts one pending booking and rejects another', () => {
  book(15);
  const p1 = book(3);
  const p2 = book(3);
  const id = (code) => ctx.db.prepare('SELECT id FROM bookings WHERE code = ?').get(code).id;
  farmerAction(ctx, farmA.id, id(p1.code), 'accept');
  farmerAction(ctx, farmA.id, id(p2.code), 'reject', 'Too late in the season');
  assert.equal(lookupBooking(ctx, p1.code, '0501234567').status, 'confirmed');
  const r = lookupBooking(ctx, p2.code, '0501234567');
  assert.equal(r.status, 'rejected');
  assert.equal(r.farmerMessage, 'Too late in the season');
});

test('AC-12 / BR-08: farmer cancels a confirmed booking with a message → places freed', () => {
  const b = book(10);
  const id = ctx.db.prepare('SELECT id FROM bookings WHERE code = ?').get(b.code).id;
  farmerAction(ctx, farmA.id, id, 'cancel', 'Rain');
  const seen = lookupBooking(ctx, b.code, '0501234567');
  assert.equal(seen.status, 'cancelled_farmer');
  assert.equal(seen.farmerMessage, 'Rain');
  assert.equal(slotsForDate(ctx, farmA, DAY).slots[0].left, 30);
});

test('AC-13 / BR-09: visitor cancels before the slot; not after it started', () => {
  const b = book(4);
  assert.equal(visitorCancel(ctx, b.code, '0501234567').status, 'cancelled_visitor');
  assert.equal(slotsForDate(ctx, farmA, DAY).slots[0].left, 30);
  const c = book(4);
  clock = new Date(`${DAY}T08:30:00`);
  assert.equal(errCode(() => visitorCancel(ctx, c.code, '0501234567')), 'slot_started');
});

test('AC-14 / BR-07: pending expires after 24 h and frees its places', () => {
  book(15);
  const p = book(10);
  advanceHours(23);
  expirePending(ctx);
  assert.equal(lookupBooking(ctx, p.code, '0501234567').status, 'pending');
  advanceHours(1);
  assert.equal(lookupBooking(ctx, p.code, '0501234567').status, 'expired');
  assert.equal(slotsForDate(ctx, farmA, DAY).slots[0].left, 15);
});

test('AC-15 / BR-15: attendance only after the slot ended', () => {
  const b = book(4);
  const id = ctx.db.prepare('SELECT id FROM bookings WHERE code = ?').get(b.code).id;
  assert.equal(errCode(() => farmerAction(ctx, farmA.id, id, 'attended')), 'slot_not_ended');
  clock = new Date(`${DAY}T10:05:00`);
  assert.equal(farmerAction(ctx, farmA.id, id, 'attended').status, 'attended');
});

test('AC-16 / BR-02: a farmer cannot act on another farm\'s booking', () => {
  const b = book(4);
  const id = ctx.db.prepare('SELECT id FROM bookings WHERE code = ?').get(b.code).id;
  assert.equal(errCode(() => farmerAction(ctx, farmB.id, id, 'cancel')), 'booking_not_found');
});

test('AC-05 / BR-12: stale after 48 h; "still correct" refreshes it', () => {
  assert.equal(isStale(farmA, ctx.now()), false);
  advanceHours(49);
  assert.equal(isStale(farmA, ctx.now()), true);
  touchFarm(ctx, farmA.id);
  const fresh = ctx.db.prepare('SELECT * FROM farms WHERE id = ?').get(farmA.id);
  assert.equal(isStale(fresh, ctx.now()), false);
});

test('AC-20: KPI counts (no-show rate, potential commission)', () => {
  const a = book(4);
  const n = book(6);
  const id = (code) => ctx.db.prepare('SELECT id FROM bookings WHERE code = ?').get(code).id;
  clock = new Date(`${DAY}T10:05:00`);
  farmerAction(ctx, farmA.id, id(a.code), 'attended');
  farmerAction(ctx, farmA.id, id(n.code), 'no_show');
  const s = bookingStats(ctx, farmA.id);
  assert.equal(s.attendedPeople, 4);
  assert.equal(s.potentialCommission, 20);
  assert.equal(s.noShowRate, 0.5);
});

// ---------- HTTP-level checks (auth, ownership, admin approval) ----------
async function withServer(fn) {
  const app = createApp(ctx);
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://localhost:${srv.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  try { await fn(call); } finally { srv.close(); }
}

test('AC-16: invalid login rejected; farmer only sees own bookings', async () => {
  book(4);
  createBooking(ctx, { farmId: farmB.id, date: DAY, start: '08:00', people: 2, name: 'Other', phone: '0501111111' });
  await withServer(async (call) => {
    assert.equal((await call('POST', '/api/auth/login', { email: 'a@golan.test', password: 'wrong' })).status, 401);
    const { body: { token } } = await call('POST', '/api/auth/login', { email: 'a@golan.test', password: 'demo1234' });
    const mine = await call('GET', '/api/my/bookings', null, token);
    assert.equal(mine.body.length, 1);
    assert.ok(mine.body.every((b) => b.farm_id === farmA.id));
    const otherId = ctx.db.prepare('SELECT id FROM bookings WHERE farm_id = ?').get(farmB.id).id;
    assert.equal((await call('POST', `/api/my/bookings/${otherId}/cancel`, {}, token)).status, 404);
    assert.equal((await call('GET', '/api/admin/kpis', null, token)).status, 403);
  });
});

test('AC-01 / AC-17: a new farm is hidden until the admin approves it', async () => {
  await withServer(async (call) => {
    const reg = await call('POST', '/api/auth/register', {
      email: 'new@golan.test', password: 'password1', name: 'New Farmer',
      farm: { name_ar: 'مزرعة جديدة', village: 'buqata', phone: '0502222222', price_per_kg: 30, entry_fee: 10 },
    });
    assert.equal(reg.status, 201);
    const listed = async () => (await call('GET', '/api/farms')).body.farms.map((f) => f.name_ar);
    assert.ok(!(await listed()).includes('مزرعة جديدة'));
    const { body: { token } } = await call('POST', '/api/auth/login', { email: 'admin@golan.test', password: 'admin1234' });
    const pending = (await call('GET', '/api/admin/farms', null, token)).body.find((f) => f.name_ar === 'مزرعة جديدة');
    assert.equal(pending.status, 'pending');
    await call('POST', `/api/admin/farms/${pending.id}/approve`, {}, token);
    assert.ok((await listed()).includes('مزرعة جديدة'));
  });
});

test('AC-02: date filter only lists farms with a free slot that day', async () => {
  ctx.db.prepare('UPDATE schedules SET capacity = 5, auto_accept = 5 WHERE farm_id = ?').run(farmA.id);
  for (const start of ['08:00', '10:00', '12:00', '14:00']) book(5, { start });
  await withServer(async (call) => {
    const names = (await call('GET', `/api/farms?date=${DAY}`)).body.farms.map((f) => f.name_ar);
    assert.deepEqual(names, ['Farm B']);
  });
});
