/**
 * Real-time Event Service — Server-Sent Events (SSE) broadcaster.
 * 
 * Allows frontend clients to receive real-time notifications when
 * a light is controlled, telemetry changes, or an MQTT uplink arrives.
 */

const clients = new Set();

/**
 * Add a client to the SSE broadcaster.
 * @param {import('express').Response} res
 */
function addClient(res) {
  clients.add(res);
}

/**
 * Remove a client from the broadcaster.
 * @param {import('express').Response} res
 */
function removeClient(res) {
  clients.delete(res);
}

/**
 * Broadcast an event to all connected clients.
 * @param {object} payload
 */
function broadcastEvent(payload) {
  if (clients.size === 0) return;
  const message = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(message);
    } catch (err) {
      clients.delete(client);
    }
  }
}

// Keep-alive heartbeat every 20 seconds to prevent connection timeouts
setInterval(() => {
  if (clients.size === 0) return;
  for (const client of clients) {
    try {
      client.write(": heartbeat\n\n");
    } catch {
      clients.delete(client);
    }
  }
}, 20000);

module.exports = {
  addClient,
  removeClient,
  broadcastEvent,
};
