import React, { useState, useEffect } from 'react';
import { systemApi } from '../services/api';
import { Spinner, MonoValue, EmptyState } from '../components/ui';

export default function DatabaseView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('payments');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await systemApi.getDatabase();
      setData(res.tables);
    } catch (err) {
      setError(err.message || 'Failed to load database');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: 'var(--spacing-xl)', display: 'flex', justifyContent: 'center' }}>
        <Spinner size={32} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ padding: 'var(--spacing-xl)' }}>
        <EmptyState title="Error" message={error} />
      </div>
    );
  }

  const tables = Object.keys(data || {});

  return (
    <div className="container animate-fade-in" style={{ paddingBottom: 'var(--spacing-2xl)', paddingTop: 'var(--spacing-xl)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-lg)' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 600 }}>Database Viewer</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>Raw internal table dump (limited to most recent rows)</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={fetchData}>Refresh</button>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 'var(--spacing-lg)' }}>
        {tables.map(table => (
          <button
            key={table}
            onClick={() => setActiveTab(table)}
            style={{
              padding: '6px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              background: activeTab === table ? 'var(--color-text-primary)' : 'var(--color-bg-elevated)',
              color: activeTab === table ? 'var(--color-bg-deep)' : 'var(--color-text-secondary)',
              cursor: 'pointer',
              fontWeight: 500,
              fontSize: '0.875rem',
              transition: 'all var(--transition-fast)'
            }}
          >
            {table} ({data[table]?.length || 0})
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0, maxHeight: '600px', overflowY: 'auto' }}>
          <table className="table" style={{ minWidth: 1000 }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
              <tr>
                {data[activeTab] && data[activeTab].length > 0 ? (
                  Object.keys(data[activeTab][0]).map(key => (
                    <th key={key}>{key}</th>
                  ))
                ) : (
                  <th>No data</th>
                )}
              </tr>
            </thead>
            <tbody>
              {data[activeTab] && data[activeTab].length > 0 ? (
                data[activeTab].map((row, i) => (
                  <tr key={i}>
                    {Object.values(row).map((val, j) => (
                      <td key={j} style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {typeof val === 'object' && val !== null ? (
                          <MonoValue>{JSON.stringify(val)}</MonoValue>
                        ) : typeof val === 'string' && (val.startsWith('{') || val.startsWith('[')) ? (
                          <MonoValue>{val}</MonoValue>
                        ) : (
                          val === null ? <span style={{ color: 'var(--color-text-muted)' }}>null</span> : String(val)
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td style={{ textAlign: 'center', padding: 'var(--spacing-xl)' }}>No records found in this table</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
