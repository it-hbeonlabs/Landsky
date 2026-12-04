/**
 * Device Routes — reads device info from the lights DB table.
 */

const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { buildLightScopeCondition, canAccessLightRecord, hasDangerousContent } = require("../utils/security");

router.use(authenticate);

function formatDeviceRow(row) {
  const isGatewayOnline = row.gateway_id
    ? Boolean(
        row.gateway_connection_status === 1 ||
          row.gateway_connection_status === true ||
          row.gateway_connection_status === "on" ||
          row.gateway_connection_status === "ON" ||
          row.gateway_connection_status === "online" ||
          row.gateway_connection_status === "Online"
      )
    : true;

  const effectiveConnectionStatus = !isGatewayOnline ? "off" : row.connection_status || "off";

  return {
    id: row.name || `light-${row.id}`,
    name: row.name || `Light ${row.id}`,
    description: "",
    devEui: row.serial_number || "",
    joinEui: "",
    address: "",
    lat: parseFloat(row.latitude) || 0,
    lng: parseFloat(row.longitude) || 0,
    chirpstackDeviceId: row.name || `light-${row.id}`,
    ttsDeviceId: row.name || `light-${row.id}`,
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || "",
    dbId: row.id,
    serialNumber: row.serial_number,
    poleNumber: row.pole_number,
    connectionStatus: effectiveConnectionStatus,
    faultStatus: row.fault_status,
    lastSeenTime: row.last_seen_time,
    totalPowerSavedKwh: parseFloat(row.total_power_saved_kwh) || 0,
    gatewayId: row.gateway_id,
    gatewayEui: row.gateway_eui,
    gatewayName: row.gateway_name,
    installedBy: row.installer,
    installedByName: row.installer_name || "",
  };
}

/**
 * GET /api/devices
 */
router.get("/", async (req, res) => {
  try {
    let query = `
      SELECT l.*,
             g.name AS gateway_name,
             g.eui AS gateway_eui,
             g.connection_status AS gateway_connection_status,
             inst.username AS installer_name,
             ls.brightness_percent,
             ls.led_mode,
             ls.relay_state,
             ls.total_power_saved_kwh
      FROM lights l
      LEFT JOIN light_status ls ON ls.light_id = l.id
      LEFT JOIN gateways g ON l.gateway_id = g.id
      LEFT JOIN users inst ON inst.id = l.installer
    `;
    const values = [];

    if (req.user.role !== "superadmin") {
      if (req.user.role !== "user" && req.user.role !== "installer") {
        return res.status(403).json({ error: "Insufficient permissions" });
      }
      const scope = buildLightScopeCondition(req.user, "l", "inst");
      query += ` WHERE ${scope.clause}`;
      values.push(...scope.params);
    }

    query += " ORDER BY l.id";
    const [rows] = await pool.query(query, values);

    res.json(rows.map(formatDeviceRow));
  } catch (err) {
    console.error("❌ Error listing devices:", err.message);
    res.status(500).json({ error: "Failed to fetch devices from database" });
  }
});

/**
 * GET /api/devices/:deviceId
 */
router.get("/:deviceId", async (req, res) => {
  const deviceId = String(req.params.deviceId || "").trim();
  if (!deviceId || deviceId.length > 100 || hasDangerousContent(deviceId)) {
    return res.status(400).json({ error: "Invalid device ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT l.*,
              g.name AS gateway_name,
              g.eui AS gateway_eui,
              g.connection_status AS gateway_connection_status,
              inst.username AS installer_name,
              inst.parent_id AS installer_parent_id,
              ls.brightness_percent,
              ls.led_mode,
              ls.relay_state,
              ls.total_power_saved_kwh
       FROM lights l
       LEFT JOIN light_status ls ON ls.light_id = l.id
       LEFT JOIN gateways g ON l.gateway_id = g.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.name = ?`,
      [deviceId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Device not found" });
    }

    const row = rows[0];
    if (!canAccessLightRecord(req.user, row)) {
      return res.status(403).json({ error: "Not authorized to access this device" });
    }

    res.json(formatDeviceRow(row));
  } catch (err) {
    console.error("❌ Error getting device:", err.message);
    res.status(500).json({ error: "Failed to fetch device from database" });
  }
});

module.exports = router;
