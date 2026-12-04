/**
 * Control Routes — handles authenticated streetlight control commands.
 */

const express = require("express");
const router = express.Router();
const { sendDownlink } = require("../services/chirpstackApiService");
const { setTargetCommand } = require("../services/commandStore");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { updateTelemetry, getTelemetry } = require("../services/telemetryStore");
const { broadcastEvent } = require("../services/eventService");
const {
  parsePositiveInt,
  buildLightScopeCondition,
  canAccessLightRecord,
  hasDangerousContent,
} = require("../utils/security");

function encodeBrightness(level) {
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  return clamped.toString(16).padStart(2, "0").toUpperCase();
}

const POWER_ON_HEX = "64";
const POWER_OFF_HEX = "00";
const WARM_LIGHT_HEX = "6F";
const WHITE_LIGHT_HEX = "70";

async function logAction(deviceId, action, dimValue, color = null) {
  try {
    const clean = String(deviceId).replace(/-/g, "");
    const numericId = parsePositiveInt(deviceId);
    const [rows] = await pool.query(
      numericId
        ? "SELECT id FROM lights WHERE name = ? OR id = ? OR REPLACE(name, '-', '') = ? LIMIT 1"
        : "SELECT id FROM lights WHERE name = ? OR REPLACE(name, '-', '') = ? LIMIT 1",
      numericId ? [deviceId, numericId, clean] : [deviceId, clean]
    );

    if (rows.length === 0) return;

    const lightId = rows[0].id;
    const [existing] = await pool.query("SELECT id FROM light_action_logs WHERE light_id = ?", [lightId]);
    if (existing.length > 0) {
      await pool.query(
        "UPDATE light_action_logs SET action = ?, dim_value = COALESCE(?, dim_value), color = COALESCE(?, color), created_at = CURRENT_TIMESTAMP WHERE light_id = ?",
        [action, dimValue, color, lightId]
      );
    } else {
      await pool.query(
        "INSERT INTO light_action_logs (light_id, action, dim_value, color) VALUES (?, ?, ?, ?)",
        [lightId, action, dimValue, color]
      );
    }
  } catch (err) {
    console.error(`⚠️ Failed to log action for ${deviceId}:`, err.message);
  }
}

/**
 * POST /smartlight/control
 */
