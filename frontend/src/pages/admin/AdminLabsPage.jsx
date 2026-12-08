import React, { useEffect, useState, useCallback } from 'react';
import { FlaskConical, Code2, ShieldAlert, CheckCircle2, RefreshCw } from 'lucide-react';
import Card from '../../components/Card';
import { api } from '../../services/api';
import { LoadingState, ErrorState } from '../../components/StateBlocks';

export default function AdminLabsPage() {
  const [triggerInfo, setTriggerInfo] = useState(null);
  const [acidResult, setAcidResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [testingAcid, setTestingAcid] = useState(false);
  const [error, setError] = useState('');

  const loadTriggerInfo = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getLastTriggerSql();
      setTriggerInfo(data);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to inspect trigger SQL.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTriggerInfo();
  }, [loadTriggerInfo]);

  const handleRunAcid = async (simulateFailure) => {
    setTestingAcid(true);
    setError('');
    try {
      const res = await api.runAcidTest(simulateFailure);
      setAcidResult(res);
    } catch (e) {
      setError(e?.response?.data?.detail || 'ACID test failed.');
    } finally {
      setTestingAcid(false);
    }
  };

  if (loading && !triggerInfo) return <LoadingState label="Loading Transaction & Trigger Lab…" accent="text-amber-400" />;

  return (
    <div className="space-y-4">
      {error && <ErrorState message={error} onRetry={loadTriggerInfo} />}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Trigger Lab */}
        <Card
          title="Dynamic Trigger Inspection (check_aqi_threshold)"
          icon={Code2}
          right={
            <button
              onClick={loadTriggerInfo}
              className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-xs text-violet-200 hover:bg-violet-500/25"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          }
        >
          {triggerInfo && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-amber-300">
                  {triggerInfo.trigger_timing}
                </span>
                <span className="rounded border border-violet-500/40 bg-violet-500/10 px-2 py-1 font-mono text-violet-300">
                  {triggerInfo.condition}
                </span>
              </div>

              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-amber-200 leading-relaxed">
                {triggerInfo.sql_executed}
              </pre>

              <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-slate-300 leading-relaxed">
                {triggerInfo.explanation}
              </p>
            </div>
          )}
        </Card>

        {/* ACID Transaction Lab */}
        <Card title="ACID Transaction & Rollback Lab (sp_demo_acid_transaction)" icon={FlaskConical}>
          <div className="space-y-4 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Test MySQL stored procedure atomicity. Injecting a foreign-key constraint failure activates{' '}
              <code className="text-amber-300">DECLARE EXIT HANDLER FOR SQLEXCEPTION</code> and executes{' '}
              <code className="text-amber-300">ROLLBACK</code> so zero partial writes remain.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleRunAcid(true)}
                disabled={testingAcid}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3.5 py-2 font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-60"
              >
                <ShieldAlert className="h-4 w-4" />
                Run Rollback Test (Inject Failure)
              </button>

              <button
                onClick={() => handleRunAcid(false)}
                disabled={testingAcid}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-3.5 py-2 font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                Run Commit Test (Valid TX)
              </button>
            </div>

            {acidResult && (
              <div className="rounded-xl border border-violet-500/40 bg-slate-950 p-4 space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-violet-300 font-semibold">
                  {acidResult.concept}
                </div>
                <div className="font-mono text-amber-200">
                  {acidResult.result_message}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
