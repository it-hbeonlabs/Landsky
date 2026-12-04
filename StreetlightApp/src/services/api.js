/**
 * API Service Layer — Central API client for all backend communication.
 *
 * Handles:
 *  - Base URL configuration from EXPO_PUBLIC_API_URL
 *  - JWT token storage/retrieval via AsyncStorage
 *  - Automatic Authorization header injection
 *  - Token refresh on 401 responses
 *  - All endpoint wrappers for auth, devices, gateways, controls, etc.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const PROD_API_URL = 'https://ai-streetlight.com';
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || PROD_API_URL;

// ── Token Storage Keys ──────────────────────────────────────────────────────

const TOKEN_KEYS = {
  ACCESS: '@landsky_access_token',
  REFRESH: '@landsky_refresh_token',
  USER: '@landsky_user',
};

// In-memory token cache to guarantee instantaneous access and avoid race conditions
let inMemoryAccessToken = null;
let inMemoryRefreshToken = null;
let onAuthFailureCallback = null;

export function setOnAuthFailure(callback) {
  onAuthFailureCallback = callback;
}

// ── Token Management ────────────────────────────────────────────────────────

export async function getAccessToken() {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEYS.ACCESS);
    if (token) inMemoryAccessToken = token;
    return token;
  } catch {
    return null;
  }
}

export async function getRefreshToken() {
  if (inMemoryRefreshToken) return inMemoryRefreshToken;
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEYS.REFRESH);
    if (token) inMemoryRefreshToken = token;
    return token;
  } catch {
    return null;
  }
}

export async function storeTokens(accessToken, refreshToken) {
  inMemoryAccessToken = accessToken;
  inMemoryRefreshToken = refreshToken;
  try {
    await AsyncStorage.multiSet([
      [TOKEN_KEYS.ACCESS, accessToken],
      [TOKEN_KEYS.REFRESH, refreshToken],
    ]);
  } catch (err) {
    console.error('Failed to store tokens:', err);
  }
}

export async function storeUser(user) {
  try {
    await AsyncStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(user));
  } catch (err) {
    console.error('Failed to store user:', err);
  }
}

export async function getStoredUser() {
  try {
    const raw = await AsyncStorage.getItem(TOKEN_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearAuthStorage() {
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  try {
    await AsyncStorage.multiRemove([TOKEN_KEYS.ACCESS, TOKEN_KEYS.REFRESH, TOKEN_KEYS.USER]);
  } catch (err) {
    console.error('Failed to clear auth storage:', err);
  }
}

// ── Core Fetch Wrapper ──────────────────────────────────────────────────────

/**
 * Authenticated fetch — injects Bearer token, retries once on 401 with refresh.
 */
async function apiFetch(path, options = {}, retry = true) {
  let token = await getAccessToken();

  // If access token is missing but refresh token is present, proactively refresh
  if (!token) {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        token = await getAccessToken();
      }
    }
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${BASE_URL}${path}`;
  const response = await fetch(url, { ...options, headers });

  // If 401 and we have a retry chance, attempt token refresh and retry once
  if (response.status === 401 && retry) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      return apiFetch(path, options, false); // retry once with new token
    } else {
      // Refresh failed (token expired/revoked): clear storage and notify app
      await clearAuthStorage();
      if (onAuthFailureCallback) {
        onAuthFailureCallback();
      }
    }
  }

  return response;
}

let activeRefreshPromise = null;

async function attemptTokenRefresh() {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return false;

    try {
      const response = await fetch(`${BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken, client_type: 'app' }),
      });

      if (!response.ok) {
        // Only clear auth storage if server explicitly rejects refresh token (401/403)
        if (response.status === 401 || response.status === 403) {
          await clearAuthStorage();
          if (onAuthFailureCallback) {
            onAuthFailureCallback();
          }
        }
        return false;
      }

      const data = await response.json();
      if (data.access_token && data.refresh_token) {
        await storeTokens(data.access_token, data.refresh_token);
        return true;
      }
      return false;
    } catch (err) {
      // Do NOT clear tokens on transient network failure
      console.warn('Network error while refreshing token:', err);
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

// ══════════════════════════════════════════════════════════════════════════════
// AUTH ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiLogin(username, password) {
  const url = `${BASE_URL}/api/auth/login`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        username: username.trim(),
        password,
        client_type: 'app',
      }),
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return {
        success: false,
        error: `Server returned an invalid response (${response.status}). Please check backend URL and server status.`,
      };
    }

    if (!response.ok) {
      return {
        success: false,
        error:
          data.error ||
          data.message ||
          `Login failed (${response.status})`,
      };
    }

    if (
      !data.access_token ||
      !data.refresh_token ||
      !data.user
    ) {
      return {
        success: false,
        error: 'Invalid response received from server.',
      };
    }

    await storeTokens(
      data.access_token,
      data.refresh_token
    );

    await storeUser(data.user);

    return {
      success: true,
      user: data.user,
      access_token: data.access_token,
    };

  } catch (error) {
    return {
      success: false,
      error:
        error?.message ||
        'Unable to connect to the backend server.',
    };
  }
}

