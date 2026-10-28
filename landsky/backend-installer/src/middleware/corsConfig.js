/**
 * Explicit CORS Allowlist Middleware (CWE-942 Remediation)
 *
 * Enforces strict origin matching against authorized domains and IP addresses.
 * Avoids wildcard '*' headers and rejects untrusted origins.
 */

const defaultAllowedOrigins = [
  "https://ai-streetlight.com",
  "http://ai-streetlight.com",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
  "http://66.116.227.217:3001",
  "http://66.116.227.217:5001"
];

const envAllowed = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const trustedOriginsSet = new Set([...defaultAllowedOrigins, ...envAllowed]);

function isOriginAllowed(origin) {
  if (!origin) return false;
  return trustedOriginsSet.has(origin);
}

const corsOptions = {
  origin: function (origin, callback) {
    // Requests with no origin (like mobile apps, same-origin, curl, server-to-server) are permitted
    if (!origin) {
      return callback(null, true);
    }

    if (trustedOriginsSet.has(origin)) {
      return callback(null, true);
    }

    // Explicitly reject unapproved origins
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
    "Cache-Control"
  ],
  exposedHeaders: [
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Reset",
    "Retry-After"
  ],
  maxAge: 86400, // 24 hours preflight cache
  optionsSuccessStatus: 204
};

module.exports = {
  corsOptions,
  isOriginAllowed,
  trustedOriginsSet
};

