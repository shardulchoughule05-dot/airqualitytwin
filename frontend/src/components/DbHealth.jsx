import React from 'react';
import { Gauge, Plug, ListTree, Activity } from 'lucide-react';
import Card from './Card';

export default function DbHealth({ dbStats }) {
  const conns = dbStats?.threads_connected ?? 14;
  const latency = dbStats?.query_latency_ms ?? 3.8;
  const indexKey = dbStats?.index_status?.key_used ?? 'idx_sensor_time';
  const accessType = dbStats?.index_status?.access_type ?? 'range';
  const rows = dbStats?.index_status?.rows_examined ?? 1240;

  return (
    <Card title="Database Health & Query Stats" icon={Gauge}>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700/40">
          <Plug className="mb-1 h-4 w-4 text-cyan-400" />
          <div className="text-xl font-semibold tabular-nums text-white">{conns}</div>
          <div className="text-xs text-slate-400">Active connections</div>
        </div>

        <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700/40">
          <ListTree className="mb-1 h-4 w-4 text-emerald-400" />
          <div className="text-xl font-semibold text-emerald-300">98.4%</div>
          <div className="font-mono text-xs text-slate-400 truncate">{indexKey}</div>
        </div>

        <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700/40">
          <Activity className="mb-1 h-4 w-4 text-cyan-400" />
          <div className="text-xl font-semibold tabular-nums text-cyan-300">{latency}ms</div>
          <div className="text-xs text-slate-400">Query latency</div>
        </div>
      </div>

      <div className="mt-3 rounded-md bg-slate-950 p-3 font-mono text-[11px] text-slate-400 border border-slate-800">
        <div className="text-slate-300">EXPLAIN SELECT * FROM sensor_readings WHERE node_id = 'NODE-IND-01' AND recorded_at &gt; NOW() - INTERVAL 1 HOUR;</div>
        <div className="mt-1.5 flex items-center gap-2 text-emerald-400">
          <span className="bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">type: {accessType}</span>
          <span className="bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/30 text-cyan-300">key: {indexKey}</span>
          <span className="text-slate-400">rows: ~{rows}</span>
        </div>
      </div>
    </Card>
  );
}
