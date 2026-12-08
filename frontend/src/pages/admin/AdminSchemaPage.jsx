import React, { useEffect, useState, useCallback } from 'react';
import { HardDrive, Download, Table2, RefreshCw, Database } from 'lucide-react';
import Card from '../../components/Card';
import DbHealth from '../../components/DbHealth';
import { useTelemetry } from '../../context/TelemetryContext';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

const TABS = [
  { key: 'tables', label: 'Tables' },
  { key: 'triggers', label: 'Triggers' },
  { key: 'views', label: 'Views' },
  { key: 'procedures', label: 'Procedures' },
  { key: 'events', label: 'Events' },
];

export default function AdminSchemaPage() {
  const { dbStats } = useTelemetry();
  const [schema, setSchema] = useState(null);
  const [activeTab, setActiveTab] = useState('tables');
  const [loading, setLoading] = useState(true);
  const [backingUp, setBackingUp] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [error, setError] = useState('');

  const loadSchema = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAdminSchema();
      setSchema(data);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to inspect schema.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchema();
  }, [loadSchema]);

  const handleBackup = async () => {
    setBackingUp(true);
    setError('');
    setBackupNotice('');
    try {
      const res = await api.createBackup();
      setBackupNotice(`Created ${res.filename} (${Math.round(res.size_bytes / 1024)} KB)`);
      await loadSchema();
    } catch (e) {
      setError(e?.response?.data?.detail || 'Backup failed.');
    } finally {
      setBackingUp(false);
    }
  };

  if (loading && !schema) return <LoadingState label="Inspecting MySQL information_schema…" accent="text-amber-400" />;

  const items = schema?.[activeTab] || [];
  const backups = schema?.backups || [];

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} onRetry={loadSchema} />}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DbHealth dbStats={dbStats} />
        </div>

        <div className="lg:col-span-5">
          <Card
            title="DB Maintenance & mysqldump Backups"
            icon={HardDrive}
            right={
              <button
                onClick={handleBackup}
                disabled={backingUp}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-violet-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:opacity-95 disabled:opacity-60"
              >
                <Database className="h-3.5 w-3.5" />
                {backingUp ? 'Creating Backup…' : 'Create mysqldump Backup'}
              </button>
            }
          >
            {backupNotice && (
              <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                {backupNotice}
              </div>
            )}

            {backups.length === 0 ? (
              <EmptyState title="No backups created yet" description="Click Create mysqldump Backup to generate a full .sql snapshot." />
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {backups.map((b) => (
                  <div
                    key={b.filename}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-amber-200 truncate">{b.filename}</div>
                      <div className="text-[11px] text-slate-400">
                        {Math.round(b.size_bytes / 1024)} KB · {b.created_at}
                      </div>
                    </div>
                    <button
                      onClick={() => api.downloadBackup(b.filename)}
                      className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 shrink-0"
                    >
                      <Download className="h-3 w-3" /> Download
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Schema Explorer */}
      <Card
        title={`Schema Explorer (${schema?.database || 'aura_twin'})`}
        icon={Table2}
        right={
          <button
            onClick={loadSchema}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        }
      >
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3 mb-4">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === t.key
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              {t.label} ({schema?.[t.key]?.length ?? 0})
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <EmptyState title={`No ${activeTab} found`} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  {Object.keys(items[0]).map((col) => (
                    <th key={col} className="py-2 pr-4">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {items.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40">
                    {Object.entries(row).map(([col, val]) => (
                      <td key={col} className="py-2 pr-4 text-slate-200 max-w-md truncate" title={String(val ?? '')}>
                        {String(val ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
