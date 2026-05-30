import fs from 'fs';
import path from 'path';
import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

const LOG_FILE_PATH = path.resolve('logs/payment.log');

export const getSystemLogs = async (req, res) => {
  try {
    if (!fs.existsSync(LOG_FILE_PATH)) {
      return res.json({ logs: [] });
    }

    // Read the file and get the last 1000 lines
    const content = await fs.promises.readFile(LOG_FILE_PATH, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    const lastLines = lines.slice(-1000); // Only return the last 1000 lines to avoid massive payloads

    res.json({ logs: lastLines });
  } catch (error) {
    logger.error('Failed to read logs', { error: error.message });
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getSystemDatabase = async (req, res) => {
  try {
    const db = getDb();
    
    // Dump tables
    const payments = db.prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100').all();
    const payment_audit_log = db.prepare('SELECT * FROM payment_audit_log ORDER BY created_at DESC LIMIT 500').all();
    const webhook_events = db.prepare('SELECT * FROM webhook_events ORDER BY created_at DESC LIMIT 100').all();
    const idempotency_keys = db.prepare('SELECT * FROM idempotency_keys ORDER BY created_at DESC LIMIT 100').all();
    const payment_locks = db.prepare('SELECT * FROM payment_locks LIMIT 100').all();
    
    // Parse JSON payloads where necessary for cleaner frontend viewing
    payments.forEach(p => {
      if (p.metadata) p.metadata = JSON.parse(p.metadata);
    });
    payment_audit_log.forEach(a => {
      if (a.details) a.details = JSON.parse(a.details);
    });
    webhook_events.forEach(w => {
      if (w.payload) w.payload = JSON.parse(w.payload);
    });

    res.json({
      tables: {
        payments,
        payment_audit_log,
        webhook_events,
        idempotency_keys,
        payment_locks
      }
    });
  } catch (error) {
    logger.error('Failed to dump database', { error: error.message });
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
