import React from 'react';
import { formatDistanceToNow, format } from 'date-fns';
import { StatusBadge, MonoValue, InfoRow, EmptyState } from './ui';
import { useFormatCurrency } from '../hooks/usePayment';

export default function RetryTimeline({ payment }) {
  const formatCurrency = useFormatCurrency();

  if (!payment?.auditLog?.length) {
    return <EmptyState title="No audit events" />;
  }

  const getEventColor = (event) => {
    if (event.includes('SUCCEEDED') || event.includes('SUCCESS')) return 'var(--color-success)';
    if (event.includes('FAILED') || event.includes('ERROR')) return 'var(--color-failed)';
    if (event.includes('RETRY') || event.includes('RETRY_SCHEDULED')) return 'var(--color-pending)';
    if (event.includes('PROCESSING')) return 'var(--color-processing)';
    if (event.includes('CIRCUIT_BREAKER')) return 'var(--color-failed)';
    if (event.includes('WEBHOOK')) return 'var(--color-accent)';
    return 'var(--color-text-muted)';
  };

  const getEventIcon = (event, color) => {
    if (event.includes('SUCCEEDED') || event.includes('SUCCESS')) return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>;
    if (event.includes('FAILED') || event.includes('ERROR') || event.includes('CIRCUIT_BREAKER')) return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>;
    if (event.includes('RETRY')) return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><polyline points="23 20 23 14 17 14"></polyline><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path></svg>;
    if (event.includes('PROCESSING')) return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>;
    if (event.includes('WEBHOOK')) return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>;
    return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>;
  };

  const retryEvents = payment.auditLog.filter(e =>
    e.event.includes('RETRY') || e.event.includes('FAILED')
  );

  return (
    <div>
      {/* Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
          marginBottom: 'var(--spacing-lg)',
        }}
      >
        <div
          style={{
            background: 'var(--color-bg-elevated)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '1.5rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--color-pending)' }}>
            {payment.retryCount}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Retries Used
          </div>
        </div>
        <div
          style={{
            background: 'var(--color-bg-elevated)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '1.5rem', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--color-primary)' }}>
            {payment.maxRetries}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Max Retries
          </div>
        </div>
        <div
          style={{
            background: 'var(--color-bg-elevated)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              fontFamily: 'var(--font-sans)',
              color: payment.status === 'SUCCESS' ? 'var(--color-success)' : 'var(--color-failed)',
            }}
          >
            {payment.status === 'SUCCESS' ? 'Pass' : payment.status === 'FAILED' ? 'Fail' : '...'}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Final Result
          </div>
        </div>
      </div>

      {/* Next retry info */}
      {payment.status === 'FAILED' && payment.nextRetryAt && (
        <div
          style={{
            background: 'var(--color-pending-dim)',
            border: '1px solid rgba(245,158,11,0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            marginBottom: 'var(--spacing-md)',
            fontSize: '0.8rem',
            color: 'var(--color-pending)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span>
            Next retry {formatDistanceToNow(new Date(payment.nextRetryAt), { addSuffix: true })} ·{' '}
            {format(new Date(payment.nextRetryAt), 'HH:mm:ss')}
          </span>
        </div>
      )}

      {/* Failure reason */}
      {payment.failureReason && (
        <div
          style={{
            background: 'var(--color-failed-dim)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            marginBottom: 'var(--spacing-md)',
            fontSize: '0.8rem',
            color: 'var(--color-failed)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          Last failure: {payment.failureReason}
        </div>
      )}

      {/* Timeline */}
      <div className="timeline">
        {payment.auditLog.map((log, i) => {
          const color = getEventColor(log.event);
          let details = log.details;
          if (typeof details === 'string') {
            try {
              details = JSON.parse(details);
            } catch (e) {
              details = { message: details };
            }
          }

          return (
            <div key={log.id} className="timeline-item">
              <div
                className="timeline-dot"
                style={{ background: color }}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span>{getEventIcon(log.event, color)}</span>
                  <span style={{ fontWeight: 600, fontSize: '0.875rem', color }}>
                    {log.event.replace(/_/g, ' ')}
                  </span>
                  {log.from_status && log.to_status && log.from_status !== log.to_status && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        background: 'var(--color-bg-elevated)',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                        color: 'var(--color-text-muted)',
                      }}
                    >
                      {log.from_status} → {log.to_status}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: 4 }}>
                  {format(new Date(log.created_at), 'MMM d, HH:mm:ss.SSS')}
                </div>
                {details && Object.keys(details).length > 0 && (
                  <div
                    style={{
                      background: 'var(--color-bg-elevated)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '8px 10px',
                      marginTop: 6,
                    }}
                  >
                    {Object.entries(details).map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          display: 'flex',
                          gap: 8,
                          fontSize: '0.75rem',
                          color: 'var(--color-text-muted)',
                          marginBottom: 2,
                        }}
                      >
                        <span style={{ color: 'var(--color-text-dim)', fontFamily: 'var(--font-mono)', minWidth: 100 }}>
                          {k}:
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                          {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
