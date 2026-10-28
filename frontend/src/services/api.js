import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const client = axios.create({
  baseURL: API_BASE,
  timeout: 8000,
});

export const aqiBand = (v) =>
  v > 200
    ? { label: 'Critical', c: '#f43f5e', t: 'text-rose-400', bg: 'bg-rose-500/10', br: 'border-rose-500/40' }
    : v > 100
    ? { label: 'Moderate', c: '#facc15', t: 'text-yellow-300', bg: 'bg-yellow-400/10', br: 'border-yellow-400/40' }
    : { label: 'Good', c: '#34d399', t: 'text-emerald-400', bg: 'bg-emerald-400/10', br: 'border-emerald-400/40' };

export const api = {
  getSummary: async () => {
    const res = await client.get('/summary');
    return res.data;
  },

  getZones: async () => {
    const res = await client.get('/zones');
    return res.data;
  },

  getLatestReadings: async (limit = 10) => {
    const res = await client.get(`/readings/latest?limit=${limit}`);
    return res.data;
  },

  getTrend: async (minutes = 30) => {
    const res = await client.get(`/trend?minutes=${minutes}`);
    return res.data;
  },

  getAlerts: async (limit = 10) => {
    const res = await client.get(`/alerts?limit=${limit}`);
    return res.data;
  },

  getDbStats: async () => {
    const res = await client.get('/db-stats');
    return res.data;
  },

  runSimulation: async (trafficReduction, industrialCap) => {
    const res = await client.post('/simulate', {
      traffic_reduction: trafficReduction,
      industrial_cap: industrialCap,
    });
    return res.data;
  },

  triggerSpike: async (zoneId = 'ZONE-IND-01') => {
    const res = await client.post(`/spike/${zoneId}`);
    return res.data;
  },

  toggleSimulator: async () => {
    const res = await client.post('/simulator/toggle');
    return res.data;
  },

  getLastTriggerSql: async () => {
    const res = await client.get('/demo/last-trigger-sql');
    return res.data;
  },

  runAcidTest: async (simulateFailure = true) => {
    const res = await client.post(`/demo/acid-test?simulate_failure=${simulateFailure}`);
    return res.data;
  },
};
