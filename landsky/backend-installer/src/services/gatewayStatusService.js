/**
 * Gateway Status Service — Syncs gateway connection status and last seen directly from ChirpStack.
 * 
 * Uses ChirpStack gRPC-Web (GatewayService/List and GatewayService/Get) to query live connection states:
 * - 0: NEVER_SEEN -> Offline (0)
 * - 1: ONLINE     -> Online (1)
 * - 2: OFFLINE    -> Offline (0)
 * 
 * Also updates MySQL gateways table and broadcasts real-time SSE updates.
 */

const http = require("http");
const pool = require("../config/db");
const { broadcastEvent } = require("./eventService");

const CHIRPSTACK_SERVER = process.env.CHIRPSTACK_SERVER || "http://66.116.227.217:8080";
const CHIRPSTACK_ADMIN_USER = process.env.CHIRPSTACK_ADMIN_USER || "admin";
const CHIRPSTACK_ADMIN_PASSWORD = process.env.CHIRPSTACK_ADMIN_PASSWORD || "admin";
const CHIRPSTACK_TENANT_ID = process.env.CHIRPSTACK_TENANT_ID || "39665b37-ed5b-4208-b477-ce04de2e6cd8";

const SYNC_INTERVAL_MS = 5 * 1000; // Poll ChirpStack every 5 seconds for real-time accuracy

let pollInterval = null;
let isSyncing = false;
let authToken = null;
let parsedHost = "66.116.227.217";
let parsedPort = 8080;

try {
  const url = new URL(CHIRPSTACK_SERVER);
  parsedHost = url.hostname;
  parsedPort = parseInt(url.port || "8080", 10);
} catch (_) {
  // Use defaults
}

/**
 * Execute a low-level gRPC-Web call
 */
function callGrpc(path, token, protoPayload) {
  return new Promise((resolve, reject) => {
    const frame = Buffer.alloc(5 + protoPayload.length);
    frame.writeUInt8(0, 0); // 0 = data frame
    frame.writeUInt32BE(protoPayload.length, 1);
    protoPayload.copy(frame, 5);

    const headers = {
      "content-type": "application/grpc-web+proto",
      "x-grpc-web": "1",
      "content-length": frame.length
    };
    if (token) headers["authorization"] = "Bearer " + token;

    const req = http.request({
      hostname: parsedHost,
      port: parsedPort,
      path: path,
      method: "POST",
      headers: headers,
      timeout: 5000
    }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: Buffer.concat(chunks)
        });
      });
    });

    req.on("timeout", () => req.destroy(new Error("ChirpStack gRPC timeout")));
    req.on("error", reject);
    req.write(frame);
    req.end();
  });
}

/**
 * Parse a Protobuf Varint
 */
function parseVarint(buf, offset) {
  let res = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos++];
    res |= (b & 0x7f) << shift;
    shift += 7;
    if ((b & 0x80) === 0) break;
  }
  return { val: res, nextOffset: pos };
}

/**
 * Login to ChirpStack to obtain a session token
 */
async function loginToChirpStack() {
  const bEmail = Buffer.from(CHIRPSTACK_ADMIN_USER, "utf8");
  const bPass = Buffer.from(CHIRPSTACK_ADMIN_PASSWORD, "utf8");
  const loginPayload = Buffer.concat([
    Buffer.from([0x0a, bEmail.length]), bEmail,
    Buffer.from([0x12, bPass.length]), bPass
  ]);

  const res = await callGrpc("/api.InternalService/Login", null, loginPayload);
  const buf = res.data;
  let pos = 5;
  while (pos < buf.length) {
    const tag = buf[pos++];
    if (tag === 0x0a) {
      const { val: len, nextOffset } = parseVarint(buf, pos);
      authToken = buf.subarray(nextOffset, nextOffset + len).toString("utf8");
      return authToken;
    }
  }
  throw new Error("Could not parse login token from ChirpStack response");
}

/**
 * Fetch gateway list with states and last seen timestamps from ChirpStack
 */
