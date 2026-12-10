// REST API. createApp(ctx) is used by index.js (real clock, file DB) and by the tests (fake clock, temp DB).
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  RuleError, slotsForDate, createBooking, lookupBooking, visitorCancel, farmerAction,
  getSchedule, generateSlots, isStale, touchFarm, normalizePhone, bookingStats, kpis, slotDate, toMin, ymd,
} from './rules.js';
import { login, requireRole, publicUser, hashPassword } from './auth.js';

const CHERRY = ['available', 'limited', 'finished'];

export function createApp(ctx, { staticDir } = {}) {
  const { db } = ctx;
  const app = express();
  app.use(express.json({ limit: '50kb' }));

  const farmerOnly = requireRole(db, 'farmer');
  const adminOnly = requireRole(db, 'admin');
  const anyUser = requireRole(db, 'farmer', 'admin');
  const now = () => ctx.now();

  const publicFarm = (f) => {
    const s = getSchedule(db, f.id);
    return {
      id: f.id, name_ar: f.name_ar, name_he: f.name_he, village: f.village, lat: f.lat, lng: f.lng,
      description_ar: f.description_ar, description_he: f.description_he, phone: f.phone,
      price_per_kg: f.price_per_kg, entry_fee: f.entry_fee, cherry_status: f.cherry_status,
      is_open: !!f.is_open, color: f.color, updated_at: f.updated_at, stale: isStale(f, now()),
      schedule: s && { open_days: s.open_days, open_time: s.open_time, close_time: s.close_time, slot_minutes: s.slot_minutes, capacity: s.capacity },
    };
  };
  const myFarm = (req) => {
    const f = db.prepare('SELECT * FROM farms WHERE owner_id = ?').get(req.user.id);
    if (!f) throw new RuleError('farm_not_found', 404);
    return f;
  };

  // ---------------- public (visitor) ----------------
  app.get('/api/meta', (req, res) => res.json({ today: ymd(now()), now: now().toISOString() }));

  // V1: approved farms only (BR-01). Optional filters: date (≥1 free slot), village, cherry status.
  app.get('/api/farms', (req, res) => {
    let farms = db.prepare(`SELECT * FROM farms WHERE status = 'approved' ORDER BY name_ar`).all();
    if (req.query.village) farms = farms.filter((f) => f.village === req.query.village);
    if (req.query.cherry) farms = farms.filter((f) => f.cherry_status === req.query.cherry);
    let list = farms.map(publicFarm);
    if (req.query.date) {
      list = list
        .map((f) => {
          const day = slotsForDate(ctx, farms.find((x) => x.id === f.id), req.query.date);
          return { ...f, freeSlots: day.slots.filter((s) => s.state === 'available').length, freePlaces: day.slots.reduce((a, s) => a + (s.state === 'available' ? s.left : 0), 0) };
        })
        .filter((f) => f.freeSlots > 0);
    }
    const villages = [...new Set(db.prepare(`SELECT village FROM farms WHERE status = 'approved'`).all().map((r) => r.village))].sort();
    res.json({ farms: list, villages });
  });

  app.get('/api/farms/:id', (req, res) => {
    const f = db.prepare(`SELECT * FROM farms WHERE id = ? AND status = 'approved'`).get(Number(req.params.id));
    if (!f) throw new RuleError('farm_unavailable', 404);
    res.json(publicFarm(f));
  });

  app.get('/api/farms/:id/slots', (req, res) => {
    const f = db.prepare(`SELECT * FROM farms WHERE id = ? AND status = 'approved'`).get(Number(req.params.id));
    if (!f) throw new RuleError('farm_unavailable', 404);
    res.json(slotsForDate(ctx, f, String(req.query.date ?? ymd(now()))));
  });

  app.post('/api/bookings', (req, res) => res.status(201).json(createBooking(ctx, req.body ?? {})));
  // Lookup uses POST so the phone number never appears in a URL.
  app.post('/api/bookings/lookup', (req, res) => res.json(lookupBooking(ctx, req.body?.code, req.body?.phone)));
  app.post('/api/bookings/cancel', (req, res) => res.json(visitorCancel(ctx, req.body?.code, req.body?.phone)));

  // ---------------- auth ----------------
  app.post('/api/auth/login', (req, res) => res.json(login(db, req.body?.email, req.body?.password)));
  app.get('/api/auth/me', anyUser, (req, res) => res.json(publicUser(req.user)));
  app.post('/api/auth/logout', anyUser, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    res.json({ ok: true });
  });

  // F1: a new farmer + farm. The farm stays hidden until an admin approves it (BR-01, J5).
  app.post('/api/auth/register', (req, res) => {
    const b = req.body ?? {};
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new RuleError('invalid_email');
    if (String(b.password ?? '').length < 8) throw new RuleError('weak_password');
    if (String(b.name ?? '').trim().length < 2) throw new RuleError('invalid_name');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new RuleError('email_taken', 409);
    const farm = validateFarm(b.farm ?? {}, true);
    const ts = now().toISOString();
    db.exec('BEGIN');
    try {
      const u = db.prepare(`INSERT INTO users (email, password_hash, role, name, created_at) VALUES (?, ?, 'farmer', ?, ?)`)
        .run(email, hashPassword(String(b.password)), String(b.name).trim(), ts);
      const f = db.prepare(`INSERT INTO farms (owner_id, name_ar, name_he, village, lat, lng, description_ar, description_he, phone, price_per_kg, entry_fee, cherry_status, is_open, status, updated_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', ?, ?)`)
        .run(Number(u.lastInsertRowid), farm.name_ar, farm.name_he, farm.village, farm.lat, farm.lng, farm.description_ar, farm.description_he, farm.phone, farm.price_per_kg, farm.entry_fee, farm.cherry_status, ts, ts);
      db.prepare('INSERT INTO schedules (farm_id) VALUES (?)').run(Number(f.lastInsertRowid));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    res.status(201).json(login(db, email, b.password));
  });

  // ---------------- farmer (BR-02: only their own farm) ----------------
  app.get('/api/my/farm', farmerOnly, (req, res) => {
    const f = myFarm(req);
    res.json({ ...publicFarm(f), status: f.status, schedule: getSchedule(db, f.id) });
  });

  app.put('/api/my/farm', farmerOnly, (req, res) => {
    const f = myFarm(req);
    const v = validateFarm({ ...f, ...req.body }, false);
    db.prepare(`UPDATE farms SET name_ar=?, name_he=?, village=?, lat=?, lng=?, description_ar=?, description_he=?, phone=?, price_per_kg=?, entry_fee=?, cherry_status=?, is_open=? WHERE id=?`)
      .run(v.name_ar, v.name_he, v.village, v.lat, v.lng, v.description_ar, v.description_he, v.phone, v.price_per_kg, v.entry_fee, v.cherry_status, v.is_open ? 1 : 0, f.id);
    touchFarm(ctx, f.id);
    res.json({ ok: true });
  });

  // J4 step 3: "My info is still correct" — refreshes last-updated without changes (BR-12).
  app.post('/api/my/farm/confirm', farmerOnly, (req, res) => {
    touchFarm(ctx, myFarm(req).id);
    res.json({ ok: true });
  });

  app.put('/api/my/schedule', farmerOnly, (req, res) => {
    const f = myFarm(req);
    const s = validateSchedule(req.body ?? {});
    db.prepare(`UPDATE schedules SET open_days=?, open_time=?, close_time=?, slot_minutes=?, capacity=?, auto_accept=?, auto_enabled=? WHERE farm_id=?`)
      .run(JSON.stringify(s.open_days), s.open_time, s.close_time, s.slot_minutes, s.capacity, s.auto_accept, s.auto_enabled ? 1 : 0, f.id);
    touchFarm(ctx, f.id);
    res.json({ ok: true, slots: generateSlots(s) });
  });

  app.get('/api/my/bookings', farmerOnly, (req, res) => {
    const f = myFarm(req);
    slotsForDate(ctx, f, ymd(now())); // runs expiry first
    const t = now();
    const rows = db.prepare('SELECT * FROM bookings WHERE farm_id = ? ORDER BY date, start_time, id').all(f.id);
    res.json(rows.map((b) => ({
      ...b, auto: !!b.auto,
      slotStarted: slotDate(b.date, b.start_time) <= t,
      slotEnded: slotDate(b.date, b.end_time) <= t,
    })));
  });

  app.post('/api/my/bookings/:id/:action', farmerOnly, (req, res) => {
    res.json(farmerAction(ctx, myFarm(req).id, req.params.id, req.params.action, req.body?.message));
  });

  app.get('/api/my/summary', farmerOnly, (req, res) => {
    const f = myFarm(req);
    const stats = bookingStats(ctx, f.id);
    const today = ymd(now());
    const todays = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(people),0) AS p FROM bookings WHERE farm_id = ? AND date = ? AND status = 'confirmed'`).get(f.id, today);
    res.json({ ...stats, today: { bookings: todays.n, people: todays.p }, stale: isStale(f, now()), updated_at: f.updated_at, farmStatus: f.status });
  });

  // ---------------- admin ----------------
  app.get('/api/admin/farms', adminOnly, (req, res) => {
    res.json(db.prepare(`SELECT f.*, u.name AS owner_name, u.email AS owner_email FROM farms f JOIN users u ON u.id = f.owner_id
      ORDER BY CASE f.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, f.created_at DESC`).all()
      .map((f) => ({ ...f, stale: isStale(f, now()) })));
  });

  app.post('/api/admin/farms/:id/:decision', adminOnly, (req, res) => {
    const status = { approve: 'approved', reject: 'rejected' }[req.params.decision];
    if (!status) throw new RuleError('unknown_action');
    const r = db.prepare('UPDATE farms SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    if (!r.changes) throw new RuleError('farm_not_found', 404);
    res.json({ ok: true, status });
  });

  app.get('/api/admin/kpis', adminOnly, (req, res) => res.json(kpis(ctx)));

  // ---------------- static client + errors ----------------
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof RuleError) return res.status(err.status).json({ error: err.code });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  });
  return app;
}

function validateFarm(f, isNew) {
  const name_ar = String(f.name_ar ?? '').trim();
  if (name_ar.length < 2) throw new RuleError('invalid_farm_name');
  const village = String(f.village ?? '').trim();
  if (village.length < 2) throw new RuleError('invalid_village');
  const phone = normalizePhone(String(f.phone ?? ''));
  if (!phone) throw new RuleError('invalid_phone');
  const price = Number(f.price_per_kg ?? 0);
  const fee = Number(f.entry_fee ?? 0);
  if (!(price >= 0) || !(fee >= 0)) throw new RuleError('invalid_price');
  const cherry = f.cherry_status ?? 'available';
  if (!CHERRY.includes(cherry)) throw new RuleError('invalid_cherry_status');
  const num = (x) => (x === '' || x === null || x === undefined || Number.isNaN(Number(x)) ? null : Number(x));
  return {
    name_ar, name_he: String(f.name_he ?? '').trim(), village,
    lat: num(f.lat), lng: num(f.lng),
    description_ar: String(f.description_ar ?? '').trim().slice(0, 1000),
    description_he: String(f.description_he ?? '').trim().slice(0, 1000),
    phone, price_per_kg: price, entry_fee: fee, cherry_status: cherry,
    is_open: isNew ? true : f.is_open === true || f.is_open === 1,
  };
}

function validateSchedule(s) {
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const days = Array.isArray(s.open_days) ? [...new Set(s.open_days.map(Number))].filter((d) => d >= 0 && d <= 6) : [];
  if (!hhmm.test(s.open_time ?? '') || !hhmm.test(s.close_time ?? '')) throw new RuleError('invalid_time');
  const slot = Number(s.slot_minutes);
  if (!Number.isInteger(slot) || slot < 30 || slot > 480) throw new RuleError('invalid_slot_length');
  if (toMin(s.close_time) - toMin(s.open_time) < slot) throw new RuleError('hours_shorter_than_slot');
  const capacity = Number(s.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw new RuleError('invalid_capacity');
  const auto = Number(s.auto_accept);
  if (!Number.isInteger(auto) || auto < 0 || auto > capacity) throw new RuleError('invalid_auto_accept');
  return { open_days: days.sort(), open_time: s.open_time, close_time: s.close_time, slot_minutes: slot, capacity, auto_accept: auto, auto_enabled: !!s.auto_enabled };
}
