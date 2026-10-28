/**
 * Control Routes — handles streetlight control commands.
 * 
 * Receives commands from the frontend and sends downlink payloads
 * directly to ChirpStack via the Application Server API.
 * 
 * Now also logs every command to light_action_logs in the database.
 * Converted for MySQL (using mysql2/promise).
 */

const express = require("express");
const router = express.Router();
const { sendDownlink } = require("../services/chirpstackApiService");
const { setTargetCommand } = require("../services/commandStore");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { updateTelemetry, getTelemetry } = require("../services/telemetryStore");
const { broadcastEvent } = require("../services/eventService");

// ── Payload Encoders ───────────────────────────────────────────────────────────
// ChirpStack downlink payload is a SINGLE BYTE: the brightness value (0–100 decimal).
//   0x00 = off (0%)
//   0x0A = 10%
//   0x64 = 100% (full brightness)

/** Encode brightness level (0-100) as a single hex byte */
function encodeBrightness(level) {
  const clamped = Math.max(0, Math.min(100, Math.round(level)));
  return clamped.toString(16).padStart(2, "0").toUpperCase();
}

const POWER_ON_HEX  = "64";  // 100 decimal = 100% brightness
const POWER_OFF_HEX = "00";  // 0 decimal = off
const WARM_LIGHT_HEX = "6F"; // warm CCT colour
const WHITE_LIGHT_HEX = "70"; // white CCT colour

/**
 * Log an action to light_action_logs (async, fire-and-forget).
 */
async function logAction(deviceId, action, dimValue, color = null) {
  try {
    // Look up the light's DB id by name or ID
    const [rows] = await pool.query(
      "SELECT id FROM lights WHERE name = ? OR id = ? OR REPLACE(name, '-', '') = ? LIMIT 1",
      [deviceId, deviceId, deviceId.replace(/-/g, "")]
    );

    if (rows.length === 0) return; // device not in DB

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
    console.error(`⚠️  Failed to log action for ${deviceId}:`, err.message);
  }
}

/**
 * POST /smartlight/control
 * Body: { device_id, topic, method, value }
 * 
 * method: setDimming | setMaxCurrent | powerOn | powerOff | resetDriver | setWarmLight | setWhiteLight
 */
