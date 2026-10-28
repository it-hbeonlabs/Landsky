/**
 * Status Sweep Service — Marks devices and gateways as offline if they haven't been seen in 15 minutes.
 */

const pool = require("../config/db");
const { broadcastEvent } = require("./eventService");

const SWEEP_INTERVAL_MS = 10 * 1000; // Run every 10 seconds for real-time accuracy
const LIGHT_TIMEOUT_MINUTES = 15; // 15 minutes timeout for lights
const GATEWAY_TIMEOUT_SECONDS = 90; // 90 seconds timeout for gateways (ChirpStack stats interval is 30s)

let sweepInterval = null;
let isSweeping = false;

async function sweepOfflineDevices() {
  if (isSweeping) return;
  isSweeping = true;
  
  try {
    // 1. Mark lights as offline if last_seen_time > 15 mins ago
    const [lightsResult] = await pool.query(`
      UPDATE lights 
      SET connection_status = 'off' 
      WHERE connection_status = 'on' 
        AND last_seen_time < (NOW() - INTERVAL ? MINUTE)
    `, [LIGHT_TIMEOUT_MINUTES]);

    if (lightsResult.affectedRows > 0) {
      console.log(`🧹 Marked ${lightsResult.affectedRows} lights as offline (no data > 15m)`);
      broadcastEvent({ type: "LIGHT_STATUS_CHANGED" });
    }

    // 2. Mark gateways as offline if last_seen > 90 seconds ago
    const [gatewaysResult] = await pool.query(`
      UPDATE gateways 
      SET connection_status = 0 
      WHERE connection_status = 1 
        AND (last_seen IS NULL OR last_seen < (NOW() - INTERVAL ? SECOND))
    `, [GATEWAY_TIMEOUT_SECONDS]);

    if (gatewaysResult.affectedRows > 0) {
      console.log(`🧹 Marked ${gatewaysResult.affectedRows} gateways as offline (no stats > ${GATEWAY_TIMEOUT_SECONDS}s)`);
      broadcastEvent({ type: "GATEWAY_STATUS_CHANGED" });
    }

    // 3. Mark lights as offline if their assigned gateway is offline
    const [gwLightsResult] = await pool.query(`
      UPDATE lights l
      JOIN gateways g ON l.gateway_id = g.id
      SET l.connection_status = 'off'
      WHERE (g.connection_status = 0 OR g.connection_status IS NULL OR g.connection_status = FALSE)
        AND l.connection_status = 'on'
    `);

    if (gwLightsResult.affectedRows > 0) {
      console.log(`🧹 Marked ${gwLightsResult.affectedRows} lights as offline (their gateway is offline)`);
      broadcastEvent({ type: "LIGHT_STATUS_CHANGED" });
    }

  } catch (err) {
    console.error("❌ Status sweep error:", err.message);
  } finally {
    isSweeping = false;
  }
}

function initStatusSweep() {
  if (sweepInterval) {
    clearInterval(sweepInterval);
  }
  
  console.log(`🧹 Initializing offline status sweep (Gateway: ${GATEWAY_TIMEOUT_SECONDS}s, Lights: ${LIGHT_TIMEOUT_MINUTES}m)...`);
  
  // Run immediately on startup
  sweepOfflineDevices();
  
  // Then run periodically
  sweepInterval = setInterval(sweepOfflineDevices, SWEEP_INTERVAL_MS);
}

module.exports = {
  initStatusSweep
};
