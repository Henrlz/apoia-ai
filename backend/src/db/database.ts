import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { seedCampaigns } from './seed.js';

export type Database = DatabaseSync;

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS campaigns (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT    NOT NULL UNIQUE,
  title       TEXT    NOT NULL,
  summary     TEXT    NOT NULL,
  description TEXT    NOT NULL,
  organizer   TEXT    NOT NULL,
  emoji       TEXT    NOT NULL,
  goal_cents  INTEGER NOT NULL CHECK (goal_cents > 0),
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT    NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS payments (
  id                 TEXT    PRIMARY KEY,
  user_id            INTEGER NOT NULL REFERENCES users(id),
  campaign_id        INTEGER NOT NULL REFERENCES campaigns(id),
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  currency           TEXT    NOT NULL DEFAULT 'BRL',
  method             TEXT    NOT NULL,
  status             TEXT    NOT NULL,
  reference          TEXT    NOT NULL UNIQUE,
  gateway            TEXT    NOT NULL,
  gateway_payment_id TEXT    UNIQUE,
  pix_code           TEXT,
  message            TEXT,
  error_message      TEXT,
  simulated          INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT    NOT NULL DEFAULT ${NOW},
  updated_at         TEXT    NOT NULL DEFAULT ${NOW}
);

CREATE INDEX IF NOT EXISTS idx_payments_user     ON payments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_campaign ON payments (campaign_id, status);

CREATE TABLE IF NOT EXISTS webhook_events (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  gateway            TEXT NOT NULL,
  gateway_payment_id TEXT,
  status             TEXT,
  outcome            TEXT NOT NULL,
  payload            TEXT NOT NULL,
  received_at        TEXT NOT NULL DEFAULT ${NOW}
);
`;

/** Abre (ou cria) o banco SQLite, aplica o schema e garante as campanhas de exemplo. */
export function openDatabase(path: string): Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  seedCampaigns(db);
  return db;
}
