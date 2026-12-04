import React, { createContext, useState, useContext, useEffect, useRef, useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import {
  apiLogin,
  apiRegister,
  apiSendOtp,
  apiVerifyOtp,
  apiLogout,
  apiGetProfile,
  apiUpdateUser,
  apiChangePassword,
  apiDeleteUser,
  apiFetchAlerts,
  apiAcknowledgeAlert,
  apiResolveAlert,
  apiFetchPendingAccounts,
  apiApproveAccount,
  apiRejectAccount,
  apiFetchZones,
  apiFetchUserZones,
  apiAllotZone,
  apiDeleteZoneAllotment,
  apiFetchUsers,
  getStoredUser,
  getRefreshToken,
  storeUser,
  clearAuthStorage,
  apiFetchDevices,
  apiFetchGateways,
  apiCreateGateway,
  apiUpdateGateway,
  apiDeleteGateway,
  apiFetchAllTelemetry,
  apiFetchAllColorState,
  apiFetchAllLightStatus,
  apiControlLight,
  apiUpdateLightLocation,
  apiDeleteLight,
  apiScanQr,
  apiFetchSchedules,
  apiSetDelay,
  setOnAuthFailure,
} from '../services/api';

const AppContext = createContext(undefined);

// ── Alert type → notification shape mapping ───────────────────────────────

const ALERT_TYPE_LABELS = {
  communication_lost: 'Communication Lost',
  lamp_failure: 'Lamp Failure',
  over_temperature: 'Over Temperature',
  under_voltage: 'Under Voltage',
  over_voltage: 'Over Voltage',
  over_current: 'Over Current',
  schedule_failed: 'Schedule Failed',
  device_restart: 'Device Restart',
};

const ALERT_TYPE_TO_NOTIF_TYPE = {
  communication_lost: 'alert',
  lamp_failure: 'alert',
  over_temperature: 'alert',
  under_voltage: 'alert',
  over_voltage: 'alert',
  over_current: 'alert',
  schedule_failed: 'maintenance',
  device_restart: 'install',
};

function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs} hour${diffHrs > 1 ? 's' : ''} ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}

