import React, { useEffect, useState, useCallback } from 'react';
import { BookOpen, BellRing } from 'lucide-react';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function ViewerAqiGuidePage() {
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
      setError(e?.response?.data?.detail || 'Failed to load CPCB AQI guide.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGuide();
  }, [loadGuide]);

  if (loading) return <LoadingState label="Loading CPCB AQI guide…" accent="text-emerald-400" />;
  if (error) return <ErrorState message={error} onRetry={loadGuide} />;
  if (!guide?.bands?.length) return <EmptyState title="AQI guide unavailable" />;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-emerald-400" />
            CPCB Air Quality Index (AQI) Guide
          </h2>
          <p className="mt-1 text-base text-slate-400">
            Official {guide.standard} color bands and what each score means for your daily life.
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200 flex items-center gap-2">
          <BellRing className="h-4 w-4 text-emerald-400" />
          Public Alert Threshold: <strong>AQI &gt; {guide.alert_threshold}</strong>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {guide.bands.map((b) => (
          <div
            key={b.band}
            className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 flex flex-col justify-between gap-4 shadow-lg"
            style={{ borderLeftWidth: '6px', borderLeftColor: b.color }}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xl font-bold text-white">{b.band}</h3>
                <span
                  className="rounded-full px-3 py-1 text-sm font-bold text-slate-950"
                  style={{ backgroundColor: b.color }}
                >
                  {b.range}
                </span>
              </div>
              <p className="mt-3 text-base font-semibold text-slate-200">{b.plain_message}</p>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{b.meaning}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
