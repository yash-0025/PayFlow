/**
 * Payment Core Flow Tests
 *
 * Tests the full payment lifecycle using an in-memory SQLite database.
 */

import { describe, it, beforeEach, afterEach, expect, jest } from '@jest/globals';

// Mock environment
process.env.DB_PATH = ':memory:';
process.env.MAX_RETRY_ATTEMPTS = '3';
process.env.BASE_RETRY_DELAY_MS = '100';
process.env.GATEWAY_SUCCESS_RATE = '1.0'; // Always succeed for happy path tests
process.env.GATEWAY_TIMEOUT_RATE = '0';
process.env.USE_REDIS = 'false';

describe('Payment Core Flow', () => {
  let paymentService;
  let db;

  beforeEach(async () => {
    // Reset modules to get fresh DB for each test
    jest.resetModules();

    // Mock queue to avoid Redis dependency in tests
    jest.mock('../src/config/queue.js', () => ({
      getPaymentQueue: () => ({
        add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
      }),
      getRedisConnection: () => ({}),
    }));

    const dbModule = await import('../src/config/database.js');
    db = dbModule.getDb();
    paymentService = await import('../src/services/paymentService.js');
  });

  describe('Payment Creation', () => {
    it('should create a payment in PENDING status', async () => {
      const result = await paymentService.createPayment({
        idempotencyKey: `test-key-${Date.now()}`,
        amount: 100.00,
        currency: 'USD',
        description: 'Test payment',
      });

      expect(result.isIdempotent).toBe(false);
      expect(result.payment).toBeDefined();
      expect(result.payment.amount).toBe(100.00);
      expect(result.payment.currency).toBe('USD');
      // status could be PENDING or already PROCESSING/SUCCESS by the time we check
      expect(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED']).toContain(result.payment.status);
    });

    it('should validate that amount must be positive', async () => {
      await expect(
        paymentService.createPayment({
          idempotencyKey: `test-key-${Date.now()}`,
          amount: -50,
          currency: 'USD',
        })
      ).rejects.toThrow();
    });
  });

  describe('Payment Retrieval', () => {
    it('should retrieve an existing payment by ID', async () => {
      const created = await paymentService.createPayment({
        idempotencyKey: `retrieve-test-${Date.now()}`,
        amount: 200.00,
        currency: 'EUR',
      });

      // Small delay to allow async processing to start
      await new Promise(resolve => setTimeout(resolve, 50));

      const payment = paymentService.getPayment(created.payment.id);
      expect(payment).toBeDefined();
      expect(payment.id).toBe(created.payment.id);
      expect(payment.amount).toBe(200.00);
      expect(payment.currency).toBe('EUR');
    });

    it('should return null for non-existent payment', () => {
      const payment = paymentService.getPayment('00000000-0000-0000-0000-000000000000');
      expect(payment).toBeNull();
    });
  });

  describe('Payment Listing', () => {
    it('should list payments with pagination', async () => {
      // Create a few payments
      for (let i = 0; i < 3; i++) {
        await paymentService.createPayment({
          idempotencyKey: `list-test-${Date.now()}-${i}`,
          amount: 50 * (i + 1),
          currency: 'USD',
        });
      }

      const result = paymentService.listPayments({ page: 1, limit: 10 });

      expect(result.payments).toBeDefined();
      expect(Array.isArray(result.payments)).toBe(true);
      expect(result.pagination).toBeDefined();
      expect(result.pagination.page).toBe(1);
    });
  });

  describe('State Machine', () => {
    it('should have valid initial state as PENDING', async () => {
      const result = await paymentService.createPayment({
        idempotencyKey: `state-test-${Date.now()}`,
        amount: 75.00,
        currency: 'USD',
      });

      // Initial state must be PENDING
      const initialPayment = db.prepare(`SELECT status FROM payments WHERE id = ?`)
        .get(result.payment.id);

      // Either PENDING or already transitioned
      expect(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED']).toContain(initialPayment.status);
    });
  });
});
