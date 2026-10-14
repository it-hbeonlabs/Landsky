/**
 * MQTT Service — subscribes to ChirpStack uplink topics for live telemetry.
 * 
 * ChirpStack publishes uplink messages on:
 *   application/+/device/+/event/up
 * 
 * We parse the decoded_payload from the uplink and:
 *   1. Store it in the in-memory telemetry store (fast reads)
 *   2. UPSERT into light_status table (persistent)
 *   3. UPDATE lights.last_seen_time, connection_status, fault_status
 */

const mqtt = require("mqtt");
const { updateTelemetry, getTelemetry } = require("./telemetryStore");
const { broadcastEvent } = require("./eventService");
const { getTargetCommand, clearTargetCommand, incrementRetry } = require("./commandStore");
const pool = require("../config/db");

const deviceDevEuiMap = new Map();

let client = null;

function initMqttClient() {
  const host = process.env.CHIRPSTACK_MQTT_HOST || "66.116.227.217";
  const port = process.env.CHIRPSTACK_MQTT_PORT || "1883";
  const username = process.env.CHIRPSTACK_MQTT_USERNAME || "landsky";
  const password = process.env.CHIRPSTACK_MQTT_PASSWORD || "Landsky@MQTT2026!";
  
  const protocol = port === "8883" ? "mqtts" : "mqtt";
  const url = `${protocol}://${host}:${port}`;

  console.log(`🔌 Connecting to MQTT broker: ${url}`);
  console.log(`   Username: ${username}`);

  const options = {
    username,
    password,
    clientId: `smartlight-backend-${Date.now()}`,
    clean: true,
    connectTimeout: 10000,
    reconnectPeriod: 5000,
  };

  if (protocol === "mqtts") {
    // For self-signed certificates
    options.rejectUnauthorized = false;
    options.secureProtocol = "TLSv1_2_method";
  }

  client = mqtt.connect(url, options);

  client.on("connect", () => {
    console.log("✅ MQTT connected to ChirpStack broker");

    const appId = process.env.CHIRPSTACK_APP_ID || "+";
    const devEui = process.env.CHIRPSTACK_DEV_EUI || "+";

    // Subscribe to ChirpStack uplink events
    const topic = `application/${appId}/device/${devEui}/event/up`;
    
    client.subscribe(topic, { qos: 0 }, (err) => {
      if (err) {
        console.error("❌ MQTT subscribe error:", err.message);
      } else {
        console.log(`📡 Subscribed to: ${topic}`);
      }
    });

    // Subscribe to Gateway diagnostic topics
    const gwTopics = ["+/gateway/#", "gateway/#", "+/gateway/+/state/conn", "+/gateway/+/event/stats", "+/gateway/+/event/up"];
    client.subscribe(gwTopics, { qos: 0 }, (err) => {
      if (err) {
        console.error("❌ MQTT subscribe error (gateways):", err.message);
      } else {
        console.log(`📡 Subscribed to gateway topics: ${gwTopics.join(", ")}`);
      }
    });
  });

/**
 * Parse gateway connection state from MQTT payload (handles JSON and Protobuf)
 */
function isGatewayConnOnline(buf) {
  if (!buf || buf.length === 0) return false;
  try {
    const json = JSON.parse(buf.toString("utf8"));
    const s = String(json.state || json.connState || "").toUpperCase();
    if (s === "ONLINE" || s === "CONNECTED") return true;
    if (s === "OFFLINE" || s === "DISCONNECTED") return false;
  } catch (_) {}

  const str = buf.toString("utf8");
  if (str.includes("OFFLINE") || str.includes("DISCONNECTED")) return false;
  if (str.includes("ONLINE") || str.includes("CONNECTED")) return true;

  // In Protobuf binary: Field 2 is Varint tag 0x10.
  // 0x10 0x01 = ONLINE (1)
  // 0x10 0x00 = OFFLINE (0)
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i] === 0x10) {
      if (buf[i + 1] === 0x01) return true;
      if (buf[i + 1] === 0x00) return false;
    }
  }
  // Protobuf 3 omits default 0 (OFFLINE)
  return false;
}

  client.on("message", async (topic, message) => {
    try {
      // ── Handle Gateway Topics ───────────────────────────────────────────────
      if (topic.includes("/gateway/")) {
        const parts = topic.split("/");
        const gwIdx = parts.indexOf("gateway");
        const gwId = gwIdx !== -1 && parts[gwIdx + 1] ? parts[gwIdx + 1] : parts[2];
        
        if (gwId) {
          try {
            if (topic.endsWith("/state/conn")) {
              const isConnected = isGatewayConnOnline(message);
              if (isConnected) {
                await pool.query(
                  "UPDATE gateways SET connection_status = 1, last_seen = CURRENT_TIMESTAMP WHERE LOWER(eui) = LOWER(?)",
                  [gwId]
                );
              } else {
                await pool.query(
                  "UPDATE gateways SET connection_status = 0 WHERE LOWER(eui) = LOWER(?)",
                  [gwId]
                );
                await pool.query(
                  "UPDATE lights SET connection_status = 'off' WHERE gateway_id = (SELECT id FROM gateways WHERE LOWER(eui) = LOWER(?) LIMIT 1)",
                  [gwId]
                );
              }
              broadcastEvent({
                type: "GATEWAY_STATUS_CHANGED",
                eui: gwId,
                status: isConnected ? 1 : 0
              });
            } else if (topic.endsWith("/event/stats") || topic.endsWith("/event/up")) {
              await pool.query(
                "UPDATE gateways SET connection_status = 1, last_seen = CURRENT_TIMESTAMP WHERE LOWER(eui) = LOWER(?)",
                [gwId]
              );
              broadcastEvent({
                type: "GATEWAY_STATUS_CHANGED",
                eui: gwId,
                status: 1
              });
            }
          } catch (err) {
            console.error(`❌ DB error updating gateway ${gwId}:`, err.message);
          }
        }
        return; // Skip device telemetry processing for gateway events
      }

      // ── Handle Device Telemetry ─────────────────────────────────────────────
      const payload = JSON.parse(message.toString());
      const deviceId = payload.deviceInfo ? payload.deviceInfo.deviceName : "unknown";
      const devEui = payload.deviceInfo ? payload.deviceInfo.devEui : null;
      const appId = payload.deviceInfo ? payload.deviceInfo.applicationId : null;

      if (deviceId !== "unknown" && devEui && appId) {
        deviceDevEuiMap.set(deviceId, { devEui, appId });
      }

      // If this uplink routed through gateways, mark them active
      if (Array.isArray(payload.rxInfo)) {
        for (const rx of payload.rxInfo) {
          if (rx.gatewayId) {
            try {
              await pool.query(
                "UPDATE gateways SET connection_status = 1, last_seen = CURRENT_TIMESTAMP WHERE LOWER(eui) = LOWER(?)",
                [rx.gatewayId]
              );
            } catch (_) {}
          }
        }
      }

      let telemetryData = {};

      if (payload.object && Object.keys(payload.object).length > 0) {
        telemetryData = parseDecodedPayload(payload.object);
      } else if (payload.data) {
        telemetryData = parseRawPayload(payload.data);
      } else {
        console.log(`⚠️  No object or data in message for ${deviceId}`);
        return;
      }

      // Add radio metadata
      if (payload.rxInfo && payload.rxInfo.length > 0) {
        const rx = payload.rxInfo[0];
        telemetryData.rssi = rx.rssi;
        telemetryData.snr = rx.snr;
      }

      // Add f_port for reference
      telemetryData.f_port = payload.fPort;

      console.log(`📨 Telemetry [${deviceId}]:`, JSON.stringify(telemetryData).slice(0, 120));

      // Check if this is a partial Ack payload (e.g. just brightness) rather than full telemetry
      // Full telemetry should have input_voltage_V or operating_time_hours
      const isFullTelemetry = telemetryData.input_voltage_V !== null && telemetryData.input_voltage_V !== undefined 
                           || telemetryData.operating_time_hours !== null && telemetryData.operating_time_hours !== undefined;

      if (isFullTelemetry) {
        // 1. Update in-memory store (fast reads)
        updateTelemetry(deviceId, telemetryData);

        // 2. Persist to database
        persistTelemetryToDb(deviceId, telemetryData).catch((err) =>
          console.error(`❌ DB persist error for ${deviceId}:`, err.message)
        );
      } else {
        // It's a partial ACK payload (just brightness).
        // The user specifically wants to only update the UI if the light toggles ON/OFF (i.e. x or y is 0).
        const currentTelemetry = getTelemetry(deviceId);
        if (currentTelemetry && telemetryData.brightness_percent !== undefined) {
          const oldBrightness = currentTelemetry.brightness_percent || 0;
          const newBrightness = telemetryData.brightness_percent || 0;
          
          if (oldBrightness === 0 || newBrightness === 0) {
            try {
              const [lRows] = await pool.query("SELECT id FROM lights WHERE name = ?", [deviceId]);
              if (lRows.length > 0) {
                const [logRows] = await pool.query("SELECT dim_value FROM light_action_logs WHERE light_id = ? ORDER BY created_at DESC LIMIT 1", [lRows[0].id]);
                if (logRows.length > 0) {
                  const expected = logRows[0].dim_value;
                  if (Math.abs(newBrightness - expected) <= 2) {
                    // Toggling ON or OFF: update the store to trigger the UI change, keeping existing fields
                    const relayState = newBrightness > 0 ? 'closed' : 'open';
                    const merged = { ...currentTelemetry, brightness_percent: newBrightness, relay_state: relayState };
                    updateTelemetry(deviceId, merged);
                    broadcastEvent({
                      type: "LIGHT_STATUS_CHANGED",
                      deviceId,
                      brightness_percent: newBrightness,
                      relay_state: relayState,
                      timestamp: Date.now(),
                    });
                    pool.query("UPDATE light_status SET brightness_percent = ?, relay_state = ? WHERE light_id = ?", [newBrightness, relayState, lRows[0].id]).catch(() => {});
                    console.log(`⚡ Ack payload toggled power for ${deviceId} (matched log ${expected}% -> ${newBrightness}%). UI updated.`);
                  } else {
                    console.log(`⚡ Ack payload for ${deviceId} (${newBrightness}%) ignored for UI, expected log (${expected}%).`);
                  }
                }
              }
            } catch (err) {
              console.error(`❌ DB error checking action logs for ${deviceId}:`, err.message);
            }
          } else {
            console.log(`⚡ Ack payload for ${deviceId} (${oldBrightness}% -> ${newBrightness}%) ignored for UI to prevent slider bounce.`);
          }
        }
      }

      // ── Command verification & retry ────────────────────────────────────────
      const target = getTargetCommand(deviceId);
      if (target) {
        const maxRetries = 3;

        // --- Case 1: brightness-based commands (dimming / on / off) ---
        if (target.expectedBrightness !== null && telemetryData.brightness_percent !== undefined && telemetryData.brightness_percent !== null) {
          if (Math.abs(telemetryData.brightness_percent - target.expectedBrightness) > 1) {
            if (target.retryCount < maxRetries) {
              console.log(`⚠️  Brightness mismatch for ${deviceId}: got ${telemetryData.brightness_percent}%, expected ${target.expectedBrightness}%. Resending... (attempt ${target.retryCount + 1})`);
              incrementRetry(deviceId);
              sendDownlink(deviceId, target.hexPayload, 1).catch(err => console.error(`❌ Retry downlink error for ${deviceId}:`, err.response?.data || err.message));
            } else {
              console.log(`❌ Max retries reached for ${deviceId} (brightness). Giving up.`);
              clearTargetCommand(deviceId);
            }
          } else {
            console.log(`✅ Brightness confirmed ${target.expectedBrightness}% for ${deviceId}.`);
            clearTargetCommand(deviceId);
          }

        // --- Case 2: colour-based commands (warm / white) ---
        } else if (target.expectedColor !== null && telemetryData.led_mode !== undefined && telemetryData.led_mode !== null) {
          if (telemetryData.led_mode !== target.expectedColor) {
            if (target.retryCount < maxRetries) {
              console.log(`⚠️  LED mode mismatch for ${deviceId}: got '${telemetryData.led_mode}', expected '${target.expectedColor}'. Resending... (attempt ${target.retryCount + 1})`);
              incrementRetry(deviceId);
              sendDownlink(deviceId, target.hexPayload, 1).catch(err => console.error(`❌ Retry downlink error for ${deviceId}:`, err.response?.data || err.message));
            } else {
              console.log(`❌ Max retries reached for ${deviceId} (colour). Giving up.`);
              clearTargetCommand(deviceId);
            }
          } else {
            console.log(`✅ LED mode confirmed '${target.expectedColor}' for ${deviceId}.`);
            clearTargetCommand(deviceId);
          }
        }
      }

    } catch (err) {
      console.error("❌ MQTT message parse error:", err.message);
    }
  });

  client.on("error", (err) => {
    console.error("❌ MQTT error:", err.message);
  });

  client.on("reconnect", () => {
    console.log("🔄 MQTT reconnecting...");
  });

  client.on("close", () => {
    console.log("🔌 MQTT connection closed");
  });
}