function mapAlertToNotification(alert) {
  return {
    id: String(alert.id),
    title: ALERT_TYPE_LABELS[alert.alert_type] || alert.alert_type,
    message: alert.message,
    time: formatRelativeTime(alert.created_at),
    type: ALERT_TYPE_TO_NOTIF_TYPE[alert.alert_type] || 'alert',
    read: alert.status !== 'active',
    _alertId: alert.id, // keep reference for acknowledge calls
  };
}

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [streetlights, setStreetlights] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [isLoading, setIsLoading] = useState(true); // true while auto-login check runs

  // Global notification state (mapped from backend alerts)
  const [notifications, setNotifications] = useState([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  const pendingStates = useRef({});

  // ── Global Session Expiration Listener ─────────────────────────────────
  useEffect(() => {
    setOnAuthFailure(() => {
      setUser(null);
      setStreetlights([]);
      setNotifications([]);
      setSchedules([]);
    });
  }, []);

  // ── Auto-login on app start ─────────────────────────────────────────────

  useEffect(() => {
    (async () => {
      try {
        const storedRefresh = await getRefreshToken();
        if (!storedRefresh) {
          setIsLoading(false);
          return;
        }
        // Try to get profile with stored token
        const profile = await apiGetProfile();
        if (profile) {
          const mappedUser = mapBackendUserToFrontend(profile);
          setUser(mappedUser);
          await storeUser(mappedUser);
        }
      } catch (err) {
        console.log('Auto-login failed:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // ── Fetch assets when user logs in and poll periodically ──────────────────

  useEffect(() => {
    let interval;
    if (user) {
      refreshAssets();
      fetchNotifications();
      if (user.role === 'User' || user.role === 'SuperAdmin') {
        fetchActiveMembers();
      }

      // Poll every 2 seconds to stay in sync with website/backend changes
      interval = setInterval(() => {
        refreshAssets();
      }, 2000);
    } else {
      pendingStates.current = {};
      setStreetlights([]);
      setNotifications([]);
      setSchedules([]);
      setPendingAccounts([]);
      setActiveMembers([]);
      setZoneAllotments([]);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [user, refreshAssets, fetchNotifications, fetchActiveMembers]);

  // ── Backend user → frontend user mapping ────────────────────────────────

  function mapBackendUserToFrontend(backendUser) {
    // Map backend role enum to frontend display role
    let displayRole = 'Installer';
    if (backendUser.role === 'superadmin' || backendUser.role === 'Superadmin' || backendUser.role === 'SuperAdmin') {
      displayRole = 'SuperAdmin';
    } else if (backendUser.role === 'user' || backendUser.role === 'User') {
      displayRole = 'User';
    } else if (backendUser.role === 'installer' || backendUser.role === 'Installer') {
      displayRole = 'Installer';
    }

    const rawFirstName = backendUser.first_name || backendUser.firstName || '';
    const rawLastName = backendUser.last_name || backendUser.lastName || '';
    let name = `${rawFirstName} ${rawLastName}`.trim();
    if (!name) name = backendUser.username || backendUser.email;

    return {
      ...backendUser,
      id: backendUser.id,
      firstName: rawFirstName,
      lastName: rawLastName,
      name: name,
      username: backendUser.username || backendUser.email,
      email: backendUser.email,
      phone: backendUser.phone || '',
      departmentName: backendUser.departmentName || '',
      avatar: backendUser.avatar || null,
      role: displayRole,
    };
  }

  // ── Asset Fetching (from Backend) ───────────────────────────────────────

  const refreshAssets = useCallback(async () => {
    try {
      // Execute all fetch requests concurrently to minimize refresh time
      const [
        devicesRes,
        gatewaysRes,
        telemetryRes,
        lightStatusRes,
        colorStateRes,
        schedulesRes
      ] = await Promise.allSettled([
        apiFetchDevices(),
        apiFetchGateways(),
        apiFetchAllTelemetry(),
        apiFetchAllLightStatus(),
        apiFetchAllColorState(),
        apiFetchSchedules()
      ]);

      const telemetryMap = telemetryRes.status === 'fulfilled' ? telemetryRes.value : {};
      const lightStatusList = lightStatusRes.status === 'fulfilled' ? lightStatusRes.value : [];
      const colorStateMap = colorStateRes.status === 'fulfilled' ? colorStateRes.value : {};
      const scheduleData = schedulesRes.status === 'fulfilled' ? schedulesRes.value : [];

      // Log non-critical failures
      if (devicesRes.status === 'rejected') console.log('Devices fetch failed (non-critical):', devicesRes.reason);
      if (gatewaysRes.status === 'rejected') console.log('Gateways fetch failed (non-critical):', gatewaysRes.reason);
      if (telemetryRes.status === 'rejected') console.log('Telemetry fetch failed (non-critical):', telemetryRes.reason);
      if (lightStatusRes.status === 'rejected') console.log('Light status fetch failed (non-critical):', lightStatusRes.reason);
      if (colorStateRes.status === 'rejected') console.log('Color state fetch failed (non-critical):', colorStateRes.reason);
      if (schedulesRes.status === 'rejected') console.log('Schedule fetch failed (non-critical):', schedulesRes.reason);

      // Build a lookup for light status by light_id
      const lightStatusById = {};
      if (Array.isArray(lightStatusList)) {
        lightStatusList.forEach(ls => {
          lightStatusById[ls.light_id] = ls;
        });
      }

      setStreetlights(prev => {
        let newGateways = prev.filter(s => s.isGateway);
        let newLights = prev.filter(s => !s.isGateway);

        if (gatewaysRes.status === 'fulfilled') {
          const gateways = gatewaysRes.value;
          newGateways = Array.isArray(gateways) ? gateways.map(gw => {
            const isOnline = Boolean(
              gw.connectionStatus === true ||
              gw.connectionStatus === 1 ||
              gw.connectionStatus === 'on' ||
              gw.connectionStatus === 'ON' ||
              gw.connectionStatus === 'online' ||
              gw.connectionStatus === 'Online'
            );
            return {
              id: `gateway-${gw.id}`,
              dbId: parseInt(gw.id, 10),
              name: gw.name || 'Unnamed Gateway',
              eui: gw.eui || '',
              poleNumber: '',
              latitude: gw.lat || parseFloat(gw.location?.y) || 0,
              longitude: gw.lng || parseFloat(gw.location?.x) || 0,
              location: `Lat: ${(gw.lat || 0).toFixed ? (gw.lat || 0).toFixed(6) : 0}, Lng: ${(gw.lng || 0).toFixed ? (gw.lng || 0).toFixed(6) : 0}`,
              status: isOnline ? 'ON' : 'OFF',
              brightness: isOnline ? '100%' : '0%',
              installer: gw.installedByName || '',
              installedAt: gw.installedAt || gw.createdAt || '',
              lastMaintenance: '',
              tenantId: '0',
              isGateway: true,
              connectionStatus: isOnline ? 'on' : 'off',
              lastSeen: gw.lastSeen || '',
              connectedLights: gw.connectedLights || 0,
              signal: gw.signal || -70,
            };
          }) : [];
        }

        if (devicesRes.status === 'fulfilled') {
          const devices = devicesRes.value;
          newLights = Array.isArray(devices) ? devices.map(device => {
            const ttsId = device.ttsDeviceId || device.id;
            
            // Try to use newly fetched telemetry, fallback to existing state if available to prevent 0 values during intermittent errors
            const existingLight = prev.find(l => !l.isGateway && l.id === (device.id || `light-${device.dbId}`));
            const telemetry = telemetryRes.status === 'fulfilled' ? (telemetryMap[ttsId] || {}) : (existingLight?.telemetry || {});
            
            const lightStatus = lightStatusById[device.dbId] || {};
            const colorInfo = colorStateMap[ttsId] || {};

            // Check if light's assigned gateway is offline
            const lightGateway = newGateways.find(g => 
              (device.gatewayId && (g.dbId === device.gatewayId || g.id === `gateway-${device.gatewayId}`)) || 
              (device.gatewayName && g.name === device.gatewayName) ||
              (device.gatewayEui && g.eui && g.eui.toLowerCase() === device.gatewayEui.toLowerCase())
            );
            const isGatewayOffline = lightGateway ? (lightGateway.connectionStatus === 'off' || lightGateway.connectionStatus === 'OFF') : false;

            const effectiveConnectionStatus = isGatewayOffline ? 'off' : (device.connectionStatus || 'off');
            const isOffline = effectiveConnectionStatus === 'off' || effectiveConnectionStatus === 'offline';

            const rawFault = telemetry.fault_status !== undefined ? telemetry.fault_status : device.faultStatus;
            const normalizedFault = (rawFault === 0 || rawFault === '0' || !rawFault || String(rawFault).toLowerCase() === 'normal' || String(rawFault).toLowerCase() === 'active' || String(rawFault).toLowerCase() === 'ok' || String(rawFault).toLowerCase() === 'false') ? 'Normal' : String(rawFault);

            // Determine brightness from telemetry or light_status
            let brightnessPercent = telemetry.brightness_percent !== undefined
              ? telemetry.brightness_percent
              : (lightStatus.brightness_percent !== undefined ? lightStatus.brightness_percent : 0);

            if (isOffline) {
              brightnessPercent = 0;
            }

            // Raw real device status from hardware telemetry before any pending override
            const rawRealBrightness = brightnessPercent;
            const rawRealStatus = (!isOffline && brightnessPercent > 0) ? 'ON' : 'OFF';

            // Determine ON/OFF status
            let finalStatus = brightnessPercent > 0 ? 'ON' : 'OFF';
            let finalBrightness = `${brightnessPercent}%`;

            const deviceId = device.id || `light-${device.dbId}`;
            const pending = pendingStates.current[deviceId];

            if (pending) {
              // Keep optimistic state for 3.5 seconds to hide momentary network transition without blocking remote changes
              if (Date.now() - pending.timestamp < 3500) {
                finalStatus = pending.status;
                finalBrightness = pending.brightness;
                brightnessPercent = parseInt(pending.brightness, 10);
              } else {
                // Timeout expired
                delete pendingStates.current[deviceId];
              }
            }

            // CRITICAL: If the device is offline, it must strictly be OFF with 0% brightness
            if (isOffline) {
              delete pendingStates.current[deviceId];
              finalStatus = 'OFF';
              finalBrightness = '0%';
              brightnessPercent = 0;
            }

            return {
              id: deviceId,
              dbId: device.dbId,
              name: device.name || `Light ${device.dbId}`,
              eui: device.devEui || device.serialNumber || '',
              gatewayName: device.gatewayName || '',
              gatewayId: device.gatewayId || null,
              poleNumber: device.poleNumber || '',
              latitude: device.lat || 0,
              longitude: device.lng || 0,
              location: device.lat && device.lng
                ? `Lat: ${parseFloat(device.lat).toFixed(6)}, Lng: ${parseFloat(device.lng).toFixed(6)}`
                : '',
              status: finalStatus,
              brightness: finalBrightness,
              realStatus: rawRealStatus,
              realBrightness: `${rawRealBrightness}%`,
              installer: device.installedByName || device.installedBy || '',
              installedAt: device.createdAt || '',
              lastMaintenance: '',
              tenantId: '1',
              ttsDeviceId: ttsId,
              isGateway: false,
              connectionStatus: isOffline ? 'off' : 'on',
              faultStatus: normalizedFault,
              lastSeenTime: device.lastSeenTime || '',
              totalPowerSavedKwh: parseFloat(telemetry.total_power_saved_kwh ?? device.totalPowerSavedKwh ?? lightStatus.total_power_saved_kwh ?? 0) || 0,
              ledMode: lightStatus.led_mode || colorInfo.color || 'white',
              telemetry: {
                input_voltage_V: telemetry.input_voltage_V || '0',
                input_current_mA: telemetry.input_current_mA || '0',
                input_power_W: telemetry.input_power_W || '0',
                input_frequency_Hz: telemetry.input_frequency_Hz || '0',
                internal_temp_C: telemetry.internal_temp_C || '0',
                power_factor: telemetry.power_factor || '0',
                fault_status: normalizedFault,
                led_power_W: telemetry.led_power_W || '0',
                output_current_mA: telemetry.output_current_mA || '0',
                output_voltage_V: telemetry.output_voltage_V || '0',
                brightness_percent: brightnessPercent,
                lamp_on_time_hours: telemetry.lamp_on_time_hours || telemetry.lampOnTime || device.lamp_on_time_hours || device.lampOnTime || '0',
                operating_time_hours: telemetry.operating_time_hours || telemetry.operatingTime || telemetry.operating_time || device.operating_time_hours || device.operatingTime || device.operating_time || '0',
                total_power_saved_kwh: parseFloat(telemetry.total_power_saved_kwh ?? device.totalPowerSavedKwh ?? lightStatus.total_power_saved_kwh ?? 0) || 0,
                rssi: telemetry.rssi || 0,
                snr: telemetry.snr || 0,
                lastUpdated: telemetry.ts ? new Date(telemetry.ts).toISOString() : (telemetry.lastUpdated || ''),
              },
            };
          }) : [];
        }

        return [...newGateways, ...newLights];
      });

      // Map schedules
      if (schedulesRes.status === 'fulfilled') {
        if (Array.isArray(scheduleData)) {
          const mappedSchedules = scheduleData.map(s => ({
            id: String(s.id),
            dbId: s.id,
            onTime: s.start_time,
            offTime: s.stop_time,
            repeat: s.is_periodic === 'daily' ? 'Daily' : (s.is_periodic === 'custom' ? 'Custom' : 'Weekly'),
            isActive: !!s.is_active,
            brightness: s.brightness || 100,
            daysOfWeek: s.days_of_week ? (typeof s.days_of_week === 'string' ? JSON.parse(s.days_of_week) : s.days_of_week) : [0, 1, 2, 3, 4, 5, 6],
            isGlobal: true,
            lightId: s.light,
          }));
          setSchedules(mappedSchedules);
        }
      }

    } catch (error) {
      console.log('Error fetching assets:', error);
    }
  }, []);

  // ── Notifications (from alerts) ─────────────────────────────────────────

  const fetchNotifications = useCallback(async () => {
    try {
      const alerts = await apiFetchAlerts({ limit: 50 });
      if (Array.isArray(alerts)) {
        setNotifications(alerts.map(mapAlertToNotification));
      }
    } catch (err) {
      console.log('Error fetching alerts:', err);
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    // Optimistic update
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    // Acknowledge all active alerts in backend
    const activeNotifs = notifications.filter(n => !n.read);
    for (const n of activeNotifs) {
      await apiAcknowledgeAlert(n._alertId);
    }
  }, [notifications]);

  const markNotificationAsRead = useCallback(async (id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    const notif = notifications.find(n => n.id === id);
    if (notif?._alertId) {
      await apiAcknowledgeAlert(notif._alertId);
    }
  }, [notifications]);

  // ── Auth ─────────────────────────────────────────────────────────────────

  const sendOtp = async (email) => {
    return await apiSendOtp(email);
  };

  const verifyOtp = async (email, otp, type = 'register') => {
    return await apiVerifyOtp(email, otp, type);
  };

  const registerUser = async (firstName, lastName, username, email, phone, departmentName, password, role, parentEmail) => {
    // Map frontend role to backend enum
    let backendRole = role || 'user';

    const result = await apiRegister({
      email: email.toLowerCase().trim(),
      password,
      username: username.toLowerCase().trim(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: phone.trim(),
      role: backendRole,
      parent_email: parentEmail ? parentEmail.toLowerCase().trim() : undefined,
    });

    if (result.success) {
      return { success: true, pending: true, message: result.message };
    }
    return { success: false, error: result.error };
  };

  const loginUser = async (loginId, password) => {
    try {
      const result = await apiLogin(loginId, password);
      if (result.success) {
        pendingStates.current = {};
        setStreetlights([]);
        setNotifications([]);
        setSchedules([]);
        const mappedUser = mapBackendUserToFrontend(result.user);
        setUser(mappedUser);
        return { success: true };
      }
      return {
        success: false,
        error: result.error || 'Invalid username/phone or password.',
      };
    } catch (error) {
      return {
        success: false,
        error: error?.message || 'Unable to connect to the backend server.',
      };
    }
  };

  const logout = async () => {
    await apiLogout();
    pendingStates.current = {};
    setUser(null);
    setStreetlights([]);
    setNotifications([]);
    setSchedules([]);
    setPendingAccounts([]);
    setActiveMembers([]);
    setZoneAllotments([]);
  };

  const deleteUserAccount = async (username) => {
    if (!user?.id) return;
    const result = await apiDeleteUser(user.id, true); // isSelf = true
    if (result.success) {
      pendingStates.current = {};
      setUser(null);
      setStreetlights([]);
      setNotifications([]);
      setSchedules([]);
      setPendingAccounts([]);
      setActiveMembers([]);
      setZoneAllotments([]);
    } else {
      Alert.alert('Error', result.error || 'Failed to delete account');
    }
  };

  const updateUser = async (updatedDetails) => {
    if (!user?.id) return;
    const backendFields = {};
    if (updatedDetails.firstName !== undefined) backendFields.first_name = updatedDetails.firstName;
    if (updatedDetails.lastName !== undefined) backendFields.last_name = updatedDetails.lastName;
    if (updatedDetails.username !== undefined) backendFields.username = updatedDetails.username;
    if (updatedDetails.phone !== undefined) backendFields.phone = updatedDetails.phone;
    if (updatedDetails.email !== undefined) backendFields.email = updatedDetails.email;
    if (updatedDetails.password !== undefined) backendFields.password = updatedDetails.password;

    if (Object.keys(backendFields).length > 0) {
      const result = await apiUpdateUser(user.id, backendFields);
      if (!result.success) {
        Alert.alert('Error', result.error || 'Failed to update profile');
        return;
      }
    }

    setUser(prev => {
      if (!prev) return null;
      const updated = { ...prev, ...updatedDetails };
      if (updatedDetails.firstName || updatedDetails.lastName) {
        updated.name = `${updated.firstName} ${updated.lastName}`.trim();
      }
      storeUser(updated); // persist locally
      return updated;
    });
  };

  const changePassword = async (currentPassword, newPassword) => {
    if (!user?.id) return { success: false, error: 'Not authenticated' };
    return await apiChangePassword(user.id, currentPassword, newPassword);
  };

  // ── Streetlight / Gateway CRUD (Backend-connected) ─────────────────────

  const addStreetlight = async (params) => {
    if (!params || typeof params !== 'object') return null;

    const { name, eui, latitude, longitude, isGateway } = params;

    if (isGateway) {
      const result = await apiCreateGateway({
        eui: eui || '',
        name: name || 'Unnamed Gateway',
        latitude: latitude || 0,
        longitude: longitude || 0,
        installed_by: user?.id || null,
      });

      if (result.success) {
        // Refresh to pick up the new gateway
        await refreshAssets();
        return result.gateway?.id || 'new';
      } else {
        Alert.alert('Error', result.error || 'Failed to create gateway');
        return null;
      }
    }

    // For non-gateway lights, the QR scan flow handles creation
    console.warn('Adding regular lights is handled via the QR scan flow.');
    return null;
  };

  const toggleStreetlight = async (id) => {
    const light = streetlights.find(s => s.id === id);
    if (!light || light.isGateway) return;

    const isCurrentlyOn = light.status === 'ON';
    const method = isCurrentlyOn ? 'powerOff' : 'powerOn';
    const nextStatus = isCurrentlyOn ? 'OFF' : 'ON';
    const nextBrightness = nextStatus === 'ON' ? '100%' : '0%';

    pendingStates.current[id] = { status: nextStatus, brightness: nextBrightness, timestamp: Date.now() };

    // Optimistic local update
    setStreetlights(prev =>
      prev.map(s => s.id === id ? { ...s, status: nextStatus, brightness: nextBrightness } : s)
    );

    // Send command to backend
    const ttsId = light.ttsDeviceId || light.id;
    const result = await apiControlLight(ttsId, method);
    if (!result.success) {
      // Revert on failure
      delete pendingStates.current[id];
      setStreetlights(prev =>
        prev.map(s => s.id === id ? { ...s, status: light.status, brightness: light.brightness } : s)
      );
      console.log('Toggle failed:', result.error);
      return false;
    } else {
      // Immediately refresh to sync with backend
      refreshAssets();
      return true;
    }
  };

  const updateStreetlightBrightness = async (id, brightness, skipApiCall = false) => {
    const light = streetlights.find(s => s.id === id);
    if (!light || light.isGateway) return true;

    const value = parseInt(brightness, 10);
    const targetStatus = value > 0 ? 'ON' : 'OFF';
    const targetBrightness = `${value}%`;

    pendingStates.current[id] = { status: targetStatus, brightness: targetBrightness, timestamp: Date.now() };

    // Optimistic local update
    setStreetlights(prev =>
      prev.map(s => {
        if (s.id === id) {
          return { ...s, brightness: targetBrightness, status: targetStatus };
        }
        return s;
      })
    );

    if (skipApiCall) return true;

    // Send setDimming command to backend
    const ttsId = light.ttsDeviceId || light.id;
    const result = await apiControlLight(ttsId, 'setDimming', value);
    if (!result.success) {
      delete pendingStates.current[id];
      console.log('Brightness update failed:', result.error);
      return false;
    } else {
      // Immediately refresh to sync with backend
      refreshAssets();
    }
    return true;
  };

  const updateStreetlightLocation = async (id, latitude, longitude) => {
    const light = streetlights.find(s => s.id === id);
    if (!light) return false;

    const result = await apiUpdateLightLocation(light.dbId, latitude, longitude);
    if (result.success) {
      setStreetlights(prev =>
        prev.map(s => {
          if (s.id === id) {
            return {
              ...s,
              latitude,
              longitude,
              location: `Lat: ${latitude.toFixed(6)}, Lng: ${longitude.toFixed(6)}`,
            };
          }
          return s;
        })
      );
      return true;
    }
    return false;
  };

  const scanQrAndUpdateLocation = async ({ qr_code, latitude, longitude, pole_number, name, gateway_id, light_id }) => {
    const payload = {
      qr_code,
      latitude,
      longitude,
      pole_number,
      name,
      installer_id: user?.id,
      user_id: user?.id,
      gateway: gateway_id,
      light_id,
    };
    const result = await apiScanQr(payload);
    if (result.success) {
      // Refresh assets to pick up the updated device
      await refreshAssets();
      return true;
    }
    return false;
  };

  const updateGatewayDetails = async (id, fields) => {
    const gateway = streetlights.find(s => s.id === id && s.isGateway);
    if (!gateway) return false;

    const result = await apiUpdateGateway(gateway.dbId, fields);
    if (result.success) {
      setStreetlights(prev =>
        prev.map(s => {
          if (s.id === id) {
            return {
              ...s,
              ...fields,
              location: fields.latitude && fields.longitude 
                ? `Lat: ${fields.latitude.toFixed(6)}, Lng: ${fields.longitude.toFixed(6)}`
                : s.location,
            };
          }
          return s;
        })
      );
      return true;
    }
    return false;
  };

  const deleteStreetlight = async (id) => {
    const light = streetlights.find(s => s.id === id);
    if (!light) return;

    const targetDbId = light.dbId || (typeof light.id === 'number' ? light.id : parseInt(String(light.id).replace(/\D/g, ''), 10));

    if (light.isGateway) {
      const result = await apiDeleteGateway(targetDbId);
      if (result.success) {
        setStreetlights(prev => prev.filter(s => s.id !== id));
      } else {
        if (result.error && (
          result.error.toLowerCase().includes('authorization') ||
          result.error.toLowerCase().includes('token') ||
          result.error.toLowerCase().includes('session')
        )) {
          Alert.alert(
            'Session Expired',
            'Your session has expired. Please log in again to continue.',
            [{ text: 'OK', onPress: () => logout() }]
          );
          return;
        }
        Alert.alert('Error', result.error || 'Failed to delete gateway');
      }
    } else {
      const result = await apiDeleteLight(targetDbId);
      if (result.success) {
        setStreetlights(prev => prev.filter(s => s.id !== id));
      } else {
        if (result.error && (
          result.error.toLowerCase().includes('authorization') ||
          result.error.toLowerCase().includes('token') ||
          result.error.toLowerCase().includes('session')
        )) {
          Alert.alert(
            'Session Expired',
            'Your session has expired. Please log in again to continue.',
            [{ text: 'OK', onPress: () => logout() }]
          );
          return;
        }
        Alert.alert('Error', result.error || 'Failed to delete light');
      }
    }
  };

  const toggleAllLights = async (lightType, targetStatus) => {
    const lights = streetlights.filter(s => !s.isGateway);
    if (lights.length === 0) return;

    const isWarm = lightType === 'warm' || lightType === 'Warm';
    const colorMethod = isWarm ? 'setWarmLight' : 'setWhiteLight';
    const normalizedColor = isWarm ? 'warm' : 'white';

    if (targetStatus === 'ON') {
      // ONLY online lights turn ON!
      const onlineLights = lights.filter(s => s.connectionStatus === 'on' || s.connectionStatus === 'ON');
      if (onlineLights.length === 0) return;

      // Optimistically set pendingStates ONLY for online lights
      onlineLights.forEach(l => {
        pendingStates.current[l.id] = { status: 'ON', brightness: '100%', timestamp: Date.now() };
      });

      // Clear any pending state for offline lights so they never show ON
      lights.filter(s => s.connectionStatus !== 'on' && s.connectionStatus !== 'ON').forEach(l => {
        delete pendingStates.current[l.id];
      });

      // Optimistic local update: online lights -> ON, 100%, normalizedColor; offline lights -> OFF, 0%
      setStreetlights(prev => prev.map(s => {
        if (!s.isGateway) {
          const isOnline = s.connectionStatus === 'on' || s.connectionStatus === 'ON';
          if (isOnline) {
            return { ...s, status: 'ON', brightness: '100%', ledMode: normalizedColor };
          }
          return { ...s, status: 'OFF', brightness: '0%' };
        }
        return s;
      }));

      // Send commands to backend ONLY for online lights
      for (const light of onlineLights) {
        const ttsId = light.ttsDeviceId || light.id;
        try {
          const result = await apiControlLight(ttsId, 'powerOn');
          if (result && !result.success) {
            delete pendingStates.current[light.id];
          }
          // Also set the light type (warm/white) so all online lights match
          await apiControlLight(ttsId, colorMethod);
        } catch (err) {
          delete pendingStates.current[light.id];
          console.log(`Failed to send powerOn/${colorMethod} to ${ttsId}:`, err);
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } else {
      // Turn All OFF: All lights turn OFF
      lights.forEach(l => {
        pendingStates.current[l.id] = { status: 'OFF', brightness: '0%', timestamp: Date.now() };
      });

      setStreetlights(prev => prev.map(s => {
        if (!s.isGateway) {
          return { ...s, status: 'OFF', brightness: '0%' };
        }
        return s;
      }));

      const onlineLights = lights.filter(s => s.connectionStatus === 'on' || s.connectionStatus === 'ON');
      for (const light of onlineLights) {
        const ttsId = light.ttsDeviceId || light.id;
        try {
          const result = await apiControlLight(ttsId, 'powerOff');
          if (result && !result.success) {
            delete pendingStates.current[light.id];
          }
        } catch (err) {
          delete pendingStates.current[light.id];
          console.log(`Failed to send powerOff to ${ttsId}:`, err);
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }

    refreshAssets();
  };

  const updateAllLightsBrightness = async (lightType, brightness) => {
    const lights = streetlights.filter(s => !s.isGateway);
    if (lights.length === 0) return false;

    const value = parseInt(brightness, 10);
    const targetStatus = value > 0 ? 'ON' : 'OFF';
    const nextBrightness = `${value}%`;

    const onlineLights = lights.filter(s => s.connectionStatus === 'on' || s.connectionStatus === 'ON');

    if (value > 0) {
      // Only online lights receive brightness > 0
      onlineLights.forEach(l => {
        pendingStates.current[l.id] = { status: targetStatus, brightness: nextBrightness, timestamp: Date.now() };
      });

      setStreetlights(prev => prev.map(s => {
        if (!s.isGateway) {
          const isOnline = s.connectionStatus === 'on' || s.connectionStatus === 'ON';
          if (isOnline) {
            return { ...s, brightness: nextBrightness, status: targetStatus };
          }
          return { ...s, brightness: '0%', status: 'OFF' };
        }
        return s;
      }));

      for (const light of onlineLights) {
        const ttsId = light.ttsDeviceId || light.id;
        try {
          const result = await apiControlLight(ttsId, 'setDimming', value);
          if (result && !result.success) {
            delete pendingStates.current[light.id];
          }
        } catch (err) {
          delete pendingStates.current[light.id];
          console.log(`Failed to set brightness for ${ttsId}:`, err);
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } else {
      // 0%: Turn off all
      lights.forEach(l => {
        pendingStates.current[l.id] = { status: 'OFF', brightness: '0%', timestamp: Date.now() };
      });

      setStreetlights(prev => prev.map(s => {
        if (!s.isGateway) {
          return { ...s, brightness: '0%', status: 'OFF' };
        }
        return s;
      }));

      for (const light of onlineLights) {
        const ttsId = light.ttsDeviceId || light.id;
        try {
          const result = await apiControlLight(ttsId, 'setDimming', 0);
          if (result && !result.success) {
            delete pendingStates.current[light.id];
          }
        } catch (err) {
          delete pendingStates.current[light.id];
          console.log(`Failed to set brightness for ${ttsId}:`, err);
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }

    refreshAssets();
    return true;
  };

  const changeLightColor = async (id, color) => {
    const light = streetlights.find(s => s.id === id);
    if (!light || light.isGateway) return;

    const isWarm = color === 'warm' || color === 'Warm';
    const method = isWarm ? 'setWarmLight' : 'setWhiteLight';
    const normalizedColor = isWarm ? 'warm' : 'white';
    const ttsId = light.ttsDeviceId || light.id;

    // Optimistically update light color in local state
    setStreetlights(prev =>
      prev.map(s => s.id === id ? { ...s, ledMode: normalizedColor } : s)
    );

    const result = await apiControlLight(ttsId, method);
    if (!result.success) {
      console.log('Color change failed:', result.error);
    } else {
      refreshAssets();
    }
  };

  const changeAllLightsColor = async (color) => {
    const lights = streetlights.filter(s => !s.isGateway);
    if (lights.length === 0) return false;

    const isWarm = color === 'warm' || color === 'Warm';
    const method = isWarm ? 'setWarmLight' : 'setWhiteLight';
    const normalizedColor = isWarm ? 'warm' : 'white';

    // Optimistically update all lights in local state
    setStreetlights(prev =>
      prev.map(s => {
        if (!s.isGateway) {
          return { ...s, ledMode: normalizedColor };
        }
        return s;
      })
    );

    const onlineLights = lights.filter(s => s.connectionStatus === 'on' || s.connectionStatus === 'ON');
    for (const light of onlineLights) {
      const ttsId = light.ttsDeviceId || light.id;
      try {
        await apiControlLight(ttsId, method);
      } catch (err) {
        console.log(`Failed to set color ${method} for ${ttsId}:`, err);
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    refreshAssets();
    return true;
  };

  // ── Pending Accounts Management ─────────────────────────────────────────

  const [pendingAccounts, setPendingAccounts] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [zoneAllotments, setZoneAllotments] = useState([]);

  const fetchPendingAccounts = useCallback(async () => {
    try {
      const data = await apiFetchPendingAccounts();
      if (Array.isArray(data)) {
        setPendingAccounts(data);
      }
    } catch (err) {
      console.log('Error fetching pending accounts:', err);
    }
  }, []);

  const fetchActiveMembers = useCallback(async () => {
    try {
      const data = await apiFetchUsers();
      if (Array.isArray(data)) {
        setActiveMembers(data);
      }
    } catch (err) {
      console.log('Error fetching active members:', err);
    }
  }, []);

  const fetchZoneAllotments = useCallback(async () => {
    try {
      const data = await apiFetchZones();
      if (Array.isArray(data)) {
        setZoneAllotments(data);
      }
    } catch (err) {
      console.log('Error fetching zone allotments:', err);
    }
  }, []);

  const fetchMemberZones = useCallback(async (userId) => {
    try {
      return await apiFetchUserZones(userId);
    } catch (err) {
      console.log('Error fetching member zones:', err);
      return { success: false, zones: [], error: 'Failed to fetch member zones' };
    }
  }, []);

  const allotZone = useCallback(async (payload) => {
    const result = await apiAllotZone(payload);
    if (result.success && result.zone) {
      setZoneAllotments(prev => [result.zone, ...prev]);
      return { success: true, zone: result.zone };
    }
    return { success: false, error: result.error };
  }, []);

  const removeZoneAllotment = useCallback(async (zoneId) => {
    const result = await apiDeleteZoneAllotment(zoneId);
    if (result.success) {
      setZoneAllotments(prev => prev.filter(z => z.id !== zoneId));
      return { success: true };
    }
    return { success: false, error: result.error };
  }, []);

  const removeMember = useCallback(async (userId) => {
    const result = await apiDeleteUser(userId, false);
    if (result.success) {
      setActiveMembers(prev => prev.filter(m => m.id !== userId));
      return { success: true };
    }
    return { success: false, error: result.error };
  }, []);

  const approveAccount = useCallback(async (pendingId) => {
    const result = await apiApproveAccount(pendingId);
    if (result.success) {
      setPendingAccounts(prev => prev.filter(a => a.id !== pendingId));
      fetchActiveMembers(); // refresh active members
      return { success: true };
    }
    return { success: false, error: result.error };
  }, []);

  const rejectAccount = useCallback(async (pendingId) => {
    const result = await apiRejectAccount(pendingId);
    if (result.success) {
      setPendingAccounts(prev => prev.filter(a => a.id !== pendingId));
      return { success: true };
    }
    return { success: false, error: result.error };
  }, []);

  // ── Resolve Alert ──────────────────────────────────────────────────────

  const resolveNotification = useCallback(async (id) => {
    const notif = notifications.find(n => n.id === id);
    if (notif?._alertId) {
      const result = await apiResolveAlert(notif._alertId);
      if (result.success) {
        setNotifications(prev => prev.filter(n => n.id !== id));
      }
      return result;
    }
    return { success: false };
  }, [notifications]);

  const filteredStreetlights = useMemo(() => {
    return streetlights;
  }, [streetlights]);

  return (
    <AppContext.Provider
      value={{
        user,
        streetlights: filteredStreetlights,
        isLoading,
        schedules,
        setSchedules,
        registerUser,
        sendOtp,
        verifyOtp,
        loginUser,
        logout,
        deleteUserAccount,
        updateUser,
        changePassword,
        addStreetlight,
        toggleStreetlight,
        updateStreetlightBrightness,
        updateStreetlightLocation,
        scanQrAndUpdateLocation,
        deleteStreetlight,
        updateGatewayDetails,
        refreshAssets,
        notifications,
        markAllNotificationsAsRead,
        markNotificationAsRead,
        resolveNotification,
        notificationsEnabled,
        setNotificationsEnabled,
        toggleAllLights,
        updateAllLightsBrightness,
        changeLightColor,
        changeAllLightsColor,
        pendingAccounts,
        fetchPendingAccounts,
        approveAccount,
        rejectAccount,
        activeMembers,
        fetchActiveMembers,
        removeMember,
        zoneAllotments,
        fetchZoneAllotments,
        fetchMemberZones,
        allotZone,
        removeZoneAllotment,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
