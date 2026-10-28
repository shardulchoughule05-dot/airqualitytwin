import React from 'react';
import { Zap } from 'lucide-react';
import Card from './Card';
import { aqiBand } from '../services/api';

export default function TelemetryFeed({ feed = [] }) {
  return (
    <Card
      title="Live Telemetry Feed"
      icon={Zap}
      right={<span className="font-mono text-xs text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">INSERT INTO sensor_readings</span>}
    >
      <div className="overflow-x-auto max-h-[310px]">
        <table className="w-full text-xs">
          <thead className="text-left text-slate-400 sticky top-0 bg-slate-900 z-10 border-b border-slate-800">
            <tr>
              <th className="pb-2">Timestamp</th>
              <th className="pb-2">Node ID</th>
              <th className="pb-2">PM2.5</th>
              <th className="pb-2">PM10</th>
              <th className="pb-2">AQI</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {feed.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 text-center text-slate-500 font-sans">
                  Awaiting real-time telemetry stream from MySQL…
                </td>
              </tr>
            ) : (
              feed.map((r, i) => {
                const b = aqiBand(r.aqi);
                return (
                  <tr
                    key={r.reading_id ? `r-${r.reading_id}` : `f-${r.ts}-${r.node}-${i}`}
                    className={`border-t border-slate-800/60 transition-colors ${
                      i === 0 ? 'bg-cyan-500/10 text-cyan-100 font-semibold' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-1.5 text-slate-400 font-sans">{r.ts}</td>
                    <td className="text-slate-300">{r.node || r.node_id}</td>
                    <td>{Math.round(r.pm25)}</td>
                    <td>{Math.round(r.pm10)}</td>
                    <td className={`font-bold ${b.t}`}>{r.aqi}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
