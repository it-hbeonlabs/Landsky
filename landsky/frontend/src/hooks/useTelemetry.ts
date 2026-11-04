import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchTelemetry } from '../services/backendTelemetry';
import type { TelemetryData } from '../services/backendTelemetry';
import { ENDPOINTS } from '../config/endpoints';

interface UseTelemetryReturn {
  data: TelemetryData | null;
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => void;
}

const POLL_INTERVAL_MS = 2000; // 2-second live polling

export function useTelemetry(deviceId?: string | null): UseTelemetryReturn {
  const [data, setData] = useState<TelemetryData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    // fetchTelemetry never throws — it returns {} on any error
    const result = await fetchTelemetry(deviceId ?? undefined);
    const hasData = Object.keys(result).length > 0;
    setData(hasData ? result : null);
    if (hasData) {
      setLastUpdated(new Date());
      setError(null);
    }
    setIsLoading(false);
  }, [deviceId]);

  // Connect to SSE stream for immediate real-time Acknowledgement from the real device
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${ENDPOINTS.backend.base}/api/events`);
      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'LIGHT_STATUS_CHANGED') {
            const target = deviceId ? String(deviceId).toLowerCase() : '';
            const evDev = payload.deviceId ? String(payload.deviceId).toLowerCase() : '';
            const evName = payload.lightName ? String(payload.lightName).toLowerCase() : '';
            if (!target || evDev.includes(target) || target.includes(evDev) || evName.includes(target) || target.includes(evName)) {
              load();
            }
          }
        } catch (_) {}
      };
    } catch (_) {}

    return () => {
      if (es) es.close();
    };
  }, [deviceId, load]);

  useEffect(() => {
    setTimeout(load, 0);
    intervalRef.current = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [load]);

  return { data, isLoading, error, lastUpdated, refresh: load };
}

// Helper: safely extract the latest value from a telemetry key
export function tlv(data: TelemetryData | null | undefined, key: string, fallback = '–'): string {
  const arr = data?.[key];
  if (!arr?.length) return fallback;
  const val = arr[0].value;
  return val === '–' || val === '' || val === null ? fallback : val;
}
