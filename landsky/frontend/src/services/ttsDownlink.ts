import { ENDPOINTS } from '../config/endpoints';
import { useAppStore } from '../store/useAppStore';
import { fetchWithAuth } from '../utils/api';

export function encodeSetDimming(level: number): string {
  const clamped = Math.max(0, Math.min(200, Math.round(level)));
  return `01${clamped.toString(16).padStart(2, '0').toUpperCase()}`;
}

export function encodeSetMaxCurrent(pct: number): string {
  const clamped = Math.max(10, Math.min(100, Math.round(pct)));
  return `02${clamped.toString(16).padStart(2, '0').toUpperCase()}`;
}

export const POWER_ON_HEX = '0100C8';
export const POWER_OFF_HEX = '010000';
export const RESET_HEX = 'FF';
export const WARM_LIGHT_HEX = '6F';
export const WHITE_LIGHT_HEX = '70';

interface DownlinkResult {
  ok: boolean;
  error?: string;
}

export async function sendControlCommand(
  deviceId: string,
  method: string,
  value?: number
): Promise<DownlinkResult> {
  try {
    const topic = deviceId.replace('-', '');

    const payload = {
      device_id: deviceId,
      topic,
      method,
      value: value ?? 0,
    };

    const res = await fetchWithAuth(
      `${ENDPOINTS.backend.base}/smartlight/control`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error('[Control] Backend error:', res.status, text);

      return {
        ok: false,
        error: `HTTP ${res.status}: ${text}`,
      };
    }

    console.log(`[Control] Sent ${method} for ${deviceId} (topic: ${topic})`);

    try {
      useAppStore.getState().fetchDevices();
    } catch (_) {}

    setTimeout(async () => {
      try {
        await fetchWithAuth(`${ENDPOINTS.backend.base}/smartlight/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        console.log(`[Control] Sent background confirmation ${method} (2/2) for ${deviceId}`);
      } catch (e) {
        console.warn('[Control] Background retry failed:', e);
      }
    }, 3000);

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Control] Fetch error:', msg);
    return { ok: false, error: msg };
  }
}

export async function sendColorCommand(
  deviceId: string,
  colorMode: 'warm' | 'white'
): Promise<DownlinkResult> {
  try {
    const topic = deviceId.replace('-', '');
    const method = colorMode === 'warm' ? 'setWarmLight' : 'setWhiteLight';

    const payload = {
      device_id: deviceId,
      topic,
      method,
      value: 0,
    };

    const res = await fetchWithAuth(
      `${ENDPOINTS.backend.base}/smartlight/control`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error('[Control] Backend error:', res.status, text);
      return { ok: false, error: `HTTP ${res.status}: ${text}` };
    }

    console.log(`[Control] Sent ${method} for ${deviceId} (topic: ${topic})`);

    try {
      useAppStore.getState().fetchDevices();
    } catch (_) {}

    setTimeout(async () => {
      try {
        await fetchWithAuth(`${ENDPOINTS.backend.base}/smartlight/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch (e) {
        console.warn('[Control] Background retry color failed:', e);
      }
    }, 3000);

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Control] Fetch error:', msg);
    return { ok: false, error: msg };
  }
}

export const ttsCommands = {
  setDimming: (deviceId: string, level: number) =>
    sendControlCommand(deviceId, 'setDimming', level),

  setMaxCurrent: (deviceId: string, pct: number) =>
    sendControlCommand(deviceId, 'setMaxCurrent', pct),

  powerOn: (deviceId: string) =>
    sendControlCommand(deviceId, 'powerOn'),

  powerOff: (deviceId: string) =>
    sendControlCommand(deviceId, 'powerOff'),

  resetDriver: (deviceId: string) =>
    sendControlCommand(deviceId, 'resetDriver'),

  setWarmLight: (deviceId: string) =>
    sendColorCommand(deviceId, 'warm'),

  setWhiteLight: (deviceId: string) =>
    sendColorCommand(deviceId, 'white'),
};
