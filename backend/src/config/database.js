import Database from 'better-sqlite3';
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import logger from './logger.js';

const dbPath = process.env.DB_PATH || './data/payments.db';
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

let db;

export function getDb() {
  if (!db) {
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');
    runMigrations(db);
    logger.info('Database initialized', { path: dbPath });
  }
  return db;
}

function runMigrations(db) {
  db.exec(`
    -- Payments table: core payment records
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      description TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK(status IN ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED')),
      retry_count INTEGER NOT NULL DEFAULT 0,
      max_retries INTEGER NOT NULL DEFAULT 3,
      gateway_reference TEXT,
      gateway_response TEXT,
      failure_reason TEXT,
      metadata TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      processed_at TEXT,
      next_retry_at TEXT
    );

    -- Idempotency keys table: maps client keys to payment IDs
    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL,
      response_snapshot TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      FOREIGN KEY (payment_id) REFERENCES payments(id)
    );

    -- Payment audit log: every state transition recorded
    CREATE TABLE IF NOT EXISTS payment_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      event TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (payment_id) REFERENCES payments(id)
    );

    -- Webhook events: incoming callbacks from gateway
    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'RECEIVED'
        CHECK(status IN ('RECEIVED', 'PROCESSED', 'DUPLICATE', 'CONFLICT', 'IGNORED')),
      processed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (payment_id) REFERENCES payments(id)
    );

    -- Concurrency locks: prevent parallel processing
    CREATE TABLE IF NOT EXISTS payment_locks (
      payment_id TEXT PRIMARY KEY,
      locked_at TEXT NOT NULL DEFAULT (datetime('now')),
      lock_token TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    -- Indices for performance
    CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
    CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_payment_id ON payment_audit_log(payment_id);
    CREATE INDEX IF NOT EXISTS idx_webhook_payment_id ON webhook_events(payment_id);
    CREATE INDEX IF NOT EXISTS idx_payments_next_retry ON payments(next_retry_at) WHERE status = 'FAILED';
  `);

  logger.info('Database migrations applied successfully');
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

export default getDb;
