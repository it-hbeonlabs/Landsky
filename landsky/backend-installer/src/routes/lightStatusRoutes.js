/**
 * Light Status Routes — authenticated & scoped telemetry snapshots from light_status table.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { parsePositiveInt, getOrgUserId, canAccessLightRecord } = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/light-status ────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    let query = `
      SELECT ls.*, l.name AS light_name, l.serial_number
      FROM light_status ls
      JOIN lights l ON l.id = ls.light_id
    `;
    const values = [];

    if (req.user.role === "user") {
      query += " WHERE l.user_id = ?";
      values.push(getOrgUserId(req.user));
    } else if (req.user.role === "installer") {
      query += " WHERE l.installer = ?";
      values.push(req.user.id);
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Insufficient permissions" });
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
      `SELECT ls.*, l.name AS light_name, l.serial_number, l.installer, l.user_id
       FROM light_status ls
       JOIN lights l ON l.id = ls.light_id
       WHERE ls.light_id = ?`,
      [lightId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "No status found for this light" });
    }

    const { installer, user_id, ...statusRow } = rows[0];
    if (!canAccessLightRecord(req.user, { installer, user_id })) {
      return res.status(403).json({ error: "Not authorized to access this light status" });
    }

    res.json(statusRow);
  } catch (err) {
    console.error("❌ Get light status error:", err.message);
    res.status(500).json({ error: "Failed to get light status" });
  }
});

module.exports = router;
