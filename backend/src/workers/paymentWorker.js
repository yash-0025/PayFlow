/**
 * Payment Worker
 *
 * BullMQ worker that processes retry jobs from the payment queue.
 * Picks up jobs scheduled by retryService.scheduleRetry() and
 * calls processPayment() to attempt the payment again.
 */

import 'dotenv/config';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { processPayment } from '../services/paymentService.js';
import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

const redisConfig = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: parseInt(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

const worker = new Worker(
  'payment-processing',
  async (job) => {
    const { paymentId, attempt, reason } = job.data;

    logger.info('Worker picked up retry job', {
      jobId: job.id,
      paymentId,
      attempt,
      reason,
    });

    // Reset status from FAILED to PENDING so processPayment can handle it
    const db = getDb();
    const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);

    if (!payment) {
      logger.error('Worker: payment not found', { paymentId, jobId: job.id });
      throw new Error(`Payment ${paymentId} not found`);
    }

    if (payment.status === 'SUCCESS') {
      logger.info('Worker: payment already succeeded — skipping retry', { paymentId });
      return { skipped: true, reason: 'already_succeeded' };
    }

    if (payment.status === 'FAILED') {
      // Reset to PENDING for reprocessing
      db.prepare(`
        UPDATE payments
        SET status = 'PENDING', updated_at = datetime('now'), failure_reason = NULL
        WHERE id = ? AND status = 'FAILED'
      `).run(paymentId);

      logger.info('Worker: reset payment to PENDING for retry', {
        paymentId,
        attempt,
      });
    }

    const result = await processPayment(paymentId);

    logger.info('Worker: retry job completed', {
      jobId: job.id,
      paymentId,
      status: result.status,
      attempt,
    });

    return result;
  },
  {
    connection: new Redis(redisConfig),
    concurrency: 5, // process up to 5 payments in parallel
    limiter: {
      max: 10,       // max 10 jobs per duration
      duration: 1000, // per second
    },
  }
);

worker.on('completed', (job, result) => {
  logger.info('Worker job completed', { jobId: job.id, paymentId: job.data.paymentId });
});

worker.on('failed', (job, err) => {
  logger.error('Worker job failed', {
    jobId: job?.id,
    paymentId: job?.data?.paymentId,
    error: err.message,
  });
});

worker.on('error', (err) => {
  logger.error('Worker error', { error: err.message });
});

logger.info('Payment worker started', {
  queue: 'payment-processing',
  concurrency: 5,
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Worker shutting down...');
  await worker.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('Worker shutting down...');
  await worker.close();
  process.exit(0);
});

export default worker;
