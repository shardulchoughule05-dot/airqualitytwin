import React from 'react';
import { Thermometer, Droplets, Wind } from 'lucide-react';
import SpatialMap from '../../components/SpatialMap';
import { useTelemetry } from '../../context/TelemetryContext';
import { aqiBand, plainAqiMessage } from '../../services/api';
import { LoadingState, EmptyState } from '../../components/StateBlocks';

export default function ViewerZonesPage() {
  const { zones, selectedId, setSelectedId, initialLoading } = useTelemetry();

  if (initialLoading && zones.length === 0) {
    return <LoadingState label="Loading Pune zone map…" accent="text-emerald-400" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-white">Pune Monitoring Zones</h2>
        <p className="mt-1 text-base text-slate-400">
          Select any station on the map to view its current air quality and weather conditions.
        </p>
      </div>

      <SpatialMap zones={zones} selectedId={selectedId} onSelectNode={setSelectedId} />

      {zones.length === 0 ? (
        <EmptyState title="No zone telemetry yet" />
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {zones.map((z) => {
            const band = aqiBand(z.aqi);
            return (
              <div
                key={z.id}
                onClick={() => setSelectedId(z.id)}
                className={`cursor-pointer rounded-2xl border p-6 transition-all ${
                  selectedId === z.id
                    ? 'border-emerald-400 bg-emerald-950/20 shadow-lg shadow-emerald-950/30'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-white">{z.name}</span>
                  <span className={`text-2xl font-bold tabular-nums ${band.t}`}>{z.aqi}</span>
                </div>
                <p className="mt-2 text-sm text-slate-300">{plainAqiMessage(z.aqi)}</p>

                <div className="mt-5 grid grid-cols-3 gap-2 text-xs text-slate-300">
                  <div className="rounded-xl bg-slate-950/60 p-3 flex flex-col gap-1">
                    <Wind className="h-4 w-4 text-emerald-400" />
                    <span className="text-slate-400">PM2.5</span>
                    <span className="font-semibold text-sm">{Math.round(z.pm25)}</span>
                  </div>
                  <div className="rounded-xl bg-slate-950/60 p-3 flex flex-col gap-1">
                    <Thermometer className="h-4 w-4 text-amber-400" />
                    <span className="text-slate-400">Temp</span>
                    <span className="font-semibold text-sm">{z.temperature ?? 25}°C</span>
                  </div>
                  <div className="rounded-xl bg-slate-950/60 p-3 flex flex-col gap-1">
                    <Droplets className="h-4 w-4 text-cyan-400" />
                    <span className="text-slate-400">Humidity</span>
                    <span className="font-semibold text-sm">{z.humidity ?? 55}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
