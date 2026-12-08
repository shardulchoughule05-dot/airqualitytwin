import React, { useEffect, useState, useCallback } from 'react';
import { Siren, CheckCircle2, RefreshCw, Filter } from 'lucide-react';
import Card from '../../components/Card';
import { useTelemetry } from '../../context/TelemetryContext';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AnalystAlertsPage() {
  const { zones } = useTelemetry();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ackBusyId, setAckBusyId] = useState(null);

  const [severity, setSeverity] = useState('');
  const [zoneId, setZoneId] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [ackFilter, setAckFilter] = useState('false');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 100 };
      if (severity) params.severity = severity;
      if (zoneId && zoneId !== 'ALL') params.zone_id = zoneId;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (ackFilter !== 'all') params.acknowledged = ackFilter === 'true';
      const rows = await api.getAlerts(100, params);
      setAlerts(rows);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [severity, zoneId, dateFrom, dateTo, ackFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleAcknowledge = async (alertId) => {
    setAckBusyId(alertId);
    try {
      await api.acknowledgeAlert(alertId);
      await loadAlerts();
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to acknowledge alert.');
    } finally {
      setAckBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Alert Center (Filter & Acknowledge)"
        icon={Siren}
        right={
          <button
            onClick={loadAlerts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      >
        {/* Filter Bar */}
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="flex items-center gap-1.5 text-cyan-300 font-semibold self-center mr-1">
            <Filter className="h-3.5 w-3.5" /> Filters
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
            >
              <option value="">All</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Zone</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
            >
              <option value="ALL">All Zones</option>
              {zones.map((z) => (
                <option key={z.zone_id} value={z.zone_id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Status</label>
            <select
              value={ackFilter}
              onChange={(e) => setAckFilter(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
            >
              <option value="false">Unacknowledged</option>
              <option value="true">Acknowledged</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Querying alerts table…" accent="text-cyan-400" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadAlerts} />
        ) : alerts.length === 0 ? (
          <EmptyState title="No alerts match the selected filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Created At</th>
                  <th className="py-2 pr-3">Zone</th>
                  <th className="py-2 pr-3">Node</th>
                  <th className="py-2 pr-3">AQI</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {alerts.map((a) => (
                  <tr key={a.alert_id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 text-slate-400">#{a.alert_id}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{a.created_at || a.ts}</td>
                    <td className="py-2.5 pr-3 font-sans font-medium text-white">{a.zone_name}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{a.node_id}</td>
                    <td className="py-2.5 pr-3 font-bold text-rose-400">{a.aqi}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          a.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {a.severity}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-sans">
                      {a.acknowledged ? (
                        <span className="text-emerald-400">Acknowledged</span>
                      ) : (
                        <span className="text-amber-300">Active</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-sans">
                      {!a.acknowledged && (
                        <button
                          onClick={() => handleAcknowledge(a.alert_id)}
                          disabled={ackBusyId === a.alert_id}
                          className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {ackBusyId === a.alert_id ? 'Saving…' : 'Acknowledge'}
                        </button>
                      )}
                    </td>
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
