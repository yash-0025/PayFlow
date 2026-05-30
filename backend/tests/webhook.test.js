/**
 * Webhook Handling Tests
 */

import { describe, it, beforeEach, expect, jest } from '@jest/globals';

process.env.DB_PATH = ':memory:';

describe('Webhook Handling', () => {
  let db;
  let webhookController;

  // Mock Express req/res
  const mockRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };

  beforeEach(async () => {
    jest.resetModules();

    jest.mock('../src/config/queue.js', () => ({
      getPaymentQueue: () => ({
        add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
      }),
    }));

    const dbModule = await import('../src/config/database.js');
    db = dbModule.getDb();
    webhookController = await import('../src/controllers/webhookController.js');
  });

  /**
   * Create a test payment directly in the DB
   */
  function createTestPayment(status = 'PROCESSING') {
    const { v4: uuidv4 } = require('crypto');
    const id = `test-${Date.now()}-${Math.random()}`;
    db.prepare(`
      INSERT INTO payments (id, idempotency_key, amount, currency, status, max_retries)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, `key-${id}`, 100, 'USD', status, 3);
    return id;
  }

  describe('Duplicate Webhook Detection', () => {
    it('should acknowledge duplicate webhooks without reprocessing', async () => {
      // We insert a payment manually
      const paymentId = `webhook-payment-${Date.now()}`;
      db.prepare(`
        INSERT INTO payments (id, idempotency_key, amount, currency, status, max_retries)
        VALUES (?, ?, 100, 'USD', 'PROCESSING', 3)
      `).run(paymentId, `key-${paymentId}`);

      const webhookId = `webhook-${Date.now()}`;

      // Insert the first webhook event as already processed
      db.prepare(`
        INSERT INTO webhook_events (id, payment_id, event_type, payload, status, processed_at)
        VALUES (?, ?, 'payment.success', '{}', 'PROCESSED', datetime('now'))
      `).run(webhookId, paymentId);

      const req = {
        headers: { 'x-webhook-id': webhookId },
        body: {
          event: 'payment.success',
          paymentId,
          gatewayReference: 'GW-123',
          timestamp: new Date().toISOString(),
        },
      };
      const res = mockRes();
      const next = jest.fn();

      await webhookController.handlePaymentWebhook(req, res, next);

      const jsonCall = res.json.mock.calls[0][0];
      expect(jsonCall.success).toBe(true);
      expect(jsonCall.message).toContain('duplicate');
    });
  });

  describe('Valid Webhook Processing', () => {
    it('should update payment status on valid success webhook', async () => {
      const paymentId = `webhook-success-${Date.now()}`;
      db.prepare(`
        INSERT INTO payments (id, idempotency_key, amount, currency, status, max_retries)
        VALUES (?, ?, 100, 'USD', 'PROCESSING', 3)
      `).run(paymentId, `key-${paymentId}`);

      const req = {
        headers: { 'x-webhook-id': `wh-${Date.now()}` },
        body: {
          event: 'payment.success',
          paymentId,
          gatewayReference: 'GW-SUCCESS-001',
          timestamp: new Date().toISOString(),
        },
      };
      const res = mockRes();
      const next = jest.fn();

      await webhookController.handlePaymentWebhook(req, res, next);

      const jsonCall = res.json.mock.calls[0][0];
      expect(jsonCall.success).toBe(true);

      // Verify payment was updated
      const payment = db.prepare(`SELECT status FROM payments WHERE id = ?`).get(paymentId);
      expect(payment.status).toBe('SUCCESS');
    });
  });

  describe('Conflict Handling', () => {
    it('should reject transition from SUCCESS to FAILED', async () => {
      const paymentId = `webhook-conflict-${Date.now()}`;
      db.prepare(`
        INSERT INTO payments (id, idempotency_key, amount, currency, status, max_retries)
        VALUES (?, ?, 100, 'USD', 'SUCCESS', 3)
      `).run(paymentId, `key-${paymentId}`);

      const req = {
        headers: { 'x-webhook-id': `wh-conflict-${Date.now()}` },
        body: {
          event: 'payment.failed',
          paymentId,
          failureReason: 'NETWORK_ERROR',
          timestamp: new Date().toISOString(),
        },
      };
      const res = mockRes();
      const next = jest.fn();

      await webhookController.handlePaymentWebhook(req, res, next);

      // Should respond but NOT change status
      const payment = db.prepare(`SELECT status FROM payments WHERE id = ?`).get(paymentId);
      expect(payment.status).toBe('SUCCESS');
    });
  });
});
