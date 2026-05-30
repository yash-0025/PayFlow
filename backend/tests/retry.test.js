/**
 * Retry Logic Tests
 */

import { describe, it, expect } from '@jest/globals';
import { calculateBackoffDelay } from '../src/services/retryService.js';

process.env.BASE_RETRY_DELAY_MS = '1000';
process.env.MAX_RETRY_DELAY_MS = '30000';

describe('Retry Service — Exponential Backoff', () => {
  it('should return increasing delays for successive attempts', () => {
    const delay1 = calculateBackoffDelay(1);
    const delay2 = calculateBackoffDelay(2);
    const delay3 = calculateBackoffDelay(3);

    // Each delay should be greater than the previous (accounting for jitter)
    // Base: 1000, 2000, 4000 — with up to 30% jitter
    expect(delay1).toBeGreaterThanOrEqual(1000);
    expect(delay2).toBeGreaterThan(delay1 * 0.7); // allow for jitter
    expect(delay3).toBeGreaterThan(delay2 * 0.7);
  });

  it('should not exceed MAX_RETRY_DELAY_MS', () => {
    // Attempt 10 should still be capped at 30000ms
    const delay = calculateBackoffDelay(10);
    expect(delay).toBeLessThanOrEqual(30000);
  });

  it('should have increasing base delays (exponential growth)', () => {
    // Without jitter: attempt n → 1000 * 2^(n-1)
    // With jitter (up to 30%), the range is [base, base * 1.3]
    const attempt1Base = 1000;  // 1000 * 2^0
    const attempt2Base = 2000;  // 1000 * 2^1
    const attempt3Base = 4000;  // 1000 * 2^2

    const delay1 = calculateBackoffDelay(1);
    const delay2 = calculateBackoffDelay(2);
    const delay3 = calculateBackoffDelay(3);

    expect(delay1).toBeGreaterThanOrEqual(attempt1Base);
    expect(delay1).toBeLessThanOrEqual(attempt1Base * 1.31);

    expect(delay2).toBeGreaterThanOrEqual(attempt2Base);
    expect(delay2).toBeLessThanOrEqual(attempt2Base * 1.31);

    expect(delay3).toBeGreaterThanOrEqual(attempt3Base);
    expect(delay3).toBeLessThanOrEqual(attempt3Base * 1.31);
  });
});

describe('Gateway Failure Classification', () => {
  it('should classify GATEWAY_TIMEOUT as retryable', async () => {
    const { isRetryableFailure } = await import('../src/services/gatewaySimulator.js');
    expect(isRetryableFailure('GATEWAY_TIMEOUT')).toBe(true);
    expect(isRetryableFailure('PROCESSING_ERROR')).toBe(true);
    expect(isRetryableFailure('NETWORK_ERROR')).toBe(true);
  });

  it('should classify business failures as non-retryable', async () => {
    const { isRetryableFailure } = await import('../src/services/gatewaySimulator.js');
    expect(isRetryableFailure('INSUFFICIENT_FUNDS')).toBe(false);
    expect(isRetryableFailure('CARD_DECLINED')).toBe(false);
    expect(isRetryableFailure('EXPIRED_CARD')).toBe(false);
    expect(isRetryableFailure('FRAUD_DETECTED')).toBe(false);
  });
});
