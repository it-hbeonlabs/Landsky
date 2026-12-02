/**
 * JWT Authentication Middleware
 *
 * Verifies Bearer token (HS256), enforces sessionId presence,
 * and validates active non-revoked session state in SessionManager (Finding 013).
 */

const jwt = require("jsonwebtoken");
const { sessionManager, logSecurityEvent } = require("../utils/security");

const JWT_SECRET = process.env.JWT_SECRET || "landskysecret";

if (process.env.NODE_ENV === "production" && JWT_SECRET === "landskysecret") {
  console.warn("⚠️ SECURITY WARNING: JWT_SECRET is using default fallback in production! Set a strong JWT_SECRET in .env.");
}

async function verifyAccessTokenAndSession(token) {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });

  if (!decoded || !decoded.id || !decoded.sessionId) {
    const err = new Error("Invalid session token");
    err.code = "INVALID_SESSION_CLAIM";
    throw err;
  }

  const isValid = await sessionManager.isValidSession(decoded.id, decoded.sessionId, decoded.iat);
  if (!isValid) {
    const err = new Error("Session terminated or expired");
    err.code = "SESSION_TERMINATED";
    throw err;
  }

  return {
    id: decoded.id,
    email: decoded.email,
    role: decoded.role,
    parent_id: decoded.parent_id,
    sessionId: decoded.sessionId,
  };
}

/**
 * Middleware: require a valid access token and active server-side session.
 */
async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    req.user = await verifyAccessTokenAndSession(token);
    next();
  } catch (err) {
    if (err.code === "SESSION_TERMINATED") {
      return res.status(401).json({
        error: "Session terminated: This session has been logged out or expired.",
        code: "SESSION_TERMINATED",
      });
    }
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Token expired" });
    }
    logSecurityEvent("AUTH_TOKEN_REJECTED", { reason: err.code || err.name });
    return res.status(401).json({ error: "Invalid token" });
  }
}

/**
 * Middleware factory: require one of the given roles.
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}

module.exports = { authenticate, authorize, verifyAccessTokenAndSession, JWT_SECRET };