router.post("/control", authenticate, async (req, res) => {
  const { device_id, method, value } = req.body || {};

  if (!device_id || typeof device_id !== "string" || !method || typeof method !== "string") {
    return res.status(400).json({ error: "device_id and method are required" });
  }

  const cleanDeviceId = device_id.trim();
  if (cleanDeviceId.length > 100 || hasDangerousContent(cleanDeviceId)) {
    return res.status(400).json({ error: "Invalid device_id format" });
  }

  let hexPayload;
  let dimValue = null;
  let colorValue = null;

  switch (method) {
    case "setDimming": {
      const num = value === undefined || value === null ? 0 : Number(value);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        return res.status(400).json({ error: "Dimming value must be between 0 and 100" });
      }
      hexPayload = encodeBrightness(num);
      dimValue = Math.round(num);
      break;
    }
    case "setMaxCurrent": {
      const num = value === undefined || value === null ? 100 : Number(value);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        return res.status(400).json({ error: "Max current value must be between 0 and 100" });
      }
      hexPayload = encodeBrightness(num);
      dimValue = Math.round(num);
      break;
    }
    case "powerOn":
      hexPayload = POWER_ON_HEX;
      dimValue = 100;
      break;
    case "powerOff":
      hexPayload = POWER_OFF_HEX;
      dimValue = 0;
      break;
    case "resetDriver":
      hexPayload = POWER_OFF_HEX;
      dimValue = 0;
      break;
    case "setWarmLight":
      hexPayload = WARM_LIGHT_HEX;
      colorValue = "warm";
      break;
    case "setWhiteLight":
      hexPayload = WHITE_LIGHT_HEX;
      colorValue = "white";
      break;
    default:
      return res.status(400).json({ error: "Unsupported control method" });
  }

  let lightId = null;
  let lightName = cleanDeviceId;
  let isLightOnline = false;

  try {
    const numericId = parsePositiveInt(cleanDeviceId);
    const [rows] = await pool.query(
      numericId
        ? `SELECT l.id, l.name, l.installer, l.user_id, inst.parent_id AS installer_parent_id, l.connection_status, l.gateway_id,
                  g.connection_status AS gateway_connection_status
           FROM lights l
           LEFT JOIN gateways g ON l.gateway_id = g.id
           LEFT JOIN users inst ON inst.id = l.installer
           WHERE l.name = ? OR l.id = ? OR REPLACE(l.name, '-', '') = ? LIMIT 1`
        : `SELECT l.id, l.name, l.installer, l.user_id, inst.parent_id AS installer_parent_id, l.connection_status, l.gateway_id,
                  g.connection_status AS gateway_connection_status
           FROM lights l
           LEFT JOIN gateways g ON l.gateway_id = g.id
           LEFT JOIN users inst ON inst.id = l.installer
           WHERE l.name = ? OR REPLACE(l.name, '-', '') = ? LIMIT 1`,
      numericId
        ? [cleanDeviceId, numericId, cleanDeviceId.replace(/-/g, "")]
        : [cleanDeviceId, cleanDeviceId.replace(/-/g, "")]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Device not found" });
    }

    if (!canAccessLightRecord(req.user, rows[0])) {
      return res.status(403).json({ error: "Not authorized to control this device" });
    }

    lightId = rows[0].id;
    lightName = rows[0].name || cleanDeviceId;
    const isGatewayOnline = rows[0].gateway_id
      ? Boolean(
          rows[0].gateway_connection_status === 1 ||
            rows[0].gateway_connection_status === true ||
            rows[0].gateway_connection_status === "on" ||
            rows[0].gateway_connection_status === "ON" ||
            rows[0].gateway_connection_status === "online" ||
            rows[0].gateway_connection_status === "Online"
        )
      : true;
    isLightOnline =
      isGatewayOnline &&
      Boolean(
        rows[0].connection_status === "on" ||
          rows[0].connection_status === "ON" ||
          rows[0].connection_status === 1 ||
          rows[0].connection_status === true
      );
  } catch (lookupErr) {
    console.error("DB lookup error for light:", lookupErr.message);
    return res.status(500).json({ error: "Failed to verify device" });
  }

  if (!isLightOnline && dimValue !== null && dimValue > 0) {
    if (lightId) {
      try {
        await pool.query(
          "UPDATE light_status SET brightness_percent = 0, relay_state = 'open' WHERE light_id = ?",
          [lightId]
        );
      } catch (_) {}
    }
    return res.json({
      ok: true,
      device_id: cleanDeviceId,
      method,
      skipped: "device_offline",
      brightness_percent: 0,
      relay_state: "open",
      message: "Device is offline. Cannot turn ON.",
    });
  }

  try {
    await sendDownlink(cleanDeviceId, hexPayload, 1);

    if (lightId) {
      try {
        if (dimValue !== null) {
          const relayState = dimValue > 0 ? "closed" : "open";
          await pool.query(
            `INSERT INTO light_status (light_id, brightness_percent, relay_state)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
               brightness_percent = ?,
               relay_state = ?`,
            [lightId, dimValue, relayState, dimValue, relayState]
          );

          await pool.query(
            `UPDATE lights SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [lightId]
          );
        }

        if (colorValue !== null) {
          const ledMode = colorValue === "warm" ? "yellow" : "white";
          await pool.query(
            `INSERT INTO light_status (light_id, led_mode)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE led_mode = ?`,
            [lightId, ledMode, ledMode]
          );
        }
      } catch (dbErr) {
        console.error("❌ Failed to update light_status in DB:", dbErr.message);
      }
    }

    const existingTel = getTelemetry(cleanDeviceId) || {};
    const newTel = {
      ...existingTel,
      ts: Date.now(),
      device_id: lightName,
    };
    if (dimValue !== null) {
      newTel.brightness_percent = dimValue;
      newTel.relay_state = dimValue > 0 ? "closed" : "open";
    }
    if (colorValue !== null) {
      newTel.led_mode = colorValue === "warm" ? "yellow" : "white";
    }
    updateTelemetry(cleanDeviceId, newTel);
    if (lightName && lightName !== cleanDeviceId) {
      updateTelemetry(lightName, newTel);
    }

    broadcastEvent({
      type: "LIGHT_STATUS_CHANGED",
      deviceId: cleanDeviceId,
      lightName,
      lightId,
      brightness_percent: dimValue,
      relay_state: dimValue !== null ? (dimValue > 0 ? "closed" : "open") : undefined,
      color: colorValue,
      timestamp: Date.now(),
    });

    logAction(cleanDeviceId, method, dimValue, colorValue);

    if (method === "setDimming") {
      setTargetCommand(cleanDeviceId, method, dimValue, hexPayload, null);
    } else if (method === "powerOn") {
      setTargetCommand(cleanDeviceId, method, 100, hexPayload, null);
    } else if (method === "powerOff" || method === "resetDriver") {
      setTargetCommand(cleanDeviceId, method, 0, hexPayload, null);
    } else if (method === "setWarmLight") {
      setTargetCommand(cleanDeviceId, method, null, hexPayload, "yellow");
    } else if (method === "setWhiteLight") {
      setTargetCommand(cleanDeviceId, method, null, hexPayload, "white");
    }

    res.json({
      ok: true,
      device_id: cleanDeviceId,
      method,
      hex: hexPayload,
      brightness_percent: dimValue,
      relay_state: dimValue !== null ? (dimValue > 0 ? "closed" : "open") : undefined,
    });
  } catch (err) {
    console.error(`❌ Downlink error for ${cleanDeviceId}:`, err.response?.data || err.message);
    res.status(500).json({
      ok: false,
      error: "Failed to dispatch control command",
    });
  }
});

/**
 * POST /smartlight/set-delay
 */
router.post("/set-delay", authenticate, async (req, res) => {
  const { delaySeconds } = req.body || {};

  const seconds = Number(delaySeconds);
  if (!Number.isFinite(seconds) || !Number.isInteger(seconds) || seconds < 20 || seconds > 6553) {
    return res.status(400).json({ error: "Invalid delay. Must be an integer between 20 and 6553 seconds." });
  }

  try {
    const value = seconds * 10;
    const hexPayload = value.toString(16).padStart(4, "0").toUpperCase();

    let query = "SELECT l.name FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.name IS NOT NULL AND l.name != ''";
    const values = [];

    if (req.user.role !== "superadmin") {
      if (req.user.role !== "user" && req.user.role !== "installer") {
        return res.status(403).json({ error: "Insufficient permissions" });
      }
      const scope = buildLightScopeCondition(req.user, "l", "inst");
      query += ` AND ${scope.clause}`;
      values.push(...scope.params);
    }

    const [lights] = await pool.query(query, values);

    if (lights.length === 0) {
      return res.status(400).json({ error: "No lights found to broadcast to." });
    }

    (async () => {
      for (let i = 0; i < lights.length; i++) {
        const deviceId = lights[i].name;
        try {
          await sendDownlink(deviceId, hexPayload, 1);
        } catch (err) {
          console.error(`   -> Failed to send DELAY to ${deviceId}:`, err.message);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    })();

    res.json({
      ok: true,
      message: `Broadcasting delay value ${value} (Hex: ${hexPayload}) to ${lights.length} lights.`,
      hex: hexPayload,
    });
  } catch (err) {
    console.error("❌ Set-Delay broadcast error:", err.message);
    res.status(500).json({ error: "Failed to initiate broadcast." });
  }
});

// ── Color State Endpoints (Authenticated & Scoped) ───────────────────────────

router.get("/color-state", authenticate, async (req, res) => {
  try {
    let query = `
      SELECT l.name AS device_id, a.color, a.created_at AS ts
      FROM light_action_logs a
      JOIN lights l ON l.id = a.light_id
      LEFT JOIN users inst ON inst.id = l.installer
      WHERE a.color IS NOT NULL
    `;
    const values = [];

    if (req.user.role !== "superadmin") {
      if (req.user.role !== "user" && req.user.role !== "installer") {
        return res.status(403).json({ error: "Insufficient permissions" });
      }
      const scope = buildLightScopeCondition(req.user, "l", "inst");
      query += ` AND ${scope.clause}`;
      values.push(...scope.params);
    }

    const [rows] = await pool.query(query, values);

    const result = {};
    rows.forEach((r) => {
      result[r.device_id] = { device_id: r.device_id, color: r.color, ts: new Date(r.ts).getTime() };
    });
    res.json(result);
  } catch (err) {
    console.error("Failed to fetch color state:", err.message);
    res.status(500).json({ error: "Failed to fetch colors" });
  }
});

router.get("/:deviceId/color-state", authenticate, async (req, res) => {
  const deviceId = String(req.params.deviceId || "").trim();
  if (!deviceId || deviceId.length > 100 || hasDangerousContent(deviceId)) {
    return res.status(400).json({ error: "Invalid device ID" });
  }

  try {
    const [lightRows] = await pool.query(
      `SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM lights l
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.name = ? LIMIT 1`,
      [deviceId]
    );
    if (lightRows.length === 0) {
      return res.status(404).json({ error: "Device not found" });
    }
    if (!canAccessLightRecord(req.user, lightRows[0])) {
      return res.status(403).json({ error: "Not authorized to access this device" });
    }

    const [rows] = await pool.query(
      `SELECT a.color, a.created_at AS ts
       FROM light_action_logs a
       WHERE a.light_id = ? AND a.color IS NOT NULL
       ORDER BY a.created_at DESC LIMIT 1`,
      [lightRows[0].id]
    );

    if (rows.length === 0) {
      return res.json({ device_id: deviceId, color: "white", ts: null });
    }

    res.json({
      device_id: deviceId,
      color: rows[0].color,
      ts: new Date(rows[0].ts).getTime(),
    });
  } catch (err) {
    console.error(`Failed to fetch color for ${deviceId}:`, err.message);
    res.status(500).json({ error: "Failed to fetch color" });
  }
});

module.exports = router;
