/**
 * Circuit Breaker Service
 *
 * Implements the Circuit Breaker resilience pattern to prevent cascading failures
 * when the external payment gateway is consistently failing.
 *
 * States:
 *  CLOSED   → Normal operation, requests pass through
 *  OPEN     → Gateway is failing, requests are rejected immediately
 *  HALF_OPEN → Cooldown passed, testing with limited requests to check recovery
 *
 * Transitions:
 *  CLOSED → OPEN     : When failure count exceeds threshold
 *  OPEN → HALF_OPEN  : After recovery timeout elapses
 *  HALF_OPEN → CLOSED: When success count reaches threshold
 *  HALF_OPEN → OPEN  : When any failure occurs during testing
 */

import logger from '../config/logger.js';

const FAILURE_THRESHOLD = parseInt(process.env.CIRCUIT_BREAKER_FAILURE_THRESHOLD) || 5;
const RECOVERY_TIMEOUT_MS = parseInt(process.env.CIRCUIT_BREAKER_RECOVERY_TIMEOUT_MS) || 30000;
const SUCCESS_THRESHOLD = parseInt(process.env.CIRCUIT_BREAKER_SUCCESS_THRESHOLD) || 2;

export const CircuitState = {
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN',
};

class CircuitBreaker {
  constructor() {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    this.openedAt = null;

    logger.info('Circuit breaker initialized', { state: this.state });
  }

  /**
   * Check if the circuit allows a request to proceed.
   * @returns {{ allowed: boolean, reason?: string, state: string }}
   */
  canProceed() {
    if (this.state === CircuitState.CLOSED) {
      return { allowed: true, state: this.state };
    }

    if (this.state === CircuitState.OPEN) {
      const elapsed = Date.now() - this.openedAt;
      if (elapsed >= RECOVERY_TIMEOUT_MS) {
        this._transition(CircuitState.HALF_OPEN, 'Recovery timeout elapsed');
        return { allowed: true, state: this.state };
      }

      const remainingMs = RECOVERY_TIMEOUT_MS - elapsed;
      return {
        allowed: false,
        reason: `Circuit breaker OPEN. Recovery in ${Math.ceil(remainingMs / 1000)}s`,
        state: this.state,
        remainingMs,
      };
    }

    // HALF_OPEN: allow a test request
    return { allowed: true, state: this.state };
  }

  /**
   * Record a successful gateway call.
   */
  recordSuccess() {
    this.lastFailureTime = null;

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      logger.info('Circuit breaker: success in HALF_OPEN', {
        successCount: this.successCount,
        threshold: SUCCESS_THRESHOLD,
      });

      if (this.successCount >= SUCCESS_THRESHOLD) {
        this.failureCount = 0;
        this.successCount = 0;
        this._transition(CircuitState.CLOSED, 'Recovery confirmed');
      }
    } else if (this.state === CircuitState.CLOSED) {
      // Reset failure count on success in closed state
      if (this.failureCount > 0) {
        this.failureCount = Math.max(0, this.failureCount - 1);
      }
    }
  }

  /**
   * Record a failed gateway call.
   */
  recordFailure(reason = 'Unknown') {
    this.lastFailureTime = Date.now();
    this.successCount = 0;

    if (this.state === CircuitState.HALF_OPEN) {
      // Any failure in HALF_OPEN → reopen
      this._transition(CircuitState.OPEN, `Failure during HALF_OPEN: ${reason}`);
      return;
    }

    if (this.state === CircuitState.CLOSED) {
      this.failureCount++;
      logger.warn('Circuit breaker: failure recorded', {
        failureCount: this.failureCount,
        threshold: FAILURE_THRESHOLD,
        reason,
      });

      if (this.failureCount >= FAILURE_THRESHOLD) {
        this._transition(CircuitState.OPEN, `Failure threshold reached: ${reason}`);
      }
    }
  }

  _transition(newState, reason) {
    const oldState = this.state;
    this.state = newState;

    if (newState === CircuitState.OPEN) {
      this.openedAt = Date.now();
    }

    logger.warn(`Circuit breaker state transition: ${oldState} → ${newState}`, {
      reason,
      failureCount: this.failureCount,
      successCount: this.successCount,
    });
  }

  getStatus() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      failureThreshold: FAILURE_THRESHOLD,
      successThreshold: SUCCESS_THRESHOLD,
      lastFailureTime: this.lastFailureTime
        ? new Date(this.lastFailureTime).toISOString()
        : null,
      openedAt: this.openedAt ? new Date(this.openedAt).toISOString() : null,
      recoveryTimeoutMs: RECOVERY_TIMEOUT_MS,
    };
  }

  reset() {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    this.openedAt = null;
    logger.info('Circuit breaker manually reset');
  }
}

// Singleton instance
const circuitBreaker = new CircuitBreaker();
export default circuitBreaker;
