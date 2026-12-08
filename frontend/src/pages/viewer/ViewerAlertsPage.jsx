import React, { useEffect, useState, useCallback } from 'react';
import { Bell, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function ViewerAlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAlerts(25, { acknowledged: false });
      setAlerts(data);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Could not load active air quality alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bell className="h-6 w-6 text-emerald-400" />
            Active Air Quality Alerts
          </h2>
          <p className="mt-1 text-base text-slate-400">
            Read-only public notice of neighborhoods currently above safe AQI limits.
          </p>
        </div>

        <button
          onClick={loadAlerts}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors self-start"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Alerts
        </button>
      </div>

      {loading ? (
        <LoadingState label="Checking active alerts…" accent="text-emerald-400" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAlerts} />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No active air quality alerts"
          description="All monitored Pune zones are currently operating without unresolved threshold warnings."
          icon={ShieldCheck}
        />
      ) : (
        <div className="grid gap-4">
          {alerts.map((a) => (
            <article
              key={a.alert_id}
              className="rounded-2xl border border-rose-500/35 bg-slate-900/80 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase ${
                      a.severity === 'critical'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {a.severity} alert
                  </span>
                  <span className="text-sm text-slate-400">{a.created_at || a.ts}</span>
                </div>
                <h3 className="text-xl font-bold text-white">{a.zone_name}</h3>
                <p className="text-sm text-slate-300">
                  Station {a.node_id} recorded elevated pollution. Limit strenuous outdoor activity in this area.
                </p>
              </div>

              <div className="shrink-0 rounded-2xl border border-rose-500/30 bg-rose-950/40 px-6 py-3 text-center">
                <div className="text-xs uppercase text-rose-300">Recorded AQI</div>
                <div className="text-3xl font-extrabold text-rose-400 tabular-nums">{a.aqi}</div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
