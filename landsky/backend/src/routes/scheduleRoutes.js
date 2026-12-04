/**
 * Schedule Routes — CRUD for schedules table with authentication,
 * organization authorization, and strict input validation.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  parsePositiveInt,
  validateScheduleInput,
  buildLightScopeCondition,
  canAccessLightRecord,
  hasDangerousContent,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/schedules ───────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const { light_id, is_active } = req.query;

    let query = `
      SELECT s.*
      FROM schedules s
      JOIN lights l ON s.light = l.id
      LEFT JOIN users inst ON inst.id = l.installer
      WHERE s.deleted_at IS NULL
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
      const lidStr = String(light_id).trim();
      if (hasDangerousContent(lidStr) || lidStr.length > 100) {
        return res.status(400).json({ error: "Invalid light_id parameter" });
      }
      const numericId = parsePositiveInt(lidStr);
      if (!numericId) {
        const [rows] = await pool.query("SELECT id FROM lights WHERE name = ?", [lidStr]);
        if (rows.length > 0) {
          query += " AND s.light = ?";
          values.push(rows[0].id);
        } else {
          return res.json([]);
        }
      } else {
        query += " AND s.light = ?";
        values.push(numericId);
      }
    }

    if (is_active !== undefined) {
      if (is_active !== "true" && is_active !== "false") {
        return res.status(400).json({ error: "is_active must be 'true' or 'false'" });
      }
      query += " AND s.is_active = ?";
      values.push(is_active === "true");
    }

    query += " ORDER BY s.id";
    const [rows] = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error("❌ List schedules error:", err.message);
    res.status(500).json({ error: "Failed to list schedules" });
  }
});

// ── GET /api/schedules/:id ───────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const scheduleId = parsePositiveInt(req.params.id);
  if (!scheduleId) {
    return res.status(400).json({ error: "Invalid schedule ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT s.*, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM schedules s
       JOIN lights l ON s.light = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE s.id = ? AND s.deleted_at IS NULL`,
      [scheduleId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Schedule not found" });
    }

    const { installer, user_id, installer_parent_id, ...scheduleRow } = rows[0];
    if (!canAccessLightRecord(req.user, { installer, user_id, installer_parent_id })) {
      return res.status(403).json({ error: "Not authorized to access this schedule" });
    }

    res.json(scheduleRow);
  } catch (err) {
    console.error("❌ Get schedule error:", err.message);
    res.status(500).json({ error: "Failed to get schedule" });
  }
});

// ── POST /api/schedules ─────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  const { light, is_periodic, start_time, stop_time, days_of_week, brightness, is_active } = req.body || {};

  if (!light || !start_time || !stop_time) {
    return res.status(400).json({ error: "light, start_time, and stop_time are required" });
  }

  const validation = validateScheduleInput({ is_periodic, start_time, stop_time, days_of_week, brightness, is_active });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0], errors: validation.errors });
  }

  try {
    let lightRow;
    const numericLightId = parsePositiveInt(light);
    if (numericLightId) {
      const [rows] = await pool.query(
        "SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.id = ?",
        [numericLightId]
      );
      lightRow = rows[0];
    } else if (typeof light === "string" && !hasDangerousContent(light) && light.length <= 100) {
      const [rows] = await pool.query(
        "SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id FROM lights l LEFT JOIN users inst ON inst.id = l.installer WHERE l.name = ?",
        [light.trim()]
      );
      lightRow = rows[0];
    } else {
      return res.status(400).json({ error: "Invalid light identifier" });
    }

    if (!lightRow) {
      return res.status(404).json({ error: "Light not found" });
    }

    if (!canAccessLightRecord(req.user, lightRow)) {
      return res.status(403).json({ error: "Not authorized to schedule this light" });
    }

    const [result] = await pool.query(
      `INSERT INTO schedules (light, is_periodic, start_time, stop_time, days_of_week, brightness, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        lightRow.id,
        is_periodic || "daily",
        String(start_time).trim(),
        String(stop_time).trim(),
        days_of_week ? JSON.stringify(days_of_week) : null,
        brightness !== undefined ? brightness : 100,
        is_active !== undefined ? is_active : true,
      ]
    );

    const [newSchedule] = await pool.query("SELECT * FROM schedules WHERE id = ?", [result.insertId]);
    res.status(201).json(newSchedule[0]);
  } catch (err) {
    console.error("❌ Create schedule error:", err.message);
    res.status(500).json({ error: "Failed to create schedule" });
  }
});

// ── PUT /api/schedules/:id ──────────────────────────────────────────────────

router.put("/:id", async (req, res) => {
  const scheduleId = parsePositiveInt(req.params.id);
  if (!scheduleId) {
    return res.status(400).json({ error: "Invalid schedule ID" });
  }

  const { is_periodic, start_time, stop_time, days_of_week, brightness, is_active } = req.body || {};

  const validation = validateScheduleInput({ is_periodic, start_time, stop_time, days_of_week, brightness, is_active });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0], errors: validation.errors });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT s.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM schedules s
       JOIN lights l ON s.light = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE s.id = ? AND s.deleted_at IS NULL`,
      [scheduleId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Schedule not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to update this schedule" });
    }

    const fields = [];
    const values = [];

    if (is_periodic !== undefined) { fields.push("is_periodic = ?"); values.push(is_periodic); }
    if (start_time !== undefined) { fields.push("start_time = ?"); values.push(String(start_time).trim()); }
    if (stop_time !== undefined) { fields.push("stop_time = ?"); values.push(String(stop_time).trim()); }
    if (days_of_week !== undefined) { fields.push("days_of_week = ?"); values.push(days_of_week ? JSON.stringify(days_of_week) : null); }
    if (brightness !== undefined) { fields.push("brightness = ?"); values.push(brightness); }
    if (is_active !== undefined) { fields.push("is_active = ?"); values.push(is_active); }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    values.push(scheduleId);

    await pool.query(
      `UPDATE schedules SET ${fields.join(", ")} WHERE id = ? AND deleted_at IS NULL`,
      values
    );

    const [updatedSchedule] = await pool.query("SELECT * FROM schedules WHERE id = ?", [scheduleId]);
    res.json(updatedSchedule[0]);
  } catch (err) {
    console.error("❌ Update schedule error:", err.message);
    res.status(500).json({ error: "Failed to update schedule" });
  }
});

// ── DELETE /api/schedules/:id ────────────────────────────────────────────────

router.delete("/:id", async (req, res) => {
  const scheduleId = parsePositiveInt(req.params.id);
  if (!scheduleId) {
    return res.status(400).json({ error: "Invalid schedule ID" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT s.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM schedules s
       JOIN lights l ON s.light = l.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE s.id = ? AND s.deleted_at IS NULL`,
      [scheduleId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Schedule not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to delete this schedule" });
    }

    await pool.query("DELETE FROM schedules WHERE id = ?", [scheduleId]);
    res.json({ ok: true, deleted_id: scheduleId });
  } catch (err) {
    console.error("❌ Delete schedule error:", err.message);
    res.status(500).json({ error: "Failed to delete schedule" });
  }
});

module.exports = router;
