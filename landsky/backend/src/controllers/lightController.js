/**
 * Light Controller — Full CRUD with joined light_status data,
 * strict input validation, and organization/installer authorization.
 */

const pool = require("../config/db");
const {
  validateLightInput,
  sanitizeString,
  parsePositiveInt,
  getOrgUserId,
  buildLightScopeCondition,
  canAccessLightRecord,
  canAccessGatewayRecord,
} = require("../utils/security");

function isGatewayRowOnline(row) {
  return row.gateway_id
    ? Boolean(
        row.gateway_connection_status === 1 ||
          row.gateway_connection_status === true ||
          row.gateway_connection_status === "on" ||
          row.gateway_connection_status === "ON" ||
          row.gateway_connection_status === "online" ||
          row.gateway_connection_status === "Online"
      )
    : true;
}

async function verifyGatewayAccess(reqUser, parsedGatewayId) {
  if (!parsedGatewayId) return { ok: true };
  const [gwRows] = await pool.query(
    `SELECT g.id, g.installed_by, u.parent_id AS installer_parent_id
     FROM gateways g
     LEFT JOIN users u ON u.id = g.installed_by
     WHERE g.id = ?`,
    [parsedGatewayId]
  );
  if (gwRows.length === 0) {
    return { ok: false, status: 404, error: "Gateway not found" };
  }
  if (!canAccessGatewayRecord(reqUser, gwRows[0])) {
    return { ok: false, status: 403, error: "Not authorized to assign this gateway" };
  }
  return { ok: true };
}

// ── GET all lights with status ───────────────────────────────────────────────

const getAllLights = async (req, res) => {
  try {
    let query = `
      SELECT l.*,
             g.name AS gateway_name,
             g.connection_status AS gateway_connection_status,
             ls.brightness_percent,
             ls.fault_status    AS status_fault,
             ls.input_current_mA,
             ls.input_frequency_Hz,
             ls.input_power_W,
             ls.input_voltage_V,
             ls.internal_temp_AD,
             ls.internal_temp_C,
             ls.lamp_on_time_hours,
             ls.led_mode,
             ls.led_power_W,
             ls.operating_time_hours,
             ls.output_current_mA,
             ls.output_voltage_V,
             ls.power_factor,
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

    const formatted = rows.map((row) => ({
      ...row,
      connection_status: !isGatewayRowOnline(row) ? "off" : row.connection_status || "off",
    }));

    res.json(formatted);
  } catch (err) {
    console.error("❌ getAllLights error:", err.message);
    res.status(500).json({ error: "Failed to fetch lights" });
  }
};

// ── GET single light by ID ──────────────────────────────────────────────────

const getLightById = async (req, res) => {
  const lightId = parsePositiveInt(req.params.id);
  if (!lightId) {
    return res.status(400).json({ error: "Invalid light ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT l.*,
              g.name AS gateway_name,
              g.connection_status AS gateway_connection_status,
              inst.parent_id AS installer_parent_id,
              ls.brightness_percent,
              ls.fault_status    AS status_fault,
              ls.input_current_mA,
              ls.input_frequency_Hz,
              ls.input_power_W,
              ls.input_voltage_V,
              ls.internal_temp_AD,
              ls.internal_temp_C,
              ls.lamp_on_time_hours,
              ls.led_mode,
              ls.led_power_W,
              ls.operating_time_hours,
              ls.output_current_mA,
              ls.output_voltage_V,
              ls.power_factor,
              ls.relay_state,
              ls.total_power_saved_kwh
       FROM lights l
       LEFT JOIN light_status ls ON ls.light_id = l.id
       LEFT JOIN gateways g ON l.gateway_id = g.id
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.id = ?`,
      [lightId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }

    const row = rows[0];
    if (!canAccessLightRecord(req.user, row)) {
      return res.status(403).json({ error: "Not authorized to access this light" });
    }

    const { installer_parent_id, ...safeRow } = row;
    res.json({
      ...safeRow,
      connection_status: !isGatewayRowOnline(row) ? "off" : row.connection_status || "off",
    });
  } catch (err) {
    console.error("❌ getLightById error:", err.message);
    res.status(500).json({ error: "Failed to fetch light" });
  }
};

// ── POST create light ────────────────────────────────────────────────────────

