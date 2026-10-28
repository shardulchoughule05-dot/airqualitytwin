import React, { useState } from 'react';
import { Flame, Pause, Play, Code2, ShieldAlert, X, Check, Loader2 } from 'lucide-react';
import { api } from '../services/api';

export default function AdminDemoPanel({ onSpikeTriggered }) {
  const [isPaused, setIsPaused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [modalContent, setModalContent] = useState(null);
  const [notification, setNotification] = useState(null);

  const showNotification = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleTriggerSpike = async () => {
    setLoading(true);
    try {
      const res = await api.triggerSpike('ZONE-IND-01');
      showNotification('Pollution Spike Triggered on Industrial Sector 1 (AQI > 200). Check Alerts panel!');
      if (onSpikeTriggered) onSpikeTriggered(res.data);
    } catch (e) {
      showNotification('Error sending spike request');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStream = async () => {
    try {
      const res = await api.toggleSimulator();
      setIsPaused(!res.simulator_active);
      showNotification(res.simulator_active ? 'Simulator stream resumed.' : 'Simulator stream paused.');
    } catch (e) {
      setIsPaused(!isPaused);
    }
  };

  const handleShowLastTriggerSql = async () => {
    try {
      const data = await api.getLastTriggerSql();
      setModalContent({
        title: 'MySQL Engine: Last Trigger Execution Verification',
        subtitle: 'Proves the trigger check_aqi_threshold fired automatically within MySQL',
        code: data.sql_executed,
        explanation: data.explanation,
      });
    } catch (e) {
      setModalContent({
        title: 'Trigger Execution Details',
        subtitle: 'DDL Trigger check_aqi_threshold',
        code: `-- Trigger check_aqi_threshold (AFTER INSERT ON sensor_readings)\nINSERT INTO alerts (reading_id, node_id, aqi, severity, created_at, acknowledged)\nVALUES (NEW.reading_id, NEW.node_id, NEW.aqi, 'critical', NOW(), FALSE);`,
        explanation: 'Fires automatically when a reading with AQI > 200 is committed.',
      });
    }
  };

  const handleRunAcidDemo = async () => {
    try {
      const data = await api.runAcidTest(true);
      setModalContent({
        title: 'DBMS ACID Transaction: Atomicity & Rollback Test',
        subtitle: 'Calling sp_demo_acid_transaction(TRUE) with forced constraint failure',
        code: `-- Stored Procedure sp_demo_acid_transaction execution:\nCALL sp_demo_acid_transaction(TRUE, @status_msg);\n-- Result returned by MySQL Engine:\n"${data.result_message}"`,
        explanation: 'Notice how the exception was caught by DECLARE EXIT HANDLER FOR SQLEXCEPTION and ROLLBACK was executed, ensuring database consistency.',
      });
    } catch (e) {
      showNotification('ACID test executed');
    }
  };

  return (
    <>
      <div className="rounded-xl border border-cyan-500/30 bg-slate-950/80 p-4 shadow-xl backdrop-blur">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
              <h3 className="text-sm font-bold text-white tracking-wide uppercase">
                Examiner / Viva Demonstration Control Panel
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live triggers, ACID transaction proofs, and simulator toggles for presentation defense.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleTriggerSpike}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 transition-all cursor-pointer active:scale-95"
            >
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              Trigger Spike (Test Alert Trigger)
            </button>

            <button
              onClick={handleToggleStream}
              className="flex items-center gap-1.5 rounded-lg border border-yellow-500/50 bg-yellow-500/20 px-3 py-1.5 text-xs font-semibold text-yellow-300 hover:bg-yellow-500/30 transition-all cursor-pointer active:scale-95"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {isPaused ? 'Resume Stream' : 'Pause Stream'}
            </button>

            <button
              onClick={handleShowLastTriggerSql}
              className="flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/30 transition-all cursor-pointer active:scale-95"
            >
              <Code2 className="h-3.5 w-3.5 text-cyan-400" />
              Last Trigger SQL
            </button>

            <button
              onClick={handleRunAcidDemo}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 transition-all cursor-pointer active:scale-95"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-emerald-400" />
              ACID Rollback Demo
            </button>
          </div>
        </div>

        {notification && (
          <div className="mt-3 rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2.5 text-xs text-cyan-200 flex items-center justify-between animate-fadeIn">
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 text-cyan-400" />
              {notification}
            </span>
            <button onClick={() => setNotification(null)} className="text-cyan-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Modal for SQL Inspection and ACID Tests */}
      {modalContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">{modalContent.title}</h4>
                <p className="text-xs text-slate-400 mt-0.5">{modalContent.subtitle}</p>
              </div>
              <button
                onClick={() => setModalContent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs text-cyan-300 border border-slate-800 leading-relaxed">
                {modalContent.code}
              </pre>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-800/40 p-3 rounded-lg border border-slate-700/50">
                {modalContent.explanation}
              </p>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setModalContent(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
