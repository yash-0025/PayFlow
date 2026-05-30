import React from 'react';

// ─── SVG Icons ───
export const Icons = {
  Pending: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polyline points="12 6 12 12 16 14"></polyline>
    </svg>
  ),
  Processing: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
    </svg>
  ),
  Success: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  ),
  Failed: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  ),
  Empty: () => (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
      <line x1="9" y1="9" x2="15" y2="15"></line>
      <line x1="15" y1="9" x2="9" y2="15"></line>
    </svg>
  ),
  Search: () => (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  ),
};

// ─── Status Badge ─────────────────────────────────────────────────────────────
export function StatusBadge({ status }) {
  const Icon = Icons[status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase() : 'Pending'] || Icons.Pending;

  return (
    <span className={`badge badge-${status?.toLowerCase()}`}>
      <Icon />
      {status}
    </span>
  );
}

// ─── Loading Spinner ──────────────────────────────────────────────────────────
export function Spinner({ size = 16, color }) {
  return (
    <div
      className="loading-spinner"
      style={{
        width: size,
        height: size,
        borderTopColor: color || 'var(--color-primary)',
      }}
    />
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ iconType = 'Empty', title, message }) {
  const Icon = Icons[iconType] || Icons.Empty;
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Icon />
      </div>
      {title && <div style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>{title}</div>}
      {message && <div style={{ fontSize: '0.875rem' }}>{message}</div>}
    </div>
  );
}

// ─── Monospace Value ──────────────────────────────────────────────────────────
export function MonoValue({ children, copyable = false }) {
  const handleCopy = () => {
    navigator.clipboard.writeText(String(children));
  };

  return (
    <span
      className="value-mono"
      onClick={copyable ? handleCopy : undefined}
      style={copyable ? { cursor: 'pointer' } : {}}
      title={copyable ? 'Click to copy' : undefined}
    >
      {children}
    </span>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
export function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="flex items-center justify-between" style={{ marginBottom: 'var(--spacing-lg)' }}>
      <div>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
          {title}
        </h2>
        {subtitle && (
          <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
            {subtitle}
          </p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

// ─── Info Row ─────────────────────────────────────────────────────────────────
export function InfoRow({ label, value, mono = false }) {
  return (
    <div
      className="flex justify-between items-center"
      style={{
        padding: '10px 0',
        borderBottom: '1px solid var(--color-border)',
        gap: 'var(--spacing-md)',
      }}
    >
      <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>
        {label}
      </span>
      {mono ? (
        <MonoValue>{value ?? '—'}</MonoValue>
      ) : (
        <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', textAlign: 'right' }}>
          {value ?? '—'}
        </span>
      )}
    </div>
  );
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────
export function ProgressBar({ value, max, color }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div
      style={{
        background: 'var(--color-bg-elevated)',
        borderRadius: 'var(--radius-full)',
        height: 6,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          background: color || 'var(--color-primary)',
          borderRadius: 'var(--radius-full)',
          transition: 'width 0.5s ease',
        }}
      />
    </div>
  );
}
