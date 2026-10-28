/**
 * Light Controller — Full CRUD with joined light_status data.
 * Converted for MySQL (using mysql2/promise)
 */

const pool = require("../config/db");
const { validateLightInput, sanitizeString } = require("../utils/security");

// ── GET all lights with status ───────────────────────────────────────────────

const getAllLights = async (req, res) => {
  try {
    const [rows] = await pool.query(`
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
      ORDER BY l.id
    `);

    const formatted = rows.map((row) => {
      const isGatewayOnline = row.gateway_id ? Boolean(
        row.gateway_connection_status === 1 ||
        row.gateway_connection_status === true ||
        row.gateway_connection_status === 'on' ||
        row.gateway_connection_status === 'ON' ||
        row.gateway_connection_status === 'online' ||
        row.gateway_connection_status === 'Online'
      ) : true;

      return {
        ...row,
        connection_status: !isGatewayOnline ? 'off' : (row.connection_status || 'off'),
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error("❌ getAllLights error:", err.message);
    res.status(500).json({ error: "Failed to fetch lights" });
  }
};

// ── GET single light by ID ──────────────────────────────────────────────────

const getLightById = async (req, res) => {
  try {
    const [rows] = await pool.query(`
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
      WHERE l.id = ?
    `, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }

    const row = rows[0];
    const isGatewayOnline = row.gateway_id ? Boolean(
      row.gateway_connection_status === 1 ||
      row.gateway_connection_status === true ||
      row.gateway_connection_status === 'on' ||
      row.gateway_connection_status === 'ON' ||
      row.gateway_connection_status === 'online' ||
      row.gateway_connection_status === 'Online'
    ) : true;

    res.json({
      ...row,
      connection_status: !isGatewayOnline ? 'off' : (row.connection_status || 'off'),
    });
  } catch (err) {
    console.error("❌ getLightById error:", err.message);
    res.status(500).json({ error: "Failed to fetch light" });
  }
};

// ── POST create light ────────────────────────────────────────────────────────

const createLight = async (req, res) => {
  const {
    name, serial_number, pole_number,
    latitude, longitude, installer, user_id, gateway_id
  } = req.body;

  if (!serial_number || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: "serial_number, latitude, and longitude are required" });
  }

  // Strict server-side input validation (Finding 008)
  const validation = validateLightInput({
    name,
    serial_number,
    pole_number,
    latitude,
    longitude,
    gateway_id
  });

  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors
    });
  }

  try {
    const installerId = installer || (req.user && req.user.id) || 1;
    
    // Determine the main organization ID (user_id)
    let defaultUserId = 1;
    if (req.user) {
      defaultUserId = req.user.parent_id === null ? req.user.id : req.user.parent_id;
    }
    const userId = user_id || defaultUserId;

    // MySQL doesn't support RETURNING, so we grab the insertId and SELECT it
    const normalizedName = name ? sanitizeString(name).toLowerCase() : null;
    const [result] = await pool.query(`
      INSERT INTO lights (name, serial_number, pole_number, latitude, longitude, installer, user_id, gateway_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      normalizedName,
      String(serial_number).trim(),
      pole_number ? String(pole_number).trim() : "0000",
      Number(latitude),
      Number(longitude),
      installerId,
      userId,
      gateway_id ? Number(gateway_id) : null,
    ]);

    const [newLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [result.insertId]);

    res.status(201).json(newLight[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) { // MySQL unique violation
      return res.status(409).json({ error: "Serial number already exists" });
    }
    console.error("❌ createLight error:", err.message);
    res.status(500).json({ error: "Failed to create light" });
  }
};

// ── PUT update light ─────────────────────────────────────────────────────────

const updateLight = async (req, res) => {
  const { name, serial_number, pole_number, latitude, longitude, connection_status, fault_status, gateway_id } = req.body;

  // Strict server-side input validation (Finding 008)
  const validation = validateLightInput({
    name,
    serial_number,
    pole_number,
    latitude,
    longitude,
    gateway_id
  });

  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors
    });
  }

  if (connection_status !== undefined && !["on", "off"].includes(connection_status)) {
    return res.status(400).json({ error: "connection_status must be 'on' or 'off'" });
  }

  if (fault_status !== undefined && !["active", "fault"].includes(fault_status)) {
    return res.status(400).json({ error: "fault_status must be 'active' or 'fault'" });
  }

  try {
    const fields = [];
    const values = [];

    if (name !== undefined) { fields.push(`name = ?`); values.push(name ? sanitizeString(name).toLowerCase() : null); }
    if (serial_number !== undefined) { fields.push(`serial_number = ?`); values.push(String(serial_number).trim()); }
    if (pole_number !== undefined) { fields.push(`pole_number = ?`); values.push(String(pole_number).trim()); }
    if (latitude !== undefined) { fields.push(`latitude = ?`); values.push(Number(latitude)); }
    if (longitude !== undefined) { fields.push(`longitude = ?`); values.push(Number(longitude)); }
    if (connection_status !== undefined) { fields.push(`connection_status = ?`); values.push(connection_status); }
    if (fault_status !== undefined) { fields.push(`fault_status = ?`); values.push(fault_status); }
    if (gateway_id !== undefined) { fields.push(`gateway_id = ?`); values.push(gateway_id === "" || gateway_id === null ? null : Number(gateway_id)); }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(req.params.id);

    const [result] = await pool.query(
      `UPDATE lights SET ${fields.join(", ")} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Light not found" });
    }

    // Fetch the updated record since MySQL lacks RETURNING
    const [updatedLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [req.params.id]);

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
  const { latitude, longitude } = req.body;

  if (latitude == null || longitude == null) {
    return res.status(400).json({ error: "latitude and longitude are required" });
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Latitude must be between -90 and 90, and Longitude between -180 and 180" });
  }

  try {
    const [result] = await pool.query(`
      UPDATE lights
      SET latitude = ?, longitude = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [lat, lng, req.params.id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Light not found" });
    }

    // Fetch the updated record
    const [updatedLight] = await pool.query("SELECT * FROM lights WHERE id = ?", [req.params.id]);

    res.json(updatedLight[0]);
  } catch (err) {
    console.error("❌ patchLightLocation error:", err.message);
    res.status(500).json({ error: "Failed to update light location" });
  }
};

// ── DELETE light ─────────────────────────────────────────────────────────────

const deleteLight = async (req, res) => {
  try {
    // Select the record first so we can return the data (MySQL lacks RETURNING)
    const [rows] = await pool.query(
      "SELECT id, name, serial_number FROM lights WHERE id = ?",
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Light not found" });
    }

    await pool.query("DELETE FROM lights WHERE id = ?", [req.params.id]);

    res.json({ ok: true, deleted: rows[0] });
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