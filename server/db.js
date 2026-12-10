// Database layer: SQLite through Node's built-in `node:sqlite` (no native build, no extra dependency).
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const DEFAULT_DB_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'golan.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('farmer','admin')),
  name          TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farms (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id       INTEGER NOT NULL REFERENCES users(id),
  name_ar        TEXT NOT NULL,
  name_he        TEXT NOT NULL DEFAULT '',
  village        TEXT NOT NULL,
  lat            REAL,
  lng            REAL,
  description_ar TEXT NOT NULL DEFAULT '',
  description_he TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL,
  price_per_kg   REAL NOT NULL DEFAULT 0,
  entry_fee      REAL NOT NULL DEFAULT 0,
  cherry_status  TEXT NOT NULL DEFAULT 'available' CHECK (cherry_status IN ('available','limited','finished')),
  is_open        INTEGER NOT NULL DEFAULT 1,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  color          TEXT NOT NULL DEFAULT '#9b1b30',
  updated_at     TEXT NOT NULL,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
  farm_id      INTEGER PRIMARY KEY REFERENCES farms(id),
  open_days    TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  open_time    TEXT NOT NULL DEFAULT '08:00',
  close_time   TEXT NOT NULL DEFAULT '16:00',
  slot_minutes INTEGER NOT NULL DEFAULT 120,
  capacity     INTEGER NOT NULL DEFAULT 30,
  auto_accept  INTEGER NOT NULL DEFAULT 15,
  auto_enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS bookings (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT UNIQUE,
  farm_id        INTEGER NOT NULL REFERENCES farms(id),
  date           TEXT NOT NULL,
  start_time     TEXT NOT NULL,
  end_time       TEXT NOT NULL,
  people         INTEGER NOT NULL CHECK (people >= 1),
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  group_type     TEXT NOT NULL DEFAULT 'family',
  notes          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL CHECK (status IN
                   ('pending','confirmed','rejected','expired','cancelled_visitor','cancelled_farmer','attended','no_show')),
  auto           INTEGER NOT NULL DEFAULT 0,
  farmer_message TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL,
  decided_at     TEXT,
  updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings (farm_id, date, start_time);
`;

export function openDb(file = DEFAULT_DB_PATH) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

export function resetDb(db) {
  db.exec('DROP TABLE IF EXISTS bookings; DROP TABLE IF EXISTS schedules; DROP TABLE IF EXISTS farms; DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS users;');
  db.exec(SCHEMA);
}

/** Run fn inside a transaction (synchronous). */
export function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
