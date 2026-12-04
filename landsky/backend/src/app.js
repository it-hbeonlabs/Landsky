const express = require("express");
const cors = require("cors");
const { securityHeadersMiddleware } = require("./middleware/securityHeaders");
const { corsOptions, isOriginAllowed } = require("./middleware/corsConfig");
const { verifyAccessTokenAndSession } = require("./middleware/auth");
const { addClient, removeClient, consumeSseTicket } = require("./services/eventService");

// Route imports
const telemetryRoutes = require("./routes/telemetryRoutes");
const controlRoutes = require("./routes/controlRoutes");
const deviceRoutes = require("./routes/deviceRoutes");
const lightRoutes = require("./routes/lightRoutes");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const gatewayRoutesDb = require("./routes/gatewayRoutesDb");
const scheduleRoutes = require("./routes/scheduleRoutes");
const alertRoutes = require("./routes/alertRoutes");
const actionLogRoutes = require("./routes/actionLogRoutes");
const qrRoutes = require("./routes/qrRoutes");
const lightStatusRoutes = require("./routes/lightStatusRoutes");
const zoneRoutes = require("./routes/zoneRoutes");
const districtRoutes = require("./routes/districtRoutes");

const app = express();

// Trust only loopback reverse-proxy hops (Nginx/Apache on localhost) to prevent X-Forwarded-For spoofing
app.set("trust proxy", "loopback");

// Disable technology disclosure headers (Finding 009)
app.disable("x-powered-by");

// ── Security Headers & Method Enforcement Middleware (Findings 006, 009, 010, 011) ─
app.use(securityHeadersMiddleware);

// ── CORS Configuration (Finding 007) ──────────────────────────────────────────
app.use(cors(corsOptions));
app.use((req, res, next) => {
  res.setHeader("Vary", "Origin");
  next();
});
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
    realtime: "OK",
  });
});

// ── Real-time Events (Authenticated SSE via Bearer token or single-use ticket) ─
app.get(["/api/events", "/smartlight/events"], async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ error: "Access denied by CORS policy" });
  }

  // Authenticate via Authorization Bearer header OR single-use opaque ?ticket=
  let authenticatedUser = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      authenticatedUser = await verifyAccessTokenAndSession(authHeader.slice(7).trim());
    } catch (_) {
      authenticatedUser = null;
    }
  } else if (req.query.ticket) {
    authenticatedUser = consumeSseTicket(String(req.query.ticket));
  }

  if (!authenticatedUser) {
    return res.status(401).json({ error: "Authentication required for real-time events" });
  }

  const sseHeaders = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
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

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);

app.use("/smartlight", telemetryRoutes);
app.use("/smartlight", controlRoutes);

app.use("/api/devices", deviceRoutes);

app.use("/gateways", gatewayRoutesDb);
app.use("/api/gateways", gatewayRoutesDb);

app.use("/api/lights", lightRoutes);

app.use("/api/schedules", scheduleRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/action-logs", actionLogRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/light-status", lightStatusRoutes);
app.use("/api/zones", zoneRoutes);
app.use("/api/districts", districtRoutes);

// ── Route-level 405 Method Not Allowed Inventory (Finding 011) ─────────────────
const ROUTE_METHOD_ALLOWLIST = [
  { pattern: /^\/api\/health\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/(api|smartlight)\/events\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/auth\/(send-otp|verify-otp|reset-password|register|login|refresh|logout|terminate-sessions|sse-ticket)\/?$/, methods: ["POST", "OPTIONS"] },
  { pattern: /^\/api\/auth\/(me|sessions)\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/auth\/sessions\/[^/]+\/?$/, methods: ["DELETE", "OPTIONS"] },
  { pattern: /^\/api\/users\/pending\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/users\/approve\/[^/]+\/?$/, methods: ["POST", "OPTIONS"] },
  { pattern: /^\/api\/users\/reject\/[^/]+\/?$/, methods: ["DELETE", "OPTIONS"] },
  { pattern: /^\/api\/users\/[^/]+\/change-password\/?$/, methods: ["PUT", "OPTIONS"] },
  { pattern: /^\/api\/users\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/users\/[^/]+\/?$/, methods: ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"] },
  { pattern: /^\/api\/zones\/user\/[^/]+\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/zones\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/zones\/[^/]+\/?$/, methods: ["DELETE", "OPTIONS"] },
  { pattern: /^\/api\/districts\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/districts\/locations\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/devices(\/[^/]+)?\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/(api\/)?gateways\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/(api\/)?gateways\/[^/]+\/?$/, methods: ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"] },
  { pattern: /^\/api\/lights\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/lights\/[^/]+\/location\/?$/, methods: ["PATCH", "OPTIONS"] },
  { pattern: /^\/api\/lights\/[^/]+\/?$/, methods: ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"] },
  { pattern: /^\/api\/schedules\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/schedules\/[^/]+\/?$/, methods: ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"] },
  { pattern: /^\/api\/alerts\/?$/, methods: ["GET", "HEAD", "POST", "OPTIONS"] },
  { pattern: /^\/api\/alerts\/[^/]+\/(acknowledge|resolve)\/?$/, methods: ["PUT", "OPTIONS"] },
  { pattern: /^\/api\/alerts\/[^/]+\/?$/, methods: ["GET", "HEAD", "DELETE", "OPTIONS"] },
  { pattern: /^\/api\/light-status(\/[^/]+)?\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/action-logs(\/[^/]+)?\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/smartlight\/(control|set-delay)\/?$/, methods: ["POST", "OPTIONS"] },
  { pattern: /^\/smartlight\/(data|all-data|color-state)\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/smartlight\/[^/]+\/(data|color-state)\/?$/, methods: ["GET", "HEAD", "OPTIONS"] },
  { pattern: /^\/api\/qr\/scan\/?$/, methods: ["POST", "OPTIONS"] },
];

app.use((req, res) => {
  const path = req.path || "/";
  for (const rule of ROUTE_METHOD_ALLOWLIST) {
    if (rule.pattern.test(path)) {
      res.setHeader("Allow", rule.methods.join(", "));
      return res.status(405).json({ error: `Method ${req.method} is not allowed on ${path}.` });
    }
  }
  return res.status(404).json({ error: "Endpoint not found" });
});

// ── Global Error Handler (Finding 009) ─────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err.message && err.message.includes("CORS policy restriction")) {
    return res.status(403).json({ error: "Access denied by CORS policy" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON request payload" });
  }
  console.error("Unhandled application error:", err.message);
  res.status(err.status || 500).json({ error: "An unexpected error occurred" });
});

module.exports = app;
