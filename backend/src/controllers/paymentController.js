import { validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import {
  createPayment,
  getPayment,
  listPayments,
  manualRetryPayment,
} from '../services/paymentService.js';
import circuitBreaker from '../services/circuitBreaker.js';
import { getRetryInfo } from '../services/retryService.js';
import { getDb } from '../config/database.js';
import logger from '../config/logger.js';

/**
 * POST /api/payments
 * Initiate a new payment
 */
export async function initiatePayment(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array(),
      });
    }

    const { amount, currency = 'USD', description, metadata, maxRetries } = req.body;

    // Use client-provided idempotency key or generate one
    const idempotencyKey = req.headers['idempotency-key'] || uuidv4();

    logger.info('Payment initiation request', {
      idempotencyKey,
      amount,
      currency,
    });

    const { isIdempotent, payment } = await createPayment({
      idempotencyKey,
      amount,
      currency,
      description,
      metadata,
      maxRetries,
    });

    const statusCode = isIdempotent ? 200 : 201;
    res.status(statusCode).json({
      success: true,
      isIdempotent,
      data: payment,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/payments/:id
 * Get payment details with audit log
 */
export async function getPaymentById(req, res, next) {
  try {
    const { id } = req.params;
    const payment = getPayment(id);

    if (!payment) {
      return res.status(404).json({
        success: false,
        error: 'Payment not found',
      });
    }

    const retryInfo = getRetryInfo({
      retry_count: payment.retryCount,
      max_retries: payment.maxRetries,
      next_retry_at: payment.nextRetryAt,
    });

    res.json({
      success: true,
      data: { ...payment, retryInfo },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/payments
 * List payments with pagination and filtering
 */
export async function listAllPayments(req, res, next) {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      currency,
    } = req.query;

    const result = listPayments({
      page: parseInt(page),
      limit: Math.min(parseInt(limit), 100),
      status,
      currency,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/payments/:id/audit
 * Get payment audit log
 */
export async function getPaymentAudit(req, res, next) {
  try {
    const { id } = req.params;
    const db = getDb();

    const payment = db.prepare(`SELECT id FROM payments WHERE id = ?`).get(id);
    if (!payment) {
      return res.status(404).json({ success: false, error: 'Payment not found' });
    }

    const logs = db.prepare(`
      SELECT * FROM payment_audit_log WHERE payment_id = ? ORDER BY created_at ASC
    `).all(id);

    res.json({
      success: true,
      data: logs.map(log => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/payments/:id/retry
 * Manually retry a failed payment
 */
export async function retryPayment(req, res, next) {
  try {
    const { id } = req.params;
    const payment = await manualRetryPayment(id);
    
    res.status(202).json({
      success: true,
      message: 'Manual retry initiated',
      data: payment,
    });
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ success: false, error: error.message });
    }
    if (error.message.includes('Can only retry')) {
      return res.status(400).json({ success: false, error: error.message });
    }
    next(error);
  }
}

/**
 * GET /api/circuit-breaker/status
 * Get current circuit breaker status
 */
export function getCircuitBreakerStatus(req, res) {
  res.json({ success: true, data: circuitBreaker.getStatus() });
}

/**
 * POST /api/circuit-breaker/reset
 * Manually reset the circuit breaker (admin endpoint)
 */
export function resetCircuitBreaker(req, res) {
  circuitBreaker.reset();
  res.json({ success: true, message: 'Circuit breaker reset to CLOSED state' });
}

/**
 * GET /api/stats
 * Get dashboard statistics
 */
export function getStats(req, res, next) {
  try {
    const db = getDb();

    const statusCounts = db.prepare(`
      SELECT status, COUNT(*) as count FROM payments GROUP BY status
    `).all();

    const totalAmount = db.prepare(`
      SELECT SUM(amount) as total FROM payments WHERE status = 'SUCCESS'
    `).get();

    const recentPayments = db.prepare(`
      SELECT * FROM payments ORDER BY created_at DESC LIMIT 5
    `).all();

    const retryStats = db.prepare(`
      SELECT
        AVG(retry_count) as avgRetries,
        MAX(retry_count) as maxRetries,
        SUM(CASE WHEN retry_count > 0 THEN 1 ELSE 0 END) as retriedPayments
      FROM payments
    `).get();

    res.json({
      success: true,
      data: {
        statusCounts: statusCounts.reduce((acc, row) => {
          acc[row.status] = row.count;
          return acc;
        }, {}),
        totalSuccessAmount: totalAmount?.total || 0,
        recentPayments,
        retryStats,
        circuitBreaker: circuitBreaker.getStatus(),
      },
    });
  } catch (err) {
    next(err);
  }
}
