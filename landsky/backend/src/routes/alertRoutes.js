/**
 * Alert Routes — CRUD for alerts table with authentication,
 * organization/installer authorization, and strict input validation.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  parsePositiveInt,
  validateAlertInput,
  sanitizeString,
  buildLightScopeCondition,
  canAccessLightRecord,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/alerts ──────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const { status, light_id, severity, limit } = req.query;

    let query = `
      SELECT a.*, l.name AS light_name
      FROM alerts a
      LEFT JOIN lights l ON a.light_id = l.id
      LEFT JOIN users inst ON inst.id = l.installer
      WHERE 1=1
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

    if (status !== undefined) {
      if (!["active", "acknowledged", "resolved"].includes(String(status))) {
        return res.status(400).json({ error: "Invalid status filter" });
      }
      query += " AND a.status = ?";
      values.push(status);
    }

    if (light_id !== undefined) {
      const parsedLightId = parsePositiveInt(light_id);
      if (!parsedLightId) {
        return res.status(400).json({ error: "light_id must be a positive integer" });
      }
      query += " AND a.light_id = ?";
      values.push(parsedLightId);
    }

    if (severity !== undefined) {
      if (!["low", "medium", "high", "critical"].includes(String(severity))) {
        return res.status(400).json({ error: "Invalid severity filter" });
      }
      query += " AND a.severity = ?";
      values.push(severity);
    }

    query += " ORDER BY a.created_at DESC";

    if (limit !== undefined) {
      const parsedLimit = parsePositiveInt(limit);
      if (!parsedLimit) {
        return res.status(400).json({ error: "limit must be a positive integer" });
      }
      query += " LIMIT ?";
      values.push(Math.min(500, parsedLimit));
    } else {
      query += " LIMIT 500";
    }

    const [rows] = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error("❌ List alerts error:", err.message);
    res.status(500).json({ error: "Failed to list alerts" });
  }
});

// ── GET /api/alerts/:id ──────────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const alertId = parsePositiveInt(req.params.id);
  if (!alertId) {
    return res.status(400).json({ error: "Invalid alert ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT a.*, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM alerts a
       LEFT JOIN lights l ON a.light_id = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE a.id = ?`,
      [alertId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Alert not found" });
    }

    const { installer, user_id, installer_parent_id, ...alertRow } = rows[0];
    if (!canAccessLightRecord(req.user, { installer, user_id, installer_parent_id })) {
      return res.status(403).json({ error: "Not authorized to access this alert" });
    }

    res.json(alertRow);
  } catch (err) {
    console.error("❌ Get alert error:", err.message);
    res.status(500).json({ error: "Failed to get alert" });
  }
});

// ── POST /api/alerts ─────────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  const { light_id, alert_type, severity, message } = req.body || {};

  const validation = validateAlertInput({ light_id, alert_type, severity, message });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0], errors: validation.errors });
  }

  try {
    const [lightRows] = await pool.query(
      "SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.id = ?",
      [parsePositiveInt(light_id)]
    );
    if (lightRows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }
    if (!canAccessLightRecord(req.user, lightRows[0])) {
      return res.status(403).json({ error: "Not authorized to create alerts for this light" });
    }

    const actorId = req.user.id;
    const [result] = await pool.query(
      `INSERT INTO alerts (light_id, alert_type, severity, message, acknowledged_by, resolved_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [lightRows[0].id, alert_type, severity, sanitizeString(message), actorId, actorId]
    );

    const [newAlert] = await pool.query("SELECT * FROM alerts WHERE id = ?", [result.insertId]);
    res.status(201).json(newAlert[0]);
  } catch (err) {
    console.error("❌ Create alert error:", err.message);
    res.status(500).json({ error: "Failed to create alert" });
  }
});

// ── PUT /api/alerts/:id/acknowledge ──────────────────────────────────────────

router.put("/:id/acknowledge", async (req, res) => {
  const alertId = parsePositiveInt(req.params.id);
  if (!alertId) {
    return res.status(400).json({ error: "Invalid alert ID" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT a.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM alerts a
       LEFT JOIN lights l ON a.light_id = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE a.id = ?`,
      [alertId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Alert not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to acknowledge this alert" });
    }

    await pool.query(
      `UPDATE alerts
       SET status = 'acknowledged',
           acknowledged_by = ?,
           acknowledged_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [req.user.id, alertId]
    );

    const [updatedAlert] = await pool.query("SELECT * FROM alerts WHERE id = ?", [alertId]);
    res.json(updatedAlert[0]);
  } catch (err) {
    console.error("❌ Acknowledge alert error:", err.message);
    res.status(500).json({ error: "Failed to acknowledge alert" });
  }
});

// ── PUT /api/alerts/:id/resolve ──────────────────────────────────────────────

router.put("/:id/resolve", async (req, res) => {
  const alertId = parsePositiveInt(req.params.id);
  if (!alertId) {
    return res.status(400).json({ error: "Invalid alert ID" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT a.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM alerts a
       LEFT JOIN lights l ON a.light_id = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE a.id = ?`,
      [alertId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Alert not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to resolve this alert" });
    }

    await pool.query(
      `UPDATE alerts
       SET status = 'resolved',
           resolved_by = ?,
           resolved_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [req.user.id, alertId]
    );

    const [updatedAlert] = await pool.query("SELECT * FROM alerts WHERE id = ?", [alertId]);
    res.json(updatedAlert[0]);
  } catch (err) {
    console.error("❌ Resolve alert error:", err.message);
    res.status(500).json({ error: "Failed to resolve alert" });
  }
});

// ── DELETE /api/alerts/:id ───────────────────────────────────────────────────

router.delete("/:id", async (req, res) => {
  const alertId = parsePositiveInt(req.params.id);
  if (!alertId) {
    return res.status(400).json({ error: "Invalid alert ID" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT a.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM alerts a
       LEFT JOIN lights l ON a.light_id = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE a.id = ?`,
      [alertId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Alert not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to delete this alert" });
    }

    await pool.query("DELETE FROM alerts WHERE id = ?", [alertId]);
    res.json({ ok: true, deleted_id: alertId });
  } catch (err) {
    console.error("❌ Delete alert error:", err.message);
    res.status(500).json({ error: "Failed to delete alert" });
  }
});

module.exports = router;
