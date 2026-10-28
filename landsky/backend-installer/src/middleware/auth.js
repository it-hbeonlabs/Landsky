/**
 * JWT Authentication Middleware
 *
 * Verifies the Bearer token in the Authorization header.
 * On success, attaches { id, email, role } to req.user.
 * 
 * Note: This file is database-agnostic and works with both PostgreSQL and MySQL.
 */

const jwt = require("jsonwebtoken");
const { sessionManager } = require("../utils/security");

const JWT_SECRET = process.env.JWT_SECRET || "landskysecret";

/**
 * Middleware: require a valid access token.
 * Also validates that this session has not been superseded by a concurrent login (CWE-613).
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }

  const token = header.slice(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Validate concurrent session if sessionId is embedded in the token
    if (decoded.sessionId) {
      const isValid = sessionManager.isValidSession(decoded.id, decoded.sessionId);
      if (!isValid) {
        return res.status(401).json({
          error: "Session terminated: A new session has been established from another device or browser.",
          code: "CONCURRENT_SESSION_TERMINATED"
        });
      }
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      parent_id: decoded.parent_id,
      sessionId: decoded.sessionId,
    };
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Token expired" });
    }
    return res.status(401).json({ error: "Invalid token" });
  }
}

/**
 * Middleware factory: require one of the given roles.
 * Usage: authorize("superadmin", "installer")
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

module.exports = { authenticate, authorize };