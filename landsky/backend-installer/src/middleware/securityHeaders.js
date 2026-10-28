/**
 * HTTP Security Headers & Method Enforcement Middleware
 *
 * Implements remediations for:
 * - CWE-1021: Clickjacking (X-Frame-Options, CSP frame-ancestors)
 * - CWE-200:  Information Disclosure (Removal of X-Powered-By)
 * - CWE-693:  Missing Security Headers (HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy)
 * - CWE-749:  HTTP Methods Enforcement (Block TRACE/TRACK/unsupported methods)
 */

const ALLOWED_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
  "OPTIONS",
  "HEAD"
]);

function securityHeadersMiddleware(req, res, next) {
  // 1. Remove technology fingerprint headers (Finding 009)
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");

  // 2. Anti-Clickjacking headers (Finding 006)
  res.setHeader("X-Frame-Options", "SAMEORIGIN");

  // 3. MIME-type sniffing protection (Finding 010)
  res.setHeader("X-Content-Type-Options", "nosniff");

  // 4. Cross-Site Scripting protection legacy compatibility
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // 5. HTTP Strict Transport Security (HSTS) (Finding 010)
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");

  // 6. Referrer Policy (Finding 010)
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // 7. Permissions Policy (Finding 010)
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");

  // 8. Content Security Policy (Findings 006 & 010)
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com",
    "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: http: ws: wss:",
    "frame-ancestors 'self'"
  ].join("; ");
  res.setHeader("Content-Security-Policy", cspDirectives);

  // 9. HTTP Method Enforcement (Finding 011)
  const method = (req.method || "").toUpperCase();

  // Block dangerous TRACE / TRACK / CONNECT methods immediately
  if (method === "TRACE" || method === "TRACK" || method === "CONNECT") {
    res.setHeader("Allow", "GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD");
    return res.status(405).json({
      error: `Method ${method} is not permitted for security reasons.`
    });
  }

  // Reject methods not in allowed set
  if (!ALLOWED_METHODS.has(method)) {
    res.setHeader("Allow", "GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD");
    return res.status(405).json({
      error: `HTTP Method ${method} is not allowed.`
    });
  }

  next();
}

module.exports = {
  securityHeadersMiddleware,
  ALLOWED_METHODS
};

