/**
 * District Routes — Directory listing and location creation (State -> District -> Ward).
 */

const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { ensureSecuritySchema } = require("../utils/securitySchema");
const { hasDangerousContent, sanitizeString } = require("../utils/security");

const router = express.Router();

router.use(authenticate);

const BASE_NAGARPALIKAS = [
  { id: "bhimtal", districtId: "nainital", name: "Bhimtal", wardCount: 9, gatewayCount: 24, lightCount: 520, onlineLights: 498, status: "Active" },
  { id: "bhowali", districtId: "nainital", name: "Bhowali", wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ramnagar", districtId: "nainital", name: "Ramnagar", wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "lalkua", districtId: "nainital", name: "Lalkua", wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "kaladhungi", districtId: "nainital", name: "Kaladhungi", wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
];

const BASE_WARDS = [
  { id: "ward-1", nagarpalikaId: "bhimtal", name: "Mallital", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-2", nagarpalikaId: "bhimtal", name: "Dak Bangla", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-3", nagarpalikaId: "bhimtal", name: "Bilaspur", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-4", nagarpalikaId: "bhimtal", name: "Naukuchiatal", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-5", nagarpalikaId: "bhimtal", name: "Tallital", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-6", nagarpalikaId: "bhimtal", name: "Junestate", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-7", nagarpalikaId: "bhimtal", name: "Kuantal", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-8", nagarpalikaId: "bhimtal", name: "Industrial Area", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "Active" },
  { id: "ward-9", nagarpalikaId: "bhimtal", name: "Mehragaon", gatewayCount: 0, lightCount: 0, onlineLights: 0, status: "At Risk" },
];

function mapDistrictRow(row) {
  return {
    id: row.id,
    state: row.state || "Uttarakhand",
    name: row.name,
    nagarpalikaCount: Number(row.nagarpalika_count || 0),
    wardCount: Number(row.ward_count || 0),
    gatewayCount: Number(row.gateway_count || 0),
    lightCount: Number(row.light_count || 0),
    onlineLights: Number(row.online_lights || 0),
    faults: Number(row.faults || 0),
    status: row.status === "At Risk" ? "At Risk" : "Active",
  };
}

function slugify(value, prefix = "item") {
  const base = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `${prefix}-${Date.now()}`;
}

function validateLocationField(val, label) {
  if (typeof val !== "string" || !val.trim()) {
    return { ok: false, error: `${label} is required` };
  }
  const trimmed = val.trim();
  if (trimmed.length > 150) {
    return { ok: false, error: `${label} cannot exceed 150 characters` };
  }
  if (hasDangerousContent(trimmed)) {
    return { ok: false, error: `${label} contains disallowed characters` };
  }
  return { ok: true, value: sanitizeString(trimmed) };
}

async function buildHierarchyPayload() {
  const [districtRows] = await pool.query(
    `SELECT id, state, name, nagarpalika_count, ward_count, gateway_count, light_count, online_lights, faults, status
     FROM districts
     ORDER BY seq ASC`
  );
  const [locationRows] = await pool.query(
    `SELECT id, state, district_id, district_name, nagarpalika_id, nagarpalika_name, ward_id, ward_name, latitude, longitude
     FROM district_locations
     ORDER BY id ASC`
  );

  const districts = districtRows.map(mapDistrictRow);
  const nagarpalikas = BASE_NAGARPALIKAS.map((n) => ({ ...n }));
  const wards = BASE_WARDS.map((w) => ({ ...w }));

  const nagarpalikaById = new Map(nagarpalikas.map((n) => [n.id, n]));
  const wardKeys = new Set(wards.map((w) => `${w.nagarpalikaId}:${w.name.toLowerCase()}`));

  for (const loc of locationRows) {
    let np = nagarpalikaById.get(loc.nagarpalika_id);
    if (!np) {
      np = {
        id: loc.nagarpalika_id,
        districtId: loc.district_id,
        name: loc.nagarpalika_name,
        wardCount: 0,
        gatewayCount: 0,
        lightCount: 0,
        onlineLights: 0,
        status: "Active",
      };
      nagarpalikaById.set(np.id, np);
      nagarpalikas.push(np);
    }

    const wKey = `${loc.nagarpalika_id}:${String(loc.ward_name).toLowerCase()}`;
    if (!wardKeys.has(wKey)) {
      wardKeys.add(wKey);
      wards.push({
        id: loc.ward_id,
        nagarpalikaId: loc.nagarpalika_id,
        name: loc.ward_name,
        gatewayCount: 0,
        lightCount: 0,
        onlineLights: 0,
        status: "Active",
        lat: loc.latitude !== null ? Number(loc.latitude) : undefined,
        lng: loc.longitude !== null ? Number(loc.longitude) : undefined,
      });
      np.wardCount += 1;
    }
  }

  return { districts, nagarpalikas, wards };
}

// ── GET /api/districts ───────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    await ensureSecuritySchema();
    const [rows] = await pool.query(
      `SELECT id, state, name, nagarpalika_count, ward_count, gateway_count, light_count, online_lights, faults, status
       FROM districts
       ORDER BY seq ASC`
    );
    res.json(rows.map(mapDistrictRow));
  } catch (err) {
    console.error("❌ List districts error:", err.message);
    res.status(500).json({ error: "Failed to fetch districts" });
  }
});

