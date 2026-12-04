/**
 * QR Code Routes — Authenticated QR scan provisioning with strict validation
 * and organization/installer ownership enforcement.
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  validateLightInput,
  sanitizeString,
  parsePositiveInt,
  getOrgUserId,
  canAccessLightRecord,
  canAccessGatewayRecord,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

// ── POST /api/qr/scan ────────────────────────────────────────────────────────

router.post("/scan", async (req, res) => {
  const { qr_code, latitude, longitude, installer_id, pole_number, name: requestName, gateway, light_id } = req.body || {};

  if (!qr_code || typeof qr_code !== "string") {
    return res.status(400).json({ error: "qr_code is required" });
  }
  if (latitude == null || longitude == null) {
    return res.status(400).json({ error: "latitude and longitude are required" });
  }
  if (light_id !== undefined && light_id !== null && !parsePositiveInt(light_id)) {
    return res.status(400).json({ error: "light_id must be a positive integer" });
  }

  // Parse QR Code format if it matches {serialnumber:xxx,name:yyy}
  let fullString = qr_code;
  if (requestName && typeof requestName === "string") {
    fullString += "," + requestName;
  }

  const serialMatch = fullString.match(/serialnumber\s*:\s*([^,.\}]+)/i);
  const nameMatch = fullString.match(/name\s*:\s*([^,.\}]+)/i);

  const parsedSerialNumber = serialMatch ? serialMatch[1].trim() : qr_code.trim();
  const parsedName = nameMatch ? nameMatch[1].trim() : (typeof requestName === "string" ? requestName.trim() : null);

  const validation = validateLightInput({
    name: parsedName,
    serial_number: parsedSerialNumber,
    pole_number,
    latitude,
    longitude,
    gateway_id: gateway,
  });

  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const effectiveInstallerId =
    req.user.role === "superadmin" && parsePositiveInt(installer_id)
      ? parsePositiveInt(installer_id)
      : req.user.id;
  const resolvedUserId = getOrgUserId(req.user);
  const sanitizedName = parsedName ? sanitizeString(parsedName).toLowerCase() : null;
  const cleanGatewayId = gateway ? parsePositiveInt(gateway) : null;
  const cleanPoleNumber = pole_number ? String(pole_number).trim() : null;

  const connection = await pool.getConnection();
  try {
    if (cleanGatewayId) {
      const [gwRows] = await connection.query(
        `SELECT g.id, g.installed_by, u.parent_id AS installer_parent_id
         FROM gateways g
         LEFT JOIN users u ON u.id = g.installed_by
         WHERE g.id = ?`,
        [cleanGatewayId]
      );
      if (gwRows.length === 0) {
        return res.status(404).json({ error: "Gateway not found" });
      }
      if (!canAccessGatewayRecord(req.user, gwRows[0])) {
        return res.status(403).json({ error: "Not authorized to assign this gateway" });
      }
    }

    await connection.beginTransaction();

    const [lightRows] = await connection.query(
      `SELECT l.id, l.serial_number, l.installer, l.user_id, inst.parent_id AS installer_parent_id
       FROM lights l
       LEFT JOIN users inst ON inst.id = l.installer
       WHERE l.serial_number = ?`,
      [parsedSerialNumber]
    );

    if (lightRows.length === 0) {
      const parsedLightId = light_id ? parsePositiveInt(light_id) : null;
      let insertQuery, insertValues;

      if (parsedLightId) {
        insertQuery = `
          INSERT INTO lights (id, name, serial_number, pole_number, latitude, longitude, installer, user_id, gateway_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        insertValues = [
          parsedLightId,
          sanitizedName,
          parsedSerialNumber,
          cleanPoleNumber || "0000",
          Number(latitude),
          Number(longitude),
          effectiveInstallerId,
          resolvedUserId,
          cleanGatewayId,
        ];
      } else {
        insertQuery = `
          INSERT INTO lights (name, serial_number, pole_number, latitude, longitude, installer, user_id, gateway_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        insertValues = [
          sanitizedName,
          parsedSerialNumber,
          cleanPoleNumber || "0000",
          Number(latitude),
          Number(longitude),
          effectiveInstallerId,
          resolvedUserId,
          cleanGatewayId,
        ];
      }

      const [lightResult] = await connection.query(insertQuery, insertValues);
      const newLightId = parsedLightId || lightResult.insertId;

      await connection.commit();
      return res.status(201).json({ message: "Light automatically created", light_id: newLightId });
    }

    // Light exists — verify ownership before updating
    const existingLight = lightRows[0];
    if (!canAccessLightRecord(req.user, existingLight)) {
      await connection.rollback();
      return res.status(403).json({ error: "Not authorized to update this light" });
    }

    const nextInstallerId =
      req.user.role === "superadmin" && parsePositiveInt(installer_id)
        ? parsePositiveInt(installer_id)
        : existingLight.installer || effectiveInstallerId;

    const updateFields = [
      "latitude = ?",
      "longitude = ?",
      "installer = ?",
      "updated_at = CURRENT_TIMESTAMP",
    ];
    const updateValues = [Number(latitude), Number(longitude), nextInstallerId];

    if (cleanPoleNumber) {
      updateFields.push("pole_number = ?");
      updateValues.push(cleanPoleNumber);
    }
    if (sanitizedName) {
      updateFields.push("name = ?");
      updateValues.push(sanitizedName);
    }
    if (cleanGatewayId) {
      updateFields.push("gateway_id = ?");
      updateValues.push(cleanGatewayId);
    }

    updateValues.push(existingLight.id);

    await connection.query(
      `UPDATE lights SET ${updateFields.join(", ")} WHERE id = ?`,
      updateValues
    );

    await connection.commit();

    const [updatedLightRows] = await connection.query("SELECT * FROM lights WHERE id = ?", [existingLight.id]);
    res.json({
      ok: true,
      message: "Light updated successfully via QR scan",
      light: updatedLightRows[0],
    });
  } catch (err) {
    await connection.rollback();
    console.error("❌ QR scan install error:", err.message);
    res.status(500).json({ error: "Failed to process QR scan" });
  } finally {
    connection.release();
  }
});

module.exports = router;
