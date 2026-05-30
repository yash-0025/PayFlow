import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import usePaymentStore from '../store/paymentStore';
import { StatusBadge, MonoValue, InfoRow, SectionHeader, Spinner, EmptyState } from '../components/ui';
import RetryTimeline from '../components/RetryTimeline';
import { usePolling, useFormatCurrency } from '../hooks/usePayment';
import { format } from 'date-fns';

export default function PaymentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { selectedPayment, loading, fetchPaymentById } = usePaymentStore();
  const formatCurrency = useFormatCurrency();

  // Poll for updates while processing
  const shouldPoll = selectedPayment?.status === 'PENDING' || selectedPayment?.status === 'PROCESSING';
  usePolling(() => fetchPaymentById(id), 2000, shouldPoll);

  useEffect(() => {
    fetchPaymentById(id);
  }, [id]);

  if (loading.payment && !selectedPayment) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <Spinner size={40} />
      </div>
    );
  }

  if (!selectedPayment) {
    return (
      <div className="container" style={{ paddingTop: 'var(--spacing-xl)' }}>
        <EmptyState iconType="Search" title="Payment not found" message={`No payment found with ID: ${id}`} />
        <div style={{ textAlign: 'center', marginTop: 'var(--spacing-md)' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/')}>← Back to Dashboard</button>
        </div>
      </div>
    );
  }

  const payment = selectedPayment;

  return (
    <div className="container" style={{ paddingTop: 'var(--spacing-xl)', paddingBottom: 'var(--spacing-2xl)' }}>
      {/* Back nav */}
      <button
        className="btn btn-secondary btn-sm"
        onClick={() => navigate('/')}
        style={{ marginBottom: 'var(--spacing-lg)' }}
      >
        ← Back
      </button>

      {/* Page header */}
      <div style={{ marginBottom: 'var(--spacing-xl)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
              Payment Details
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
              <MonoValue copyable>{payment.id}</MonoValue>
              <StatusBadge status={payment.status} />
              {payment.status === 'FAILED' && (
                <button 
                  className="btn btn-secondary btn-sm" 
                  onClick={() => usePaymentStore.getState().retryPayment(payment.id)}
                >
                  Retry Payment
                </button>
              )}
            </div>
          </div>
          <div style={{ marginLeft: 'auto' }}>
            <div
              style={{
                fontSize: '2.5rem',
                fontWeight: 800,
                fontFamily: 'var(--font-mono)',
                letterSpacing: '-0.04em',
                color: payment.status === 'SUCCESS'
                  ? 'var(--color-success)'
                  : payment.status === 'FAILED'
                  ? 'var(--color-failed)'
                  : 'var(--color-text-primary)',
              }}
            >
              {formatCurrency(payment.amount, payment.currency)}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-lg)', alignItems: 'start' }}>
        {/* Left: Payment Info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
          {/* Core Details */}
          <div className="card">
            <SectionHeader title="Payment Information" />
            <InfoRow label="Status" value={<StatusBadge status={payment.status} />} />
            <InfoRow label="Amount" value={formatCurrency(payment.amount, payment.currency)} />
            <InfoRow label="Currency" value={payment.currency} />
            <InfoRow label="Description" value={payment.description || '—'} />
            <InfoRow label="Idempotency Key" value={payment.idempotencyKey} mono />
            <InfoRow label="Gateway Reference" value={payment.gatewayReference} mono />
            <InfoRow label="Failure Reason" value={payment.failureReason || '—'} />
            <InfoRow
              label="Created"
              value={payment.createdAt ? format(new Date(payment.createdAt), 'MMM d, yyyy HH:mm:ss') : '—'}
            />
            <InfoRow
              label="Updated"
              value={payment.updatedAt ? format(new Date(payment.updatedAt), 'MMM d, yyyy HH:mm:ss') : '—'}
            />
            {payment.processedAt && (
              <InfoRow
                label="Processed"
                value={format(new Date(payment.processedAt), 'MMM d, yyyy HH:mm:ss')}
              />
            )}
          </div>

          {/* Gateway Response */}
          {payment.gatewayResponse && (
            <div className="card">
              <SectionHeader title="Gateway Response" />
              <pre
                style={{
                  background: 'var(--color-bg-deep)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px',
                  fontSize: '0.75rem',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--color-text-secondary)',
                  overflow: 'auto',
                  lineHeight: 1.6,
                }}
              >
                {JSON.stringify(payment.gatewayResponse, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Retry Timeline */}
        <div className="card">
          <SectionHeader
            title="Retry Timeline & Audit Log"
            subtitle={`${payment.auditLog?.length || 0} events`}
          />
          <RetryTimeline payment={payment} />
        </div>
      </div>
    </div>
  );
}