// ── GET /api/districts/locations ─────────────────────────────────────────────

router.get("/locations", async (req, res) => {
  try {
    await ensureSecuritySchema();
    const payload = await buildHierarchyPayload();
    res.json(payload);
  } catch (err) {
    console.error("❌ List district locations error:", err.message);
    res.status(500).json({ error: "Failed to fetch locations" });
  }
});

// ── POST /api/districts ──────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  const { name, state, status } = req.body || {};
  const vName = validateLocationField(name, "District name");
  if (!vName.ok) return res.status(400).json({ error: vName.error });

  const cleanState = typeof state === "string" && state.trim() ? sanitizeString(state.trim()) : null;
  const resolvedStatus = status === "At Risk" ? "At Risk" : "Active";

  try {
    await ensureSecuritySchema();

    const [dupRows] = await pool.query(
      `SELECT id FROM districts WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [vName.value]
    );
    if (dupRows.length > 0) {
      return res.status(409).json({ error: "District already exists" });
    }

    let candidateId = slugify(vName.value, "district");
    const [idRows] = await pool.query(`SELECT id FROM districts WHERE id = ? LIMIT 1`, [candidateId]);
    if (idRows.length > 0) candidateId = `${candidateId}-${Date.now()}`;

    await pool.query(
      `INSERT INTO districts (id, state, name, status, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [candidateId, cleanState, vName.value, resolvedStatus, req.user?.id || null]
    );

    const [createdRows] = await pool.query(
      `SELECT id, state, name, nagarpalika_count, ward_count, gateway_count, light_count, online_lights, faults, status
       FROM districts WHERE id = ?`,
      [candidateId]
    );

    res.status(201).json(mapDistrictRow(createdRows[0]));
  } catch (err) {
    console.error("❌ Create district error:", err.message);
    res.status(500).json({ error: "Failed to create district" });
  }
});

// ── POST /api/districts/locations ────────────────────────────────────────────

