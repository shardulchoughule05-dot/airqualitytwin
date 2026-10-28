import React, { useState } from 'react';
import { Map as MapIcon, Table2 } from 'lucide-react';
import Card from './Card';
import { aqiBand } from '../services/api';

export default function SpatialMap({ zones = [], selectedId, onSelectNode }) {
  const [view, setView] = useState('map');

  const selectedNode = zones.find((n) => n.id === selectedId) || zones[0] || {
    id: 'NODE-IND-01',
    name: 'Industrial Sector 1',
    aqi: 215,
    pm25: 99,
    pm10: 178,
    temperature: 24.5,
    humidity: 62,
    x: 22,
    y: 30,
  };

  const selBand = aqiBand(selectedNode.aqi);

  return (
    <Card
      title="Spatial Twin: Pune Air-Shed Monitoring"
      icon={MapIcon}
      right={
        <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
          {[
            ['map', MapIcon, 'Map view'],
            ['data', Table2, 'Data view'],
          ].map(([k, Icon, label]) => (
            <button
              key={k}
              onClick={() => setView(k)}
              aria-pressed={view === k}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                view === k ? 'bg-cyan-500/20 text-cyan-300 font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      }
    >
      {view === 'map' ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="relative h-72 overflow-hidden rounded-lg border border-slate-700/60 bg-slate-950 md:col-span-2">
            <svg viewBox="0 0 100 70" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
              <defs>
                <pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse">
                  <path d="M5 0H0V5" fill="none" stroke="#1e293b" strokeWidth="0.2" />
                </pattern>
                <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Grid Background */}
              <rect width="100" height="70" fill="url(#grid)" />

              {/* Pune Mula-Mutha River Arteries */}
              <path
                d="M0 48 C25 40 40 62 70 44 S95 40 100 36"
                stroke="#0e7490"
                strokeWidth="1.2"
                fill="none"
                opacity="0.5"
              />

              {/* Highway Arteries */}
              <path d="M10 0 L35 70 M0 30 L100 52 M60 0 L48 70" stroke="#334155" strokeWidth="0.4" fill="none" />

              {/* Virtual Sensing Stations */}
              {zones.map((n) => {
                const b = aqiBand(n.aqi);
                const cx = n.x ?? 50;
                const cy = (n.y ?? 35) * 1.0 + 4;
                const isSelected = n.id === selectedNode.id;

                return (
                  <g
                    key={n.id}
                    onClick={() => onSelectNode(n.id)}
                    className="cursor-pointer transition-transform hover:scale-110"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && onSelectNode(n.id)}
                    role="button"
                    aria-label={n.name}
                  >
                    {/* Ripple aura */}
                    <circle cx={cx} cy={cy} r={isSelected ? 11 : 9} fill={b.c} opacity="0.15" />

                    {/* Critical threshold pulsing ring (if AQI > 200) */}
                    {n.aqi > 200 && (
                      <circle cx={cx} cy={cy} r="9" fill="none" stroke={b.c} strokeWidth="0.6">
                        <animate attributeName="r" values="5;15" dur="1.8s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.9;0" dur="1.8s" repeatCount="indefinite" />
                      </circle>
                    )}

                    {/* Node Core */}
                    <circle cx={cx} cy={cy} r="4.4" fill="#0f172a" stroke={b.c} strokeWidth={isSelected ? 1.4 : 0.8} />
                    <text x={cx} y={cy + 1.4} textAnchor="middle" fontSize="3.6" fontWeight="700" fill={b.c}>
                      {n.aqi}
                    </text>
                    <text x={cx} y={cy + 9.5} textAnchor="middle" fontSize="2.6" fill="#94a3b8" fontWeight="500">
                      {n.name}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="absolute bottom-2 left-2 rounded bg-slate-900/80 px-2 py-1 text-[11px] text-slate-400 backdrop-blur">
              Click any sensing node to inspect real-time telemetry
            </div>
          </div>

          {/* Selected Node Details Inspector */}
          <div className={`rounded-lg border p-4 transition-all ${selBand.bg} ${selBand.br}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{selectedNode.id}</span>
              <span className="font-mono text-[10px] text-slate-500">
                {selectedNode.zone_type?.toUpperCase()}
              </span>
            </div>
            <div className="mt-1 font-semibold text-white">{selectedNode.name}</div>
            <div className={`mt-3 text-5xl font-bold tabular-nums ${selBand.t}`}>{selectedNode.aqi}</div>
            <div className={`text-sm font-medium ${selBand.t}`}>{selBand.label}</div>

            <div className="mt-4 space-y-1.5 text-xs text-slate-300 border-t border-slate-700/40 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-400">PM2.5 Concentration</span>
                <span className="font-mono font-medium">{Math.round(selectedNode.pm25)} µg/m³</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">PM10 Coarse Dust</span>
                <span className="font-mono font-medium">{Math.round(selectedNode.pm10)} µg/m³</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">NO2 Gas Density</span>
                <span className="font-mono font-medium">{selectedNode.no2 ?? 42.0} µg/m³</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Ambient Temp / Hum</span>
                <span className="font-mono font-medium">
                  {selectedNode.temperature ?? 25}°C / {selectedNode.humidity ?? 55}%
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="pb-2.5">Zone & Type</th>
                <th className="pb-2.5">Node ID</th>
                <th className="pb-2.5">PM2.5 (µg/m³)</th>
                <th className="pb-2.5">PM10 (µg/m³)</th>
                <th className="pb-2.5">AQI</th>
                <th className="pb-2.5">Status Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {zones.map((n) => {
                const b = aqiBand(n.aqi);
                return (
                  <tr key={n.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 font-sans text-slate-200">
                      <div>{n.name}</div>
                      <span className="text-[10px] text-slate-400 uppercase">{n.zone_type}</span>
                    </td>
                    <td className="text-slate-400">{n.id}</td>
                    <td>{Math.round(n.pm25)}</td>
                    <td>{Math.round(n.pm10)}</td>
                    <td className={`font-bold ${b.t}`}>{n.aqi}</td>
                    <td>
                      <span className={`rounded-full border px-2 py-0.5 font-sans text-xs ${b.bg} ${b.br} ${b.t}`}>
                        {b.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
