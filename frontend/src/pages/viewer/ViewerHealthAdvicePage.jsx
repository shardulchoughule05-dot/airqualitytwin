import React, { useEffect, useState, useCallback } from 'react';
import { Baby, Users, HeartPulse, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { useTelemetry } from '../../context/TelemetryContext';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function ViewerHealthAdvicePage() {
  const { summary } = useTelemetry();
  const [guide, setGuide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGuide = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAqiGuide();
      setGuide(data);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load health recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGuide();
  }, [loadGuide]);

  const currentAqi = summary?.avg_city_aqi ?? 132;

  if (loading) return <LoadingState label="Loading public health guidance…" accent="text-emerald-400" />;
  if (error) return <ErrorState message={error} onRetry={loadGuide} />;
  if (!guide?.bands?.length) return <EmptyState title="No health guidance available" />;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-white">Health Advice by Air Quality Level</h2>
        <p className="mt-1 text-base text-slate-400">
          Tailored recommendations for children, elderly citizens, asthma patients, and the general public. Current city AQI is{' '}
          <span className="font-bold text-emerald-300">{currentAqi}</span>.
        </p>
      </div>

      <div className="space-y-5">
        {guide.bands.map((b) => {
          const isCurrent = currentAqi >= b.min && currentAqi <= b.max;
          return (
            <section
              key={b.band}
              className={`rounded-2xl border p-6 transition-all ${
                isCurrent
                  ? 'border-emerald-400 bg-emerald-950/25 shadow-xl'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <span
                    className="h-4 w-4 rounded-full shrink-0"
                    style={{ backgroundColor: b.color }}
                  />
                  <h3 className="text-xl font-bold text-white">
                    {b.band} <span className="text-sm font-normal text-slate-400">(AQI {b.range})</span>
                  </h3>
                </div>
                {isCurrent && (
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Current City Level
                  </span>
                )}
              </div>

              <p className="mt-3 text-base font-medium text-slate-200">{b.plain_message}</p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                    <Baby className="h-4 w-4" /> Children
                  </div>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{b.advice.children}</p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                    <HeartPulse className="h-4 w-4" /> Elderly
                  </div>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{b.advice.elderly}</p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                    <ShieldAlert className="h-4 w-4" /> Asthma Patients
                  </div>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{b.advice.asthma}</p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
                    <Users className="h-4 w-4" /> General Public
                  </div>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{b.advice.general}</p>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
