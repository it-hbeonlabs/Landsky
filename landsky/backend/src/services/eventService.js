/**
 * Real-time Event Service — Server-Sent Events (SSE) broadcaster & single-use ticket store.
 */

const crypto = require("crypto");

const clients = new Set();
const sseTickets = new Map(); // ticket -> { user, expiresAt }

const SSE_TICKET_TTL_MS = 60 * 1000;

function issueSseTicket(user) {
  const ticket = crypto.randomBytes(32).toString("hex");
  sseTickets.set(ticket, {
    user,
    expiresAt: Date.now() + SSE_TICKET_TTL_MS,
  });
  return ticket;
}

function consumeSseTicket(ticket) {
  if (!ticket || typeof ticket !== "string") return null;
  const entry = sseTickets.get(ticket);
  if (!entry) return null;
  sseTickets.delete(ticket); // single-use
  if (Date.now() > entry.expiresAt) return null;
  return entry.user;
}

function addClient(res) {
  clients.add(res);
}

function removeClient(res) {
  clients.delete(res);
}

function broadcastEvent(payload) {
  if (clients.size === 0) return;
  const message = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(message);
    } catch (_) {
      clients.delete(client);
    }
  }
}

// Clean up expired tickets and send SSE heartbeat
setInterval(() => {
  const now = Date.now();
  for (const [ticket, entry] of sseTickets.entries()) {
    if (now > entry.expiresAt) {
      sseTickets.delete(ticket);
    }
  }
  if (clients.size === 0) return;
  for (const client of clients) {
    try {
      client.write(": heartbeat\n\n");
    } catch {
      clients.delete(client);
    }
  }
}, 20000).unref();

module.exports = {
  addClient,
  removeClient,
  broadcastEvent,
  issueSseTicket,
  consumeSseTicket,
};
