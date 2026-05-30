import React, { useState, useEffect, useRef } from 'react';
import { systemApi } from '../services/api';
import { Spinner, EmptyState } from '../components/ui';

export default function LogsView() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = useRef(null);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 5000); // Poll every 5s
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const fetchLogs = async () => {
    try {
      const res = await systemApi.getLogs();
      setLogs(res.logs || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load logs');
    } finally {
      setLoading(false);
    }
  };

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    // If we scroll up, disable auto-scroll
    if (scrollHeight - scrollTop - clientHeight > 50) {
      setAutoScroll(false);
    } else {
      setAutoScroll(true);
    }
  };

  if (loading && logs.length === 0) {
    return (
      <div className="container" style={{ padding: 'var(--spacing-xl)', display: 'flex', justifyContent: 'center' }}>
        <Spinner size={32} />
      </div>
    );
  }

  return (
    <div className="container animate-fade-in" style={{ paddingBottom: 'var(--spacing-2xl)', paddingTop: 'var(--spacing-xl)', height: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 600 }}>System Logs</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>Viewing backend/logs/payment.log (last 1000 lines)</p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label style={{ fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
            <input 
              type="checkbox" 
              checked={autoScroll} 
              onChange={e => setAutoScroll(e.target.checked)} 
            />
            Auto-scroll
          </label>
          <button className="btn btn-secondary btn-sm" onClick={fetchLogs}>Refresh</button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--color-failed-dim)', color: 'var(--color-failed)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--spacing-md)', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      <div 
        ref={logContainerRef}
        onScroll={handleScroll}
        style={{ 
          flex: 1, 
          background: '#050505', 
          border: '1px solid var(--color-border)', 
          borderRadius: 'var(--radius-lg)', 
          padding: '16px',
          overflowY: 'auto',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.8125rem',
          color: 'var(--color-text-secondary)',
          lineHeight: 1.6
        }}
      >
        {logs.length === 0 ? (
          <EmptyState title="No logs found" message="Log file might be empty" />
        ) : (
          logs.map((line, i) => {
            let color = 'var(--color-text-secondary)';
            if (line.includes('[ERROR]')) color = 'var(--color-failed)';
            else if (line.includes('[WARN]')) color = 'var(--color-pending)';
            else if (line.includes('[INFO]')) color = '#3b82f6';
            
            return (
              <div key={i} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                <span style={{ color }}>{line.substring(0, 24)}</span>
                <span>{line.substring(24)}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
