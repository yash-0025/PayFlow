import React, { useEffect } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import usePaymentStore from '../store/paymentStore';
import { usePolling, useFormatCurrency } from '../hooks/usePayment';
import PaymentForm from '../components/PaymentForm';
import PaymentHistory from '../components/PaymentHistory';
import WebhookLogs from '../components/WebhookLogs';
import CircuitBreakerStatus from '../components/CircuitBreakerStatus';
import { Spinner } from '../components/ui';

const STATUS_COLORS_MAP = {
  SUCCESS: 'var(--color-success)',
  FAILED: 'var(--color-failed)',
  PENDING: 'var(--color-pending)',
  PROCESSING: 'var(--color-processing)',
};

export default function Dashboard() {
  const { stats, loading, fetchStats } = usePaymentStore();
  const formatCurrency = useFormatCurrency();

  // Refresh stats every 5s
  usePolling(() => fetchStats(), 5000, true);

  const statusCounts = stats?.statusCounts || {};
  const chartData = Object.entries(statusCounts)
    .filter(([, v]) => v > 0)
    .map(([status, count]) => ({ name: status, value: count }));

  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const successRate = total > 0 ? ((statusCounts.SUCCESS || 0) / total * 100).toFixed(1) : '0.0';

  return (
    <div style={{ paddingBottom: 'var(--spacing-2xl)', paddingTop: 'var(--spacing-xl)' }}>
      <div className="container">
        {/* Top Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-xl)' }}>
          <StatCard
            label="Total Payments"
            value={total}
          />
          <StatCard
            label="Succeeded"
            value={statusCounts.SUCCESS || 0}
            color="var(--color-success)"
          />
          <StatCard
            label="Failed"
            value={statusCounts.FAILED || 0}
            color="var(--color-failed)"
          />
          <StatCard
            label="Processing"
            value={(statusCounts.PENDING || 0) + (statusCounts.PROCESSING || 0)}
            color="var(--color-text-primary)"
          />
          <StatCard
            label="Success Rate"
            value={`${successRate}%`}
            color={parseFloat(successRate) >= 60 ? 'var(--color-success)' : 'var(--color-failed)'}
          />
          <StatCard
            label="Total Revenue"
            value={formatCurrency(stats?.totalSuccessAmount || 0)}
            mono
          />
        </div>

        {/* Main Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '400px 1fr', gap: 'var(--spacing-lg)', alignItems: 'start' }}>
          {/* Left Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
            <PaymentForm />
            <CircuitBreakerStatus />

            {/* Donut Chart */}
            {chartData.length > 0 && (
              <div className="card">
                <h3 style={{ fontWeight: 500, fontSize: '0.875rem', marginBottom: 'var(--spacing-md)', color: 'var(--color-text-secondary)' }}>Distribution</h3>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {chartData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS_MAP[entry.name] || '#52525b'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'var(--color-bg-elevated)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--color-text-primary)',
                        fontSize: '0.8125rem',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                      }}
                      itemStyle={{ color: 'var(--color-text-primary)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Legend */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'center', marginTop: 16 }}>
                  {chartData.map(entry => (
                    <div key={entry.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem' }}>
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 2,
                          background: STATUS_COLORS_MAP[entry.name] || '#52525b',
                        }}
                      />
                      <span style={{ color: 'var(--color-text-secondary)' }}>
                        {entry.name} <span style={{ color: 'var(--color-text-primary)', marginLeft: 4 }}>{entry.value}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
            <PaymentHistory />
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <WebhookLogs />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color, mono }) {
  return (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <div
        className="stat-value"
        style={{
          color: color || 'var(--color-text-primary)',
          fontFamily: mono ? 'var(--font-mono)' : 'inherit',
        }}
      >
        {value}
      </div>
    </div>
  );
}
