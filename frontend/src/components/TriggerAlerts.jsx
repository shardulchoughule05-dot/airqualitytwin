import React from 'react';
import { Siren } from 'lucide-react';

export default function TriggerAlerts({ alerts = [] }) {
  return (
    <section className="rounded-xl border border-rose-500/50 bg-rose-950/30 shadow-lg shadow-black/20">
      <header className="flex items-center justify-between border-b border-rose-500/30 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-300">
          <Siren className="h-4 w-4 animate-bounce" />
          DBMS Trigger Alerts (Active Incidents)
        </h2>
        <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-xs text-rose-300 border border-rose-500/30">
          check_aqi_threshold
        </span>
      </header>
      <div className="p-4">
        <p className="mb-3 text-xs text-rose-200/80">
          Rows written to MySQL table <span className="font-mono text-white bg-slate-900 px-1 py-0.5 rounded">alerts</span> automatically by database engine when telemetry exceeds AQI 200.
        </p>
        <ul className="space-y-2 max-h-[160px] overflow-y-auto">
          {alerts.length === 0 ? (
            <li className="rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2 text-xs text-slate-500 text-center font-sans">
              No critical threshold alerts in the current window.
            </li>
          ) : (
            alerts.slice(0, 5).map((a, i) => (
              <li
                key={a.alert_id ? `a-${a.alert_id}` : `al-${a.ts}-${a.node}-${i}`}
                className="flex items-center justify-between rounded-md border border-rose-500/30 bg-slate-950/80 px-3 py-2 text-xs transition-all hover:border-rose-400"
              >
                <span className="font-mono text-slate-400">{a.ts}</span>
                <span className="font-mono font-medium text-slate-200">{a.node || a.node_id}</span>
                <span className="font-mono font-bold text-rose-400">AQI {a.aqi}</span>
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] uppercase font-bold text-rose-300 border border-rose-500/40">
                  {a.severity || (a.aqi > 300 ? 'critical' : 'high')}
                </span>
              </li>
            ))
          )}
        </ul>

        <div className="mt-3">
          <div className="text-[10px] text-slate-400 mb-1 font-mono">Trigger DDL Definition:</div>
          <pre className="overflow-x-auto rounded-md bg-slate-950 p-2.5 text-[11px] leading-relaxed text-slate-400 border border-slate-800">
{`CREATE TRIGGER check_aqi_threshold
AFTER INSERT ON sensor_readings
FOR EACH ROW
  IF NEW.aqi > 200 THEN
    INSERT INTO alerts(reading_id, node_id, aqi, severity, created_at)
    VALUES (NEW.reading_id, NEW.node_id, NEW.aqi, IF(NEW.aqi > 300, 'critical', 'high'), NEW.recorded_at);
  END IF;`}
          </pre>
        </div>
      </div>
    </section>
  );
}
