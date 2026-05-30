/**
 * Concurrency Control Service
 *
 * Prevents parallel processing of the same payment using a database-backed
 * distributed lock with TTL-based expiry to avoid deadlocks.
 *
 * Lock lifecycle:
 *  1. acquireLock(paymentId) → creates a lock row; fails if already locked
 *  2. (process payment)
 *  3. releaseLock(paymentId, token) → deletes lock row using token to confirm ownership
 *
 * Token verification prevents a race where a lock expires, another process acquires it,
 * and then the original process accidentally releases the new lock.
 */

import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

const LOCK_TTL_SECONDS = 60; // locks expire after 60 seconds to prevent deadlocks

/**
 * Attempt to acquire a processing lock for a payment.
 * @returns {{ acquired: boolean, token?: string }}
 */
export function acquireLock(paymentId) {
  const db = getDb();
  const token = uuidv4();
  const expiresAt = new Date(Date.now() + LOCK_TTL_SECONDS * 1000).toISOString();

  // Clean up expired locks first
  db.prepare(`DELETE FROM payment_locks WHERE expires_at <= datetime('now')`).run();

  try {
    db.prepare(`
      INSERT INTO payment_locks (payment_id, lock_token, expires_at)
      VALUES (?, ?, ?)
    `).run(paymentId, token, expiresAt);

    logger.info('Payment lock acquired', { paymentId, token, expiresAt });
    return { acquired: true, token };
  } catch (err) {
    // UNIQUE constraint violation — another process holds the lock
    const existing = db.prepare(
      `SELECT locked_at, expires_at FROM payment_locks WHERE payment_id = ?`
    ).get(paymentId);

    logger.warn('Payment lock acquisition failed — already locked', {
      paymentId,
      existingLock: existing,
    });
    return { acquired: false };
  }
}

/**
 * Release a payment lock using the ownership token.
 * @returns {boolean} True if lock was released, false if token mismatch
 */
export function releaseLock(paymentId, token) {
  const db = getDb();

  const result = db.prepare(`
    DELETE FROM payment_locks
    WHERE payment_id = ? AND lock_token = ?
  `).run(paymentId, token);

  if (result.changes > 0) {
    logger.info('Payment lock released', { paymentId });
    return true;
  }

  logger.warn('Payment lock release failed — token mismatch or lock expired', { paymentId });
  return false;
}

/**
 * Check if a payment is currently locked.
 */
export function isLocked(paymentId) {
  const db = getDb();
  const lock = db.prepare(`
    SELECT lock_token FROM payment_locks
    WHERE payment_id = ? AND expires_at > datetime('now')
  `).get(paymentId);

  return !!lock;
}

/**
 * Force-release a lock (admin use only — use carefully).
 */
export function forceReleaseLock(paymentId) {
  const db = getDb();
  db.prepare(`DELETE FROM payment_locks WHERE payment_id = ?`).run(paymentId);
  logger.warn('Payment lock force-released', { paymentId });
}
