/**
 * AURA-Twin: API Service Layer
 * Axios client with automatic JWT injection from localStorage.
 */

import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const client = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

// Inject Bearer token from localStorage on every request
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('aura_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// On 401 response, clear stale token (app will redirect to login)
client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('aura_token');
      localStorage.removeItem('aura_user');
    }
    return Promise.reject(err);
  }
);

// ---------------------------------------------------------------------------
// AQI color & plain-language helpers
// ---------------------------------------------------------------------------
export const aqiBand = (v) =>
  v > 300
    ? { label: 'Very Poor', c: '#f43f5e', t: 'text-rose-400', bg: 'bg-rose-500/10', br: 'border-rose-500/40' }
    : v > 200
    ? { label: 'Critical', c: '#fb923c', t: 'text-orange-400', bg: 'bg-orange-500/10', br: 'border-orange-500/40' }
    : v > 100
    ? { label: 'Moderate', c: '#facc15', t: 'text-yellow-300', bg: 'bg-yellow-400/10', br: 'border-yellow-400/40' }
    : v > 50
    ? { label: 'Satisfactory', c: '#a3e635', t: 'text-lime-400', bg: 'bg-lime-400/10', br: 'border-lime-400/40' }
    : { label: 'Good', c: '#34d399', t: 'text-emerald-400', bg: 'bg-emerald-400/10', br: 'border-emerald-400/40' };

export const plainAqiMessage = (v) => {
  if (v > 300) return 'Unhealthy air — stay indoors and keep windows closed.';
  if (v > 200) return 'Avoid heavy exercise outdoors. Sensitive groups should stay indoors.';
  if (v > 100) return 'Sensitive groups should take it easy outdoors.';
  if (v > 50) return 'Air quality is acceptable for most outdoor activities.';
  return 'Air is good — ideal for outdoor exercise and fresh air.';
};

export const ROLE_HOME_PATH = {
  viewer: '/viewer/home',
  analyst: '/analyst/workspace',
  admin: '/admin/console',
};

// ---------------------------------------------------------------------------
// Auth endpoints
// ---------------------------------------------------------------------------
export const authApi = {
  logout: async () => {
    const res = await client.post('/auth/logout');
    return res.data;
  },
  getMe: async () => {
    const res = await client.get('/auth/me');
    return res.data;
  },
  listUsers: async () => {
    const res = await client.get('/users');
    return res.data;
  },
  registerUser: async (username, password, role) => {
    const res = await client.post('/auth/register', { username, password, role });
    return res.data;
  },
  updateUser: async (userId, patch) => {
    const res = await client.patch(`/users/${userId}`, patch);
    return res.data;
  },
  getAuditLog: async (params = {}) => {
    const res = await client.get('/audit-log', { params });
    return res.data;
  },
};

// ---------------------------------------------------------------------------
// Telemetry, Analytics, Simulation, Export & Admin endpoints
// ---------------------------------------------------------------------------
export const api = {
  // Viewer-level
  getSummary: async () => (await client.get('/summary')).data,
  getZones: async () => (await client.get('/zones')).data,
  getLatestReadings: async (limit = 10) => (await client.get(`/readings/latest?limit=${limit}`)).data,
  getTrend: async (minutes = 30) => (await client.get(`/trend?minutes=${minutes}`)).data,
  getAlerts: async (limit = 10, params = {}) => (await client.get('/alerts', { params: { limit, ...params } })).data,
  getDbStats: async () => (await client.get('/db-stats')).data,
  getSimulatorStatus: async () => (await client.get('/simulator/status')).data,
  getAqiGuide: async () => (await client.get('/aqi-guide')).data,

  // Analyst-level
  acknowledgeAlert: async (alertId) => (await client.post(`/alerts/${alertId}/acknowledge`)).data,
  runSimulation: async (trafficReduction, industrialCap) =>
    (await client.post('/simulate', { traffic_reduction: trafficReduction, industrial_cap: industrialCap })).data,
  getSimulationHistory: async (limit = 20) => (await client.get(`/simulation/history?limit=${limit}`)).data,
  getAnalystWorkspace: async (hours = 24, zoneId = 'ALL') =>
    (await client.get('/analytics/workspace', { params: { hours, zone_id: zoneId } })).data,
  getZoneAnalytics: async () => (await client.get('/analytics/zones')).data,
  listSavedQueries: async () => (await client.get('/labs/queries')).data,
  runSavedQuery: async (queryKey) => (await client.post(`/labs/queries/${queryKey}/run`)).data,
  getIndexCompare: async () => (await client.get('/labs/index-compare')).data,
  getLastTriggerSql: async () => (await client.get('/demo/last-trigger-sql')).data,
  getExportPreview: async (params = {}) => (await client.get('/export/preview', { params })).data,
  downloadReadingsCsv: async (params = {}) => {
    const res = await client.get('/export/readings.csv', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    const zoneTag = (params.zone_id || 'all').toLowerCase();
    link.setAttribute('download', `aura_twin_readings_${zoneTag}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  // Admin-level
  triggerSpike: async (zoneId = 'ZONE-IND-01') => (await client.post(`/spike/${zoneId}`)).data,
  toggleSimulator: async () => (await client.post('/simulator/toggle')).data,
  runAcidTest: async (simulateFailure = true) =>
    (await client.post(`/demo/acid-test?simulate_failure=${simulateFailure}`)).data,
  getAdminOverview: async () => (await client.get('/admin/overview')).data,
  getAdminSchema: async () => (await client.get('/admin/schema')).data,
  createBackup: async () => (await client.post('/admin/backup')).data,
  downloadBackup: async (filename) => {
    const res = await client.get(`/admin/backup/${encodeURIComponent(filename)}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/sql' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  getSettings: async () => (await client.get('/settings')).data,
  updateSettings: async (alertThreshold) =>
    (await client.put('/settings', { alert_threshold: Number(alertThreshold) })).data,
};
