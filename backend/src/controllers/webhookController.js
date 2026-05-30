/**
 * Webhook Controller
 *
 * Handles asynchronous callbacks from the external payment gateway.
 *
 * Edge cases handled:
 *  1. Duplicate webhooks → detected via webhook_events table (idempotent processing)
 *  2. Early callbacks → payment may still be PROCESSING; handle gracefully
 *  3. Conflicting states → gateway says SUCCESS but we have FAILED; later timestamp wins
 *  4. Unknown payments → logged and acknowledged (don't retry from gateway)
 */

import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../config/database.js';
import circuitBreaker from '../services/circuitBreaker.js';
import logger from '../config/logger.js';

const VALID_WEBHOOK_EVENTS = ['payment.success', 'payment.failed', 'payment.processing'];

/**
 * POST /api/webhooks/payment
 * Receive a payment status update from the gateway
 */
export async function handlePaymentWebhook(req, res, next) {
  try {
    const webhookId = req.headers['x-webhook-id'] || uuidv4();
    const { event, paymentId, gatewayReference, status, failureReason, timestamp } = req.body;

    logger.info('Webhook received', { webhookId, event, paymentId, status });

    // Validate event type
    if (!VALID_WEBHOOK_EVENTS.includes(event)) {
      logger.warn('Unknown webhook event type', { event, webhookId });
      return res.status(400).json({
        success: false,
        error: `Unknown event type: ${event}`,
      });
    }

    const db = getDb();

    // 1. Check for duplicate webhook (by webhookId)
    const existingWebhook = db.prepare(
      `SELECT id, status FROM webhook_events WHERE id = ?`
    ).get(webhookId);

    if (existingWebhook) {
      logger.info('Duplicate webhook received — acknowledged without reprocessing', {
        webhookId,
        paymentId,
        existingStatus: existingWebhook.status,
      });

      // Mark as duplicate
      db.prepare(`
        UPDATE webhook_events SET status = 'DUPLICATE', processed_at = datetime('now')
        WHERE id = ?
      `).run(webhookId);

      return res.json({
        success: true,
        message: 'Webhook acknowledged (duplicate)',
        webhookId,
      });
    }

    // 2. Store webhook event
    db.prepare(`
      INSERT INTO webhook_events (id, payment_id, event_type, payload, status)
      VALUES (?, ?, ?, ?, 'RECEIVED')
    `).run(webhookId, paymentId, event, JSON.stringify(req.body));

    // 3. Find payment
    const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId);

    if (!payment) {
      logger.warn('Webhook for unknown payment', { webhookId, paymentId });
      db.prepare(`
        UPDATE webhook_events SET status = 'IGNORED', processed_at = datetime('now') WHERE id = ?
      `).run(webhookId);

      // Still return 200 — we don't want gateway to retry endlessly for unknown payments
      return res.json({
        success: true,
        message: 'Payment not found — webhook ignored',
        webhookId,
      });
    }

    // 4. Handle conflict detection
    // If gateway timestamp is older than our last update → ignore (stale webhook)
    if (timestamp && payment.updated_at) {
      const webhookTime = new Date(timestamp).getTime();
      const paymentUpdateTime = new Date(payment.updated_at).getTime();

      if (webhookTime < paymentUpdateTime) {
        logger.warn('Stale webhook — ignoring (webhook timestamp older than last update)', {
          webhookId,
          paymentId,
          webhookTimestamp: timestamp,
          paymentUpdatedAt: payment.updated_at,
        });

        db.prepare(`
          UPDATE webhook_events SET status = 'IGNORED', processed_at = datetime('now') WHERE id = ?
        `).run(webhookId);

        return res.json({
          success: true,
          message: 'Stale webhook ignored',
          webhookId,
        });
      }
    }

    // 5. Process webhook based on event type
    let processed = false;
    let newStatus = null;

    const targetStatus = event === 'payment.success' ? 'SUCCESS'
      : event === 'payment.failed' ? 'FAILED'
      : null;

    if (targetStatus && payment.status !== 'SUCCESS') {
      // Update circuit breaker based on gateway feedback
      if (event === 'payment.success') {
        circuitBreaker.recordSuccess();
      } else if (event === 'payment.failed') {
        circuitBreaker.recordFailure(failureReason || 'WEBHOOK_FAILURE');
      }

      // Only update if transition is valid and payment isn't already terminal
      const allowedUpdates = {
        PENDING: ['SUCCESS', 'FAILED'],
        PROCESSING: ['SUCCESS', 'FAILED'],
        FAILED: ['SUCCESS'],
      };

      if (allowedUpdates[payment.status]?.includes(targetStatus)) {
        db.prepare(`
          UPDATE payments
          SET status = ?,
              gateway_reference = COALESCE(?, gateway_reference),
              failure_reason = COALESCE(?, failure_reason),
              updated_at = datetime('now'),
              processed_at = CASE WHEN ? = 'SUCCESS' THEN datetime('now') ELSE processed_at END
          WHERE id = ?
        `).run(targetStatus, gatewayReference || null, failureReason || null, targetStatus, paymentId);

        // Audit log
        db.prepare(`
          INSERT INTO payment_audit_log (payment_id, from_status, to_status, event, details)
          VALUES (?, ?, ?, 'WEBHOOK_UPDATE', ?)
        `).run(paymentId, payment.status, targetStatus, JSON.stringify({ webhookId, event }));

        newStatus = targetStatus;
        processed = true;

        logger.info('Payment updated via webhook', {
          webhookId,
          paymentId,
          fromStatus: payment.status,
          toStatus: targetStatus,
        });
      } else {
        logger.warn('Webhook state conflict — transition not allowed', {
          webhookId,
          paymentId,
          currentStatus: payment.status,
          requestedStatus: targetStatus,
        });

        db.prepare(`
          UPDATE webhook_events SET status = 'CONFLICT', processed_at = datetime('now') WHERE id = ?
        `).run(webhookId);

        return res.json({
          success: true,
          message: 'Webhook conflict — transition not allowed',
          webhookId,
          currentStatus: payment.status,
          requestedStatus: targetStatus,
        });
      }
    }

    // Mark webhook as processed
    db.prepare(`
      UPDATE webhook_events SET status = 'PROCESSED', processed_at = datetime('now') WHERE id = ?
    `).run(webhookId);

    res.json({
      success: true,
      message: 'Webhook processed',
      webhookId,
      paymentId,
      newStatus,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/webhooks
 * List recent webhook events
 */
export function listWebhooks(req, res, next) {
  try {
    const db = getDb();
    const { paymentId, limit = 50 } = req.query;

    let query = `SELECT * FROM webhook_events`;
    const params = [];

    if (paymentId) {
      query += ` WHERE payment_id = ?`;
      params.push(paymentId);
    }

    query += ` ORDER BY created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const events = db.prepare(query).all(...params);

    res.json({
      success: true,
      data: events.map(e => ({
        ...e,
        payload: e.payload ? JSON.parse(e.payload) : null,
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/webhooks/simulate
 * Simulate a webhook callback (for testing)
 */
export async function simulateWebhook(req, res, next) {
  try {
    const { paymentId, event = 'payment.success', failureReason, gatewayReference } = req.body;

    if (!paymentId) {
      return res.status(400).json({ success: false, error: 'paymentId is required' });
    }

    // Inject a fake webhook
    req.body = {
      event,
      paymentId,
      gatewayReference: gatewayReference || `SIM-${Date.now()}`,
      status: event === 'payment.success' ? 'SUCCESS' : 'FAILED',
      failureReason,
      timestamp: new Date().toISOString(),
    };
    req.headers['x-webhook-id'] = `sim-${uuidv4()}`;

    return handlePaymentWebhook(req, res, next);
  } catch (err) {
    next(err);
  }
}
