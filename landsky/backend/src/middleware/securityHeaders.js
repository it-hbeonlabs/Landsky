/**
 * HTTP Security Headers & Method Enforcement Middleware
 *
 * Implements remediations for:
 * - CWE-1021: Clickjacking (X-Frame-Options, CSP frame-ancestors)
 * - CWE-200:  Information Disclosure (Removal of X-Powered-By / Server)
 * - CWE-693:  Missing Security Headers (Conditional HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy)
 * - CWE-749:  HTTP Methods Enforcement (Block TRACE/TRACK/CONNECT/WebDAV and unsupported methods)
 */

const ALLOWED_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "OPTIONS",
  "HEAD",
]);

function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}

function buildCspPolicy() {
  const isProd = process.env.NODE_ENV === "production";
  const connectSources = [
    "'self'",
    "https://ai-streetlight.com",
    "wss://ai-streetlight.com",
    "https://*.basemaps.cartocdn.com",
    "https://*.tile.openstreetmap.org",
  ];
  if (!isProd) {
    connectSources.push("http://localhost:5001", "ws://localhost:5001", "http://127.0.0.1:5001", "ws://127.0.0.1:5001");
  }

  return [
    "default-src 'self'",
    "script-src 'self' https://unpkg.com",
    "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://unpkg.com",
    `connect-src ${connectSources.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

function securityHeadersMiddleware(req, res, next) {
  // 1. Remove technology fingerprint headers (Finding 009)
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");

  // 2. Anti-Clickjacking headers (Finding 006)
  res.setHeader("X-Frame-Options", "SAMEORIGIN");

  // 3. MIME-type sniffing protection (Finding 010)
  res.setHeader("X-Content-Type-Options", "nosniff");

  // 4. HSTS — send only over verified HTTPS connections (Finding 010)
  if (isHttpsRequest(req)) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  // 5. Referrer Policy (Finding 010)
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // 6. Permissions Policy (Finding 010)
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");

  // 7. Content Security Policy (Findings 006 & 010)
  res.setHeader("Content-Security-Policy", buildCspPolicy());

  // 8. Prevent caching of authenticated/sensitive API responses (Findings 005 & 009)
  if (req.url && (req.url.startsWith("/api/") || req.url.startsWith("/smartlight/")) && !req.url.startsWith("/api/events")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
  }

  // 9. HTTP Method Enforcement (Finding 011)
  const method = (req.method || "").toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    res.setHeader("Allow", "GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD");
    return res.status(405).json({
      error: `Method ${method} is not allowed.`,
    });
  }

  next();
}

module.exports = {
  securityHeadersMiddleware,
  ALLOWED_METHODS,
  buildCspPolicy,
  isHttpsRequest,
};
