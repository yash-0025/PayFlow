import React from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import usePaymentStore from './store/paymentStore';
import Dashboard from './pages/Dashboard';
import PaymentDetail from './pages/PaymentDetail';
import DatabaseView from './pages/DatabaseView';
import LogsView from './pages/LogsView';

function NavBar() {
  const { toasts, removeToast } = usePaymentStore();

  return (
    <>
      <nav
        style={{
          background: 'var(--color-bg-deep)',
          borderBottom: '1px solid var(--color-border)',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          height: 64,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <div
          className="container flex items-center justify-between"
          style={{ height: '100%' }}
        >
          {/* Logo */}
          <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 32,
                height: 32,
                background: 'var(--color-text-primary)',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--color-bg-deep)',
                fontWeight: 700,
                fontSize: 16,
              }}
            >
              P
            </div>
            <div>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: '1.1rem',
                  letterSpacing: '-0.03em',
                  color: 'var(--color-text-primary)',
                  lineHeight: 1,
                }}
              >
                PayFlow
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', letterSpacing: '0.05em' }}>
                PAYMENT GATEWAY
              </div>
            </div>
          </Link>

          {/* Links */}
          <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
            <Link to="/database" style={{ textDecoration: 'none', color: 'var(--color-text-secondary)', fontSize: '0.875rem', fontWeight: 500 }}>Database</Link>
            <Link to="/logs" style={{ textDecoration: 'none', color: 'var(--color-text-secondary)', fontSize: '0.875rem', fontWeight: 500 }}>Logs</Link>
          </div>

          {/* Nav info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.75rem',
                color: 'var(--color-text-muted)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--color-success)',
                  boxShadow: '0 0 6px var(--color-success)',
                  display: 'inline-block',
                  animation: 'pulse-green 2s infinite',
                }}
              />
              API Live
            </div>
            <a
              href="http://localhost:3001/health"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.75rem' }}
            >
              Health Check
            </a>
          </div>
        </div>
      </nav>

      {/* Toast Container */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`toast toast-${toast.type}`}
            onClick={() => removeToast(toast.id)}
            style={{ cursor: 'pointer' }}
          >
            <span>
              {toast.type === 'success' ? '' : toast.type === 'error' ? '' : ''}
            </span>
            {toast.message}
          </div>
        ))}
      </div>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NavBar />
      {/* Main Content */}
      <main style={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/payments/:id" element={<PaymentDetail />} />
          <Route path="/database" element={<DatabaseView />} />
          <Route path="/logs" element={<LogsView />} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