export async function apiRegister({ email, password, username, first_name, last_name, phone, role, parent_email }) {
  const response = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, username, first_name, last_name, phone, role, parent_email }),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { success: false, error: `Server error (${response.status}). Invalid response format.` };
  }
  if (!response.ok) {
    return { success: false, error: data.error || 'Registration failed' };
  }
  // Backend puts new accounts into pending_accounts — no tokens returned.
  // The user must wait for superadmin/client approval before logging in.
  return { success: true, message: data.message || 'Registration request sent successfully. Pending approval.' };
}

export async function apiSendOtp(email, type = 'register') {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, type }),
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { success: false, error: `Server error (${response.status}). Invalid response format.` };
    }
    if (!response.ok) {
      return { success: false, error: data.error || 'Failed to send OTP' };
    }
    return { success: true, message: data.message || 'OTP sent successfully' };
  } catch (err) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function apiVerifyOtp(email, otp, type = 'register') {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, type }),
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { success: false, error: `Server error (${response.status}). Invalid response format.` };
    }
    if (!response.ok) {
      return { success: false, error: data.error || 'Failed to verify OTP' };
    }
    return { success: true, message: data.message || 'OTP verified successfully' };
  } catch (err) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function apiResetPassword(email, otp, new_password) {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, new_password }),
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { success: false, error: `Server error (${response.status}). Invalid response format.` };
    }
    if (!response.ok) {
      return { success: false, error: data.error || 'Failed to reset password' };
    }
    return { success: true, message: data.message || 'Password reset successfully' };
  } catch (err) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function apiLogout() {
  const refreshToken = await getRefreshToken();
  const accessToken = await getAccessToken();
  if (refreshToken) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
      await fetch(`${BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch {
      // Best effort — clear local state regardless
    }
  }
  await clearAuthStorage();
}

export async function apiGetProfile() {
  const response = await apiFetch('/api/auth/me');
  if (!response.ok) return null;
  return response.json();
}

// ══════════════════════════════════════════════════════════════════════════════
// USER ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchUsers() {
  const response = await apiFetch('/api/users');
  if (!response.ok) return [];
  return response.json();
}

export async function apiFetchUserById(userId) {
  const response = await apiFetch(`/api/users/${userId}`);
  if (!response.ok) return null;
  return response.json();
}

export async function apiUpdateUser(userId, fields) {
  const response = await apiFetch(`/api/users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(fields),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Update failed' };
  }
  return { success: true, user: data };
}

