/**
 * Action Log Routes — Authenticated & scoped read-only access to light_action_logs.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  parsePositiveInt,
  buildLightScopeCondition,
  canAccessLightRecord,
  hasDangerousContent,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/action-logs ─────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const { light_id, action, limit } = req.query;

    let query = `
      SELECT a.*
      FROM light_action_logs a
      JOIN lights l ON a.light_id = l.id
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

    if (light_id !== undefined) {
      const parsedLightId = parsePositiveInt(light_id);
      if (!parsedLightId) {
        return res.status(400).json({ error: "light_id must be a positive integer" });
      }
      query += " AND a.light_id = ?";
      values.push(parsedLightId);
    }

    if (action !== undefined) {
      const actionStr = String(action).trim();
      if (hasDangerousContent(actionStr) || !/^[a-zA-Z0-9_\-]{1,50}$/.test(actionStr)) {
        return res.status(400).json({ error: "Invalid action filter" });
      }
      query += " AND a.action = ?";
      values.push(actionStr);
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
    console.error("❌ List action logs error:", err.message);
    res.status(500).json({ error: "Failed to list action logs" });
  }
});

// ── GET /api/action-logs/:id ─────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const logId = parsePositiveInt(req.params.id);
  if (!logId) {
    return res.status(400).json({ error: "Invalid action log ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT a.*, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM light_action_logs a
       JOIN lights l ON a.light_id = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE a.id = ?`,
      [logId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Action log not found" });
    }

    const { installer, user_id, installer_parent_id, ...logRow } = rows[0];
    if (!canAccessLightRecord(req.user, { installer, user_id, installer_parent_id })) {
      return res.status(403).json({ error: "Not authorized to access this action log" });
    }

    res.json(logRow);
  } catch (err) {
    console.error("❌ Get action log error:", err.message);
    res.status(500).json({ error: "Failed to get action log" });
  }
});

module.exports = router;
