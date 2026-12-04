/**
 * Zone Allotment Routes — Role-based District / Nagarpalika / Ward assignment
 *
 * Permissions:
 * - superadmin: can allot zones to both 'user' and 'installer', view all, and remove any allotment
 * - user:       can allot zones ONLY to 'installer' (under their org), view their own & installers' zones,
 *               and remove allotments belonging to their installers
 * - installer:  read-only; can only view zones allotted to themselves
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  parsePositiveInt,
  hasDangerousContent,
  sanitizeString,
  getOrgUserId,
} = require("../utils/security");

const router = express.Router();

router.use(authenticate);

const MAX_FIELD_LEN = 150;

function validateZoneField(val, label) {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { ok: true, value: null };
  }
  if (typeof val !== "string" && typeof val !== "number") {
    return { ok: false, error: `${label} must be a valid string` };
  }
  const str = String(val).trim();
  if (str.length > MAX_FIELD_LEN) {
    return { ok: false, error: `${label} cannot exceed ${MAX_FIELD_LEN} characters` };
  }
  if (hasDangerousContent(str)) {
    return { ok: false, error: `${label} contains disallowed characters` };
  }
  return { ok: true, value: sanitizeString(str) };
}

const SELECT_ZONE_SQL = `
  SELECT za.id,
         za.user_id,
         za.zone_name,
         za.district,
         za.nagarpalika,
         za.ward,
         za.location,
         za.area,
         za.region,
         za.allotted_by,
         za.created_at,
         za.updated_at,
         u.username AS member_username,
         u.email AS member_email,
         u.first_name AS member_first_name,
         u.last_name AS member_last_name,
         u.role AS member_role,
         u.parent_id AS member_parent_id,
         ab.username AS allotted_by_username,
         ab.email AS allotted_by_email,
         ab.first_name AS allotted_by_first_name,
         ab.last_name AS allotted_by_last_name
  FROM zone_allotments za
  INNER JOIN users u ON u.id = za.user_id
  LEFT JOIN users ab ON ab.id = za.allotted_by
`;

function canViewMemberZones(reqUser, targetUser) {
  if (!reqUser || !targetUser) return false;
  if (reqUser.role === "superadmin") return true;
  if (reqUser.role === "user") {
    const orgId = Number(getOrgUserId(reqUser));
    return (
      Number(targetUser.id) === Number(reqUser.id) ||
      Number(targetUser.parent_id) === orgId
    );
  }
  if (reqUser.role === "installer") {
    return Number(targetUser.id) === Number(reqUser.id);
  }
  return false;
}

// ── GET /api/zones ───────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const requestedUserId = req.query.user_id !== undefined ? parsePositiveInt(req.query.user_id) : null;
    if (req.query.user_id !== undefined && !requestedUserId) {
      return res.status(400).json({ error: "Invalid user_id query parameter" });
    }

    if (requestedUserId) {
      const [targetRows] = await pool.query(
        "SELECT id, role, parent_id FROM users WHERE id = ?",
        [requestedUserId]
      );
      if (targetRows.length === 0) {
        return res.status(404).json({ error: "Member not found" });
      }
      if (!canViewMemberZones(req.user, targetRows[0])) {
        return res.status(403).json({ error: "Not authorized to view zones for this member" });
      }
      const [rows] = await pool.query(
        `${SELECT_ZONE_SQL} WHERE za.user_id = ? ORDER BY za.created_at DESC, za.id DESC`,
        [requestedUserId]
      );
      return res.json(rows);
    }

    if (req.user.role === "superadmin") {
      const [rows] = await pool.query(
        `${SELECT_ZONE_SQL} ORDER BY za.created_at DESC, za.id DESC`
      );
      return res.json(rows);
    }

    if (req.user.role === "user") {
      const orgId = Number(getOrgUserId(req.user));
      const [rows] = await pool.query(
        `${SELECT_ZONE_SQL}
         WHERE za.user_id = ? OR u.parent_id = ?
         ORDER BY za.created_at DESC, za.id DESC`,
        [req.user.id, orgId]
      );
      return res.json(rows);
    }

    if (req.user.role === "installer") {
      const [rows] = await pool.query(
        `${SELECT_ZONE_SQL}
         WHERE za.user_id = ?
         ORDER BY za.created_at DESC, za.id DESC`,
        [req.user.id]
      );
      return res.json(rows);
    }

    return res.status(403).json({ error: "Insufficient permissions" });
  } catch (err) {
    console.error("❌ List zones error:", err.message);
    res.status(500).json({ error: "Failed to fetch zone allotments" });
  }
});

// ── GET /api/zones/user/:userId ──────────────────────────────────────────────

router.get("/user/:userId", async (req, res) => {
  const targetUserId = parsePositiveInt(req.params.userId);
  if (!targetUserId) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  try {
    const [targetRows] = await pool.query(
      "SELECT id, role, parent_id FROM users WHERE id = ?",
      [targetUserId]
    );
    if (targetRows.length === 0) {
      return res.status(404).json({ error: "Member not found" });
    }

    if (!canViewMemberZones(req.user, targetRows[0])) {
      return res.status(403).json({ error: "Not authorized to view zones for this member" });
    }

    const [rows] = await pool.query(
      `${SELECT_ZONE_SQL} WHERE za.user_id = ? ORDER BY za.created_at DESC, za.id DESC`,
      [targetUserId]
    );
    res.json(rows);
  } catch (err) {
    console.error("❌ Fetch member zones error:", err.message);
    res.status(500).json({ error: "Failed to fetch member zones" });
  }
});

// ── POST /api/zones ──────────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  if (req.user.role === "installer") {
    return res.status(403).json({ error: "Installers are not authorized to allot zones" });
  }
  if (req.user.role !== "superadmin" && req.user.role !== "user") {
    return res.status(403).json({ error: "Insufficient permissions" });
  }

  const { user_id, district, nagarpalika, ward, zone_name, location, area, region } = req.body || {};
  const targetUserId = parsePositiveInt(user_id);
  if (!targetUserId) {
    return res.status(400).json({ error: "A valid team member (user_id) is required" });
  }

  const vDistrict = validateZoneField(district, "District");
  if (!vDistrict.ok) return res.status(400).json({ error: vDistrict.error });

  const vNagarpalika = validateZoneField(nagarpalika, "Nagarpalika");
  if (!vNagarpalika.ok) return res.status(400).json({ error: vNagarpalika.error });

  const vWard = validateZoneField(ward, "Ward");
  if (!vWard.ok) return res.status(400).json({ error: vWard.error });

  const vZone = validateZoneField(zone_name, "Zone name");
  if (!vZone.ok) return res.status(400).json({ error: vZone.error });

  const vLoc = validateZoneField(location, "Location");
  if (!vLoc.ok) return res.status(400).json({ error: vLoc.error });

  const vArea = validateZoneField(area, "Area");
  if (!vArea.ok) return res.status(400).json({ error: vArea.error });

  const vRegion = validateZoneField(region, "Region");
  if (!vRegion.ok) return res.status(400).json({ error: vRegion.error });

  const finalDistrict = vDistrict.value || vLoc.value || null;
  const finalNagarpalika = vNagarpalika.value || vArea.value || null;
  const finalWard = vWard.value || vRegion.value || null;

  const resolvedZoneName =
    vZone.value ||
    [finalDistrict, finalNagarpalika, finalWard].filter(Boolean).join(" • ");

  if (!resolvedZoneName) {
    return res.status(400).json({
      error: "Please select at least a District, Nagarpalika, or Ward",
    });
  }

  try {
    const [targetRows] = await pool.query(
      "SELECT id, role, parent_id FROM users WHERE id = ?",
      [targetUserId]
    );
    if (targetRows.length === 0) {
      return res.status(404).json({ error: "Selected team member not found" });
    }

    const targetUser = targetRows[0];

    if (req.user.role === "superadmin") {
      if (targetUser.role !== "user" && targetUser.role !== "installer") {
        return res.status(400).json({
          error: "Zones can only be allotted to User or Installer accounts",
        });
      }
    } else if (req.user.role === "user") {
      const orgId = Number(getOrgUserId(req.user));
      if (targetUser.role !== "installer" || Number(targetUser.parent_id) !== orgId) {
        return res.status(403).json({
          error: "User accounts can only allot zones to their own Installers",
        });
      }
    }

    const [dupRows] = await pool.query(
      `SELECT id FROM zone_allotments
       WHERE user_id = ?
         AND LOWER(COALESCE(district, '')) = LOWER(COALESCE(?, ''))
         AND LOWER(COALESCE(nagarpalika, '')) = LOWER(COALESCE(?, ''))
         AND LOWER(COALESCE(ward, '')) = LOWER(COALESCE(?, ''))
         AND LOWER(zone_name) = LOWER(?)`,
      [targetUserId, finalDistrict, finalNagarpalika, finalWard, resolvedZoneName]
    );

    if (dupRows.length > 0) {
      return res.status(409).json({
        error: "This zone is already allotted to the selected member",
      });
    }

    const [insertRes] = await pool.query(
      `INSERT INTO zone_allotments (user_id, zone_name, district, nagarpalika, ward, location, area, region, allotted_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetUserId,
        resolvedZoneName,
        finalDistrict,
        finalNagarpalika,
        finalWard,
        finalDistrict,
        finalNagarpalika,
        finalWard,
        req.user.id,
      ]
    );

    const [createdRows] = await pool.query(
      `${SELECT_ZONE_SQL} WHERE za.id = ?`,
      [insertRes.insertId]
    );

    res.status(201).json(createdRows[0]);
  } catch (err) {
    console.error("❌ Allot zone error:", err.message);
    res.status(500).json({ error: "Failed to allot zone" });
  }
});

// ── DELETE /api/zones/:id ────────────────────────────────────────────────────

router.delete("/:id", async (req, res) => {
  if (req.user.role === "installer") {
    return res.status(403).json({ error: "Installers are not authorized to remove zone allotments" });
  }
  if (req.user.role !== "superadmin" && req.user.role !== "user") {
    return res.status(403).json({ error: "Insufficient permissions" });
  }

  const zoneId = parsePositiveInt(req.params.id);
  if (!zoneId) {
    return res.status(400).json({ error: "Invalid zone allotment ID" });
  }

  try {
    const [rows] = await pool.query(
      `SELECT za.id, za.user_id, u.role AS target_role, u.parent_id AS target_parent_id
       FROM zone_allotments za
       INNER JOIN users u ON u.id = za.user_id
       WHERE za.id = ?`,
      [zoneId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Zone allotment not found" });
    }

    const record = rows[0];
    if (req.user.role === "user") {
      const orgId = Number(getOrgUserId(req.user));
      if (record.target_role !== "installer" || Number(record.target_parent_id) !== orgId) {
        return res.status(403).json({
          error: "Users can only remove zone allotments assigned to their Installers",
        });
      }
    }

    await pool.query("DELETE FROM zone_allotments WHERE id = ?", [zoneId]);
    res.json({ ok: true, deletedId: zoneId });
  } catch (err) {
    console.error("❌ Delete zone allotment error:", err.message);
    res.status(500).json({ error: "Failed to remove zone allotment" });
  }
});

module.exports = router;
