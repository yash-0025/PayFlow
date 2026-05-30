/**
 * Idempotency Tests
 */

import { describe, it, beforeEach, expect, jest } from '@jest/globals';

process.env.DB_PATH = ':memory:';
process.env.GATEWAY_SUCCESS_RATE = '1.0';
process.env.GATEWAY_TIMEOUT_RATE = '0';

describe('Idempotency', () => {
  let idempotencyService;

  beforeEach(async () => {
    jest.resetModules();

    jest.mock('../src/config/queue.js', () => ({
      getPaymentQueue: () => ({
        add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
      }),
    }));

    idempotencyService = await import('../src/services/idempotencyService.js');
    // Ensure DB is initialized
    await import('../src/config/database.js');
  });

  it('should return null for a non-existent key', () => {
    const result = idempotencyService.checkIdempotencyKey('non-existent-key');
    expect(result).toBeNull();
  });

  it('should detect duplicate requests and return cached response', async () => {
    jest.resetModules();
    jest.mock('../src/config/queue.js', () => ({
      getPaymentQueue: () => ({
        add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
      }),
    }));

    const paymentService = await import('../src/services/paymentService.js');

    const idempotencyKey = `idempotency-test-${Date.now()}`;

    // First request
    const first = await paymentService.createPayment({
      idempotencyKey,
      amount: 150.00,
      currency: 'USD',
    });

    expect(first.isIdempotent).toBe(false);

    // Second request with same key
    const second = await paymentService.createPayment({
      idempotencyKey,
      amount: 150.00,
      currency: 'USD',
    });

    expect(second.isIdempotent).toBe(true);
    expect(second.payment.id).toBe(first.payment.id);
  });

  it('should not create duplicate payments for repeated requests', async () => {
    jest.resetModules();
    jest.mock('../src/config/queue.js', () => ({
      getPaymentQueue: () => ({
        add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
      }),
    }));

    const paymentService = await import('../src/services/paymentService.js');
    const { getDb } = await import('../src/config/database.js');
    const db = getDb();

    const idempotencyKey = `dedup-test-${Date.now()}`;

    // Fire 3 simultaneous requests
    const requests = await Promise.all([
      paymentService.createPayment({ idempotencyKey, amount: 200, currency: 'USD' }),
      paymentService.createPayment({ idempotencyKey, amount: 200, currency: 'USD' }),
      paymentService.createPayment({ idempotencyKey, amount: 200, currency: 'USD' }),
    ]);

    const paymentIds = new Set(requests.map(r => r.payment.id));
    expect(paymentIds.size).toBe(1); // All should be the same payment

    // Only one payment should exist in DB
    const count = db.prepare(
      `SELECT COUNT(*) as cnt FROM payments WHERE idempotency_key = ?`
    ).get(idempotencyKey);
    expect(count.cnt).toBe(1);
  });
});
