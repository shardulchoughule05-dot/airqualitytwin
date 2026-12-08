import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Flame, Award, Clock, RefreshCw } from 'lucide-react';
import Card from '../../components/Card';
import { api, aqiBand } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AnalystAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getZoneAnalytics();
      setAnalytics(res);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load zone analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // Pivot hourly heatmap by zone -> hour_label
  const { hoursList, zoneRows } = useMemo(() => {
    const raw = analytics?.hourly_heatmap || [];
    const hoursSet = Array.from(new Set(raw.map((r) => r.hour_label))).slice(-14);
    const zoneMap = {};
    for (const r of raw) {
      if (!zoneMap[r.zone_id]) {
        zoneMap[r.zone_id] = { zone_id: r.zone_id, zone_name: r.zone_name, byHour: {} };
      }
      zoneMap[r.zone_id].byHour[r.hour_label] = r;
    }
    return { hoursList: hoursSet, zoneRows: Object.values(zoneMap) };
  }, [analytics]);

  const cellStyle = (aqi) => {
    if (aqi == null) return 'bg-slate-900/60 text-slate-600 border-slate-800';
    if (aqi > 200) return 'bg-rose-500/30 text-rose-200 border-rose-500/50';
    if (aqi > 100) return 'bg-amber-500/25 text-amber-200 border-amber-500/40';
    if (aqi > 50) return 'bg-lime-500/20 text-lime-200 border-lime-500/40';
    return 'bg-emerald-500/25 text-emerald-200 border-emerald-500/40';
  };

  if (loading) return <LoadingState label="Running window-function zone analytics…" accent="text-cyan-400" />;
  if (error) return <ErrorState message={error} onRetry={loadAnalytics} />;

  const worstHours = analytics?.worst_hours || [];
  const ranking = analytics?.zone_ranking || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Window-Function Analytics &amp; Hourly Heatmap</h2>
          <p className="text-xs text-slate-400">Powered by MySQL view <code className="text-cyan-300">v_hourly_zone_avg</code>, <code className="text-cyan-300">ROW_NUMBER()</code>, and <code className="text-cyan-300">DENSE_RANK()</code>.</p>
        </div>
        <button
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* Worst Hour per Zone */}
      <div className="grid gap-3 md:grid-cols-3">
        {worstHours.length === 0 ? (
          <div className="md:col-span-3">
            <EmptyState title="No worst-hour data yet" />
          </div>
        ) : (
          worstHours.map((w) => {
            const band = aqiBand(w.worst_avg_aqi);
            return (
              <div key={w.zone_id} className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5 font-semibold text-cyan-300">
                    <Clock className="h-3.5 w-3.5" />
                    Worst Hour ({w.zone_id})
                  </span>
                  <span className="uppercase">{w.zone_type}</span>
                </div>
                <div className="mt-1 text-sm font-bold text-white">{w.zone_name}</div>
                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <div className="text-[11px] text-slate-400">Peak Hourly Avg AQI</div>
                    <div className={`text-3xl font-bold tabular-nums ${band.t}`}>{w.worst_avg_aqi}</div>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-300">
                    <div>{w.worst_hour}</div>
                    <div className="text-slate-400">PM2.5: {w.worst_avg_pm25} µg/m³</div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Hourly Heatmap */}
      <Card
        title="Hourly AQI Heatmap per Zone (v_hourly_zone_avg)"
        icon={Flame}
        right={<span className="text-xs text-slate-400">Recent {hoursList.length} hourly buckets</span>}
      >
        {zoneRows.length === 0 ? (
          <EmptyState title="No hourly buckets available" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-separate border-spacing-1">
              <thead>
                <tr className="text-[10px] text-slate-400 font-mono">
                  <th className="text-left py-1 pr-3 font-sans">Zone</th>
                  {hoursList.map((h) => (
                    <th key={h} className="px-2 py-1 text-center whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {zoneRows.map((zr) => (
                  <tr key={zr.zone_id}>
                    <td className="pr-3 py-1.5 font-semibold text-slate-200 whitespace-nowrap">
                      {zr.zone_name}
                    </td>
                    {hoursList.map((h) => {
                      const cell = zr.byHour[h];
                      const val = cell?.avg_aqi;
                      return (
                        <td
                          key={h}
                          title={cell ? `${zr.zone_name} @ ${h}: Avg AQI ${val}, PM2.5 ${cell.avg_pm25}` : 'No samples'}
                          className={`rounded border px-2 py-2 text-center font-mono font-bold ${cellStyle(val)}`}
                        >
                          {val ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Zone Ranking Table */}
      <Card title="Zone Pollution Ranking (DENSE_RANK)" icon={Award}>
        {ranking.length === 0 ? (
          <EmptyState title="No ranking rows" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2">Rank</th>
                  <th className="py-2">Zone</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Avg AQI</th>
                  <th className="py-2">Peak AQI</th>
                  <th className="py-2">Min AQI</th>
                  <th className="py-2">StdDev</th>
                  <th className="py-2">Avg PM2.5</th>
                  <th className="py-2">Samples</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {ranking.map((r) => (
                  <tr key={r.zone_id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 font-bold text-cyan-300">#{r.zone_rank}</td>
                    <td className="py-2.5 font-sans font-semibold text-white">{r.zone_name}</td>
                    <td className="py-2.5 font-sans uppercase text-slate-400">{r.zone_type}</td>
                    <td className={`py-2.5 font-bold ${aqiBand(r.avg_aqi).t}`}>{r.avg_aqi}</td>
                    <td className="py-2.5 text-rose-300">{r.peak_aqi}</td>
                    <td className="py-2.5 text-emerald-300">{r.min_aqi}</td>
                    <td className="py-2.5 text-slate-300">{r.aqi_stddev}</td>
                    <td className="py-2.5 text-slate-300">{r.avg_pm25}</td>
                    <td className="py-2.5 text-slate-400">{r.total_samples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
