import React, { useEffect, useState, useCallback } from 'react';
import { Download, Eye, FileSpreadsheet } from 'lucide-react';
import Card from '../../components/Card';
import { useTelemetry } from '../../context/TelemetryContext';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

const todayStr = () => new Date().toISOString().slice(0, 10);
const daysAgoStr = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export default function AnalystExportPage() {
  const { zones } = useTelemetry();
  const [zoneId, setZoneId] = useState('ALL');
  const [fromDate, setFromDate] = useState(daysAgoStr(7));
  const [toDate, setToDate] = useState(todayStr());
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getExportPreview({
        zone_id: zoneId,
        from: fromDate,
        to: toDate,
      });
      setPreview(data);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to preview export dataset.');
    } finally {
      setLoading(false);
    }
  }, [zoneId, fromDate, toDate]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const handleDownloadCsv = async () => {
    setDownloading(true);
    setError('');
    try {
      await api.downloadReadingsCsv({
        zone_id: zoneId,
        from: fromDate,
        to: toDate,
      });
    } catch (e) {
      setError(e?.response?.data?.detail || 'CSV download failed.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Data Export (sp_export_readings)"
        icon={FileSpreadsheet}
        right={<span className="font-mono text-xs text-cyan-300">GET /api/export/readings.csv</span>}
      >
        <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Zone</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-200"
            >
              <option value="ALL">All Pune Zones</option>
              {zones.map((z) => (
                <option key={z.zone_id} value={z.zone_id}>
                  {z.name} ({z.zone_id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-200"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-200"
            />
          </div>

          <button
            onClick={loadPreview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Eye className="h-4 w-4" />
            Preview Rows
          </button>

          <button
            onClick={handleDownloadCsv}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {downloading ? 'Preparing CSV…' : 'Download CSV'}
          </button>
        </div>

        <div className="mt-4">
          {loading ? (
            <LoadingState label="Calling sp_export_readings…" accent="text-cyan-400" />
          ) : error ? (
            <ErrorState message={error} onRetry={loadPreview} />
          ) : !preview?.preview?.length ? (
            <EmptyState title="No readings in selected date range" />
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-slate-400">
                Showing first {preview.preview.length} of <strong className="text-cyan-300">{preview.total_rows}</strong> matching rows.
              </div>
              <div className="overflow-x-auto max-h-96 rounded-lg border border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-950 text-left text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Recorded At</th>
                      <th className="px-3 py-2">Zone</th>
                      <th className="px-3 py-2">Node</th>
                      <th className="px-3 py-2">PM2.5</th>
                      <th className="px-3 py-2">PM10</th>
                      <th className="px-3 py-2">NO2</th>
                      <th className="px-3 py-2">AQI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {preview.preview.map((r) => (
                      <tr key={r.reading_id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-slate-400">{r.reading_id}</td>
                        <td className="px-3 py-1.5 text-slate-300">{r.recorded_at}</td>
                        <td className="px-3 py-1.5 font-sans text-white">{r.zone_name}</td>
                        <td className="px-3 py-1.5 text-slate-300">{r.node_id}</td>
                        <td className="px-3 py-1.5">{r.pm25}</td>
                        <td className="px-3 py-1.5">{r.pm10}</td>
                        <td className="px-3 py-1.5">{r.no2}</td>
                        <td className="px-3 py-1.5 font-bold text-cyan-300">{r.aqi}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