export async function apiDeleteUser(userId, isSelf = false) {
  const response = await apiFetch(`/api/users/${userId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'Delete failed' };
  }
  // Only clear auth storage when the user is deleting their own account
  if (isSelf) {
    await clearAuthStorage();
  }
  return { success: true };
}

// ══════════════════════════════════════════════════════════════════════════════
// DEVICE / LIGHT ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchDevices() {
  const response = await apiFetch('/api/devices');
  if (!response.ok) throw new Error(`Failed to fetch devices: ${response.status}`);
  return response.json();
}

export async function apiFetchDeviceById(deviceId) {
  const response = await apiFetch(`/api/devices/${deviceId}`);
  if (!response.ok) return null;
  return response.json();
}

// ══════════════════════════════════════════════════════════════════════════════
// GATEWAY ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchGateways() {
  const response = await apiFetch('/api/gateways');
  if (!response.ok) throw new Error(`Failed to fetch gateways: ${response.status}`);
  return response.json();
}

export async function apiCreateGateway({ eui, name, description, region, latitude, longitude, installed_by }) {
  const response = await apiFetch('/api/gateways', {
    method: 'POST',
    body: JSON.stringify({ eui, name, description, region, latitude, longitude, installed_by }),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to create gateway' };
  }
  return { success: true, gateway: data };
}

export async function apiUpdateGateway(gatewayId, fields) {
  const response = await apiFetch(`/api/gateways/${gatewayId}`, {
    method: 'PUT',
    body: JSON.stringify(fields),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to update gateway' };
  }
  return { success: true, gateway: data };
}

export async function apiDeleteGateway(gatewayId) {
  const response = await apiFetch(`/api/gateways/${gatewayId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'Failed to delete gateway' };
  }
  return { success: true };
}

// ══════════════════════════════════════════════════════════════════════════════
// CONTROL ENDPOINTS (Downlink commands)
// ══════════════════════════════════════════════════════════════════════════════

export async function apiControlLight(device_id, method, value) {
  const body = { device_id, method };
  if (value !== undefined && value !== null) {
    body.value = value;
  }
  const response = await apiFetch('/smartlight/control', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let data = {};
  try {
    if (text && !text.trim().startsWith('<')) {
      data = JSON.parse(text);
    }
  } catch (e) {}
  
  if (!response.ok) {
    return { success: false, error: data.error || 'Control command failed' };
  }
  return { success: true, data };
}

// ══════════════════════════════════════════════════════════════════════════════
// TELEMETRY ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchAllTelemetry() {
  const response = await apiFetch('/smartlight/all-data');
  if (response.status === 204) return {};
  const text = await response.text();
  if (!text || text.trim().startsWith('<')) return {};
  try {
    return JSON.parse(text);
  } catch (err) {
    return {};
  }
}

export async function apiFetchDeviceTelemetry(deviceId) {
  const response = await apiFetch(`/smartlight/${deviceId}/data`);
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text || text.trim().startsWith('<')) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    return null;
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// COLOR STATE ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchColorState(deviceId) {
  const response = await apiFetch(`/smartlight/${deviceId}/color-state`);
  const text = await response.text();
  if (!text || text.trim().startsWith('<')) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    return null;
  }
}

export async function apiFetchAllColorState() {
  const response = await apiFetch('/smartlight/color-state');
  const text = await response.text();
  if (!text || text.trim().startsWith('<')) return {};
  try {
    return JSON.parse(text);
  } catch (err) {
    return {};
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// LIGHT STATUS ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchAllLightStatus() {
  const response = await apiFetch('/api/light-status');
  const text = await response.text();
  if (!text || text.trim().startsWith('<')) return [];
  try {
    return JSON.parse(text);
  } catch (err) {
    return [];
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// QR SCAN ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiScanQr(payload) {
  const response = await apiFetch('/api/qr/scan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'Failed to update via QR scan' };
  }
  const data = await response.json();
  return { success: true, ...data };
}

export async function apiLookupQrScan(qrCode) {
  const response = await apiFetch(`/api/qr/scan/${encodeURIComponent(qrCode)}`);
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'QR code not found' };
  }
  return { success: true, ...(await response.json()) };
}

// ══════════════════════════════════════════════════════════════════════════════
// LIGHT LOCATION / DELETE ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiUpdateLightLocation(lightDbId, latitude, longitude) {
  const response = await apiFetch(`/api/lights/${lightDbId}/location`, {
    method: 'PATCH',
    body: JSON.stringify({ latitude, longitude }),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to update location' };
  }
  return { success: true, light: data };
}

