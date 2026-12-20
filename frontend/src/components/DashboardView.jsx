import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api.js';
import {
  CATEGORY_COLORS,
  STATUS_COLORS,
  STATUS_LABELS,
  formatCurrency,
  formatFullDate,
  formatShortDate,
} from '../utils.js';

const RANGES = [
  { days: 30, bucket: 'day', label: '30d' },
  { days: 90, bucket: 'week', label: '90d' },
  { days: 180, bucket: 'week', label: '180d' },
];

export default function DashboardView({ refreshKey, onGoToLeads }) {
  const [range, setRange] = useState(RANGES[1]);
  const [overview, setOverview] = useState(null);
  const [trend, setTrend] = useState([]);
  const [byCategory, setByCategory] = useState([]);
  const [byStatus, setByStatus] = useState([]);
  const [recentLeads, setRecentLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trendLoading, setTrendLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, tr, cats, sts, recent] = await Promise.all([
        api.getOverview(),
        api.getTrend(range.days, range.bucket),
        api.getByCategory(),
        api.getByStatus(),
        api.listLeads({ limit: 6, offset: 0 }),
      ]);
      setOverview(ov);
      setTrend(tr.points || []);
      setByCategory(cats || []);
      setByStatus(sts || []);
      setRecentLeads(recent.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [range.days, range.bucket]);

  useEffect(() => {
    loadDashboard();
  }, [refreshKey, loadDashboard]);

  const handleRangeChange = async (nextRange) => {
    setRange(nextRange);
    setTrendLoading(true);
    try {
      const tr = await api.getTrend(nextRange.days, nextRange.bucket);
      setTrend(tr.points || []);
    } catch (err) {
      setError(err.message || 'Failed to update trend chart.');
    } finally {
      setTrendLoading(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="state-card">
        <div className="spinner" />
        <h3>Loading analytics…</h3>
        <p>Running SQL aggregations for your workspace.</p>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="state-card">
        <h3>Couldn’t load dashboard</h3>
        <p>{error}</p>
        <button type="button" className="btn btn-primary" onClick={loadDashboard}>
          Try Again
        </button>
      </div>
    );
  }

  if (overview && overview.total_leads === 0) {
    return (
      <div className="state-card">
        <h3>No leads in your workspace yet</h3>
        <p>Add your first invented demo lead to unlock trend, funnel, and category analytics.</p>
        <button type="button" className="btn btn-primary" onClick={onGoToLeads}>
          Go to Leads
        </button>
      </div>
    );
  }

  const trendData = trend.map((p) => ({
    ...p,
    label: formatShortDate(p.date),
  }));

  const statusData = byStatus.map((s) => ({
    ...s,
    label: STATUS_LABELS[s.status] || s.status,
    fill: STATUS_COLORS[s.status] || '#64748b',
  }));

  const totalCatValue = byCategory.reduce((acc, c) => acc + c.count, 0) || 1;

  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
            Retry
          </button>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Leads</div>
          <div className="kpi-value">{overview.total_leads}</div>
          <div className="kpi-sub">{overview.active_count} active in pipeline</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Win Rate</div>
          <div className="kpi-value">{overview.win_rate_pct}%</div>
          <div className="kpi-sub">
            {overview.won_count} won · {overview.lost_count} lost
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pipeline Value</div>
          <div className="kpi-value">{formatCurrency(overview.total_pipeline_value)}</div>
          <div className="kpi-sub">Excludes lost deals</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Won Revenue</div>
          <div className="kpi-value">{formatCurrency(overview.won_value)}</div>
          <div className="kpi-sub">{overview.won_count} closed-won leads</div>
        </div>
      </div>

      <div className="charts-grid">
        <section className="card chart-span-2">
          <div className="card-header">
            <div>
              <h2 className="card-title">Lead Volume Trend</h2>
              <p className="card-subtitle">
                Grouped in SQL ({range.bucket === 'day' ? 'daily' : 'weekly'} buckets) over the last {range.days} days
              </p>
            </div>
            <div className="range-pills" role="group" aria-label="Trend date range">
              {RANGES.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  className={`range-pill ${range.days === r.days ? 'active' : ''}`}
                  onClick={() => handleRangeChange(r)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="chart-wrap">
            {trendLoading ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: '#64748b' }}>
                Updating trend…
              </div>
            ) : trendData.length === 0 ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: '#64748b' }}>
                No leads recorded in the last {range.days} days.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val, name) => [val, name === 'count' ? 'Leads' : 'Won']}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 20px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fill="url(#trendGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="won_count"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pipeline by Status</h2>
              <p className="card-subtitle">SQL GROUP BY funnel counts across stages</p>
            </div>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [value, 'Leads']}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 20px rgba(15,23,42,0.08)',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {statusData.map((entry) => (
                    <Cell key={entry.status} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Leads by Category</h2>
              <p className="card-subtitle">Share of pipeline across business types</p>
            </div>
          </div>
          <div className="category-layout">
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byCategory}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={2}
                  >
                    {byCategory.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, _name, item) => [
                      `${value} leads (${formatCurrency(item.payload.total_value_usd)})`,
                      item.payload.category,
                    ]}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <ul className="category-legend">
              {byCategory.map((item, idx) => (
                <li key={item.category}>
                  <div className="legend-left">
                    <span
                      className="legend-dot"
                      style={{ background: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                    />
                    <span className="legend-name">{item.category}</span>
                  </div>
                  <span className="legend-val">
                    {item.count} ({Math.round((item.count / totalCatValue) * 100)}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Outreach Activity</h2>
            <p className="card-subtitle">Most recently added leads in your account</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToLeads}>
            Manage All Leads
          </button>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Category</th>
                <th>Status</th>
                <th>Deal Value</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {recentLeads.map((lead) => {
                const color = STATUS_COLORS[lead.status] || '#64748b';
                return (
                  <tr key={lead.id}>
                    <td>
                      <div className="lead-name">{lead.business_name}</div>
                      <div className="lead-sub">{lead.city}</div>
                    </td>
                    <td>{lead.category}</td>
                    <td>
                      <span
                        className="status-pill"
                        style={{ background: `${color}18`, color }}
                      >
                        <span className="status-dot" style={{ background: color }} />
                        {STATUS_LABELS[lead.status] || lead.status}
                      </span>
                    </td>
                    <td className="num-cell">{formatCurrency(lead.deal_value_usd)}</td>
                    <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>
                      {formatFullDate(lead.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
