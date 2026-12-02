/**
 * Explicit CORS Allowlist Middleware (CWE-942 Remediation — Finding 007)
 *
 * Enforces strict origin matching against authorized domains.
 * Never uses wildcard '*' with credentials and never reflects arbitrary Origin values.
 */

const productionDefaultOrigins = [
  "https://ai-streetlight.com",
  "https://www.ai-streetlight.com",
];

const devDefaultOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
];

const envAllowed = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter((o) => o && o !== "*");

const isProduction = process.env.NODE_ENV === "production";

const trustedOriginsSet = new Set([
  ...productionDefaultOrigins,
  ...(isProduction ? [] : devDefaultOrigins),
  ...envAllowed,
]);

function isOriginAllowed(origin) {
  if (!origin || typeof origin !== "string") return false;
  return trustedOriginsSet.has(origin.trim());
}

const corsOptions = {
  origin: function (origin, callback) {
    // Non-browser clients (mobile apps, same-origin, server-to-server) send no Origin header
    if (!origin) {
      return callback(null, true);
    }

    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }

    return callback(new Error("CORS policy restriction: Origin not allowed by allowlist"), false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Accept",
    "Origin",
    "Cache-Control",
  ],
  exposedHeaders: [
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset",
    "Retry-After",
  ],
  maxAge: 86400,
  optionsSuccessStatus: 204,
};

module.exports = {
  corsOptions,
  isOriginAllowed,
  trustedOriginsSet,
};