async function fetchChirpstackGateways() {
  if (!authToken) {
    await loginToChirpStack();
  }

  const limitTag = Buffer.from([0x08, 0x64]); // limit: 100
  const tenantTag = Buffer.concat([
    Buffer.from([0x22, CHIRPSTACK_TENANT_ID.length]),
    Buffer.from(CHIRPSTACK_TENANT_ID, "utf8")
  ]);
  const listPayload = Buffer.concat([limitTag, tenantTag]);

  let res = await callGrpc("/api.GatewayService/List", authToken, listPayload);
  if (res.headers["grpc-status"] === "16") {
    // Re-authenticate if session expired
    await loginToChirpStack();
    res = await callGrpc("/api.GatewayService/List", authToken, listPayload);
  }

  if (res.data.length < 5) return [];
  const frameLen = res.data.readUInt32BE(1);
  const buf = res.data.subarray(5, 5 + frameLen);

  const gateways = [];
  let pos = 0;
  while (pos < buf.length) {
    const tagVar = parseVarint(buf, pos);
    const tag = tagVar.val;
    pos = tagVar.nextOffset;
    const fieldNum = tag >> 3;
    const wireType = tag & 0x7;

    if (fieldNum === 2 && wireType === 2) { // GatewayListItem
      const lenVar = parseVarint(buf, pos);
      const itemLen = lenVar.val;
      pos = lenVar.nextOffset;
      const itemBuf = buf.subarray(pos, pos + itemLen);
      pos += itemLen;

      let itemPos = 0;
      let gw = { eui: "", name: "", state: 0, lastSeen: null };
      while (itemPos < itemBuf.length) {
        const itTagVar = parseVarint(itemBuf, itemPos);
        const itTag = itTagVar.val;
        itemPos = itTagVar.nextOffset;
        const itField = itTag >> 3;
        const itWire = itTag & 0x7;

        if (itField === 2 && itWire === 2) {
          const l = parseVarint(itemBuf, itemPos);
          gw.eui = itemBuf.subarray(l.nextOffset, l.nextOffset + l.val).toString("utf8");
          itemPos = l.nextOffset + l.val;
        } else if (itField === 3 && itWire === 2) {
          const l = parseVarint(itemBuf, itemPos);
          gw.name = itemBuf.subarray(l.nextOffset, l.nextOffset + l.val).toString("utf8");
          itemPos = l.nextOffset + l.val;
        } else if (itField === 9 && itWire === 2) {
          const l = parseVarint(itemBuf, itemPos);
          const tsBuf = itemBuf.subarray(l.nextOffset, l.nextOffset + l.val);
          itemPos = l.nextOffset + l.val;
          let tsPos = 0;
          while (tsPos < tsBuf.length) {
            const tsTag = parseVarint(tsBuf, tsPos);
            tsPos = tsTag.nextOffset;
            if ((tsTag.val >> 3) === 1) {
              const sec = parseVarint(tsBuf, tsPos);
              gw.lastSeen = new Date(sec.val * 1000);
              break;
            }
          }
        } else if (itField === 10 && itWire === 0) {
          const v = parseVarint(itemBuf, itemPos);
          gw.state = v.val;
          itemPos = v.nextOffset;
        } else if (itWire === 0) {
          const v = parseVarint(itemBuf, itemPos);
          itemPos = v.nextOffset;
        } else if (itWire === 2) {
          const l = parseVarint(itemBuf, itemPos);
          itemPos = l.nextOffset + l.val;
        } else {
          break;
        }
      }
      gateways.push(gw);
    } else if (wireType === 0) {
      const v = parseVarint(buf, pos);
      pos = v.nextOffset;
    } else if (wireType === 2) {
      const l = parseVarint(buf, pos);
      pos = l.nextOffset + l.val;
    } else {
      break;
    }
  }

  return gateways;
}

/**
 * Poll ChirpStack and synchronize gateway statuses in MySQL
 */
async function syncGatewayStatus() {
  if (isSyncing) return;
  isSyncing = true;

  try {
    const csGateways = await fetchChirpstackGateways();
    if (!csGateways || csGateways.length === 0) return;

    const [dbGateways] = await pool.query("SELECT id, eui, name, connection_status, last_seen FROM gateways");
    const dbGwMap = new Map();
    for (const gw of dbGateways) {
      dbGwMap.set(gw.eui.toLowerCase(), gw);
    }

    let statusChanged = false;

    for (const csGw of csGateways) {
      const euiLower = csGw.eui.toLowerCase();
      const dbGw = dbGwMap.get(euiLower);
      if (!dbGw) continue;

      // ChirpStack state: 1 = ONLINE, 2 = OFFLINE, 0 = NEVER_SEEN
      const isOnline = csGw.state === 1 ? 1 : 0;
      const currentStatus = Number(dbGw.connection_status) === 1 ? 1 : 0;

      if (currentStatus !== isOnline) {
        statusChanged = true;
        console.log(`📡 ChirpStack Sync: Gateway ${csGw.name} (${csGw.eui}) transitioned from ${currentStatus === 1 ? 'ONLINE' : 'OFFLINE'} -> ${isOnline === 1 ? 'ONLINE' : 'OFFLINE'}`);

        if (csGw.lastSeen) {
          await pool.query(
            "UPDATE gateways SET connection_status = ?, last_seen = ? WHERE id = ?",
            [isOnline, csGw.lastSeen, dbGw.id]
          );
        } else {
          await pool.query(
            "UPDATE gateways SET connection_status = ? WHERE id = ?",
            [isOnline, dbGw.id]
          );
        }

        // If gateway went offline, also mark assigned lights offline
        if (isOnline === 0) {
          await pool.query(
            "UPDATE lights SET connection_status = 'off' WHERE gateway_id = ?",
            [dbGw.id]
          );
        }

        broadcastEvent({
          type: "GATEWAY_STATUS_CHANGED",
          gatewayId: String(dbGw.id),
          eui: csGw.eui,
          status: isOnline,
          lastSeen: csGw.lastSeen ? csGw.lastSeen.toISOString() : null
        });
      } else if (isOnline === 1 && csGw.lastSeen) {
        // Just update last_seen timestamp if newer
        const prevSeen = dbGw.last_seen ? new Date(dbGw.last_seen).getTime() : 0;
        if (csGw.lastSeen.getTime() > prevSeen + 2000) {
          await pool.query(
            "UPDATE gateways SET last_seen = ? WHERE id = ?",
            [csGw.lastSeen, dbGw.id]
          );
        }
      }
    }

    if (statusChanged) {
      broadcastEvent({ type: "GATEWAY_STATUS_CHANGED" });
    }
  } catch (err) {
    // Soft log error so it does not crash process on transient network blip
    if (!err.message.includes("ChirpStack gRPC timeout")) {
      console.warn("⚠️ ChirpStack Gateway Sync notice:", err.message);
    }
  } finally {
    isSyncing = false;
  }
}

function initGatewayPolling() {
  if (pollInterval) {
    clearInterval(pollInterval);
  }

  console.log(`📡 Starting ChirpStack Real-Time Gateway Sync (Interval: ${SYNC_INTERVAL_MS / 1000}s)...`);

  // Run initial sync immediately
  syncGatewayStatus().catch(() => {});

  // Then periodically
  pollInterval = setInterval(syncGatewayStatus, SYNC_INTERVAL_MS);
}

module.exports = {
  initGatewayPolling,
  syncGatewayStatus,
  fetchChirpstackGateways
};
