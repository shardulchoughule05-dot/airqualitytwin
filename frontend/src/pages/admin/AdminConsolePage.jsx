import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  Plug,
  Activity,
  Siren,
  Users,
  Pause,
  Play,
  Flame,
  HardDrive,
  Settings,
  RefreshCw,
  Clock,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import Card from '../../components/Card';
import { api } from '../../services/api';
import { useTelemetry } from '../../context/TelemetryContext';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AdminConsolePage() {
  const navigate = useNavigate();
  const { handleSpike } = useTelemetry();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load admin console overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const notify = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 4000);
  };

  const handleToggleStream = async () => {
    setBusyAction(true);
    try {
      const res = await api.toggleSimulator();
      notify(res.message);
      await loadOverview();
    } catch (e) {
      notify(e?.response?.data?.detail || 'Toggle failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickSpike = async () => {
    setBusyAction(true);
    try {
      const res = await api.triggerSpike('ZONE-IND-01');
      if (res?.data) handleSpike(res.data);
      notify(res.message);
      await loadOverview();
    } catch (e) {
      notify(e?.response?.data?.detail || 'Spike failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickBackup = async () => {
    setBusyAction(true);
    try {
      const res = await api.createBackup();
      notify(`Backup created: ${res.filename} (${Math.round(res.size_bytes / 1024)} KB)`);
      await loadOverview();
    } catch (e) {
      notify(e?.response?.data?.detail || 'Backup failed');
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !data) return <LoadingState label="Initializing administration control room…" accent="text-amber-400" />;
  if (error && !data) return <ErrorState message={error} onRetry={loadOverview} />;

  const ov = data?.overview || {};
  const db = data?.db_health || {};
  const sim = data?.simulator || {};
  const roleCounts = data?.users_by_role || [];
  const audit = data?.recent_audit || [];

  const statusTiles = [
    {
      label: 'Database Status',
      value: db.status === 'connected' ? 'CONNECTED' : 'DEGRADED',
      sub: `Latency ${db.query_latency_ms ?? 0} ms`,
      icon: Database,
      tone: db.status === 'connected' ? 'text-emerald-300 border-emerald-500/40' : 'text-rose-300 border-rose-500/40',
    },
    {
      label: 'Active Connections',
      value: db.threads_connected ?? 0,
      sub: 'MySQL Threads_connected',
      icon: Plug,
      tone: 'text-amber-300 border-amber-500/40',
    },
    {
      label: 'Readings / Min',
      value: ov.readings_per_minute ?? 0,
      sub: `${ov.readings_today ?? 0} today`,
      icon: Activity,
      tone: 'text-violet-300 border-violet-500/40',
    },
    {
      label: 'Alerts Today',
      value: ov.alerts_today ?? 0,
      sub: `${ov.active_alerts ?? 0} unacknowledged`,
      icon: Siren,
      tone: 'text-rose-300 border-rose-500/40',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Control-Room Quick Actions Bar */}
      <div className="rounded-xl border border-violet-500/40 bg-gradient-to-r from-slate-950 via-[#151128] to-slate-950 p-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-200">
                Control Room Quick Actions
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Active alert threshold: <span className="font-mono text-amber-300">AQI &gt; {data?.alert_threshold ?? 200}</span> · Stream:{' '}
              <span className={`font-semibold ${sim.simulator_active ? 'text-emerald-300' : 'text-amber-300'}`}>
                {sim.simulator_active ? 'RUNNING' : 'PAUSED'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleStream}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60"
            >
              {sim.simulator_active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {sim.simulator_active ? 'Pause Stream' : 'Resume Stream'}
            </button>

            <button
              onClick={handleQuickSpike}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
            >
              <Flame className="h-3.5 w-3.5" />
              Trigger Spike
            </button>

            <button
              onClick={handleQuickBackup}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/50 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/30 disabled:opacity-60"
            >
              <HardDrive className="h-3.5 w-3.5" />
              Backup DB
            </button>

            <button
              onClick={() => navigate('/admin/settings')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Settings className="h-3.5 w-3.5 text-amber-400" />
              Threshold Settings
            </button>

            <button
              onClick={loadOverview}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {actionMsg}
          </div>
        )}
      </div>

      {/* Status Tiles */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statusTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div key={tile.label} className={`rounded-xl border bg-slate-950/90 p-4 ${tile.tone}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-slate-400">{tile.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums">{tile.value}</div>
              <div className="mt-1 text-xs text-slate-400">{tile.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Users Count by Role */}
        <div className="lg:col-span-4">
          <Card
            title="Users by Role (v_admin_overview)"
            icon={Users}
            right={<span className="font-mono text-xs text-amber-300">{ov.active_users ?? 0}/{ov.total_users ?? 0} active</span>}
          >
            {roleCounts.length === 0 ? (
              <EmptyState title="No roles found" />
            ) : (
              <div className="space-y-3">
                {roleCounts.map((rc) => (
                  <div
                    key={rc.role_name}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-bold uppercase text-white">{rc.role_name}</div>
                      <div className="text-xs text-slate-400">{rc.active_count} active accounts</div>
                    </div>
                    <div className="text-2xl font-extrabold text-violet-300 tabular-nums">{rc.total_count}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Last 10 Audit Events */}
        <div className="lg:col-span-8">
          <Card title="Last 10 Security & Config Audit Events" icon={Clock}>
            {audit.length === 0 ? (
              <EmptyState title="No audit events yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {audit.map((ev) => (
                      <tr key={ev.log_id} className="hover:bg-slate-800/40">
                        <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">{ev.created_at}</td>
                        <td className="py-2 pr-3 font-sans font-semibold text-white">{ev.username_attempted}</td>
                        <td className="py-2 pr-3 text-amber-300">{ev.action}</td>
                        <td className="py-2 pr-3 font-sans">
                          {ev.success ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <CheckCircle className="h-3 w-3" /> OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <XCircle className="h-3 w-3" /> Failed
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-slate-500">{ev.ip_address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
