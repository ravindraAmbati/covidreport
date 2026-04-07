import { useState, useEffect, useRef } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * Subscribes to batch SSE events and polls /api/batch/status.
 * Returns { isRunning, runningCount, recentJobs, lastEvent }
 */
export default function useBatchStatus() {
  const [status, setStatus] = useState({ isRunning: false, runningCount: 0, recentJobs: [] });
  const [lastEvent, setLastEvent] = useState(null);
  const esRef = useRef(null);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/batch/status`);
      const json = await res.json();
      if (json.success) setStatus(json.data);
    } catch (_) {}
  };

  useEffect(() => {
    fetchStatus();

    // SSE connection
    const es = new EventSource(`${API_BASE}/batch/events`);
    esRef.current = es;

    es.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data);
        setLastEvent(event);
        // Refresh status on any meaningful event
        if (event.type !== 'connected') fetchStatus();
      } catch (_) {}
    };

    es.onerror = () => {
      // SSE will auto-reconnect; just log silently
    };

    // Also poll every 10s as fallback
    const poll = setInterval(fetchStatus, 10000);

    return () => {
      es.close();
      clearInterval(poll);
    };
  }, []);

  return { ...status, lastEvent, refresh: fetchStatus };
}
