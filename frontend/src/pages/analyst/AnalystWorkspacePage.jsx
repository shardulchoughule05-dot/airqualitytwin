import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity, BarChart2, Filter, RefreshCw } from 'lucide-react';
import Card from '../../components/Card';
import TelemetryFeed from '../../components/TelemetryFeed';
import { useTelemetry } from '../../context/TelemetryContext';
import { api, aqiBand } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AnalystWorkspacePage() {
  const { zones, feed } = useTelemetry();
  const [hours, setHours] = useState(24);
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadWorkspace = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.getAnalystWorkspace(hours, zoneFilter);
      setData(res);
    } catch (e) {
      if (!silent) setError(e?.response?.data?.detail || 'Failed to load analyst workspace.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [hours, zoneFilter]);

  useEffect(() => {
    loadWorkspace(false);
    const timer = setInterval(() => loadWorkspace(true), 10000);
    return () => clearInterval(timer);
  }, [loadWorkspace]);

  // Append live SSE readings to the trend chart so graphs move every 2 seconds
  useEffect(() => {
    if (!feed || feed.length === 0) return;
    const latest = feed[0];
    if (!latest || latest.aqi == null) return;
    if (zoneFilter !== 'ALL' && latest.zone_id && latest.zone_id !== zoneFilter) return;

    setData((prev) => {
      if (!prev) return prev;
      const existingTrend = prev.trend || [];
      const tsLabel = latest.ts ? latest.ts.slice(0, 8) : new Date().toTimeString().slice(0, 8);
      const lastPoint = existingTrend[existingTrend.length - 1];
      if (lastPoint && lastPoint.t === tsLabel && Number(lastPoint.aqi) === Number(latest.aqi)) {
        return prev;
      }

      const nextPoints = [
        ...existingTrend.slice(-44),
        {
          t: tsLabel,
          aqi: Number(latest.aqi),
          pm25: Number(latest.pm25 ?? 0),
          pm10: Number(latest.pm10 ?? 0),
          rolling_avg_aqi: Number(latest.aqi),
        },
      ];

      // Recompute 4-point rolling average on the tail
      const withRolling = nextPoints.map((pt, idx) => {
        const start = Math.max(0, idx - 3);
        const slice = nextPoints.slice(start, idx + 1);
        const avg = slice.reduce((acc, s) => acc + Number(s.aqi || 0), 0) / slice.length;
        return { ...pt, rolling_avg_aqi: Number(avg.toFixed(1)) };
      });

      const prevKpis = prev.kpis || {};
      return {
        ...prev,
        trend: withRolling,
        kpis: {
          ...prevKpis,
          total_readings: (Number(prevKpis.total_readings) || 0) + 1,
          peak_aqi: Math.max(Number(prevKpis.peak_aqi) || 0, Number(latest.aqi)),
        },
      };
    });
  }, [feed, zoneFilter]);

  const kpis = data?.kpis || {};
  const trend = data?.trend || [];
  const comparison = data?.zone_comparison || [];

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-slate-900/90 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-cyan-300 font-semibold">
          <Filter className="h-3.5 w-3.5" />
          <span>Workspace Controls</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="Filter by zone"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200 outline-none focus:border-cyan-500"
          >
            <option value="ALL">All Zones</option>
            {zones.map((z) => (
              <option key={z.zone_id} value={z.zone_id}>
                {z.name} ({z.zone_id})
              </option>
            ))}
          </select>

          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            aria-label="Time window"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200 outline-none focus:border-cyan-500"
          >
            <option value={6}>Last 6 Hours</option>
            <option value={24}>Last 24 Hours</option>
            <option value={72}>Last 72 Hours</option>
            <option value={168}>Last 7 Days</option>
          </select>

          <button
            onClick={loadWorkspace}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Window Samples', val: kpis.total_readings ?? '--', tone: 'text-white' },
          { label: 'Mean AQI', val: kpis.avg_aqi ?? '--', tone: aqiBand(kpis.avg_aqi || 0).t },
          { label: 'Peak AQI', val: kpis.peak_aqi ?? '--', tone: aqiBand(kpis.peak_aqi || 0).t },
          { label: 'Mean PM2.5', val: kpis.avg_pm25 ? `${kpis.avg_pm25} µg/m³` : '--', tone: 'text-cyan-300' },
          { label: 'Alerts in Window', val: kpis.alerts_in_window ?? '--', tone: 'text-rose-400' },
          { label: 'Worst Zone', val: kpis.worst_zone ?? '--', tone: 'text-amber-300' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{k.label}</div>
            <div className={`mt-1 text-lg font-bold tabular-nums truncate ${k.tone}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <LoadingState label="Computing rolling averages & zone analytics…" accent="text-cyan-400" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadWorkspace} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Full Trend Chart with PM2.5, AQI & Rolling Average */}
          <div className="lg:col-span-8 space-y-4">
            <Card
              title="PM2.5, AQI & 4-Bucket Rolling Average"
              icon={Activity}
              right={
                <span className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  Live SSE (2s)
                </span>
              }
            >
              {trend.length === 0 ? (
                <EmptyState title="No trend points in selected window" />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={trend} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                      <defs>
                        <linearGradient id="analystAqi" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="t" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          background: '#090d16',
                          border: '1px solid #1e293b',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area type="monotone" dataKey="aqi" name="AQI" stroke="#22d3ee" fill="url(#analystAqi)" strokeWidth={2} isAnimationActive={false} />
                      <Line type="monotone" dataKey="rolling_avg_aqi" name="Rolling Avg AQI" stroke="#facc15" strokeWidth={2} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#34d399" strokeWidth={1.75} dot={false} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Zone Comparison Chart + Dense Table */}
            <Card title="Zone Comparison Profile" icon={BarChart2}>
              {comparison.length === 0 ? (
                <EmptyState title="No zone comparison data" />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparison} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                        <CartesianGrid stroke="#1e293b" vertical={false} />
                        <XAxis dataKey="zone_id" stroke="#64748b" fontSize={11} />
                        <YAxis stroke="#64748b" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            background: '#090d16',
                            border: '1px solid #1e293b',
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="avg_aqi" name="Avg AQI" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="max_aqi" name="Peak AQI" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="py-2">Zone</th>
                          <th className="py-2">Avg AQI</th>
                          <th className="py-2">Peak</th>
                          <th className="py-2">PM2.5</th>
                          <th className="py-2">NO2</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 font-mono">
                        {comparison.map((c) => (
                          <tr key={c.zone_id} className="hover:bg-slate-800/40">
                            <td className="py-2 font-sans text-slate-200 font-medium">{c.zone_name}</td>
                            <td className={`py-2 font-bold ${aqiBand(c.avg_aqi || 0).t}`}>{c.avg_aqi ?? '--'}</td>
                            <td className="py-2 text-rose-300">{c.max_aqi ?? '--'}</td>
                            <td className="py-2 text-slate-300">{c.avg_pm25 ?? '--'}</td>
                            <td className="py-2 text-slate-300">{c.avg_no2 ?? '--'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Right Dense Telemetry Column */}
          <div className="lg:col-span-4 space-y-4">
            <TelemetryFeed feed={feed} />
          </div>
        </div>
      )}
    </div>
  );
}
