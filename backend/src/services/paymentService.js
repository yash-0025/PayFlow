/**
 * Payment Service
 *
 * Orchestrates the full payment lifecycle:
 *  1. Idempotency check → short-circuit if duplicate
 *  2. Create payment record (PENDING)
 *  3. Acquire concurrency lock
 *  4. Check circuit breaker
 *  5. Transition to PROCESSING
 *  6. Call external gateway simulator
 *  7. On success → transition to SUCCESS
 *  8. On failure → check if retryable → schedule retry OR transition to FAILED
 *  9. Release lock, store idempotency key
 *  10. Emit audit log entries throughout
 */

import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../config/database.js';
import { checkIdempotencyKey, storeIdempotencyKey } from './idempotencyService.js';
import { acquireLock, releaseLock } from './concurrencyService.js';
import { processWithGateway, isRetryableFailure } from './gatewaySimulator.js';
import { scheduleRetry, canRetry } from './retryService.js';
import circuitBreaker from './circuitBreaker.js';
import logger from '../config/logger.js';

// ─── Payment State Machine ────────────────────────────────────────────────────

const VALID_TRANSITIONS = {
  PENDING: ['PROCESSING', 'FAILED'],
  PROCESSING: ['SUCCESS', 'FAILED', 'PENDING'], // PENDING allows re-queue
  SUCCESS: [],  // terminal
  FAILED: ['PROCESSING'], // retries
};

function assertValidTransition(from, to) {
  if (!VALID_TRANSITIONS[from]?.includes(to)) {
    throw new Error(`Invalid state transition: ${from} → ${to}`);
  }
}

// ─── Audit Logging ────────────────────────────────────────────────────────────

