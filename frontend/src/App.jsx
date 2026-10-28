import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import SpatialMap from './components/SpatialMap';
import TrendChart from './components/TrendChart';
import WhatIfSimulator from './components/WhatIfSimulator';
import TelemetryFeed from './components/TelemetryFeed';
import TriggerAlerts from './components/TriggerAlerts';
import DbHealth from './components/DbHealth';
import AdminDemoPanel from './components/AdminDemoPanel';
import { api } from './services/api';
import { useSseStream } from './hooks/useSseStream';

const INITIAL_NODES = [
  { id: 'NODE-IND-01', name: 'Industrial Sector 1', zone_type: 'industrial', aqi: 215, pm25: 99, pm10: 178, x: 22, y: 30, wT: 0.18, wI: 0.55 },
  { id: 'NODE-CTR-02', name: 'Central City Square', zone_type: 'commercial', aqi: 118, pm25: 54, pm10: 98, x: 55, y: 58, wT: 0.42, wI: 0.12 },
  { id: 'NODE-GRN-03', name: 'Green Valley Residency', zone_type: 'residential', aqi: 48, pm25: 22, pm10: 40, x: 80, y: 28, wT: 0.20, wI: 0.05 },
];

export default function App() {
  const [zones, setZones] = useState(INITIAL_NODES);
  const [selectedId, setSelectedId] = useState(INITIAL_NODES[0].id);
  const [summary, setSummary] = useState({
    active_virtual_nodes: 3,
    avg_city_aqi: 132,
    high_alert_zones: 1,
    aqi_category: 'Moderate',
  });
  const [feed, setFeed] = useState([]);
  const [alerts, setAlerts] = useState([
    { ts: '09:42:11', node: 'NODE-IND-01', aqi: 224, pm25: 103, severity: 'critical' },
    { ts: '09:41:05', node: 'NODE-IND-01', aqi: 209, pm25: 96, severity: 'high' },
  ]);
  const [series, setSeries] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [isDbConnected, setIsDbConnected] = useState(true);

  // Initial Data Fetch
  const loadInitialData = useCallback(async () => {
    try {
      const [sumData, zonesData, feedData, trendData, alertsData, statsData] = await Promise.allSettled([
        api.getSummary(),
        api.getZones(),
        api.getLatestReadings(9),
        api.getTrend(30),
        api.getAlerts(5),
        api.getDbStats(),
      ]);

      if (sumData.status === 'fulfilled') setSummary(sumData.value);
      if (zonesData.status === 'fulfilled' && zonesData.value.length > 0) setZones(zonesData.value);
      if (feedData.status === 'fulfilled') setFeed(feedData.value);
      if (trendData.status === 'fulfilled' && trendData.value.length > 0) setSeries(trendData.value);
      if (alertsData.status === 'fulfilled') setAlerts(alertsData.value);
      if (statsData.status === 'fulfilled') setDbStats(statsData.value);

      setIsDbConnected(true);
    } catch (err) {
      console.warn('Initial API sync had errors:', err);
      setIsDbConnected(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();

    // Polling interval for DB Stats every 4 seconds
    const statsTimer = setInterval(async () => {
      try {
        const stats = await api.getDbStats();
        setDbStats(stats);
        setIsDbConnected(true);
      } catch (e) {
        setIsDbConnected(false);
      }
    }, 4000);

    return () => clearInterval(statsTimer);
  }, [loadInitialData]);

  // Real-time Server-Sent Events (SSE) Stream Integration
  const handleTelemetry = useCallback((reading) => {
    // 1. Prepend to live feed
    setFeed((prev) => [reading, ...prev].slice(0, 9));

    // 2. Update zones array with live telemetry
    setZones((prev) =>
      prev.map((z) => {
        if (z.id === reading.node || z.node_id === reading.node_id || z.zone_id === reading.zone_id) {
          return {
            ...z,
            aqi: reading.aqi,
            pm25: reading.pm25,
            pm10: reading.pm10,
            no2: reading.no2 ?? z.no2,
            temperature: reading.temperature ?? z.temperature,
            humidity: reading.humidity ?? z.humidity,
          };
        }
        return z;
      })
    );

    // 3. Append to real-time series trend
    setSeries((prev) => {
      const newPoint = {
        t: reading.ts,
        aqi: reading.aqi,
        pm25: reading.pm25,
      };
      if (prev.length === 0) return [newPoint];
      return [...prev.slice(1), newPoint];
    });

    // 4. Update city summary dynamically
    setSummary((prev) => {
      const avgAqi = Math.round(reading.aqi);
      return {
        ...prev,
        avg_city_aqi: avgAqi,
      };
    });
  }, []);

  const handleAlert = useCallback((alertItem) => {
    setAlerts((prev) => [alertItem, ...prev].slice(0, 5));
    setSummary((prev) => ({
      ...prev,
      high_alert_zones: Math.max(1, prev.high_alert_zones),
    }));
  }, []);

  const handleSpike = useCallback((spikeData) => {
    handleTelemetry(spikeData);
  }, [handleTelemetry]);

  const handleConnectionChange = useCallback((connected) => {
    setIsDbConnected(connected);
  }, []);

  useSseStream({
    onTelemetry: handleTelemetry,
    onAlert: handleAlert,
    onSpike: handleSpike,
    onConnectionChange: handleConnectionChange,
  });

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 antialiased selection:bg-cyan-500/20">
      {/* Header */}
      <Header summary={summary} isDbConnected={isDbConnected} />

      {/* Main Container */}
      <main className="mx-auto max-w-[1500px] p-4 sm:p-6 space-y-4">
        {/* Examiner / Viva Demo Action Bar */}
        <AdminDemoPanel onSpikeTriggered={handleSpike} />

        <div className="grid gap-4 lg:grid-cols-5">
          {/* Left column (60%) */}
          <div className="space-y-4 lg:col-span-3">
            <SpatialMap
              zones={zones}
              selectedId={selectedId}
              onSelectNode={setSelectedId}
            />
            <TrendChart series={series} />
            <WhatIfSimulator zones={zones} />
          </div>

          {/* Right column (40%) */}
          <div className="space-y-4 lg:col-span-2">
            <TelemetryFeed feed={feed} />
            <TriggerAlerts alerts={alerts} />
            <DbHealth dbStats={dbStats} />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/60 py-4 text-center text-xs text-slate-400">
        <p>AURA-Twin: AI-Powered Air Pollution Digital Twin &copy; 2026. Built with MySQL 8.0, FastAPI, Scikit-Learn & React.</p>
      </footer>
    </div>
  );
}