const createLight = async (req, res) => {
  const { name, serial_number, pole_number, latitude, longitude, installer, user_id, gateway_id } = req.body || {};

  if (!serial_number || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: "serial_number, latitude, and longitude are required" });
  }

  const validation = validateLightInput({
    name,
    serial_number,
    pole_number,
    latitude,
    longitude,
    gateway_id,
  });

  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    const parsedGatewayId = gateway_id ? parsePositiveInt(gateway_id) : null;
    const gwCheck = await verifyGatewayAccess(req.user, parsedGatewayId);
    if (!gwCheck.ok) {
      return res.status(gwCheck.status).json({ error: gwCheck.error });
    }

    const isSuperadmin = req.user.role === "superadmin";
    const installerId = isSuperadmin && parsePositiveInt(installer) ? parsePositiveInt(installer) : req.user.id;
    const defaultOrgId = getOrgUserId(req.user);
    const userId = isSuperadmin && parsePositiveInt(user_id) ? parsePositiveInt(user_id) : defaultOrgId;

    const normalizedName = name ? sanitizeString(name).toLowerCase() : null;
    const [result] = await pool.query(
      `INSERT INTO lights (name, serial_number, pole_number, latitude, longitude, installer, user_id, gateway_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalizedName,
        String(serial_number).trim(),
        pole_number ? String(pole_number).trim() : "0000",
        Number(latitude),
        Number(longitude),
        installerId,
        userId,
        parsedGatewayId,
      ]
    );

    const [newLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [result.insertId]);
    res.status(201).json(newLight[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Serial number already exists" });
    }
    console.error("❌ createLight error:", err.message);
    res.status(500).json({ error: "Failed to create light" });
  }
};

// ── PUT update light ─────────────────────────────────────────────────────────

const updateLight = async (req, res) => {
  const lightId = parsePositiveInt(req.params.id);
  if (!lightId) {
    return res.status(400).json({ error: "Invalid light ID" });
  }

  const { name, serial_number, pole_number, latitude, longitude, connection_status, fault_status, gateway_id } = req.body || {};

  const validation = validateLightInput({
    name,
    serial_number,
    pole_number,
    latitude,
    longitude,
    gateway_id,
  });

  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  if (connection_status !== undefined && !["on", "off"].includes(connection_status)) {
    return res.status(400).json({ error: "connection_status must be 'on' or 'off'" });
  }

  if (fault_status !== undefined && !["active", "fault"].includes(fault_status)) {
    return res.status(400).json({ error: "fault_status must be 'active' or 'fault'" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM lights l
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.id = ?`,
      [lightId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to update this light" });
    }

    const fields = [];
    const values = [];

    if (name !== undefined) { fields.push("name = ?"); values.push(name ? sanitizeString(name).toLowerCase() : null); }
    if (serial_number !== undefined) { fields.push("serial_number = ?"); values.push(String(serial_number).trim()); }
    if (pole_number !== undefined) { fields.push("pole_number = ?"); values.push(String(pole_number).trim()); }
    if (latitude !== undefined) { fields.push("latitude = ?"); values.push(Number(latitude)); }
    if (longitude !== undefined) { fields.push("longitude = ?"); values.push(Number(longitude)); }
    if (connection_status !== undefined) { fields.push("connection_status = ?"); values.push(connection_status); }
    if (fault_status !== undefined) { fields.push("fault_status = ?"); values.push(fault_status); }
    if (gateway_id !== undefined) {
      const parsedGwId = gateway_id === "" || gateway_id === null ? null : parsePositiveInt(gateway_id);
      const gwCheck = await verifyGatewayAccess(req.user, parsedGwId);
      if (!gwCheck.ok) {
        return res.status(gwCheck.status).json({ error: gwCheck.error });
      }
      fields.push("gateway_id = ?");
      values.push(parsedGwId);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    values.push(lightId);

    await pool.query(`UPDATE lights SET ${fields.join(", ")} WHERE id = ?`, values);

    const [updatedLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [lightId]);
    res.json(updatedLight[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Serial number already exists" });
    }
    console.error("❌ updateLight error:", err.message);
    res.status(500).json({ error: "Failed to update light" });
  }
};

// ── PATCH location only ──────────────────────────────────────────────────────

const patchLightLocation = async (req, res) => {
  const lightId = parsePositiveInt(req.params.id);
  if (!lightId) {
    return res.status(400).json({ error: "Invalid light ID" });
  }

  const { latitude, longitude } = req.body || {};
  if (latitude == null || longitude == null) {
    return res.status(400).json({ error: "latitude and longitude are required" });
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Latitude must be between -90 and 90, and Longitude between -180 and 180" });
  }

  try {
    const [existingRows] = await pool.query(
      `SELECT l.id, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM lights l
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.id = ?`,
      [lightId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }
    if (!canAccessLightRecord(req.user, existingRows[0])) {
      return res.status(403).json({ error: "Not authorized to update this light" });
    }

    await pool.query(
      `UPDATE lights
       SET latitude = ?, longitude = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [lat, lng, lightId]
    );

    const [updatedLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [lightId]);
    res.json(updatedLight[0]);
  } catch (err) {
    console.error("❌ patchLightLocation error:", err.message);
    res.status(500).json({ error: "Failed to update light location" });
  }
};

// ── DELETE light ─────────────────────────────────────────────────────────────

const deleteLight = async (req, res) => {
  const lightId = parsePositiveInt(req.params.id);
  if (!lightId) {
    return res.status(400).json({ error: "Invalid light ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT l.id, l.name, l.serial_number, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM lights l
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.id = ?`,
      [lightId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }
    if (!canAccessLightRecord(req.user, rows[0])) {
      return res.status(403).json({ error: "Not authorized to delete this light" });
    }

    await pool.query("DELETE FROM lights WHERE id = ?", [lightId]);
    res.json({ ok: true, deleted: { id: rows[0].id, name: rows[0].name, serial_number: rows[0].serial_number } });
  } catch (err) {
    console.error("❌ deleteLight error:", err.message);
    res.status(500).json({ error: "Failed to delete light" });
  }
};

module.exports = {
  getAllLights,
  getLightById,
  createLight,
  updateLight,
  patchLightLocation,
  deleteLight,
};
