/**
 * Light Status Routes — authenticated & scoped telemetry snapshots from light_status table.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { parsePositiveInt, buildLightScopeCondition, canAccessLightRecord } = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/light-status ────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    let query = `
      SELECT ls.*, l.name AS light_name, l.serial_number
      FROM light_status ls
      JOIN lights l ON l.id = ls.light_id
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

    query += " ORDER BY ls.light_id";
    const [rows] = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error("❌ List light status error:", err.message);
    res.status(500).json({ error: "Failed to list light status" });
  }
});

// ── GET /api/light-status/:lightId ───────────────────────────────────────────

router.get("/:lightId", async (req, res) => {
  const lightId = parsePositiveInt(req.params.lightId);
  if (!lightId) {
    return res.status(400).json({ error: "Invalid light ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT ls.*, l.name AS light_name, l.serial_number, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM light_status ls
       JOIN lights l ON l.id = ls.light_id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE ls.light_id = ?`,
      [lightId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "No status found for this light" });
    }

    const { installer, user_id, installer_parent_id, ...statusRow } = rows[0];
    if (!canAccessLightRecord(req.user, { installer, user_id, installer_parent_id })) {
      return res.status(403).json({ error: "Not authorized to access this light status" });
    }

    res.json(statusRow);
  } catch (err) {
    console.error("❌ Get light status error:", err.message);
    res.status(500).json({ error: "Failed to get light status" });
  }
});

module.exports = router;
