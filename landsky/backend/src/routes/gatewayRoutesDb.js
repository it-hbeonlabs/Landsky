/**
 * Gateway Routes (DB-backed) — Full CRUD for gateways table
 * with strict input validation and organization authorization.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  validateGatewayInput,
  sanitizeString,
  parsePositiveInt,
  getOrgUserId,
  canAccessGatewayRecord,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── GET /api/gateways ────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    let query = `
      SELECT g.*,
             u.username AS installed_by_name
      FROM gateways g
      LEFT JOIN users u ON u.id = g.installed_by
    `;
    const values = [];

    if (req.user.role === "user") {
      const mainUserId = getOrgUserId(req.user);
      query += " WHERE (g.installed_by = ? OR g.installed_by = ? OR u.parent_id = ? OR u.parent_id = ?)";
      values.push(mainUserId, req.user.id, mainUserId, req.user.id);
    } else if (req.user.role === "installer") {
      query += " WHERE g.installed_by = ?";
      values.push(req.user.id);
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    query += " ORDER BY g.id";

    const [rows] = await pool.query(query, values);

    const formatted = rows.map((gw) => ({
      id: String(gw.id),
      eui: gw.eui,
      tenantId: 0,
      name: gw.name,
      description: gw.description || "",
      region: gw.region || "",
      connectionStatus: gw.connection_status,
      lastSeen: gw.last_seen || "",
      location: { x: gw.longitude, y: gw.latitude },
      installedAt: gw.created_at,
      installedBy: gw.installed_by || 0,
      installedByName: gw.installed_by_name || "",
      createdAt: gw.created_at,
      updatedAt: gw.updated_at,
      connectedLights: 0,
      onlineLights: 0,
      faults: 0,
      signal: -70,
      lat: gw.latitude,
      lng: gw.longitude,
    }));

    res.json(formatted);
  } catch (err) {
    console.error("❌ List gateways error:", err.message);
    res.status(500).json({ error: "Failed to list gateways" });
  }
});

// ── GET /api/gateways/:id ────────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const gwId = parsePositiveInt(req.params.id);
  if (!gwId) {
    return res.status(400).json({ error: "Invalid gateway ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT g.*, u.parent_id AS installer_parent_id
       FROM gateways g
       LEFT JOIN users u ON u.id = g.installed_by
       WHERE g.id = ?`,
      [gwId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Gateway not found" });
    }

    const row = rows[0];
    if (!canAccessGatewayRecord(req.user, row)) {
      return res.status(403).json({ error: "Not authorized to access this gateway" });
    }

    const { installer_parent_id, ...safeRow } = row;
    res.json(safeRow);
  } catch (err) {
    console.error("❌ Get gateway error:", err.message);
    res.status(500).json({ error: "Failed to get gateway" });
  }
});

// ── POST /api/gateways ──────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  const { eui, name, description, region, latitude, longitude, installed_by } = req.body || {};

  if (!eui || !name) {
    return res.status(400).json({ error: "eui and name are required" });
  }

  const validation = validateGatewayInput({ eui, name, description, region, latitude, longitude });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0], errors: validation.errors });
  }

  try {
    const installerId =
      req.user.role === "superadmin" && parsePositiveInt(installed_by)
        ? parsePositiveInt(installed_by)
        : req.user.id;

    const [result] = await pool.query(
      `INSERT INTO gateways (eui, name, description, region, latitude, longitude, installed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(eui).trim(),
        sanitizeString(name),
        description ? sanitizeString(description) : null,
        region ? sanitizeString(region) : null,
        latitude !== undefined && latitude !== null ? Number(latitude) : 0.0,
        longitude !== undefined && longitude !== null ? Number(longitude) : 0.0,
        installerId,
      ]
    );

    const [newGw] = await pool.query("SELECT * FROM gateways WHERE id = ?", [result.insertId]);
    res.status(201).json(newGw[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Gateway EUI already exists" });
    }
    console.error("❌ Create gateway error:", err.message);
    res.status(500).json({ error: "Failed to create gateway" });
  }
});

// ── PUT /api/gateways/:id ───────────────────────────────────────────────────

router.put("/:id", async (req, res) => {
  const gwId = parsePositiveInt(req.params.id);
  if (!gwId) {
    return res.status(400).json({ error: "Invalid gateway ID" });
  }

  const { eui, name, description, region, connection_status, latitude, longitude, last_seen } = req.body || {};

  const validation = validateGatewayInput({ eui, name, description, region, latitude, longitude });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0], errors: validation.errors });
  }

  if (connection_status !== undefined && typeof connection_status !== "boolean") {
    return res.status(400).json({ error: "connection_status must be a boolean" });
  }

  if (last_seen !== undefined && last_seen !== null && Number.isNaN(Date.parse(String(last_seen)))) {
    return res.status(400).json({ error: "last_seen must be a valid timestamp" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT g.id, g.installed_by, u.parent_id AS installer_parent_id
       FROM gateways g
       LEFT JOIN users u ON u.id = g.installed_by
       WHERE g.id = ?`,
      [gwId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Gateway not found" });
    }
    if (!canAccessGatewayRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to update this gateway" });
    }

    const fields = [];
    const values = [];

    if (eui !== undefined) { fields.push("eui = ?"); values.push(String(eui).trim()); }
    if (name !== undefined) { fields.push("name = ?"); values.push(sanitizeString(name)); }
    if (description !== undefined) { fields.push("description = ?"); values.push(description ? sanitizeString(description) : null); }
    if (region !== undefined) { fields.push("region = ?"); values.push(region ? sanitizeString(region) : null); }
    if (connection_status !== undefined) { fields.push("connection_status = ?"); values.push(Boolean(connection_status)); }
    if (latitude !== undefined) { fields.push("latitude = ?"); values.push(Number(latitude)); }
    if (longitude !== undefined) { fields.push("longitude = ?"); values.push(Number(longitude)); }
    if (last_seen !== undefined) { fields.push("last_seen = ?"); values.push(last_seen ? new Date(last_seen) : null); }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    values.push(gwId);

    await pool.query(`UPDATE gateways SET ${fields.join(", ")} WHERE id = ?`, values);

    const [updatedGw] = await pool.query("SELECT * FROM gateways WHERE id = ?", [gwId]);
    res.json(updatedGw[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Gateway EUI already exists" });
    }
    console.error("❌ Update gateway error:", err.message);
    res.status(500).json({ error: "Failed to update gateway" });
  }
});

// ── DELETE /api/gateways/:id ─────────────────────────────────────────────────

router.delete("/:id", async (req, res) => {
  const gwId = parsePositiveInt(req.params.id);
  if (!gwId) {
    return res.status(400).json({ error: "Invalid gateway ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT g.id, g.eui, g.name, g.installed_by, u.parent_id AS installer_parent_id
       FROM gateways g
       LEFT JOIN users u ON u.id = g.installed_by
       WHERE g.id = ?`,
      [gwId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Gateway not found" });
    }
    if (!canAccessGatewayRecord(req.user, rows[0])) {
      return res.status(403).json({ error: "Not authorized to delete this gateway" });
    }

    await pool.query("DELETE FROM gateways WHERE id = ?", [gwId]);
    res.json({ ok: true, deleted: { id: rows[0].id, eui: rows[0].eui, name: rows[0].name } });
  } catch (err) {
    console.error("❌ Delete gateway error:", err.message);
    res.status(500).json({ error: "Failed to delete gateway" });
  }
});

module.exports = router;
