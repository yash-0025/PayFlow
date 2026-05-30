import React, { useState } from 'react';
import usePaymentStore from '../store/paymentStore';
import { Spinner } from './ui';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'INR'];

const AMOUNT_PRESETS = [10, 50, 100, 500, 1000];

export default function PaymentForm() {
  const { createPayment, loading } = usePaymentStore();

  const [form, setForm] = useState({
    amount: '',
    currency: 'USD',
    description: '',
    maxRetries: 3,
    useCustomKey: false,
    idempotencyKey: '',
  });
  const [errors, setErrors] = useState({});
  const [lastCreated, setLastCreated] = useState(null);

  const validate = () => {
    const errs = {};
    if (!form.amount || parseFloat(form.amount) <= 0) {
      errs.amount = 'Enter a valid positive amount';
    }
    if (!form.currency) {
      errs.currency = 'Select a currency';
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setErrors({});

    const idempotencyKey = form.useCustomKey && form.idempotencyKey
      ? form.idempotencyKey
      : undefined; // let server generate

    try {
      const payment = await createPayment(
        {
          amount: parseFloat(form.amount),
          currency: form.currency,
          description: form.description || undefined,
          maxRetries: form.maxRetries,
        },
        idempotencyKey
      );
      setLastCreated(payment);
      setForm(f => ({ ...f, amount: '', description: '', idempotencyKey: '' }));
    } catch {
      // handled by store
    }
  };

  return (
    <div className="card animate-fade-in" style={{ maxWidth: 560 }}>
      {/* Header */}
      <div style={{ marginBottom: 'var(--spacing-lg)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Initiate Payment</h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              Submit a payment to observe the full lifecycle
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
        {/* Amount + Currency Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px', gap: 12 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="payment-amount">Amount</label>
            <input
              id="payment-amount"
              className="form-input"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={form.amount}
              onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
            />
            {errors.amount && <span className="form-error">{errors.amount}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="payment-currency">Currency</label>
            <select
              id="payment-currency"
              className="form-select"
              value={form.currency}
              onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}
            >
              {CURRENCIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Preset amounts */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {AMOUNT_PRESETS.map(amount => (
            <button
              key={amount}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setForm(f => ({ ...f, amount: String(amount) }))}
              style={{ padding: '4px 12px', fontSize: '0.75rem' }}
            >
              ${amount}
            </button>
          ))}
        </div>

        {/* Description */}
        <div className="form-group">
          <label className="form-label" htmlFor="payment-description">Description (optional)</label>
          <input
            id="payment-description"
            className="form-input"
            type="text"
            maxLength={255}
            placeholder="e.g. Order #1234"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          />
        </div>

        {/* Max Retries */}
        <div className="form-group">
          <label className="form-label" htmlFor="payment-retries">
            Max Retries: <span style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-mono)' }}>{form.maxRetries}</span>
          </label>
          <input
            id="payment-retries"
            type="range"
            min={0}
            max={5}
            value={form.maxRetries}
            onChange={e => setForm(f => ({ ...f, maxRetries: parseInt(e.target.value) }))}
            style={{ accentColor: 'var(--color-primary)', width: '100%' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
            <span>0 (no retry)</span><span>5 (max)</span>
          </div>
        </div>

        {/* Idempotency Key */}
        <div className="form-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <label className="form-label" style={{ margin: 0 }}>Custom Idempotency Key</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              <input
                type="checkbox"
                checked={form.useCustomKey}
                onChange={e => setForm(f => ({ ...f, useCustomKey: e.target.checked }))}
                style={{ accentColor: 'var(--color-primary)' }}
              />
              Enable
            </label>
          </div>
          {form.useCustomKey && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="idempotency-key"
                className="form-input"
                type="text"
                placeholder="my-unique-key-123"
                value={form.idempotencyKey}
                onChange={e => setForm(f => ({ ...f, idempotencyKey: e.target.value }))}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ whiteSpace: 'nowrap' }}
                onClick={() => setForm(f => ({ ...f, idempotencyKey: `key-${Date.now()}` }))}
              >
                Auto
              </button>
            </div>
          )}
        </div>

        {/* Last Created Info */}
        {lastCreated && (
          <div className="toast toast-success" style={{ marginBottom: 'var(--spacing-md)' }}>
            Payment created: {lastCreated.id?.slice(0, 8)}...
          </div>
        )}

        {/* Submit */}
        <button
          id="submit-payment-btn"
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={loading.creating}
          style={{ marginTop: 4 }}
        >
          {loading.creating ? (
            <Spinner size={18} color="white" />
          ) : (
            <span>Initiate Payment</span>
          )}
        </button>
      </form>
    </div>
  );
}