export async function apiDeleteLight(lightDbId) {
  const response = await apiFetch(`/api/lights/${lightDbId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return { success: false, error: data.error || (response.status === 401 ? 'Session expired. Please log in again.' : 'Failed to delete light') };
  }
  return { success: true };
}

// ══════════════════════════════════════════════════════════════════════════════
// SCHEDULE ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchSchedules(lightId) {
  const query = lightId ? `?light_id=${encodeURIComponent(lightId)}` : '';
  const response = await apiFetch(`/api/schedules${query}`);
  if (!response.ok) throw new Error(`Failed to fetch schedules: ${response.status}`);
  return response.json();
}

export async function apiCreateSchedule({ light, is_periodic, start_time, stop_time, days_of_week, schedule_date, is_active, brightness }) {
  const response = await apiFetch('/api/schedules', {
    method: 'POST',
    body: JSON.stringify({ light, is_periodic, start_time, stop_time, days_of_week, schedule_date, is_active, brightness }),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to create schedule' };
  }
  return { success: true, schedule: data };
}

export async function apiUpdateSchedule(scheduleId, fields) {
  const response = await apiFetch(`/api/schedules/${scheduleId}`, {
    method: 'PUT',
    body: JSON.stringify(fields),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to update schedule' };
  }
  return { success: true, schedule: data };
}

export async function apiDeleteSchedule(scheduleId) {
  const response = await apiFetch(`/api/schedules/${scheduleId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'Failed to delete schedule' };
  }
  return { success: true };
}

// ══════════════════════════════════════════════════════════════════════════════
// BROADCAST / DELAY ENDPOINT
// ══════════════════════════════════════════════════════════════════════════════

export async function apiSetDelay(delaySeconds) {
  const response = await apiFetch('/smartlight/set-delay', {
    method: 'POST',
    body: JSON.stringify({ delaySeconds }),
  });
  const text = await response.text();
  let data = {};
  try {
    if (text && !text.trim().startsWith('<')) {
      data = JSON.parse(text);
    }
  } catch (e) {}

  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to set delay' };
  }
  return { success: true, ...data };
}


// ══════════════════════════════════════════════════════════════════════════════
// ALERT ENDPOINTS (used as notifications)
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchAlerts(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.append('status', params.status);
  if (params.limit) query.append('limit', String(params.limit));
  const qs = query.toString();
  const response = await apiFetch(`/api/alerts${qs ? `?${qs}` : ''}`);
  if (!response.ok) return [];
  return response.json();
}

export async function apiAcknowledgeAlert(alertId) {
  const response = await apiFetch(`/api/alerts/${alertId}/acknowledge`, {
    method: 'PUT',
  });
  if (!response.ok) return { success: false };
  return { success: true };
}

