import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import usePaymentStore from '../store/paymentStore';
import { StatusBadge, EmptyState, MonoValue, Spinner } from './ui';
import { usePolling, useFormatCurrency } from '../hooks/usePayment';
import { formatDistanceToNow } from 'date-fns';

export default function PaymentHistory() {
  const { payments, loading, pagination, filters, fetchPayments, setFilters } = usePaymentStore();
  const navigate = useNavigate();
  const formatCurrency = useFormatCurrency();

  // Auto-refresh every 3 seconds
  usePolling(() => fetchPayments(), 3000, true);

  const handleFilterChange = (key, value) => {
    setFilters({ [key]: value });
  };

  const handlePageChange = (newPage) => {
    fetchPayments({ page: newPage });
  };

  return (
    <div className="animate-fade-in">
      {/* Header + Filters */}
      <div className="flex items-center justify-between" style={{ marginBottom: 'var(--spacing-md)' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Payment History</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
            {pagination.total} total · auto-refreshing
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {/* Status Filter */}
          <select
            id="status-filter"
            className="form-select"
            value={filters.status}
            onChange={e => handleFilterChange('status', e.target.value)}
            style={{ width: 160, padding: '6px 10px', fontSize: '0.8rem' }}
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="PROCESSING">Processing</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
          </select>

          {/* Refresh indicator */}
          {loading.payments && (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Spinner size={16} />
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Payment ID</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Retries</th>
              <th>Gateway Ref</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 0 }}>
                  <EmptyState
                    title="No payments yet"
                    message="Submit a payment using the form to get started"
                  />
                </td>
              </tr>
            ) : (
              payments.map(payment => (
                <PaymentRow
                  key={payment.id}
                  payment={payment}
                  formatCurrency={formatCurrency}
                  onClick={() => navigate(`/payments/${payment.id}`)}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div
          className="flex items-center justify-between"
          style={{ marginTop: 'var(--spacing-md)', fontSize: '0.875rem' }}
        >
          <span style={{ color: 'var(--color-text-muted)' }}>
            Page {pagination.page} of {pagination.pages}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-secondary btn-sm"
              disabled={pagination.page === 1}
              onClick={() => handlePageChange(pagination.page - 1)}
            >
              ← Prev
            </button>
            <button
              className="btn btn-secondary btn-sm"
              disabled={pagination.page === pagination.pages}
              onClick={() => handlePageChange(pagination.page + 1)}
            >
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PaymentRow({ payment, formatCurrency, onClick }) {
  const isProcessing = payment.status === 'PROCESSING';

  return (
    <tr onClick={onClick} style={{ cursor: 'pointer' }}>
      <td>
        <span
          className="value-mono"
          style={{
            fontSize: '0.75rem',
            color: isProcessing ? 'var(--color-processing)' : 'var(--color-text-secondary)',
          }}
        >
          {payment.id.slice(0, 8)}...
        </span>
      </td>
      <td>
        <span style={{ fontWeight: 600, color: 'var(--color-text-primary)', fontFamily: 'var(--font-mono)' }}>
          {formatCurrency(payment.amount, payment.currency)}
        </span>
      </td>
      <td>
        <StatusBadge status={payment.status} />
      </td>
      <td>
        <span style={{
          color: payment.retryCount > 0 ? 'var(--color-pending)' : 'var(--color-text-muted)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.85rem',
        }}>
          {payment.retryCount}/{payment.maxRetries}
        </span>
      </td>
      <td>
        {payment.gatewayReference ? (
          <MonoValue>{payment.gatewayReference}</MonoValue>
        ) : (
          <span style={{ color: 'var(--color-text-dim)' }}>—</span>
        )}
      </td>
      <td style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>
        {formatDistanceToNow(new Date(payment.createdAt), { addSuffix: true })}
      </td>
    </tr>
  );
}
