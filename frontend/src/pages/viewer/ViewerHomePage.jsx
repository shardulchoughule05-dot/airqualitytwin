import React from 'react';
import { Wind, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { useTelemetry } from '../../context/TelemetryContext';
import { aqiBand, plainAqiMessage } from '../../services/api';
import { LoadingState, EmptyState } from '../../components/StateBlocks';

export default function ViewerHomePage() {
  const { zones, summary, initialLoading } = useTelemetry();

  if (initialLoading && zones.length === 0) {
    return <LoadingState label="Checking Pune air quality…" accent="text-emerald-400" />;
  }

  const cityAqi = summary?.avg_city_aqi ?? 132;
  const cityBand = aqiBand(cityAqi);
  const lastUpdated = summary?.last_updated || zones[0]?.last_update || 'Live';

  return (
    <div className="space-y-8">
      {/* City Average Hero Card */}
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-900 p-6 sm:p-8 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Wind className="h-3.5 w-3.5" />
              Pune City Air Quality Summary
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
              {plainAqiMessage(cityAqi)}
            </h2>
            <p className="text-base text-slate-300 max-w-2xl">
              Live average across {summary?.active_virtual_nodes ?? zones.length} active monitoring stations in Pune.
            </p>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span>Last updated: {lastUpdated}</span>
            </div>
          </div>

          <div className={`shrink-0 rounded-2xl border px-8 py-6 text-center ${cityBand.bg} ${cityBand.br}`}>
            <div className="text-xs uppercase tracking-widest text-slate-300">City Average AQI</div>
            <div className={`mt-1 text-6xl font-extrabold tabular-nums ${cityBand.t}`}>{cityAqi}</div>
            <div className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-semibold ${cityBand.bg} ${cityBand.t}`}>
              {cityBand.label}
            </div>
          </div>
        </div>
      </section>

      {/* Large Citizen Cards per Zone */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-white">Air Quality Near You</h3>
          <span className="text-sm text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Live citizen view
          </span>
        </div>

        {zones.length === 0 ? (
          <EmptyState title="No zones available" description="Monitoring stations will appear once telemetry starts." />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {zones.map((z) => {
              const band = aqiBand(z.aqi);
              return (
                <article
                  key={z.id}
                  className={`rounded-2xl border p-6 sm:p-7 transition-all shadow-lg bg-slate-900/80 ${band.br}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-400">
                        <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                        {z.zone_type}
                      </div>
                      <h4 className="mt-1 text-xl font-bold text-white">{z.name}</h4>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${band.bg} ${band.br} ${band.t}`}>
                      {band.label}
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-3">
                    <span className={`text-6xl font-extrabold tabular-nums ${band.t}`}>{z.aqi}</span>
                    <span className="text-sm text-slate-400 font-medium">AQI</span>
                  </div>

                  <p className="mt-4 text-base font-medium text-slate-200 leading-relaxed">
                    {plainAqiMessage(z.aqi)}
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-sm">
                    <div className="rounded-xl bg-slate-950/60 p-3">
                      <div className="text-xs text-slate-400">Fine Dust (PM2.5)</div>
                      <div className="mt-0.5 text-lg font-semibold text-white">{Math.round(z.pm25)} µg/m³</div>
                    </div>
                    <div className="rounded-xl bg-slate-950/60 p-3">
                      <div className="text-xs text-slate-400">Coarse Dust (PM10)</div>
                      <div className="mt-0.5 text-lg font-semibold text-white">{Math.round(z.pm10)} µg/m³</div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
