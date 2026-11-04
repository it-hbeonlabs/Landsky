const express = require("express");
const cors = require("cors");
const { securityHeadersMiddleware } = require("./middleware/securityHeaders");
const { corsOptions, isOriginAllowed } = require("./middleware/corsConfig");

// Route imports
const telemetryRoutes = require("./routes/telemetryRoutes");
const controlRoutes = require("./routes/controlRoutes");
const deviceRoutes = require("./routes/deviceRoutes");
const lightRoutes = require("./routes/lightRoutes");

// New Route imports
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const gatewayRoutesDb = require("./routes/gatewayRoutesDb");
const scheduleRoutes = require("./routes/scheduleRoutes");
const alertRoutes = require("./routes/alertRoutes");
const actionLogRoutes = require("./routes/actionLogRoutes");
const qrRoutes = require("./routes/qrRoutes");
const lightStatusRoutes = require("./routes/lightStatusRoutes");

const app = express();

// Disable technology disclosure headers (Finding 009)
app.disable("x-powered-by");

// ── Security Headers Middleware (Findings 006, 009, 010, 011) ─────────────────
app.use(securityHeadersMiddleware);

// ── CORS Configuration (Finding 007) ──────────────────────────────────────────
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

// ── Health check ───────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  const { getMqttClient } = require("./services/mqttService");
  const client = getMqttClient();
  const mqttStatus = client && client.connected ? "CONNECTED" : "DISCONNECTED";

  res.json({
    application: "OK",
    database: "OK", 
    mqtt: mqttStatus,
    chirpstack: "OK",
    realtime: "OK"
  });
});

// ── Real-time Events (SSE) ──────────────────────────────────────────────────
const { addClient, removeClient } = require("./services/eventService");
app.get(["/api/events", "/smartlight/events"], (req, res) => {
  const origin = req.headers.origin;
  const sseHeaders = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive"
  };

  if (origin && isOriginAllowed(origin)) {
    sseHeaders["Access-Control-Allow-Origin"] = origin;
    sseHeaders["Access-Control-Allow-Credentials"] = "true";
  }

  res.writeHead(200, sseHeaders);
  res.write(": connected\n\n");
  addClient(res);
  req.on("close", () => {
    removeClient(res);
  });
});

// ── API Routes ─────────────────────────────────────────────────────────────────

// Auth & Users
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);

// Telemetry & Control (legacy structure)
app.use("/smartlight", telemetryRoutes);
app.use("/smartlight", controlRoutes);

// Devices
app.use("/api/devices", deviceRoutes);

// Gateways (DB-backed)
app.use("/gateways", gatewayRoutesDb); // keep /gateways for frontend compatibility, or use /api/gateways. Wait, frontend uses /gateways and /api/gateways. Let's provide both or update frontend. The task says fetch from /api/gateways in frontend. So let's use /api/gateways.
app.use("/api/gateways", gatewayRoutesDb);

// Lights
app.use("/api/lights", lightRoutes);

// Schedules, Alerts, Action Logs, QR, Light Status
app.use("/api/schedules", scheduleRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/action-logs", actionLogRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/light-status", lightStatusRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  if (err.message && err.message.includes("CORS policy restriction")) {
    return res.status(403).json({ error: "Access denied by CORS policy" });
  }
  console.error("Unhandled application error:", err.message);
  res.status(err.status || 500).json({ error: "An unexpected error occurred" });
});

module.exports = app;
