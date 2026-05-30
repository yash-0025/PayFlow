import React from 'react';
import usePaymentStore from '../store/paymentStore';
import { usePolling } from '../hooks/usePayment';
import { ProgressBar, Spinner } from './ui';

const STATE_COLORS = {
  CLOSED: 'var(--color-closed)',
  OPEN: 'var(--color-open)',
  HALF_OPEN: 'var(--color-half-open)',
};

const STATE_DESCRIPTIONS = {
  CLOSED: 'Normal operation — requests flowing through',
  OPEN: 'Circuit open — requests blocked to protect the system',
  HALF_OPEN: 'Testing recovery — limited requests allowed',
};

export default function CircuitBreakerStatus() {
  const { circuitBreaker, loading, fetchCircuitBreaker, resetCircuitBreaker } = usePaymentStore();

  // Poll every 2 seconds
  usePolling(() => fetchCircuitBreaker(), 2000, true);

  if (!circuitBreaker) {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <Spinner />
      </div>
    );
  }

  const state = circuitBreaker.state;
  const color = STATE_COLORS[state];

  const failurePct = (circuitBreaker.failureCount / circuitBreaker.failureThreshold) * 100;
  const successPct = (circuitBreaker.successCount / circuitBreaker.successThreshold) * 100;

  return (
    <div
      className="card animate-fade-in"
      style={{
        borderColor: `${color}40`,
        boxShadow: `0 0 20px ${color}15`,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between"
        style={{ marginBottom: 'var(--spacing-lg)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--radius-md)',
              background: `${color}20`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
          </div>
          <div>
            <h3 style={{ fontWeight: 700, fontSize: '1rem' }}>Circuit Breaker</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              Gateway resilience pattern
            </p>
          </div>
        </div>

        {/* State badge */}
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 'var(--radius-full)',
              background: `${color}20`,
              border: `1px solid ${color}40`,
              color,
              fontWeight: 700,
              fontSize: '0.8rem',
              letterSpacing: '0.05em',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: color,
                boxShadow: `0 0 8px ${color}`,
                animation: state === 'CLOSED' ? 'pulse-green 2s infinite' : undefined,
              }}
            />
            {state}
          </span>
        </div>
      </div>

      {/* Description */}
      <p
        style={{
          fontSize: '0.8rem',
          color: 'var(--color-text-secondary)',
          marginBottom: 'var(--spacing-md)',
          padding: '8px 12px',
          background: 'var(--color-bg-elevated)',
          borderRadius: 'var(--radius-md)',
          borderLeft: `3px solid ${color}`,
        }}
      >
        {STATE_DESCRIPTIONS[state]}
      </p>

      {/* Metrics */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
        {/* Failure Count */}
        <div>
          <div
            className="flex justify-between items-center"
            style={{ marginBottom: 6, fontSize: '0.8rem' }}
          >
            <span style={{ color: 'var(--color-text-muted)' }}>Consecutive Failures</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-failed)' }}>
              {circuitBreaker.failureCount} / {circuitBreaker.failureThreshold}
            </span>
          </div>
          <ProgressBar
            value={circuitBreaker.failureCount}
            max={circuitBreaker.failureThreshold}
            color="var(--color-failed)"
          />
        </div>

        {/* Success Count (HALF_OPEN) */}
        {state === 'HALF_OPEN' && (
          <div>
            <div
              className="flex justify-between items-center"
              style={{ marginBottom: 6, fontSize: '0.8rem' }}
            >
              <span style={{ color: 'var(--color-text-muted)' }}>Recovery Successes</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-success)' }}>
                {circuitBreaker.successCount} / {circuitBreaker.successThreshold}
              </span>
            </div>
            <ProgressBar
              value={circuitBreaker.successCount}
              max={circuitBreaker.successThreshold}
              color="var(--color-success)"
            />
          </div>
        )}

        {/* Timestamps */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {circuitBreaker.lastFailureTime && (
            <div className="flex justify-between" style={{ fontSize: '0.75rem' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Last Failure</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>
                {new Date(circuitBreaker.lastFailureTime).toLocaleTimeString()}
              </span>
            </div>
          )}
          {circuitBreaker.openedAt && (
            <div className="flex justify-between" style={{ fontSize: '0.75rem' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Opened At</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-failed)' }}>
                {new Date(circuitBreaker.openedAt).toLocaleTimeString()}
              </span>
            </div>
          )}
          <div className="flex justify-between" style={{ fontSize: '0.75rem' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Recovery Timeout</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>
              {circuitBreaker.recoveryTimeoutMs / 1000}s
            </span>
          </div>
        </div>
      </div>

      {/* Reset Button */}
      <div style={{ marginTop: 'var(--spacing-md)', paddingTop: 'var(--spacing-md)', borderTop: '1px solid var(--color-border)' }}>
        <button
          id="reset-circuit-breaker-btn"
          className="btn btn-secondary btn-sm"
          onClick={resetCircuitBreaker}
          disabled={state === 'CLOSED'}
          style={{ width: '100%' }}
        >
          Reset Circuit Breaker
        </button>
      </div>
    </div>
  );
}
