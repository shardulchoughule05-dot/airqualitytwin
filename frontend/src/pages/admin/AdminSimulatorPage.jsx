import React, { useEffect, useState, useCallback } from 'react';
import { Sliders, Play, Pause, Flame, Radio, RefreshCw } from 'lucide-react';
import Card from '../../components/Card';
import { useTelemetry } from '../../context/TelemetryContext';
import { api } from '../../services/api';
import { LoadingState, ErrorState } from '../../components/StateBlocks';

export default function AdminSimulatorPage() {
  const { zones, handleSpike } = useTelemetry();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastSpike, setLastSpike] = useState(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSimulatorStatus();
      setStatus(res);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to read simulator status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggle = async () => {
    setBusy(true);
    setError('');
    try {
      await api.toggleSimulator();
      await loadStatus();
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to toggle simulator.');
    } finally {
      setBusy(false);
    }
  };

  const handleZoneSpike = async (zoneId) => {
    setBusy(true);
    setError('');
    try {
      const res = await api.triggerSpike(zoneId);
      setLastSpike(res.data);
      if (res?.data) handleSpike(res.data);
      await loadStatus();
    } catch (e) {
      setError(e?.response?.data?.detail || `Failed to trigger spike for ${zoneId}.`);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !status) return <LoadingState label="Checking simulator daemon status…" accent="text-amber-400" />;

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} onRetry={loadStatus} />}

      <Card
        title="IoT Telemetry Stream Control"
        icon={Sliders}
        right={
          <button
            onClick={loadStatus}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        }
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <div className="text-xs text-slate-400">Stream Status</div>
            <div className={`mt-1 flex items-center gap-2 text-xl font-bold ${status?.simulator_active ? 'text-emerald-300' : 'text-amber-300'}`}>
              <Radio className="h-5 w-5" />
              {status?.simulator_active ? 'ACTIVE (2s Loop)' : 'PAUSED'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <div className="text-xs text-slate-400">Generated Ticks</div>
            <div className="mt-1 text-xl font-bold font-mono text-violet-300">{status?.tick_count ?? 0}</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">SSE Subscribers</div>
              <div className="mt-1 text-xl font-bold font-mono text-amber-300">{status?.subscribers_connected ?? 0}</div>
            </div>
            <button
              onClick={handleToggle}
              disabled={busy}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                status?.simulator_active
                  ? 'border border-amber-500/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              {status?.simulator_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {status?.simulator_active ? 'Pause Stream' : 'Resume Stream'}
            </button>
          </div>
        </div>
      </Card>

      <Card title="Inject Pollution Spike per Zone" icon={Flame}>
        <div className="grid gap-4 md:grid-cols-3">
          {zones.map((z) => (
            <div key={z.zone_id} className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white">{z.name}</div>
                  <div className="font-mono text-[11px] text-slate-400">{z.zone_id} · {z.node_id}</div>
                </div>
                <span className="font-mono text-lg font-bold text-amber-300">{z.aqi}</span>
              </div>
              <button
                onClick={() => handleZoneSpike(z.zone_id)}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-60"
              >
                <Flame className="h-3.5 w-3.5" />
                Spike {z.zone_id}
              </button>
            </div>
          ))}
        </div>

        {lastSpike && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200 font-mono">
            Last Spike Injected: {lastSpike.node} ({lastSpike.zone_id}) · AQI {lastSpike.aqi} · PM2.5 {lastSpike.pm25} µg/m³ · reading_id={lastSpike.reading_id}
          </div>
        )}
      </Card>
    </div>
  );
}
