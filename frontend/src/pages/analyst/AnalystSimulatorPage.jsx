import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { History, RotateCcw, RefreshCw } from 'lucide-react';
import WhatIfSimulator from '../../components/WhatIfSimulator';
import Card from '../../components/Card';
import { useTelemetry } from '../../context/TelemetryContext';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AnalystSimulatorPage() {
  const { zones } = useTelemetry();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [presetScenario, setPresetScenario] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await api.getSimulationHistory(15);
      setHistory(rows);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load simulation history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRerun = async (run) => {
    setPresetScenario({
      traffic: Number(run.traffic_reduction_pct),
      industry: Number(run.industrial_cap_pct),
      ts: Date.now(),
    });
    try {
      await api.runSimulation(Number(run.traffic_reduction_pct), Number(run.industrial_cap_pct));
      await loadHistory();
    } catch {
      /* handled in simulator */
    }
  };

  const chartData = [...history]
    .slice(0, 10)
    .reverse()
    .map((r) => ({
      name: `#${r.run_id}`,
      baseline: Number(r.baseline_avg_aqi),
      predicted: Number(r.predicted_avg_aqi),
    }));

  return (
    <div className="space-y-4">
      <WhatIfSimulator
        zones={zones}
        presetScenario={presetScenario}
        onSimulationComplete={loadHistory}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card
            title="Run Comparison Chart"
            icon={History}
            right={
              <button
                onClick={loadHistory}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            }
          >
            {loading ? (
              <LoadingState label="Loading run comparison…" accent="text-cyan-400" />
            ) : error ? (
              <ErrorState message={error} onRetry={loadHistory} />
            ) : chartData.length === 0 ? (
              <EmptyState title="No simulation runs recorded yet" description="Run a scenario above to compare baseline vs predicted AQI." />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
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
                    <Bar dataKey="baseline" name="Baseline AQI" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="predicted" name="Predicted AQI" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card title="Simulation History Log (simulation_runs)" icon={History}>
            {loading ? (
              <LoadingState label="Loading simulation runs…" accent="text-cyan-400" />
            ) : error ? (
              <ErrorState message={error} onRetry={loadHistory} />
            ) : history.length === 0 ? (
              <EmptyState title="No simulation history" />
            ) : (
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400 sticky top-0 bg-slate-900">
                    <tr>
                      <th className="py-2 pr-2">Run</th>
                      <th className="py-2 pr-2">Traffic</th>
                      <th className="py-2 pr-2">Industry</th>
                      <th className="py-2 pr-2">Baseline</th>
                      <th className="py-2 pr-2">Predicted</th>
                      <th className="py-2 pr-2">Gain</th>
                      <th className="py-2 pr-2">Timestamp</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {history.map((r) => (
                      <tr key={r.run_id} className="hover:bg-slate-800/40">
                        <td className="py-2 pr-2 text-cyan-300">#{r.run_id}</td>
                        <td className="py-2 pr-2">-{r.traffic_reduction_pct}%</td>
                        <td className="py-2 pr-2">-{r.industrial_cap_pct}%</td>
                        <td className="py-2 pr-2 text-slate-400">{r.baseline_avg_aqi}</td>
                        <td className="py-2 pr-2 font-bold text-emerald-300">{r.predicted_avg_aqi}</td>
                        <td className="py-2 pr-2 text-emerald-400">-{r.improvement_pct}%</td>
                        <td className="py-2 pr-2 font-sans text-slate-400">{r.created_at}</td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => handleRerun(r)}
                            className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-1 font-sans text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Re-run
                          </button>
                        </td>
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
