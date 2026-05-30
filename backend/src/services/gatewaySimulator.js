/**
 * External Gateway Simulator
 *
 * Simulates a real-world external payment provider with realistic behavior:
 *  - Random success/failure (configurable success rate)
 *  - Random processing delay (simulates network latency)
 *  - Random timeout scenarios
 *  - Occasional partial failures (gateway accepts but times out on response)
 *
 * All behavior is controlled via environment variables for easy testing.
 */

import { v4 as uuidv4 } from 'uuid';
import logger from '../config/logger.js';

const SUCCESS_RATE = parseFloat(process.env.GATEWAY_SUCCESS_RATE) || 0.6;
const MIN_DELAY = parseInt(process.env.GATEWAY_MIN_DELAY_MS) || 200;
const MAX_DELAY = parseInt(process.env.GATEWAY_MAX_DELAY_MS) || 2000;
const TIMEOUT_MS = parseInt(process.env.GATEWAY_TIMEOUT_MS) || 5000;
const TIMEOUT_RATE = parseFloat(process.env.GATEWAY_TIMEOUT_RATE) || 0.1;

/**
 * Possible gateway failure reasons
 */
const FAILURE_REASONS = [
  'INSUFFICIENT_FUNDS',
  'CARD_DECLINED',
  'BANK_REJECT',
  'FRAUD_DETECTED',
  'INVALID_CARD',
  'EXPIRED_CARD',
  'PROCESSING_ERROR',
  'NETWORK_ERROR',
];

/**
 * Simulate a delay between min and max ms.
 */
function randomDelay(min, max) {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Process a payment through the simulated external gateway.
 *
 * @param {Object} payment - Payment object with id, amount, currency
 * @returns {Promise<{ success: boolean, gatewayReference?: string, failureReason?: string, processingTime: number }>}
 */
export async function processWithGateway(payment) {
  const startTime = Date.now();
  const gatewayReference = `GW-${uuidv4().split('-')[0].toUpperCase()}`;

  logger.info('Sending payment to external gateway', {
    paymentId: payment.id,
    amount: payment.amount,
    currency: payment.currency,
    gatewayReference,
  });

  // Simulate timeout scenario
  const willTimeout = Math.random() < TIMEOUT_RATE;
  if (willTimeout) {
    logger.warn('Gateway timeout scenario triggered', { paymentId: payment.id });

    // Create a timeout promise
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('GATEWAY_TIMEOUT')), TIMEOUT_MS)
    );

    // Race against a long delay
    const longDelay = randomDelay(TIMEOUT_MS + 500, TIMEOUT_MS + 2000);

    try {
      await Promise.race([longDelay, timeoutPromise]);
    } catch (err) {
      const processingTime = Date.now() - startTime;
      logger.warn('Gateway timed out', { paymentId: payment.id, processingTime });
      return {
        success: false,
        failureReason: 'GATEWAY_TIMEOUT',
        processingTime,
        gatewayReference,
      };
    }
  }

  // Normal processing delay
  const delay = Math.floor(Math.random() * (MAX_DELAY - MIN_DELAY + 1)) + MIN_DELAY;
  await randomDelay(MIN_DELAY, MAX_DELAY);

  const processingTime = Date.now() - startTime;
  const isSuccess = Math.random() < SUCCESS_RATE;

  if (isSuccess) {
    logger.info('Gateway approved payment', {
      paymentId: payment.id,
      gatewayReference,
      processingTime,
    });
    return {
      success: true,
      gatewayReference,
      processingTime,
      response: {
        code: 'APPROVED',
        message: 'Payment approved',
        timestamp: new Date().toISOString(),
      },
    };
  } else {
    const failureReason = FAILURE_REASONS[Math.floor(Math.random() * FAILURE_REASONS.length)];
    logger.warn('Gateway declined payment', {
      paymentId: payment.id,
      gatewayReference,
      failureReason,
      processingTime,
    });
    return {
      success: false,
      gatewayReference,
      failureReason,
      processingTime,
      response: {
        code: 'DECLINED',
        message: failureReason,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

/**
 * Check if a failure reason is retryable.
 * Some failures (e.g., INSUFFICIENT_FUNDS, EXPIRED_CARD) should NOT be retried.
 */
export function isRetryableFailure(failureReason) {
  const nonRetryable = [
    'INSUFFICIENT_FUNDS',
    'CARD_DECLINED',
    'FRAUD_DETECTED',
    'INVALID_CARD',
    'EXPIRED_CARD',
    'BANK_REJECT',
  ];
  return !nonRetryable.includes(failureReason);
}