// ── Database Persistence ────────────────────────────────────────────────────

/**
 * Persist telemetry data to the database.
 * 1. Looks up the light by its ChirpStack device name
 * 2. UPSERTs into light_status
 * 3. Updates lights.last_seen_time, connection_status, fault_status
 */
async function persistTelemetryToDb(deviceId, data) {
  // Find the light by name (ChirpStack device_id matches lights.name)
  const [lightRows] = await pool.query(
    "SELECT id, fault_status FROM lights WHERE name = ?",
    [deviceId]
  );

  if (lightRows.length === 0) {
    // Device not registered in DB — skip persistence
    return;
  }

  const lightId = lightRows[0].id;

  // Calculate total power saved based on operating_time_hours delta
  let newTotalSavedKwh = 0.0;
  try {
    const [statusRows] = await pool.query(
      "SELECT operating_time_hours, brightness_percent, total_power_saved_kwh FROM light_status WHERE light_id = ?",
      [lightId]
    );

    if (statusRows.length > 0 && data.operating_time_hours !== undefined && data.operating_time_hours !== null) {
      const oldOpTime = statusRows[0].operating_time_hours || 0;
      const newOpTime = data.operating_time_hours;
      const currentSaved = parseFloat(statusRows[0].total_power_saved_kwh) || 0.0;

      if (newOpTime > oldOpTime) {
        const deltaHours = newOpTime - oldOpTime;
        const oldBrightness = statusRows[0].brightness_percent || 0;
        
        // Assume 100W light max power
        const maxPowerW = 100.0;
        const powerSavedW = maxPowerW * (1.0 - (oldBrightness / 100.0));
        const energySavedKwh = (powerSavedW * deltaHours) / 1000.0;
        
        newTotalSavedKwh = currentSaved + energySavedKwh;
      } else {
        newTotalSavedKwh = currentSaved;
      }
    }
  } catch (err) {
    console.error("❌ Error calculating power saved:", err.message);
  }

  try {
    // UPSERT light_status
    await pool.query(`
      INSERT INTO light_status (
        light_id, brightness_percent, fault_status,
        input_current_mA, input_frequency_Hz, input_power_W, input_voltage_V,
        internal_temp_C, lamp_on_time_hours, led_mode, led_power_W,
        operating_time_hours, output_current_mA, output_voltage_V,
        power_factor, relay_state, total_power_saved_kwh
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        brightness_percent    = COALESCE(?, light_status.brightness_percent),
        fault_status          = COALESCE(?, light_status.fault_status),
        input_current_mA      = COALESCE(?, light_status.input_current_mA),
        input_frequency_Hz    = COALESCE(?, light_status.input_frequency_Hz),
        input_power_W         = COALESCE(?, light_status.input_power_W),
        input_voltage_V       = COALESCE(?, light_status.input_voltage_V),
        internal_temp_C       = COALESCE(?, light_status.internal_temp_C),
        lamp_on_time_hours    = COALESCE(?, light_status.lamp_on_time_hours),
        led_mode              = COALESCE(?, light_status.led_mode),
        led_power_W           = COALESCE(?, light_status.led_power_W),
        operating_time_hours  = COALESCE(?, light_status.operating_time_hours),
        output_current_mA     = COALESCE(?, light_status.output_current_mA),
        output_voltage_V      = COALESCE(?, light_status.output_voltage_V),
        power_factor          = COALESCE(?, light_status.power_factor),
        relay_state           = COALESCE(?, light_status.relay_state),
        total_power_saved_kwh = ?
    `, [
      // INSERT values
      lightId,
      data.brightness_percent ?? null,
      data.fault_status ?? null,
      data.input_current_mA ?? null,
      data.input_frequency_Hz ?? null,
      data.input_power_W ?? null,
      data.input_voltage_V ?? null,
      data.internal_temp_C ?? null,
      data.lamp_on_time_hours ?? null,
      data.led_mode ?? null,
      data.led_power_W ?? null,
      data.operating_time_hours ?? null,
      data.output_current_mA ?? null,
      data.output_voltage_V ?? null,
      data.power_factor ?? null,
      data.relay_state ?? null,
      newTotalSavedKwh,
      
      // UPDATE values
      data.brightness_percent ?? null,
      data.fault_status ?? null,
      data.input_current_mA ?? null,
      data.input_frequency_Hz ?? null,
      data.input_power_W ?? null,
      data.input_voltage_V ?? null,
      data.internal_temp_C ?? null,
      data.lamp_on_time_hours ?? null,
      data.led_mode ?? null,
      data.led_power_W ?? null,
      data.operating_time_hours ?? null,
      data.output_current_mA ?? null,
      data.output_voltage_V ?? null,
      data.power_factor ?? null,
      data.relay_state ?? null,
      newTotalSavedKwh
    ]);
    updateTelemetry(deviceId, { ...data, total_power_saved_kwh: newTotalSavedKwh });
    broadcastEvent({
      type: "LIGHT_STATUS_CHANGED",
      deviceId,
      lightId,
      brightness_percent: data.brightness_percent,
      relay_state: data.relay_state,
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error(`❌ DB error UPSERTING light_status for ${deviceId}:`, err.message);
  }

  try {
    // Update lights table
    const faultVal = data.fault_status;
    const dbFaultStatus = (faultVal && faultVal !== "0" && faultVal !== "active" && faultVal !== "Normal") ? "fault" : "active";

    await pool.query(`
      UPDATE lights
      SET last_seen_time    = CURRENT_TIMESTAMP,
          connection_status = 'on',
          fault_status      = ?,
          updated_at        = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [dbFaultStatus, lightId]);

    console.log(`✅ Marked ${deviceId} as ONLINE in DB.`);
  } catch (err) {
    console.error(`❌ DB error UPDATING lights table for ${deviceId}:`, err.message);
  }

  // Insert into alerts table if transitioning to fault
  const dbFaultStatus = (data.fault_status && data.fault_status !== "0" && data.fault_status !== "active" && data.fault_status !== "Normal") ? "fault" : "active";
  if (dbFaultStatus === "fault" && lightRows[0].fault_status !== "fault") {
    try {
      let realProblem = "Hardware Fault";
      let detailMsg = `Device reported fault status: ${data.fault_status}`;

      if (data.fault_status === "1" || data.fault_status === 1) {
        realProblem = "SHORT CIRCUIT";
        detailMsg = "FAULT: Short circuit on LED output!";
      } else if (data.fault_status === "2" || data.fault_status === 2) {
        realProblem = "OPEN CIRCUIT";
        detailMsg = "FAULT: Open circuit on LED output!";
      } else {
        realProblem = `Unknown Fault (${data.fault_status})`;
        detailMsg = `Unknown fault code: ${data.fault_status}`;
      }

      await pool.query(`
        INSERT INTO alerts (light_id, alert_type, severity, message, acknowledged_by, resolved_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [lightId, realProblem, 'high', detailMsg, 1, 1]);
    } catch (err) {
      console.error(`⚠️ Failed to insert alert for ${deviceId}:`, err.message);
    }
  }
}

/**
 * Parse the ChirpStack decoded_payload into our telemetry format.
 * The payload decoder on ChirpStack should output fields like:
 *   brightness_percent, output_current_mA, output_voltage_V, led_power_W, etc.
 */
function parseDecodedPayload(decoded) {
  return {
    brightness_percent: decoded.brightness_percent ?? decoded.brightness ?? null,
    output_current_mA: decoded.output_current_mA ?? decoded.outputCurrent ?? null,
    output_voltage_V: decoded.output_voltage_V ?? decoded.outputVoltage ?? null,
    led_power_W: decoded.led_power_W ?? decoded.ledPower ?? null,
    input_current_mA: decoded.input_current_mA ?? decoded.inputCurrent ?? null,
    input_voltage_V: decoded.input_voltage_V ?? decoded.inputVoltage ?? null,
    input_power_W: decoded.input_power_W ?? decoded.inputPower ?? null,
    input_frequency_Hz: decoded.input_frequency_Hz ?? decoded.inputFrequency ?? null,
    internal_temp_C: decoded.internal_temp_C ?? decoded.internalTemp ?? null,
    lamp_on_time_hours: decoded.lamp_on_time_hours ?? decoded.lampOnTime ?? null,
    operating_time_hours: decoded.operating_time_hours ?? decoded.operatingTime ?? null,
    power_factor: decoded.power_factor ?? decoded.powerFactor ?? null,
    fault_status: decoded.fault_status ?? decoded.faultStatus ?? null,
    led_mode: decoded.led_mode ?? null,          // 'yellow' = warm | 'white' = white
    relay_state: decoded.relay_state ?? null,
  };
}

/**
 * Parse raw base64 frm_payload from the MS51 LED driver.
 * The MS51 driver uplink format (on fPort 1):
 *   Byte 0:     Brightness (0–200, maps to 0–100%)
 *   Byte 1-2:   Output current (mA, big-endian uint16)
 *   Byte 3-4:   Output voltage (0.1V, big-endian uint16)
 *   Byte 5-6:   LED power (0.1W, big-endian uint16)
 *   Byte 7-8:   Input current (mA, big-endian uint16)
 *   Byte 9-10:  Input voltage (0.1V, big-endian uint16)
 *   Byte 11-12: Input power (0.1W, big-endian uint16)
 *   Byte 13-14: Input frequency (0.1Hz, big-endian uint16)
 *   Byte 15:    Internal temp (°C, int8)
 *   Byte 16-17: Lamp-on time (hours, big-endian uint16)
 *   Byte 18-19: Operating time (hours, big-endian uint16)
 *   Byte 20:    Power factor (0.01 units, uint8)
 *   Byte 21:    Fault status bitmask
 */
function parseRawPayload(base64Str) {
  try {
    const buf = Buffer.from(base64Str, "base64");
    
    // Support 1-byte Acknowledgement payload (just brightness)
    if (buf.length === 1) {
      return {
        brightness_percent: 2* buf[0] / 2, // 0-200 -> 0-100%
      };
    }

    if (buf.length < 10) {
      return { raw: base64Str, parseError: "Payload too short" };
    }

    const brightness = buf.length > 0 ? (buf[0] / 2) : null;          // 0-200 → 0-100%
    const outCurrent = buf.length > 2 ? buf.readUInt16BE(1) : null;
    const outVoltage = buf.length > 4 ? buf.readUInt16BE(3) / 10 : null;
    const ledPower   = buf.length > 6 ? buf.readUInt16BE(5) / 10 : null;
    const inCurrent  = buf.length > 8 ? buf.readUInt16BE(7) : null;
    const inVoltage  = buf.length > 10 ? buf.readUInt16BE(9) / 10 : null;
    const inPower    = buf.length > 12 ? buf.readUInt16BE(11) / 10 : null;
    const inFreq     = buf.length > 14 ? buf.readUInt16BE(13) / 10 : null;
    const temp       = buf.length > 15 ? buf.readInt8(15) : null;
    const lampTime   = buf.length > 17 ? buf.readUInt16BE(16) : null;
    const opTime     = buf.length > 19 ? buf.readUInt16BE(18) : null;
    const pf         = buf.length > 20 ? buf[20] / 100 : null;
    const fault      = buf.length > 21 ? buf[21] : null;

    return {
      brightness_percent: brightness,
      output_current_mA: outCurrent,
      output_voltage_V: outVoltage,
      led_power_W: ledPower,
      input_current_mA: inCurrent,
      input_voltage_V: inVoltage,
      input_power_W: inPower,
      input_frequency_Hz: inFreq,
      internal_temp_C: temp,
      lamp_on_time_hours: lampTime,
      operating_time_hours: opTime,
      power_factor: pf,
      fault_status: fault !== null ? String(fault) : null,
    };
  } catch (err) {
    return { raw: base64Str, parseError: err.message };
  }
}

function getMqttClient() {
  return client;
}

/**
 * Send a downlink command to a device via ChirpStack MQTT.
 */
function sendDownlink(deviceId, hexPayload, fPort = 1) {
  return new Promise(async (resolve, reject) => {
    if (!client || !client.connected) {
      return reject(new Error("MQTT client not connected"));
    }
    
    let meta = deviceDevEuiMap.get(deviceId);
    
    if (!meta) {
      // If not in memory, try to fetch it from the database
      try {
        const [rows] = await pool.query("SELECT serial_number FROM lights WHERE name = ?", [deviceId]);
        if (rows.length > 0 && rows[0].serial_number) {
          const devEui = rows[0].serial_number;
          const appId = process.env.CHIRPSTACK_APP_ID || "4e7bbfe6-0069-49c9-b59b-4c648a8df5ba";
          meta = { devEui, appId };
          deviceDevEuiMap.set(deviceId, meta);
        } else {
          return reject(new Error(`Cannot send downlink: No DevEUI mapped for ${deviceId}. Wait for next uplink.`));
        }
      } catch (err) {
        return reject(new Error(`Database error fetching DevEUI: ${err.message}`));
      }
    }
    
    const base64Payload = Buffer.from(hexPayload, "hex").toString("base64");
    const topic = `application/${meta.appId}/device/${meta.devEui}/command/down`;
    const payload = JSON.stringify({
      devEui: meta.devEui,
      confirmed: false,
      fPort: fPort,
      data: base64Payload
    });
    
    client.publish(topic, payload, { qos: 0 }, (err) => {
      if (err) return reject(err);
      console.log(`📡 Sent downlink to ${deviceId} on port ${fPort}`);
      resolve({ success: true });
    });
  });
}

module.exports = {
  initMqttClient,
  getMqttClient,
  sendDownlink,
};
