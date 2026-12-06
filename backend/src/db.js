import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  }

  const db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      rut TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      service TEXT NOT NULL,
      amount INTEGER NOT NULL,
      due_day INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      period TEXT NOT NULL,
      amount INTEGER NOT NULL,
      paid_on TEXT NOT NULL,
      reference TEXT NOT NULL DEFAULT '',
      method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'paid',
      provider_ref TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_paid_period
      ON payments(client_id, period)
      WHERE status = 'paid';

    CREATE INDEX IF NOT EXISTS idx_payments_client_order
      ON payments(client_id, paid_on DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS checkout_attempts (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      period TEXT NOT NULL,
      amount INTEGER NOT NULL,
      checkout_token TEXT UNIQUE NOT NULL,
      return_token TEXT UNIQUE NOT NULL,
      provider_order_id TEXT,
      checkout_url TEXT,
      status TEXT NOT NULL DEFAULT 'created',
      expires_at INTEGER NOT NULL,
      return_expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_checkout_client_period
      ON checkout_attempts(client_id, period, status);

    CREATE TABLE IF NOT EXISTS staff_sessions (
      token TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `)

  return db
}
