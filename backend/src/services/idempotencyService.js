/**
 * Idempotency Service
 *
 * Ensures repeated payment requests with the same key return the same result
 * without creating duplicate payments or triggering duplicate processing.
 *
 * Strategy:
 *  1. Before processing: check if key exists → return cached response
 *  2. After processing: store key → payment_id + response snapshot
 *  3. Keys expire after TTL (default: 24 hours)
 */

import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

const TTL_SECONDS = parseInt(process.env.IDEMPOTENCY_TTL_SECONDS) || 86400;

/**
 * Check if an idempotency key already exists.
 * @returns {Object|null} Existing payment record or null
 */
export function checkIdempotencyKey(key) {
  const db = getDb();

  const row = db.prepare(`
    SELECT ik.payment_id, ik.response_snapshot, p.status, p.amount, p.currency,
           p.description, p.created_at, p.updated_at, p.gateway_reference, p.failure_reason
    FROM idempotency_keys ik
    JOIN payments p ON ik.payment_id = p.id
    WHERE ik.key = ?
      AND ik.expires_at > datetime('now')
  `).get(key);

  if (row) {
    logger.info('Idempotency key hit — returning cached response', {
      key,
      paymentId: row.payment_id,
      status: row.status,
    });
    return row;
  }

  return null;
}

/**
 * Store an idempotency key after successful payment creation.
 */
export function storeIdempotencyKey(key, paymentId, responseSnapshot) {
  const db = getDb();
  const expiresAt = new Date(Date.now() + TTL_SECONDS * 1000).toISOString();

  db.prepare(`
    INSERT OR IGNORE INTO idempotency_keys (key, payment_id, response_snapshot, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(key, paymentId, JSON.stringify(responseSnapshot), expiresAt);

  logger.info('Idempotency key stored', { key, paymentId, expiresAt });
}

/**
 * Clean up expired idempotency keys.
 */
export function cleanupExpiredKeys() {
  const db = getDb();
  const result = db.prepare(`
    DELETE FROM idempotency_keys WHERE expires_at <= datetime('now')
  `).run();

  if (result.changes > 0) {
    logger.info(`Cleaned up ${result.changes} expired idempotency keys`);
  }

  return result.changes;
}
