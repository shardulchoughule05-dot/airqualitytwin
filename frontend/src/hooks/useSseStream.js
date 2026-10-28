import { useEffect, useRef } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export function useSseStream({ onTelemetry, onAlert, onSpike, onConnectionChange }) {
  const eventSourceRef = useRef(null);

  useEffect(() => {
    let active = true;
    let retryTimer = null;

    const connect = () => {
      const streamUrl = `${API_BASE}/stream`;
      const es = new EventSource(streamUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        if (!active) return;
        if (onConnectionChange) onConnectionChange(true);
      };

      es.addEventListener('connect', (e) => {
        if (!active) return;
        if (onConnectionChange) onConnectionChange(true);
      });

      es.addEventListener('telemetry', (e) => {
        if (!active) return;
        try {
          const data = JSON.parse(e.data);
          if (onTelemetry) onTelemetry(data);
        } catch (err) {
          console.error('SSE JSON parse error in telemetry:', err);
        }
      });

      es.addEventListener('alert', (e) => {
        if (!active) return;
        try {
          const data = JSON.parse(e.data);
          if (onAlert) onAlert(data);
        } catch (err) {
          console.error('SSE JSON parse error in alert:', err);
        }
      });

      es.addEventListener('spike', (e) => {
        if (!active) return;
        try {
          const data = JSON.parse(e.data);
          if (onSpike) onSpike(data);
        } catch (err) {
          console.error('SSE JSON parse error in spike:', err);
        }
      });

      es.onerror = (err) => {
        if (!active) return;
        if (onConnectionChange) onConnectionChange(false);
        es.close();
        // Exponential backoff or retry after 3 seconds
        retryTimer = setTimeout(() => {
          if (active) connect();
        }, 3000);
      };
    };

    connect();

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [onTelemetry, onAlert, onSpike, onConnectionChange]);
}
