import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useSseStream } from '../hooks/useSseStream';
import { useAuth } from './AuthContext';

const TelemetryContext = createContext(null);

const INITIAL_NODES = [
  { id: 'NODE-IND-01', node_id: 'NODE-IND-01', zone_id: 'ZONE-IND-01', name: 'Industrial Sector 1', zone_type: 'industrial', aqi: 215, pm25: 99, pm10: 178, no2: 48, temperature: 24.5, humidity: 62, x: 22, y: 30, wT: 0.18, wI: 0.55 },
  { id: 'NODE-CTR-02', node_id: 'NODE-CTR-02', zone_id: 'ZONE-CTR-02', name: 'Central City Square', zone_type: 'commercial', aqi: 118, pm25: 54, pm10: 98, no2: 32, temperature: 26.0, humidity: 55, x: 55, y: 58, wT: 0.42, wI: 0.12 },
  { id: 'NODE-GRN-03', node_id: 'NODE-GRN-03', zone_id: 'ZONE-GRN-03', name: 'Green Valley Residency', zone_type: 'residential', aqi: 48, pm25: 22, pm10: 40, no2: 12, temperature: 23.0, humidity: 65, x: 80, y: 28, wT: 0.20, wI: 0.05 },
];

export function TelemetryProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [zones, setZones] = useState(INITIAL_NODES);
  const [selectedId, setSelectedId] = useState(INITIAL_NODES[0].id);
  const [summary, setSummary] = useState({
    active_virtual_nodes: 3,
    avg_city_aqi: 132,
    high_alert_zones: 1,
    aqi_category: 'Moderate',
    last_updated: new Date().toLocaleTimeString(),
  });
  const [feed, setFeed] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [series, setSeries] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [isDbConnected, setIsDbConnected] = useState(true);
  const [initialLoading, setInitialLoading] = useState(false);

  const loadInitialData = useCallback(async () => {
    if (!isAuthenticated) return;
    setInitialLoading(true);
    try {
      const [sumData, zonesData, feedData, trendData, alertsData, statsData] = await Promise.allSettled([
        api.getSummary(),
        api.getZones(),
        api.getLatestReadings(12),
        api.getTrend(30),
        api.getAlerts(15),
        api.getDbStats(),
      ]);

      if (sumData.status === 'fulfilled') setSummary(sumData.value);
      if (zonesData.status === 'fulfilled' && zonesData.value.length > 0) setZones(zonesData.value);
      if (feedData.status === 'fulfilled') setFeed(feedData.value);
      if (trendData.status === 'fulfilled' && trendData.value.length > 0) setSeries(trendData.value);
      if (alertsData.status === 'fulfilled') setAlerts(alertsData.value);
      if (statsData.status === 'fulfilled') setDbStats(statsData.value);
      setIsDbConnected(true);
    } catch {
      setIsDbConnected(false);
    } finally {
      setInitialLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadInitialData();
    const timer = setInterval(async () => {
      try {
        const stats = await api.getDbStats();
        setDbStats(stats);
        setIsDbConnected(true);
      } catch {
        setIsDbConnected(false);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [isAuthenticated, loadInitialData]);

  const handleTelemetry = useCallback((reading) => {
    setFeed((prev) => [reading, ...prev].slice(0, 12));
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
            last_update: reading.ts,
          };
        }
        return z;
      })
    );
    setSeries((prev) => {
      const point = { t: reading.ts, aqi: reading.aqi, pm25: reading.pm25 };
      if (prev.length === 0) return [point];
      return [...prev.slice(-24), point];
    });
    setSummary((prev) => ({
      ...prev,
      last_updated: reading.recorded_at || new Date().toLocaleTimeString(),
    }));
  }, []);

  const handleAlert = useCallback((alertItem) => {
    setAlerts((prev) => [alertItem, ...prev].slice(0, 15));
    setSummary((prev) => ({
      ...prev,
      high_alert_zones: Math.max(1, prev.high_alert_zones || 0),
    }));
  }, []);

  const handleSpike = useCallback((spikeData) => {
    if (spikeData) handleTelemetry(spikeData);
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
    <TelemetryContext.Provider
      value={{
        zones,
        selectedId,
        setSelectedId,
        summary,
        feed,
        alerts,
        setAlerts,
        series,
        dbStats,
        isDbConnected,
        initialLoading,
        refreshAll: loadInitialData,
        handleSpike,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry() {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error('useTelemetry must be used inside <TelemetryProvider>');
  return ctx;
}