router.post("/control", async (req, res) => {
  const { device_id, method, value } = req.body;

  if (!device_id || !method) {
    return res.status(400).json({ error: "device_id and method are required" });
  }

  console.log(`🎮 Control command: ${method} for ${device_id} (value: ${value})`);

  let hexPayload;
  let dimValue = null;
  let colorValue = null;

  switch (method) {
    case "setDimming":
      hexPayload = encodeBrightness(value || 0);
      dimValue = Math.max(0, Math.min(100, Math.round(value || 0)));
      break;
    case "setMaxCurrent":
      hexPayload = encodeBrightness(value || 100);
      dimValue = Math.max(0, Math.min(100, Math.round(value || 100)));
      break;
    case "powerOn":
      hexPayload = POWER_ON_HEX;
      dimValue = 100;
      break;
    case "powerOff":
      hexPayload = POWER_OFF_HEX;
      dimValue = 0;
      break;
    case "resetDriver":
      hexPayload = POWER_OFF_HEX; // reset = turn off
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
      return res.status(400).json({ error: `Unknown method: ${method}` });
  }

  // Look up light in DB to determine lightId and online status
  let lightId = null;
  let lightName = device_id;
  let isLightOnline = false;

  try {
    const [rows] = await pool.query(
      `SELECT l.id, l.name, l.connection_status, l.gateway_id,
              g.connection_status AS gateway_connection_status
       FROM lights l
       LEFT JOIN gateways g ON l.gateway_id = g.id
       WHERE l.name = ? OR l.id = ? OR REPLACE(l.name, '-', '') = ? LIMIT 1`,
      [device_id, device_id, device_id.replace(/-/g, "")]
    );
    if (rows.length > 0) {
      lightId = rows[0].id;
      lightName = rows[0].name || device_id;
      const isGatewayOnline = rows[0].gateway_id ? Boolean(
        rows[0].gateway_connection_status === 1 ||
        rows[0].gateway_connection_status === true ||
        rows[0].gateway_connection_status === 'on' ||
        rows[0].gateway_connection_status === 'ON' ||
        rows[0].gateway_connection_status === 'online' ||
        rows[0].gateway_connection_status === 'Online'
      ) : true;
      isLightOnline = isGatewayOnline && Boolean(
        rows[0].connection_status === 'on' ||
        rows[0].connection_status === 'ON' ||
        rows[0].connection_status === 1 ||
        rows[0].connection_status === true
      );
    }
  } catch (lookupErr) {
    console.error("DB lookup error for light:", lookupErr.message);
  }

  // Offline lights CANNOT turn ON or receive brightness!
  if (!isLightOnline && dimValue !== null && dimValue > 0) {
    console.log(`⚠️ Device ${device_id} is OFFLINE. Cannot turn ON (requested: ${dimValue}%).`);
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
      device_id,
      method,
      skipped: "device_offline",
      brightness_percent: 0,
      relay_state: "open",
      message: "Device is offline. Cannot turn ON."
    });
  }

  try {
    // Send the downlink via ChirpStack API
    await sendDownlink(device_id, hexPayload, 1);
    console.log(`✅ Downlink sent: ${device_id} → 0x${hexPayload} (${parseInt(hexPayload, 16)}%)`);

    // Immediately persist updated status to DB
    if (lightId) {
      try {
        if (dimValue !== null) {
          const relayState = dimValue > 0 ? "closed" : "open";
          await pool.query(`
            INSERT INTO light_status (light_id, brightness_percent, relay_state)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE
              brightness_percent = ?,
              relay_state = ?
          `, [lightId, dimValue, relayState, dimValue, relayState]);

          // Downlinks do NOT indicate connection_status = 'on'! Only uplink telemetry indicates connection.
          await pool.query(`
            UPDATE lights
            SET updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [lightId]);
        }

        if (colorValue !== null) {
          const ledMode = colorValue === "warm" ? "yellow" : "white";
          await pool.query(`
            INSERT INTO light_status (light_id, led_mode)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE
              led_mode = ?
          `, [lightId, ledMode, ledMode]);
        }
      } catch (dbErr) {
        console.error("❌ Failed to update light_status in DB:", dbErr.message);
      }
    }

    // Immediately update in-memory telemetryStore
    const existingTel = getTelemetry(device_id) || {};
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
    updateTelemetry(device_id, newTel);
    if (lightName && lightName !== device_id) {
      updateTelemetry(lightName, newTel);
    }

    // Broadcast real-time event to all connected clients (SSE)
    broadcastEvent({
      type: "LIGHT_STATUS_CHANGED",
      deviceId: device_id,
      lightName,
      lightId,
      brightness_percent: dimValue,
      relay_state: dimValue !== null ? (dimValue > 0 ? "closed" : "open") : undefined,
      color: colorValue,
      timestamp: Date.now(),
    });

    // Log the action to the database (fire-and-forget)
    logAction(device_id, method, dimValue, colorValue);

    // Persist target for retries — brightness commands track brightness,
    // colour commands track expected led_mode (warm → 'yellow', white → 'white').
    if (method === "setDimming") {
      const expectedBrightness = Math.max(0, Math.min(100, Math.round(value || 0)));
      setTargetCommand(device_id, method, expectedBrightness, hexPayload, null);
    } else if (method === "powerOn") {
      setTargetCommand(device_id, method, 100, hexPayload, null);
    } else if (method === "powerOff" || method === "resetDriver") {
      setTargetCommand(device_id, method, 0, hexPayload, null);
    } else if (method === "setWarmLight") {
      // led_mode reports 'yellow' when warm is active
      setTargetCommand(device_id, method, null, hexPayload, "yellow");
    } else if (method === "setWhiteLight") {
      setTargetCommand(device_id, method, null, hexPayload, "white");
    }

    res.json({
      ok: true,
      device_id,
      method,
      hex: hexPayload,
      brightness_percent: dimValue,
      relay_state: dimValue !== null ? (dimValue > 0 ? "closed" : "open") : undefined,
    });
  } catch (err) {
    console.error(`❌ Downlink error for ${device_id}:`, err.response?.data || err.message);
    res.status(500).json({
      ok: false,
      error: err.response?.data?.message || err.message,
    });
  }
});

/**
 * POST /smartlight/set-delay
 * Broadcast a DELAY command to all lights.
 * Body: { delaySeconds: number }
 */
router.post("/set-delay", authenticate, async (req, res) => {
  const { delaySeconds } = req.body;
  
  const seconds = Number(delaySeconds);
  if (!seconds || seconds < 20) { 
    return res.status(400).json({ error: "Invalid delay. Must be at least 20 seconds." });
  }

  try {
    const value = seconds * 10;
    
    // Convert to 4-character hex (2 bytes big endian)
    const hexPayload = value.toString(16).padStart(4, '0').toUpperCase();

    // Find the main organization ID
    const mainUserId = req.user.parent_id === null ? req.user.id : req.user.parent_id;
    let query = "SELECT name FROM lights WHERE name IS NOT NULL AND name != ''";
    const values = [];

    if (req.user.role === 'user') {
      query += " AND user_id = ?";
      values.push(mainUserId);
    } else if (req.user.role === 'installer') {
      query += " AND installer = ?";
      values.push(req.user.id);
    }

    // Fetch lights
    const [lights] = await pool.query(query, values);

    if (lights.length === 0) {
      return res.status(400).json({ error: "No lights found to broadcast to." });
    }

    console.log(`🌐 Broadcasting DELAY command (Hex: ${hexPayload} for delay value ${value}) to ${lights.length} lights...`);

    // Process in the background so API responds quickly
    (async () => {
      for (let i = 0; i < lights.length; i++) {
        const deviceId = lights[i].name;
        try {
          await sendDownlink(deviceId, hexPayload, 1);
          console.log(`   -> Sent DELAY to ${deviceId}`);
        } catch (err) {
          console.error(`   -> Failed to send DELAY to ${deviceId}:`, err.message);
        }
        
        // Wait 500ms between lights to prevent ChirpStack rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      console.log(`✅ Broadcast of DELAY command completed.`);
    })();

    res.json({
      ok: true,
      message: `Broadcasting delay value ${value} (Hex: ${hexPayload}) to ${lights.length} lights.`,
      hex: hexPayload
    });
  } catch (err) {
    console.error("❌ Set-Delay broadcast error:", err.message);
    res.status(500).json({ error: "Failed to initiate broadcast." });
  }
});

// ── Color State Endpoints ────────────────────────────────────────────────────

/**
 * GET /smartlight/color-state
 * Returns the last-known color temperature for ALL devices.
 */
router.get("/color-state", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT l.name AS device_id, a.color, a.created_at AS ts 
      FROM light_action_logs a
      JOIN lights l ON l.id = a.light_id
      WHERE a.color IS NOT NULL
    `);
    
    const result = {};
    rows.forEach(r => {
      result[r.device_id] = { device_id: r.device_id, color: r.color, ts: new Date(r.ts).getTime() };
    });
    res.json(result);
  } catch (err) {
    console.error("Failed to fetch color state:", err);
    res.status(500).json({ error: "Failed to fetch colors" });
  }
});

/**
 * GET /smartlight/:deviceId/color-state
 * Returns the last-known color temperature for a specific device.
 */
router.get("/:deviceId/color-state", async (req, res) => {
  const { deviceId } = req.params;
  try {
    const [rows] = await pool.query(`
      SELECT a.color, a.created_at AS ts 
      FROM light_action_logs a
      JOIN lights l ON l.id = a.light_id
      WHERE l.name = ? AND a.color IS NOT NULL
      ORDER BY a.created_at DESC LIMIT 1
    `, [deviceId]);

    if (rows.length === 0) {
      return res.json({ device_id: deviceId, color: "white", ts: null });
    }

    res.json({
      device_id: deviceId,
      color: rows[0].color,
      ts: new Date(rows[0].ts).getTime()
    });
  } catch (err) {
    console.error(`Failed to fetch color for ${deviceId}:`, err);
    res.status(500).json({ error: "Failed to fetch color" });
  }
});

module.exports = router;