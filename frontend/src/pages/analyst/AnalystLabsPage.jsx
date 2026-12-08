import React, { useEffect, useState, useCallback } from 'react';
import { Terminal, Play, Gauge, Lock } from 'lucide-react';
import Card from '../../components/Card';
import { api } from '../../services/api';
import { LoadingState, EmptyState, ErrorState } from '../../components/StateBlocks';

export default function AnalystLabsPage() {
  const [queries, setQueries] = useState([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [queryResult, setQueryResult] = useState(null);
  const [indexCompare, setIndexCompare] = useState(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [runningQuery, setRunningQuery] = useState(false);
  const [runningIndex, setRunningIndex] = useState(false);
  const [error, setError] = useState('');

  const loadInit = useCallback(async () => {
    setLoadingInit(true);
    setError('');
    try {
      const [qList, idxData] = await Promise.all([
        api.listSavedQueries(),
        api.getIndexCompare(),
      ]);
      setQueries(qList);
      if (qList.length > 0) setSelectedKey(qList[0].key);
      setIndexCompare(idxData);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load SQL & Index Lab.');
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadInit();
  }, [loadInit]);

  const handleRunQuery = async (key = selectedKey) => {
    if (!key) return;
    setRunningQuery(true);
    setError('');
    try {
      const res = await api.runSavedQuery(key);
      setQueryResult(res);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Saved query execution failed.');
    } finally {
      setRunningQuery(false);
    }
  };

  const handleRefreshIndex = async () => {
    setRunningIndex(true);
    try {
      const idx = await api.getIndexCompare();
      setIndexCompare(idx);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Index benchmark failed.');
    } finally {
      setRunningIndex(false);
    }
  };

  if (loadingInit) return <LoadingState label="Initializing SQL & Index Lab…" accent="text-cyan-400" />;
  if (error && queries.length === 0) return <ErrorState message={error} onRetry={loadInit} />;

  const activeSpec = queries.find((q) => q.key === selectedKey);

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} onRetry={loadInit} />}

      {/* SQL Query Lab (Saved Read-Only Only) */}
      <Card
        title="SQL Query Lab (Saved Read-Only Queries)"
        icon={Terminal}
        right={
          <span className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
            <Lock className="h-3 w-3" /> Allow-Listed Server SQL Only
          </span>
        }
      >
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2">
            {queries.map((q) => (
              <button
                key={q.key}
                onClick={() => setSelectedKey(q.key)}
                className={`w-full text-left rounded-lg border p-3 transition-all ${
                  selectedKey === q.key
                    ? 'border-cyan-400 bg-cyan-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">{q.title}</div>
                <div className="text-[11px] text-cyan-300 mt-0.5">{q.dbms_concept}</div>
                <div className="text-[11px] text-slate-400 mt-1">{q.description}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-3">
            {activeSpec && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-300">{activeSpec.title}</div>
                  <button
                    onClick={() => handleRunQuery(activeSpec.key)}
                    disabled={runningQuery}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
                  >
                    <Play className="h-3.5 w-3.5 fill-slate-950" />
                    {runningQuery ? 'Executing…' : 'Execute Saved Query'}
                  </button>
                </div>

                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-cyan-200 leading-relaxed">
                  {activeSpec.sql}
                </pre>
              </>
            )}

            {queryResult ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Returned {queryResult.row_count} rows</span>
                  <span className="font-mono text-emerald-300">{queryResult.exec_time_ms} ms</span>
                </div>
                {queryResult.rows.length === 0 ? (
                  <EmptyState title="Query returned 0 rows" />
                ) : (
                  <div className="overflow-x-auto max-h-64 rounded-lg border border-slate-800">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-950 text-left text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                        <tr>
                          {queryResult.columns.map((col) => (
                            <th key={col} className="px-3 py-2">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 font-mono">
                        {queryResult.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            {queryResult.columns.map((col) => (
                              <td key={col} className="px-3 py-1.5 text-slate-200 whitespace-nowrap">
                                {String(row[col] ?? 'NULL')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState title="Select and execute a saved query" description="Results from MySQL will appear here." />
            )}
          </div>
        </div>
      </Card>

      {/* Index Lab */}
      <Card
        title="Index Lab: Composite B-Tree EXPLAIN Comparison (idx_sensor_time)"
        icon={Gauge}
        right={
          <button
            onClick={handleRefreshIndex}
            disabled={runningIndex}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            {runningIndex ? 'Benchmarking…' : 'Re-run EXPLAIN Benchmark'}
          </button>
        }
      >
        {indexCompare && (
          <div className="grid gap-4 md:grid-cols-2">
            {[indexCompare.with_index, indexCompare.without_index].map((side, i) => {
              const plan = side.explain?.[0] || {};
              const isFast = i === 0;
              return (
                <div
                  key={side.label}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isFast ? 'border-emerald-500/40 bg-emerald-950/15' : 'border-rose-500/40 bg-rose-950/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{side.label}</h3>
                    <span className={`font-mono text-xs font-bold ${isFast ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {side.exec_time_ms} ms
                    </span>
                  </div>
                  <pre className="overflow-x-auto rounded bg-slate-950 p-2.5 font-mono text-[11px] text-slate-300 border border-slate-800">
                    {side.sql}
                  </pre>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded bg-slate-950/80 p-2 border border-slate-800">
                      <span className="text-slate-400">type: </span>
                      <span className={isFast ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>{plan.type || 'N/A'}</span>
                    </div>
                    <div className="rounded bg-slate-950/80 p-2 border border-slate-800">
                      <span className="text-slate-400">key: </span>
                      <span className="text-cyan-300">{plan.key || 'NULL'}</span>
                    </div>
                    <div className="rounded bg-slate-950/80 p-2 border border-slate-800">
                      <span className="text-slate-400">rows: </span>
                      <span className="text-white">{plan.rows ?? 'N/A'}</span>
                    </div>
                    <div className="rounded bg-slate-950/80 p-2 border border-slate-800 truncate" title={plan.Extra || ''}>
                      <span className="text-slate-400">Extra: </span>
                      <span className="text-slate-200">{plan.Extra || '-'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
