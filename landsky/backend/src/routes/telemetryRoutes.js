/**
 * Telemetry Routes — serves cached telemetry data from the in-memory store,
 * gated by authentication and organization/installer access control.
 */

const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { getTelemetry, getAllTelemetry } = require("../services/telemetryStore");
const { parsePositiveInt, buildLightScopeCondition, canAccessLightRecord, hasDangerousContent } = require("../utils/security");

router.use(authenticate);

async function getAllowedDeviceKeys(reqUser) {
  if (reqUser.role === "superadmin") return null; // unrestricted
  if (reqUser.role !== "user" && reqUser.role !== "installer") return new Set();

  const scope = buildLightScopeCondition(reqUser, "l", "inst");
  const query = `SELECT l.id, l.name, l.serial_number FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE ${scope.clause}`;
  const [rows] = await pool.query(query, scope.params);
  const allowed = new Set();
  for (const r of rows) {
    if (r.name) allowed.add(r.name);
    if (r.serial_number) allowed.add(r.serial_number);
    allowed.add(String(r.id));
  }
  return allowed;
}

/**
 * GET /smartlight/data
 */
router.get("/data", async (req, res) => {
  try {
    const allData = getAllTelemetry();
    const allowedKeys = await getAllowedDeviceKeys(req.user);
    const keys = Object.keys(allData).filter((k) => !allowedKeys || allowedKeys.has(k));

    if (keys.length === 0) {
      return res.status(204).end();
    }

    res.json(allData[keys[0]]);
  } catch (err) {
    console.error("❌ Telemetry /data error:", err.message);
    res.status(500).json({ error: "Failed to fetch telemetry" });
  }
});

/**
 * GET /smartlight/all-data
 */
router.get("/all-data", async (req, res) => {
  try {
    const allData = getAllTelemetry();
    const allowedKeys = await getAllowedDeviceKeys(req.user);

    if (!allowedKeys) {
      return res.json(allData);
    }

    const scoped = {};
    for (const [k, v] of Object.entries(allData)) {
      if (allowedKeys.has(k)) {
        scoped[k] = v;
      }
    }
    res.json(scoped);
  } catch (err) {
    console.error("❌ Telemetry /all-data error:", err.message);
    res.status(500).json({ error: "Failed to fetch telemetry" });
  }
});

/**
 * GET /smartlight/:deviceId/data
 */
router.get("/:deviceId/data", async (req, res) => {
  const deviceId = String(req.params.deviceId || "").trim();
  if (!deviceId || deviceId.length > 100 || hasDangerousContent(deviceId)) {
    return res.status(400).json({ error: "Invalid device ID" });
  }

  try {
    if (req.user.role !== "superadmin") {
      const numericId = parsePositiveInt(deviceId);
      const [rows] = await pool.query(
        numericId
          ? "SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.name = ? OR l.serial_number = ? OR l.id = ? LIMIT 1"
          : "SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.name = ? OR l.serial_number = ? LIMIT 1",
        numericId ? [deviceId, deviceId, numericId] : [deviceId, deviceId]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: "Device not found" });
      }
      if (!canAccessLightRecord(req.user, rows[0])) {
        return res.status(403).json({ error: "Not authorized to access telemetry for this device" });
      }
    }

    const data = getTelemetry(deviceId);
    if (!data) {
      return res.status(204).end();
    }

    res.json(data);
  } catch (err) {
    console.error("❌ Telemetry /:deviceId/data error:", err.message);
    res.status(500).json({ error: "Failed to fetch device telemetry" });
  }
});

module.exports = router;
