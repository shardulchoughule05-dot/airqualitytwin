import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  AreaChart, Area, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, Legend, ComposedChart,
} from "recharts";
import {
  Database, Activity, Map as MapIcon, Table2, Siren, Cpu, Zap, Factory,
  Car, Play, Loader2, Gauge, Plug, ListTree, TrendingDown, Radio,
} from "lucide-react";

/* ---------- helpers ---------- */
const aqiBand = (v) =>
  v > 200 ? { label: "Critical", c: "#f43f5e", t: "text-rose-400", bg: "bg-rose-500/10", br: "border-rose-500/40" }
  : v > 100 ? { label: "Moderate", c: "#facc15", t: "text-yellow-300", bg: "bg-yellow-400/10", br: "border-yellow-400/40" }
  : { label: "Good", c: "#34d399", t: "text-emerald-400", bg: "bg-emerald-400/10", br: "border-emerald-400/40" };

const NODES = [
  { id: "NODE-IND-01", name: "Industrial Sector 1", aqi: 215, x: 22, y: 30, wT: 0.18, wI: 0.55 },
  { id: "NODE-CTR-02", name: "Central City Square", aqi: 118, x: 55, y: 58, wT: 0.42, wI: 0.12 },
  { id: "NODE-GRN-03", name: "Green Valley Residency", aqi: 48, x: 80, y: 28, wT: 0.2, wI: 0.05 },
];

const clock = (d = new Date()) => d.toTimeString().slice(0, 8);
const rnd = (a, b) => Math.round(a + Math.random() * (b - a));

const makeRecord = (n) => {
  const aqi = Math.max(10, n.aqi + rnd(-14, 14));
  return {
    ts: clock(), node: n.id,
    pm25: Math.round(aqi * 0.46 + rnd(-3, 3)),
    pm10: Math.round(aqi * 0.82 + rnd(-5, 5)),
    aqi,
  };
};

const seedSeries = () =>
  Array.from({ length: 20 }, (_, i) => {
    const t = new Date(Date.now() - (20 - i) * 3000);
    const aqi = 132 + rnd(-12, 12);
    return { t: clock(t), aqi, pm25: Math.round(aqi * 0.45) };
  });

/* ---------- small UI pieces ---------- */
const Card = ({ title, icon: Icon, right, children, className = "" }) => (
  <section className={`rounded-xl border border-slate-700/60 bg-slate-900/70 ${className}`}>
    <header className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        {Icon && <Icon className="h-4 w-4 text-cyan-400" />}
        {title}
      </h2>
      {right}
    </header>
    <div className="p-4">{children}</div>
  </section>
);

const Metric = ({ label, value, sub, tone = "text-slate-100" }) => (
  <div className="rounded-lg border border-slate-700/60 bg-slate-800/50 px-4 py-2">
    <div className="text-xs text-slate-400">{label}</div>
    <div className="flex items-baseline gap-2">
      <span className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</span>
      {sub && <span className="text-xs text-slate-400">{sub}</span>}
    </div>
  </div>
);

const Slider = ({ icon: Icon, label, value, onChange, hint }) => (
  <div>
    <div className="mb-2 flex items-center justify-between text-sm">
      <span className="flex items-center gap-2 text-slate-200"><Icon className="h-4 w-4 text-cyan-400" />{label}</span>
      <span className="font-mono text-cyan-300">{value}%</span>
    </div>
    <input
      type="range" min="0" max="100" value={value} aria-label={label}
      onChange={(e) => onChange(+e.target.value)}
      className="w-full accent-cyan-400 cursor-pointer"
    />
    <div className="mt-1 text-xs text-slate-500">{hint}</div>
  </div>
);

