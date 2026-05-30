/**
 * Retry Service
 *
 * Implements retry logic with exponential backoff + jitter for failed payments.
 *
 * Strategy:
 *  delay(attempt) = min(baseDelay * 2^(attempt-1) + jitter, maxDelay)
 *
 * Only retryable failures are retried (e.g., timeouts, network errors).
 * Non-retryable failures (e.g., INSUFFICIENT_FUNDS) are marked final immediately.
 *
 * Uses BullMQ for queue-based reliable retry scheduling.
 */

import { getPaymentQueue } from '../config/queue.js';
import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

const MAX_RETRIES = parseInt(process.env.MAX_RETRY_ATTEMPTS) || 3;
const BASE_DELAY_MS = parseInt(process.env.BASE_RETRY_DELAY_MS) || 1000;
const MAX_DELAY_MS = parseInt(process.env.MAX_RETRY_DELAY_MS) || 30000;

/**
 * Calculate the delay for a given retry attempt using exponential backoff + jitter.
 * @param {number} attempt - 1-based attempt number
 * @returns {number} Delay in milliseconds
 */
export function calculateBackoffDelay(attempt) {
  const exponentialDelay = BASE_DELAY_MS * Math.pow(2, attempt - 1);
  const jitter = Math.random() * 0.3 * exponentialDelay; // ±30% jitter
  const delay = Math.min(exponentialDelay + jitter, MAX_DELAY_MS);
  return Math.floor(delay);
}

/**
 * Schedule a payment for retry via BullMQ queue.
 * @param {string} paymentId - Payment ID to retry
 * @param {number} attempt - Current attempt number (1-indexed)
 * @param {string} reason - Reason for retry
 */
export async function scheduleRetry(paymentId, attempt, reason) {
  if (attempt > MAX_RETRIES) {
    logger.warn('Max retries exceeded — not scheduling another retry', {
      paymentId,
      attempt,
      maxRetries: MAX_RETRIES,
    });
    return { scheduled: false, reason: 'MAX_RETRIES_EXCEEDED' };
  }

  const delay = calculateBackoffDelay(attempt);
  const nextRetryAt = new Date(Date.now() + delay).toISOString();

  // Update next_retry_at in DB
  const db = getDb();
  db.prepare(`
    UPDATE payments SET next_retry_at = ?, updated_at = datetime('now') WHERE id = ?
  `).run(nextRetryAt, paymentId);

  // Queue the retry job
  const queue = getPaymentQueue();
  const job = await queue.add(
    'retry-payment',
    { paymentId, attempt, reason },
    {
      delay,
      jobId: `retry-${paymentId}-attempt-${attempt}`,
      attempts: 1, // BullMQ-level attempts (we manage our own retries)
    }
  );

  logger.info('Retry scheduled', {
    paymentId,
    attempt,
    delay,
    nextRetryAt,
    jobId: job.id,
    reason,
  });

  return { scheduled: true, delay, nextRetryAt, jobId: job.id };
}

/**
 * Check if a payment has remaining retries available.
 */
export function canRetry(payment) {
  return payment.retry_count < (payment.max_retries || MAX_RETRIES);
}

/**
 * Get retry info for a payment.
 */
export function getRetryInfo(payment) {
  const attemptsRemaining = Math.max(0, (payment.max_retries || MAX_RETRIES) - payment.retry_count);
  const nextDelay = attemptsRemaining > 0
    ? calculateBackoffDelay(payment.retry_count + 1)
    : null;

  return {
    retryCount: payment.retry_count,
    maxRetries: payment.max_retries || MAX_RETRIES,
    attemptsRemaining,
    nextDelay,
    nextRetryAt: payment.next_retry_at,
  };
}