function auditLog(paymentId, fromStatus, toStatus, event, details = {}) {
  const db = getDb();
  db.prepare(`
    INSERT INTO payment_audit_log (payment_id, from_status, to_status, event, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(paymentId, fromStatus, toStatus, event, JSON.stringify(details));
}

// ─── State Transition ─────────────────────────────────────────────────────────

function transitionPayment(db, payment, newStatus, updates = {}) {
  assertValidTransition(payment.status, newStatus);

  const setClause = Object.keys(updates)
    .map(k => `${k} = ?`)
    .join(', ');

  const values = Object.values(updates);

  db.prepare(`
    UPDATE payments
    SET status = ?,
        updated_at = datetime('now')
        ${setClause ? `, ${setClause}` : ''}
    WHERE id = ? AND status = ?
  `).run(newStatus, ...values, payment.id, payment.status);

  const updated = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(payment.id);

  if (updated.status !== newStatus) {
    throw new Error(`Concurrent state change detected for payment ${payment.id}`);
  }

  return updated;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Create a new payment and begin processing.
 */
export async function createPayment({ idempotencyKey, amount, currency = 'USD', description, metadata, maxRetries }) {
  const db = getDb();

  // 1. Idempotency check
  const existing = checkIdempotencyKey(idempotencyKey);
  if (existing) {
    return {
      isIdempotent: true,
      payment: formatPayment(db.prepare(`SELECT * FROM payments WHERE id = ?`).get(existing.payment_id)),
    };
  }

  // 2. Create payment record
  const paymentId = uuidv4();
  const maxRetriesVal = (maxRetries ?? parseInt(process.env.MAX_RETRY_ATTEMPTS)) || 3;

  db.prepare(`
    INSERT INTO payments (id, idempotency_key, amount, currency, description, status, max_retries, metadata)
    VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?)
  `).run(paymentId, idempotencyKey, amount, currency, description || null, maxRetriesVal, metadata ? JSON.stringify(metadata) : null);

  const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);

  auditLog(paymentId, null, 'PENDING', 'PAYMENT_CREATED', { amount, currency });
  logger.info('Payment created', { paymentId, amount, currency, idempotencyKey });

  // 3. Store idempotency key immediately
  storeIdempotencyKey(idempotencyKey, paymentId, { id: paymentId, status: 'PENDING' });

  // 4. Begin async processing
  processPayment(paymentId).catch(err => {
    logger.error('Unhandled error during payment processing', {
      paymentId,
      error: err.message,
      stack: err.stack,
    });
  });

  return {
    isIdempotent: false,
    payment: formatPayment(payment),
  };
}

/**
 * Manually retry a failed payment.
 */
export async function manualRetryPayment(paymentId) {
  const db = getDb();
  let payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);
  if (!payment) {
    throw new Error(`Payment ${paymentId} not found`);
  }
  if (payment.status !== 'FAILED') {
    throw new Error('Can only retry FAILED payments');
  }

  // Reset retry count to allow full retry cycle
  db.prepare(`UPDATE payments SET retry_count = 0 WHERE id = ?`).run(paymentId);
  auditLog(paymentId, 'FAILED', 'PENDING', 'MANUAL_RETRY_INITIATED', { reason: 'User requested manual retry' });
  logger.info('Manual retry initiated', { paymentId });

  // Begin async processing
  processPayment(paymentId).catch(err => {
    logger.error('Unhandled error during manual retry processing', {
      paymentId,
      error: err.message,
    });
  });

  return formatPayment(db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId));
}

/**
 * Core payment processing logic — called directly or via retry worker.
 */
export async function processPayment(paymentId) {
  const db = getDb();
  let payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);

  if (!payment) {
    logger.error('Payment not found for processing', { paymentId });
    throw new Error(`Payment ${paymentId} not found`);
  }

  // Only process if in PENDING or FAILED (retry)
  if (!['PENDING', 'FAILED'].includes(payment.status)) {
    logger.warn('Payment not in processable state — skipping', {
      paymentId,
      status: payment.status,
    });
    return formatPayment(payment);
  }

  // Acquire concurrency lock
  const { acquired, token } = acquireLock(paymentId);
  if (!acquired) {
    logger.warn('Payment already being processed — skipping duplicate', { paymentId });
    return formatPayment(payment);
  }

  try {
    // Check circuit breaker
    const cbResult = circuitBreaker.canProceed();
    if (!cbResult.allowed) {
      logger.warn('Circuit breaker OPEN — payment queued for later', {
        paymentId,
        reason: cbResult.reason,
      });
      auditLog(paymentId, payment.status, 'FAILED', 'CIRCUIT_BREAKER_OPEN', { reason: cbResult.reason });

      // Mark as failed with circuit breaker reason
      payment = transitionPayment(db, payment, 'FAILED', {
        failure_reason: 'CIRCUIT_BREAKER_OPEN',
      });

      // Schedule retry after circuit breaker recovery timeout
      if (canRetry(payment)) {
        const retryAttempt = payment.retry_count + 1;
        db.prepare(`UPDATE payments SET retry_count = ? WHERE id = ?`).run(retryAttempt, paymentId);
        await scheduleRetry(paymentId, retryAttempt, 'CIRCUIT_BREAKER_OPEN');
      }

      return formatPayment(payment);
    }

    // Transition to PROCESSING
    const prevStatus = payment.status;
    payment = transitionPayment(db, payment, 'PROCESSING');
    auditLog(paymentId, prevStatus, 'PROCESSING', 'PROCESSING_STARTED');

    logger.info('Payment processing started', {
      paymentId,
      retryCount: payment.retry_count,
    });

    // Call external gateway
    const result = await processWithGateway(payment);

    if (result.success) {
      // SUCCESS
      circuitBreaker.recordSuccess();

      payment = transitionPayment(db, payment, 'SUCCESS', {
        gateway_reference: result.gatewayReference,
        gateway_response: JSON.stringify(result.response),
        processed_at: new Date().toISOString(),
        next_retry_at: null,
      });

      auditLog(paymentId, 'PROCESSING', 'SUCCESS', 'PAYMENT_SUCCEEDED', {
        gatewayReference: result.gatewayReference,
        processingTime: result.processingTime,
      });

      logger.info('Payment succeeded', {
        paymentId,
        gatewayReference: result.gatewayReference,
        processingTime: result.processingTime,
      });

    } else {
      // FAILURE
      const retryable = isRetryableFailure(result.failureReason);
      circuitBreaker.recordFailure(result.failureReason);

      payment = transitionPayment(db, payment, 'FAILED', {
        gateway_reference: result.gatewayReference || null,
        gateway_response: JSON.stringify(result.response || {}),
        failure_reason: result.failureReason,
      });

      auditLog(paymentId, 'PROCESSING', 'FAILED', 'PAYMENT_FAILED', {
        failureReason: result.failureReason,
        retryable,
        processingTime: result.processingTime,
      });

      // Retry logic
      if (retryable && canRetry(payment)) {
        const nextAttempt = payment.retry_count + 1;
        db.prepare(`UPDATE payments SET retry_count = ? WHERE id = ?`).run(nextAttempt, paymentId);

        const retryResult = await scheduleRetry(paymentId, nextAttempt, result.failureReason);

        auditLog(paymentId, 'FAILED', 'FAILED', 'RETRY_SCHEDULED', {
          attempt: nextAttempt,
          delay: retryResult.delay,
          nextRetryAt: retryResult.nextRetryAt,
        });

        logger.info('Payment retry scheduled', {
          paymentId,
          attempt: nextAttempt,
          delay: retryResult.delay,
        });
      } else {
        const reason = !retryable ? 'Non-retryable failure' : 'Max retries exceeded';
        auditLog(paymentId, 'FAILED', 'FAILED', 'PAYMENT_PERMANENTLY_FAILED', {
          reason,
          failureReason: result.failureReason,
        });

        logger.warn('Payment permanently failed', {
          paymentId,
          reason,
          failureReason: result.failureReason,
        });
      }
    }

    return formatPayment(db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId));

  } catch (err) {
    logger.error('Unexpected error during payment processing', {
      paymentId,
      error: err.message,
      stack: err.stack,
    });

    // Try to mark as failed
    try {
      const currentPayment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);
      if (currentPayment && currentPayment.status === 'PROCESSING') {
        transitionPayment(db, currentPayment, 'FAILED', {
          failure_reason: 'INTERNAL_ERROR',
        });
        auditLog(paymentId, 'PROCESSING', 'FAILED', 'INTERNAL_ERROR', { error: err.message });
      }
    } catch (innerErr) {
      logger.error('Failed to mark payment as failed after error', {
        paymentId,
        error: innerErr.message,
      });
    }

    throw err;
  } finally {
    // Always release the lock
    if (token) {
      releaseLock(paymentId, token);
    }
  }
}

/**
 * Get a payment by ID.
 */
export function getPayment(paymentId) {
  const db = getDb();
  const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);
  if (!payment) return null;

  const auditLogs = db.prepare(`
    SELECT * FROM payment_audit_log WHERE payment_id = ? ORDER BY created_at ASC
  `).all(paymentId);

  return { ...formatPayment(payment), auditLog: auditLogs };
}

/**
 * List payments with pagination and filtering.
 */
export function listPayments({ page = 1, limit = 20, status, currency } = {}) {
  const db = getDb();
  const offset = (page - 1) * limit;

  let whereClause = '1=1';
  const params = [];

  if (status) {
    whereClause += ' AND status = ?';
    params.push(status);
  }
  if (currency) {
    whereClause += ' AND currency = ?';
    params.push(currency);
  }

  const payments = db.prepare(`
    SELECT * FROM payments WHERE ${whereClause}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const { total } = db.prepare(`
    SELECT COUNT(*) as total FROM payments WHERE ${whereClause}
  `).get(...params);

  return {
    payments: payments.map(formatPayment),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

/**
 * Format a raw DB payment row for API response.
 */
function formatPayment(payment) {
  if (!payment) return null;
  return {
    id: payment.id,
    idempotencyKey: payment.idempotency_key,
    amount: payment.amount,
    currency: payment.currency,
    description: payment.description,
    status: payment.status,
    retryCount: payment.retry_count,
    maxRetries: payment.max_retries,
    gatewayReference: payment.gateway_reference,
    gatewayResponse: payment.gateway_response ? JSON.parse(payment.gateway_response) : null,
    failureReason: payment.failure_reason,
    metadata: payment.metadata ? JSON.parse(payment.metadata) : null,
    createdAt: payment.created_at,
    updatedAt: payment.updated_at,
    processedAt: payment.processed_at,
    nextRetryAt: payment.next_retry_at,
  };
}
