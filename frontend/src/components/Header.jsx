import React from 'react';
import { Radio, Database, AlertTriangle } from 'lucide-react';
import { aqiBand } from '../services/api';
import UserMenu from './UserMenu';

export const Metric = ({ label, value, sub, tone = 'text-slate-100' }) => (
  <div className="rounded-lg border border-slate-700/60 bg-slate-800/50 px-4 py-2 transition-all">
    <div className="text-xs text-slate-400">{label}</div>
    <div className="flex items-baseline gap-2">
      <span className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</span>
      {sub && <span className="text-xs text-slate-400">{sub}</span>}
    </div>
  </div>
);

export default function Header({ summary, isDbConnected = true }) {
  const avgAqi = summary?.avg_city_aqi ?? 132;
  const band = aqiBand(avgAqi);
  const activeNodes = summary?.active_virtual_nodes ?? 3;
  const highAlerts = summary?.high_alert_zones ?? 1;

  return (
    <header className="border-b border-slate-800 bg-slate-950/70 px-4 py-4 sm:px-6 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
            <Radio className="h-6 w-6 text-cyan-400 animate-pulse" />
            AURA-Twin <span className="text-cyan-400">//</span>
            <span className="font-medium text-slate-300">AI Air Quality Digital Twin Platform</span>
          </h1>

          <div className="mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors">
            {isDbConnected ? (
              <div className="flex items-center gap-2 border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <Database className="h-3.5 w-3.5 text-emerald-400" />
                <span>Database: MySQL Live | Pipeline Active</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 border-rose-500/40 bg-rose-500/10 text-rose-300">
                <span className="relative flex h-2 w-2">
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                <span>Database: MySQL Disconnected | Pipeline Inactive</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Active virtual nodes" value={activeNodes} tone="text-cyan-300" />
            <Metric label="Avg city AQI" value={avgAqi} sub={band.label} tone={band.t} />
            <Metric label="High-alert zones" value={highAlerts} tone={highAlerts > 0 ? "text-rose-400" : "text-emerald-400"} />
          </div>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