/* ---------- main ---------- */
export default function AuraTwinDashboard() {
  const [view, setView] = useState("map");
  const [selected, setSelected] = useState(NODES[0].id);
  const [series, setSeries] = useState(seedSeries);
  const [feed, setFeed] = useState(() => NODES.map(makeRecord));
  const [alerts, setAlerts] = useState([
    { ts: "09:42:11", node: "NODE-IND-01", aqi: 224, pm25: 103 },
    { ts: "09:41:05", node: "NODE-IND-01", aqi: 209, pm25: 96 },
  ]);
  const [conns, setConns] = useState(14);
  const [latency, setLatency] = useState(4);
  const [traffic, setTraffic] = useState(30);
  const [industry, setIndustry] = useState(40);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const timer = useRef(null);

  /* simulated streaming pipeline: one INSERT per tick */
  useEffect(() => {
    const id = setInterval(() => {
      const rec = makeRecord(NODES[rnd(0, 2)]);
      setFeed((f) => [rec, ...f].slice(0, 9));
      if (rec.aqi > 200) setAlerts((a) => [{ ts: rec.ts, node: rec.node, aqi: rec.aqi, pm25: rec.pm25 }, ...a].slice(0, 5));
      setSeries((s) => {
        const aqi = Math.round(s[s.length - 1].aqi * 0.6 + (132 + rnd(-18, 18)) * 0.4);
        return [...s.slice(1), { t: clock(), aqi, pm25: Math.round(aqi * 0.45 + rnd(-2, 2)) }];
      });
      setConns(12 + rnd(0, 6));
      setLatency(rnd(3, 6));
    }, 2000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  /* live preview of what-if (updates as sliders move) */
  const preview = useMemo(
    () => NODES.map((n) => {
      const drop = Math.min(0.85, (traffic / 100) * n.wT + (industry / 100) * n.wI);
      return { ...n, predicted: Math.round(n.aqi * (1 - drop)), drop: Math.round(drop * 100) };
    }),
    [traffic, industry]
  );
  const cityNow = Math.round(NODES.reduce((s, n) => s + n.aqi, 0) / 3);
  const cityPred = Math.round(preview.reduce((s, n) => s + n.predicted, 0) / 3);

  const runSim = () => {
    setRunning(true); setResult(null);
    timer.current = setTimeout(() => {
      setResult({ before: cityNow, after: cityPred, zones: preview, traffic, industry });
      setRunning(false);
    }, 1300);
  };

  const sel = NODES.find((n) => n.id === selected);
  const selBand = aqiBand(sel.aqi);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 antialiased">
      {/* ---------- Header ---------- */}
      <header className="border-b border-slate-800 bg-slate-950/60 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
              <Radio className="h-6 w-6 text-cyan-400" />
              AURA-Twin <span className="text-cyan-400">//</span>
              <span className="font-medium text-slate-300">AI Air Quality Digital Twin Platform</span>
            </h1>
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <Database className="h-3.5 w-3.5" />
              Database: MySQL Live | Pipeline Active
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Active virtual nodes" value="3" tone="text-cyan-300" />
            <Metric label="Avg city AQI" value="132" sub="Moderate" tone="text-yellow-300" />
            <Metric label="High-alert zones" value="1" tone="text-rose-400" />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-4 p-4 sm:p-6 lg:grid-cols-5">
        {/* ---------- Left column (60%) ---------- */}
        <div className="space-y-4 lg:col-span-3">
          <Card
            title="Spatial Twin: Pune"
            icon={MapIcon}
            right={
              <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                {[["map", MapIcon, "Map view"], ["data", Table2, "Data view"]].map(([k, I, l]) => (
                  <button key={k} onClick={() => setView(k)} aria-pressed={view === k}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${view === k ? "bg-cyan-500/20 text-cyan-300" : "text-slate-400 hover:text-slate-200"}`}>
                    <I className="h-3.5 w-3.5" />{l}
                  </button>
                ))}
              </div>
            }
          >
            {view === "map" ? (
              <div className="grid gap-4 md:grid-cols-3">
                <div className="relative h-72 overflow-hidden rounded-lg border border-slate-700/60 bg-slate-950 md:col-span-2">
                  <svg viewBox="0 0 100 70" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                    <defs>
                      <pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse">
                        <path d="M5 0H0V5" fill="none" stroke="#1e293b" strokeWidth="0.2" />
                      </pattern>
                    </defs>
                    <rect width="100" height="70" fill="url(#grid)" />
                    <path d="M0 48 C25 40 40 62 70 44 S95 40 100 36" stroke="#0e7490" strokeWidth="1.2" fill="none" opacity="0.5" />
                    <path d="M10 0 L35 70 M0 30 L100 52 M60 0 L48 70" stroke="#334155" strokeWidth="0.4" fill="none" />
                    {NODES.map((n) => {
                      const b = aqiBand(n.aqi);
                      const cx = n.x, cy = n.y * 1.0 + 4;
                      const on = n.id === selected;
                      return (
                        <g key={n.id} onClick={() => setSelected(n.id)} className="cursor-pointer" tabIndex={0}
                          onKeyDown={(e) => e.key === "Enter" && setSelected(n.id)} role="button" aria-label={n.name}>
                          <circle cx={cx} cy={cy} r={on ? 11 : 9} fill={b.c} opacity="0.12" />
                          {n.aqi > 200 && (
                            <circle cx={cx} cy={cy} r="9" fill="none" stroke={b.c} strokeWidth="0.5">
                              <animate attributeName="r" values="5;14" dur="1.8s" repeatCount="indefinite" />
                              <animate attributeName="opacity" values="0.9;0" dur="1.8s" repeatCount="indefinite" />
                            </circle>
                          )}
                          <circle cx={cx} cy={cy} r="4.2" fill="#0f172a" stroke={b.c} strokeWidth={on ? 1.2 : 0.7} />
                          <text x={cx} y={cy + 1.4} textAnchor="middle" fontSize="3.6" fontWeight="700" fill={b.c}>{n.aqi}</text>
                          <text x={cx} y={cy + 9.5} textAnchor="middle" fontSize="2.6" fill="#94a3b8">{n.name}</text>
                        </g>
                      );
                    })}
                  </svg>
                  <div className="absolute bottom-2 left-2 rounded bg-slate-900/80 px-2 py-1 text-[11px] text-slate-400">Select a node to inspect it</div>
                </div>
                <div className={`rounded-lg border p-4 ${selBand.bg} ${selBand.br}`}>
                  <div className="text-xs text-slate-400">{sel.id}</div>
                  <div className="mt-1 font-semibold text-white">{sel.name}</div>
                  <div className={`mt-3 text-5xl font-bold tabular-nums ${selBand.t}`}>{sel.aqi}</div>
                  <div className={`text-sm font-medium ${selBand.t}`}>{selBand.label}</div>
                  <div className="mt-4 space-y-1 text-xs text-slate-300">
                    <div className="flex justify-between"><span>PM2.5</span><span className="font-mono">{Math.round(sel.aqi * 0.46)} µg/m³</span></div>
                    <div className="flex justify-between"><span>PM10</span><span className="font-mono">{Math.round(sel.aqi * 0.82)} µg/m³</span></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-400">
                    <tr><th className="pb-2">Zone</th><th>Node ID</th><th>PM2.5</th><th>PM10</th><th>AQI</th><th>Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {NODES.map((n) => {
                      const b = aqiBand(n.aqi);
                      return (
                        <tr key={n.id} className="font-mono">
                          <td className="py-2 font-sans text-slate-200">{n.name}</td>
                          <td className="text-slate-400">{n.id}</td>
                          <td>{Math.round(n.aqi * 0.46)}</td>
                          <td>{Math.round(n.aqi * 0.82)}</td>
                          <td className={`font-bold ${b.t}`}>{n.aqi}</td>
                          <td><span className={`rounded-full border px-2 py-0.5 font-sans text-xs ${b.bg} ${b.br} ${b.t}`}>{b.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Real-time AQI Trend" icon={Activity}
            right={<span className="flex items-center gap-1.5 text-xs text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Streaming, 2s interval</span>}>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={series} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aqiFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="t" stroke="#64748b" fontSize={11} interval={4} />
                  <YAxis stroke="#64748b" fontSize={11} domain={[0, 200]} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="aqi" name="City AQI" stroke="#22d3ee" strokeWidth={2} fill="url(#aqiFill)" isAnimationActive={false} />
                  <Line type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#34d399" strokeWidth={2} dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="What-If AI Scenario Simulator" icon={Cpu}
            right={<span className="rounded bg-cyan-500/10 px-2 py-0.5 text-xs text-cyan-300">Predictive model</span>}>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-5">
                <Slider icon={Car} label="Traffic flow reduction" value={traffic} onChange={setTraffic} hint="Odd-even rules, congestion pricing, transit boost" />
                <Slider icon={Factory} label="Industrial output cap" value={industry} onChange={setIndustry} hint="Emission quota enforced on Industrial Sector 1" />
                <button onClick={runSim} disabled={running}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-60">
                  {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {running ? "Running simulation…" : "Run AI Simulation"}
                </button>
              </div>
              <div className="rounded-lg border border-slate-700/60 bg-slate-950/60 p-4">
                <div className="text-xs text-slate-400">Predicted city AQI (live preview)</div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-3xl font-bold tabular-nums text-slate-500 line-through decoration-slate-600">{cityNow}</span>
                  <span className={`text-4xl font-bold tabular-nums ${aqiBand(cityPred).t}`}>{cityPred}</span>
                  <span className="flex items-center gap-1 text-sm text-emerald-400"><TrendingDown className="h-4 w-4" />-{cityNow - cityPred}</span>
                </div>
                <div className="mt-3 space-y-2">
                  {preview.map((n) => (
                    <div key={n.id} className="text-xs">
                      <div className="mb-1 flex justify-between text-slate-300">
                        <span>{n.name}</span>
                        <span className="font-mono">{n.aqi} → <span className={aqiBand(n.predicted).t}>{n.predicted}</span></span>
                      </div>
                      <div className="h-1.5 rounded bg-slate-800">
                        <div className="h-full rounded transition-all duration-300" style={{ width: `${Math.min(100, (n.predicted / 250) * 100)}%`, background: aqiBand(n.predicted).c }} />
                      </div>
                    </div>
                  ))}
                </div>
                {result && !running && (
                  <div className="mt-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    Simulation complete: with traffic -{result.traffic}% and industry cap {result.industry}%, city AQI falls from {result.before} to {result.after} ({Math.round(((result.before - result.after) / result.before) * 100)}% improvement).
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* ---------- Right column (40%) ---------- */}
        <div className="space-y-4 lg:col-span-2">
          <Card title="Live Telemetry Feed" icon={Zap}
            right={<span className="font-mono text-xs text-slate-400">INSERT INTO sensor_readings</span>}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-slate-400">
                  <tr><th className="pb-2">Timestamp</th><th>Node ID</th><th>PM2.5</th><th>PM10</th><th>AQI</th></tr>
                </thead>
                <tbody className="font-mono">
                  {feed.map((r, i) => (
                    <tr key={r.ts + r.node + i} className={`border-t border-slate-800 ${i === 0 ? "bg-cyan-500/5" : ""}`}>
                      <td className="py-1.5 text-slate-400">{r.ts}</td>
                      <td>{r.node}</td>
                      <td>{r.pm25}</td>
                      <td>{r.pm10}</td>
                      <td className={`font-bold ${aqiBand(r.aqi).t}`}>{r.aqi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <section className="rounded-xl border border-rose-500/50 bg-rose-950/30">
            <header className="flex items-center justify-between border-b border-rose-500/30 px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <Siren className="h-4 w-4" />DBMS Trigger Alerts
              </h2>
              <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-xs text-rose-300">check_aqi_threshold</span>
            </header>
            <div className="p-4">
              <p className="mb-3 text-xs text-rose-200/80">
                Rows written to <span className="font-mono">alerts</span> automatically when a reading has AQI above 200.
              </p>
              <ul className="space-y-2">
                {alerts.map((a, i) => (
                  <li key={a.ts + i} className="flex items-center justify-between rounded-md border border-rose-500/30 bg-slate-950/60 px-3 py-2 text-xs">
                    <span className="font-mono text-slate-400">{a.ts}</span>
                    <span className="font-mono text-slate-200">{a.node}</span>
                    <span className="font-mono font-bold text-rose-400">AQI {a.aqi}</span>
                  </li>
                ))}
              </ul>
              <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-400">
{`CREATE TRIGGER check_aqi_threshold
AFTER INSERT ON sensor_readings
FOR EACH ROW
  IF NEW.aqi > 200 THEN
    INSERT INTO alerts(node_id, aqi, ts)
    VALUES (NEW.node_id, NEW.aqi, NOW());
  END IF;`}
              </pre>
            </div>
          </section>

          <Card title="Database Health & Query Stats" icon={Gauge}>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-slate-800/50 p-3">
                <Plug className="mb-1 h-4 w-4 text-cyan-400" />
                <div className="text-xl font-semibold tabular-nums">{conns}</div>
                <div className="text-xs text-slate-400">Active connections</div>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3">
                <ListTree className="mb-1 h-4 w-4 text-emerald-400" />
                <div className="text-xl font-semibold text-emerald-300">98%</div>
                <div className="font-mono text-xs text-slate-400">idx_sensor_time</div>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3">
                <Activity className="mb-1 h-4 w-4 text-cyan-400" />
                <div className="text-xl font-semibold tabular-nums">{latency}ms</div>
                <div className="text-xs text-slate-400">Query latency</div>
              </div>
            </div>
            <div className="mt-3 rounded-md bg-slate-950 p-3 font-mono text-[11px] text-slate-400">
              EXPLAIN SELECT * FROM sensor_readings WHERE ts &gt; NOW() - INTERVAL 1 HOUR;
              <div className="mt-1 text-emerald-400">type: range | key: idx_sensor_time | rows: ~1,240</div>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