router.post("/locations", async (req, res) => {
  const { state, district, ward, lat, lng } = req.body || {};

  const vState = validateLocationField(state, "State");
  if (!vState.ok) return res.status(400).json({ error: vState.error });

  const vDistrict = validateLocationField(district, "District");
  if (!vDistrict.ok) return res.status(400).json({ error: vDistrict.error });

  const vWard = validateLocationField(ward, "Ward");
  if (!vWard.ok) return res.status(400).json({ error: vWard.error });

  const latitude = lat !== undefined && lat !== null && !Number.isNaN(Number(lat)) ? Number(lat) : null;
  const longitude = lng !== undefined && lng !== null && !Number.isNaN(Number(lng)) ? Number(lng) : null;

  try {
    await ensureSecuritySchema();

    // 1. Find or create district
    const [existingDistRows] = await pool.query(
      `SELECT id, state, name, nagarpalika_count, ward_count FROM districts WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [vDistrict.value]
    );

    let districtId;
    let districtName = vDistrict.value;

    if (existingDistRows.length > 0) {
      districtId = existingDistRows[0].id;
      districtName = existingDistRows[0].name;
      if (!existingDistRows[0].state) {
        await pool.query(`UPDATE districts SET state = ? WHERE id = ?`, [vState.value, districtId]);
      }
    } else {
      districtId = slugify(vDistrict.value, "district");
      const [idCheck] = await pool.query(`SELECT id FROM districts WHERE id = ? LIMIT 1`, [districtId]);
      if (idCheck.length > 0) districtId = `${districtId}-${Date.now()}`;

      await pool.query(
        `INSERT INTO districts (id, state, name, nagarpalika_count, ward_count, status, created_by)
         VALUES (?, ?, ?, 0, 0, 'Active', ?)`,
        [districtId, vState.value, districtName, req.user?.id || null]
      );
    }

    // 2. Duplicate ward check (both base Nainital wards and custom district_locations)
    if (districtId === "nainital") {
      const baseDup = BASE_WARDS.some(
        (w) => w.name.toLowerCase() === vWard.value.toLowerCase()
      );
      if (baseDup) {
        return res.status(409).json({ error: "This location already exists" });
      }
    }

    const [dupWardRows] = await pool.query(
      `SELECT id FROM district_locations WHERE district_id = ? AND LOWER(ward_name) = LOWER(?) LIMIT 1`,
      [districtId, vWard.value]
    );
    if (dupWardRows.length > 0) {
      return res.status(409).json({ error: "This location already exists" });
    }

    // 3. Resolve nagarpalika bucket for this district
    const existingBaseNp = BASE_NAGARPALIKAS.find((n) => n.districtId === districtId);
    const nagarpalikaId = existingBaseNp ? existingBaseNp.id : `${districtId}-nagarpalika`;
    const nagarpalikaName = existingBaseNp ? existingBaseNp.name : districtName;
    const wardId = `${districtId}-${slugify(vWard.value, "ward")}-${Date.now().toString().slice(-4)}`;

    await pool.query(
      `INSERT INTO district_locations
       (state, district_id, district_name, nagarpalika_id, nagarpalika_name, ward_id, ward_name, latitude, longitude, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vState.value,
        districtId,
        districtName,
        nagarpalikaId,
        nagarpalikaName,
        wardId,
        vWard.value,
        latitude,
        longitude,
        req.user?.id || null,
      ]
    );

    // 4. Recalculate nagarpalika_count and ward_count for this district
    const [customWardCountRows] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM district_locations WHERE district_id = ?`,
      [districtId]
    );
    const customWardsCount = Number(customWardCountRows[0]?.cnt || 0);
    const baseNpCount = districtId === "nainital" ? 1 : 0;
    const baseWardCount = districtId === "nainital" ? BASE_WARDS.length : 0;
    const finalNpCount = Math.max(baseNpCount, customWardsCount > 0 ? 1 : 0);
    const finalWardCount = baseWardCount + customWardsCount;

    await pool.query(
      `UPDATE districts SET nagarpalika_count = ?, ward_count = ? WHERE id = ?`,
      [finalNpCount, finalWardCount, districtId]
    );

    const payload = await buildHierarchyPayload();
    res.status(201).json(payload);
  } catch (err) {
    console.error("❌ Create district location error:", err.message);
    res.status(500).json({ error: "Failed to add location" });
  }
});

module.exports = router;
