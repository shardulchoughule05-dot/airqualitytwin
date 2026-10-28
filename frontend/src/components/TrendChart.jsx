import React from 'react';
import { Activity } from 'lucide-react';
import {
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
  ComposedChart,
} from 'recharts';
import Card from './Card';

export default function TrendChart({ series = [] }) {
  return (
    <Card
      title="Real-time AQI Trend & Particulate Profile"
      icon={Activity}
      right={
        <span className="flex items-center gap-1.5 text-xs text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          Streaming MySQL Telemetry (2s interval)
        </span>
      }
    >
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="aqiFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1e293b" vertical={false} />
            <XAxis dataKey="t" stroke="#64748b" fontSize={11} interval="preserveStartEnd" />
            <YAxis stroke="#64748b" fontSize={11} domain={[0, 260]} />
            <Tooltip
              contentStyle={{
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 8,
                fontSize: 12,
                color: '#e2e8f0',
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Area
              type="monotone"
              dataKey="aqi"
              name="City Avg AQI"
              stroke="#22d3ee"
              strokeWidth={2}
              fill="url(#aqiFill)"
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="pm25"
              name="PM2.5 (µg/m³)"
              stroke="#34d399"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
