import React, { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import usePaymentStore from '../store/paymentStore';
import { usePolling } from '../hooks/usePayment';
import { EmptyState, MonoValue, Spinner } from './ui';

const STATUS_COLORS = {
  RECEIVED: 'var(--color-processing)',
  PROCESSED: 'var(--color-success)',
  DUPLICATE: 'var(--color-pending)',
  CONFLICT: 'var(--color-failed)',
  IGNORED: 'var(--color-text-muted)',
};

export default function WebhookLogs() {
  const { webhooks, loading, fetchWebhooks, simulateWebhook } = usePaymentStore();
  const { payments } = usePaymentStore();

  const [simForm, setSimForm] = useState({
    paymentId: '',
    event: 'payment.success',
    open: false,
  });

  // Poll every 2 seconds
  usePolling(() => fetchWebhooks({ limit: 30 }), 2000, true);

  const handleSimulate = async () => {
    if (!simForm.paymentId) return;
    try {
      await simulateWebhook({ paymentId: simForm.paymentId, event: simForm.event });
      setSimForm(f => ({ ...f, open: false }));
    } catch {}
  };

  return (
    <div className="animate-fade-in" style={{ padding: 'var(--spacing-lg)' }}>
      {/* Header */}
      <div className="flex items-center justify-between" style={{ marginBottom: 'var(--spacing-md)' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600 }}>Webhook Events</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
            Async gateway callbacks · {webhooks.length} recent events
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {loading.webhooks && <Spinner size={16} />}
          <button
            id="simulate-webhook-btn"
            className="btn btn-secondary btn-sm"
            onClick={() => setSimForm(f => ({ ...f, open: !f.open }))}
          >
            Simulate
          </button>
        </div>
      </div>

      {/* Simulate Panel */}
      {simForm.open && (
        <div
          className="card animate-fade-in"
          style={{
            marginBottom: 'var(--spacing-md)',
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-primary-dim)',
          }}
        >
          <h3 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: 12 }}>
            Simulate Webhook Callback
          </h3>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select
              className="form-select"
              style={{ flex: 2, minWidth: 200, fontSize: '0.875rem', padding: '8px 12px' }}
              value={simForm.paymentId}
              onChange={e => setSimForm(f => ({ ...f, paymentId: e.target.value }))}
            >
              <option value="">— Select a payment —</option>
              {payments.map(p => (
                <option key={p.id} value={p.id}>
                  {p.id.slice(0, 8)}... ({p.status}) — ${p.amount} {p.currency}
                </option>
              ))}
            </select>

            <select
              className="form-select"
              style={{ flex: 1, minWidth: 160, fontSize: '0.875rem', padding: '8px 12px' }}
              value={simForm.event}
              onChange={e => setSimForm(f => ({ ...f, event: e.target.value }))}
            >
              <option value="payment.success">payment.success</option>
              <option value="payment.failed">payment.failed</option>
              <option value="payment.processing">payment.processing</option>
            </select>

            <button
              className="btn btn-primary btn-sm"
              onClick={handleSimulate}
              disabled={!simForm.paymentId}
            >
              Send
            </button>
          </div>
        </div>
      )}

      {/* Webhook List */}
      {webhooks.length === 0 ? (
        <EmptyState
          title="No webhook events"
          message="Webhooks will appear here as payments are processed"
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {webhooks.map(webhook => (
            <WebhookEventCard key={webhook.id} webhook={webhook} />
          ))}
        </div>
      )}
    </div>
  );
}

function WebhookEventCard({ webhook }) {
  const [expanded, setExpanded] = useState(false);
  const color = STATUS_COLORS[webhook.status] || 'var(--color-text-muted)';

  return (
    <div
      style={{
        padding: '12px 16px',
        cursor: 'pointer',
        borderLeft: `3px solid ${color}`,
        borderBottom: '1px solid var(--color-border)',
        transition: 'all 0.2s ease',
      }}
      onClick={() => setExpanded(e => !e)}
    >
      <div className="flex items-center justify-between">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
          <div>
            <div
              style={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {webhook.event_type}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              Payment: {webhook.payment_id?.slice(0, 8)}...
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 600,
              color,
              background: `${color}20`,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              border: `1px solid ${color}40`,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {webhook.status}
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
            {formatDistanceToNow(new Date(webhook.created_at), { addSuffix: true })}
          </span>
        </div>
      </div>

      {expanded && (
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--color-border)',
          }}
        >
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>
            Webhook ID: <MonoValue copyable>{webhook.id}</MonoValue>
          </div>
          {webhook.processed_at && (
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: 8 }}>
              Processed: {new Date(webhook.processed_at).toLocaleString()}
            </div>
          )}
          {webhook.payload && (
            <pre
              style={{
                background: 'var(--color-bg-deep)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 12px',
                fontSize: '0.7rem',
                color: 'var(--color-text-secondary)',
                fontFamily: 'var(--font-mono)',
                overflow: 'auto',
                maxHeight: 200,
                lineHeight: 1.6,
              }}
            >
              {JSON.stringify(
                typeof webhook.payload === 'string' ? JSON.parse(webhook.payload) : webhook.payload,
                null,
                2
              )}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