export async function apiDeleteAlert(alertId) {
  const response = await apiFetch(`/api/alerts/${alertId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const data = await response.json();
    return { success: false, error: data.error || 'Failed to delete alert' };
  }
  return { success: true };
}

export async function apiFetchAlertById(alertId) {
  const response = await apiFetch(`/api/alerts/${alertId}`);
  if (!response.ok) return null;
  return response.json();
}

export async function apiCreateAlert(payload) {
  const response = await apiFetch('/api/alerts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to create alert' };
  }
  return { success: true, alert: data };
}

export async function apiResolveAlert(alertId) {
  const response = await apiFetch(`/api/alerts/${alertId}/resolve`, {
    method: 'PUT',
  });
  if (!response.ok) return { success: false };
  return { success: true };
}



// ══════════════════════════════════════════════════════════════════════════════
// PENDING ACCOUNTS ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchPendingAccounts() {
  const response = await apiFetch('/api/users/pending');
  if (!response.ok) return [];
  return response.json();
}

export async function apiApproveAccount(pendingId) {
  const response = await apiFetch(`/api/users/approve/${pendingId}`, {
    method: 'POST',
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to approve account' };
  }
  return { success: true, message: data.message };
}

export async function apiRejectAccount(pendingId) {
  const response = await apiFetch(`/api/users/reject/${pendingId}`, {
    method: 'DELETE',
  });
  const data = await response.json();
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to reject account' };
  }
  return { success: true, message: data.message };
}

// ══════════════════════════════════════════════════════════════════════════════
// ZONE ALLOTMENT ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchZones(userId = null) {
  const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
  const response = await apiFetch(`/api/zones${qs}`);
  if (!response.ok) return [];
  return response.json();
}

export async function apiFetchUserZones(userId) {
  const response = await apiFetch(`/api/zones/user/${encodeURIComponent(userId)}`);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return { success: false, zones: [], error: data.error || 'Failed to fetch member zones' };
  }
  const zones = await response.json();
  return { success: true, zones: Array.isArray(zones) ? zones : [] };
}

export async function apiAllotZone({ user_id, district, nagarpalika, ward }) {
  const response = await apiFetch('/api/zones', {
    method: 'POST',
    body: JSON.stringify({ user_id, district, nagarpalika, ward }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to allot zone' };
  }
  return { success: true, zone: data };
}

export async function apiDeleteZoneAllotment(zoneId) {
  const response = await apiFetch(`/api/zones/${encodeURIComponent(zoneId)}`, {
    method: 'DELETE',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to remove zone allotment' };
  }
  return { success: true };
}

// ══════════════════════════════════════════════════════════════════════════════
// DISTRICT ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiFetchDistricts() {
  try {
    const response = await apiFetch('/api/districts');
    if (!response.ok) {
      return { success: false, status: response.status, districts: [] };
    }
    const data = await response.json();
    return { success: true, districts: Array.isArray(data) ? data : [] };
  } catch (err) {
    return { success: false, status: 0, districts: [], error: err?.message || 'Network error' };
  }
}

export async function apiCreateDistrict(name, status = 'Active') {
  try {
    const response = await apiFetch('/api/districts', {
      method: 'POST',
      body: JSON.stringify({ name, status }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        error: data.error || 'Failed to create district',
      };
    }
    return { success: true, district: data };
  } catch (err) {
    return { success: false, status: 0, error: err?.message || 'Network error' };
  }
}

export async function apiFetchDistrictLocations() {
  try {
    const response = await apiFetch('/api/districts/locations');
    if (!response.ok) {
      return { success: false, status: response.status, data: null };
    }
    const data = await response.json();
    return { success: true, data };
  } catch (err) {
    return { success: false, status: 0, data: null, error: err?.message || 'Network error' };
  }
}

export async function apiCreateDistrictLocation({ state, district, ward, lat, lng }) {
  try {
    const response = await apiFetch('/api/districts/locations', {
      method: 'POST',
      body: JSON.stringify({ state, district, ward, lat, lng }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        error: data.error || 'Failed to add location',
      };
    }
    return { success: true, data };
  } catch (err) {
    return { success: false, status: 0, error: err?.message || 'Network error' };
  }
}



// ══════════════════════════════════════════════════════════════════════════════
// PASSWORD RESET ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

export async function apiChangePassword(userId, currentPassword, newPassword) {
  try {
    const response = await apiFetch(`/api/users/${userId}/change-password`, {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const text = await response.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch (_) {}
    if (!response.ok) {
      return { success: false, error: data.error || 'Failed to change password' };
    }
    if (data.access_token && data.refresh_token) {
      await storeTokens(data.access_token, data.refresh_token);
    }
    return { success: true, message: data.message || 'Password updated successfully' };
  } catch (err) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function apiFetchSessions() {
  const response = await apiFetch('/api/auth/sessions');
  if (!response.ok) return { sessions: [] };
  return response.json();
}

export async function apiRevokeSession(sessionId) {
  const response = await apiFetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
  return response.ok;
}

export async function apiTerminateAllSessions() {
  const response = await apiFetch('/api/auth/terminate-sessions', {
    method: 'POST',
  });
  if (response.ok) {
    await clearAuthStorage();
    return true;
  }
  return false;
}

export async function apiForgotPassword(email) {
  const response = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.toLowerCase().trim() }),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { success: false, error: `Server error (${response.status}). Invalid response format.` };
  }
  if (!response.ok) {
    return { success: false, error: data.error || 'Failed to process request' };
  }
  return { success: true, message: data.message };
}
