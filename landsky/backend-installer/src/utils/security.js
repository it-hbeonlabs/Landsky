/**
 * Security Utilities & Defense-in-Depth Module
 *
 * Implements remediations for:
 * - CWE-307: Account Takeover & Auth Bypass via Brute Force (Rate limiting + Lockout)
 * - CWE-521: Weak Password Policy
 * - CWE-613: Concurrent Sessions Management
 * - CWE-20:  Strict Server-side Input Validation & Sanitization
 */

const crypto = require("crypto");

// ─────────────────────────────────────────────────────────────────────────────
// 1. PASSWORD POLICY (CWE-521 Remediation)
// ─────────────────────────────────────────────────────────────────────────────

const COMMON_PASSWORDS = new Set([
  "password", "password123", "password1", "123456", "12345678", "123456789",
  "qwerty", "qwertyuiop", "admin123", "administrator", "welcome", "welcome123",
  "landsky", "landsky123", "streetlight", "streetlight123", "letmein", "changeme",
  "pass1234", "admin@123", "root123", "iloveyou", "secret123"
]);

/**
 * Validates password strength according to OWASP / NIST standards:
 * - At least 8 characters (max 128)
 * - At least one uppercase letter (A-Z)
 * - At least one lowercase letter (a-z)
 * - At least one numeric digit (0-9)
 * - At least one special character (!@#$%^&*...)
 * - Rejects trivial / commonly compromised passwords
 */
function validatePassword(password) {
  if (!password || typeof password !== "string") {
    return { valid: false, message: "Password is required" };
  }

  if (password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters long" };
  }

  if (password.length > 128) {
    return { valid: false, message: "Password cannot exceed 128 characters" };
  }

  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one uppercase letter (A-Z)" };
  }

  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one lowercase letter (a-z)" };
  }

  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must contain at least one number (0-9)" };
  }

  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
    return { valid: false, message: "Password must contain at least one special character (!@#$%^&*...)" };
  }

  if (COMMON_PASSWORDS.has(password.toLowerCase().trim())) {
    return { valid: false, message: "Password is too common and easily guessed. Please choose a more complex password." };
  }

  return { valid: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. RATE LIMITING & BRUTE FORCE LOCKOUT (CWE-307 Remediation)
// ─────────────────────────────────────────────────────────────────────────────

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes lockout

// Tracking maps
const failedLogins = new Map();         // key: identifier:ip -> { attempts, lockedUntil, lastAttempt }
const failedOtps = new Map();           // key: email:ip -> { attempts, lockedUntil, lastAttempt }
const failedPasswordChanges = new Map();// key: userId:ip -> { attempts, lockedUntil, lastAttempt }
const rateLimitBuckets = new Map();     // key: bucket:ip -> [timestamps]

/**
 * Clean up expired tracking entries to avoid memory growth
 */
setInterval(() => {
  const now = Date.now();

  for (const [key, data] of failedLogins.entries()) {
    if (data.lockedUntil && now > data.lockedUntil && now - data.lastAttempt > LOCKOUT_DURATION_MS * 2) {
      failedLogins.delete(key);
    }
  }

  for (const [key, data] of failedOtps.entries()) {
    if (data.lockedUntil && now > data.lockedUntil && now - data.lastAttempt > LOCKOUT_DURATION_MS * 2) {
      failedOtps.delete(key);
    }
  }

  for (const [key, data] of failedPasswordChanges.entries()) {
    if (data.lockedUntil && now > data.lockedUntil && now - data.lastAttempt > LOCKOUT_DURATION_MS * 2) {
      failedPasswordChanges.delete(key);
    }
  }

  for (const [key, timestamps] of rateLimitBuckets.entries()) {
    const fresh = timestamps.filter(t => now - t < 30 * 60 * 1000);
    if (fresh.length === 0) {
      rateLimitBuckets.delete(key);
    } else {
      rateLimitBuckets.set(key, fresh);
    }
  }
}, 5 * 60 * 1000).unref();

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || "unknown-ip";
}

/**
 * Generic sliding window rate limiter middleware factory
 */
function createRateLimiter({ windowMs, maxRequests, bucketName, errorMessage }) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    const key = `${bucketName}:${ip}`;
    const now = Date.now();

    let timestamps = rateLimitBuckets.get(key) || [];
    timestamps = timestamps.filter((time) => now - time < windowMs);

    if (timestamps.length >= maxRequests) {
      const oldestTime = timestamps[0];
      const resetTimeMs = Math.max(0, windowMs - (now - oldestTime));
      const retryAfterSec = Math.ceil(resetTimeMs / 1000);

      res.setHeader("Retry-After", String(retryAfterSec));
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("X-RateLimit-Reset", String(Math.ceil((now + resetTimeMs) / 1000)));

      return res.status(429).json({
        error: errorMessage || `Too many requests. Please try again after ${retryAfterSec} seconds.`,
        retryAfter: retryAfterSec
      });
    }

    timestamps.push(now);
    rateLimitBuckets.set(key, timestamps);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(maxRequests - timestamps.length));

    next();
  };
}

// Pre-configured rate limiters
const loginLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10,
  bucketName: "login",
  errorMessage: "Too many login attempts from this network. Please wait a minute before trying again."
});

const sendOtpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutes
  maxRequests: 5,
  bucketName: "send-otp",
  errorMessage: "Too many OTP requests. Please wait before requesting another code."
});

const verifyOtpLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequests: 10,
  bucketName: "verify-otp",
  errorMessage: "Too many OTP verification attempts. Please wait a few minutes."
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequests: 10,
  bucketName: "reset-password",
  errorMessage: "Too many reset attempts. Please wait a few minutes."
});

const changePasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10,
  bucketName: "change-password",
  errorMessage: "Too many password change requests. Please wait before trying again."
});

// ── Login Lockout helpers ─────────────────────────────────────────────────────

function checkLoginLockout(identifier, ip) {
  const now = Date.now();
  const keys = [`${identifier.toLowerCase()}:${ip}`, identifier.toLowerCase(), ip];

  for (const k of keys) {
    const entry = failedLogins.get(k);
    if (entry && entry.lockedUntil && now < entry.lockedUntil) {
      const remainingSec = Math.ceil((entry.lockedUntil - now) / 1000);
      return { isLocked: true, remainingSec };
    }
  }
  return { isLocked: false };
}

function recordFailedLogin(identifier, ip) {
  const now = Date.now();
  const key = `${identifier.toLowerCase()}:${ip}`;
  const entry = failedLogins.get(key) || { attempts: 0, lockedUntil: null, lastAttempt: now };

  entry.attempts += 1;
  entry.lastAttempt = now;

  if (entry.attempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
    failedLogins.set(key, entry);
    // Also lock the identifier globally for defense-in-depth
    failedLogins.set(identifier.toLowerCase(), { ...entry });
    return {
      isLocked: true,
      remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      attemptsRemaining: 0
    };
  }

  failedLogins.set(key, entry);
  return {
    isLocked: false,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - entry.attempts)
  };
}

function clearLoginLockout(identifier, ip) {
  failedLogins.delete(`${identifier.toLowerCase()}:${ip}`);
  failedLogins.delete(identifier.toLowerCase());
}

// ── OTP Lockout helpers ───────────────────────────────────────────────────────

function checkOtpLockout(email, ip) {
  const now = Date.now();
  const key = `${email.toLowerCase()}:${ip}`;
  const entry = failedOtps.get(key) || failedOtps.get(email.toLowerCase());

  if (entry && entry.lockedUntil && now < entry.lockedUntil) {
    const remainingSec = Math.ceil((entry.lockedUntil - now) / 1000);
    return { isLocked: true, remainingSec };
  }
  return { isLocked: false };
}

function recordFailedOtp(email, ip) {
  const now = Date.now();
  const key = `${email.toLowerCase()}:${ip}`;
  const entry = failedOtps.get(key) || { attempts: 0, lockedUntil: null, lastAttempt: now };

  entry.attempts += 1;
  entry.lastAttempt = now;

  if (entry.attempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
    failedOtps.set(key, entry);
    failedOtps.set(email.toLowerCase(), { ...entry });
    return {
      isLocked: true,
      remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      attemptsRemaining: 0
    };
  }

  failedOtps.set(key, entry);
  return {
    isLocked: false,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - entry.attempts)
  };
}

function clearOtpLockout(email, ip) {
  failedOtps.delete(`${email.toLowerCase()}:${ip}`);
  failedOtps.delete(email.toLowerCase());
}

// ── Password Change Lockout helpers ──────────────────────────────────────────

function checkPasswordChangeLockout(userId, ip) {
  const now = Date.now();
  const key = `${userId}:${ip}`;
  const entry = failedPasswordChanges.get(key) || failedPasswordChanges.get(String(userId));

  if (entry && entry.lockedUntil && now < entry.lockedUntil) {
    const remainingSec = Math.ceil((entry.lockedUntil - now) / 1000);
    return { isLocked: true, remainingSec };
  }
  return { isLocked: false };
}

function recordFailedPasswordChange(userId, ip) {
  const now = Date.now();
  const key = `${userId}:${ip}`;
  const entry = failedPasswordChanges.get(key) || { attempts: 0, lockedUntil: null, lastAttempt: now };

  entry.attempts += 1;
  entry.lastAttempt = now;

  if (entry.attempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
    failedPasswordChanges.set(key, entry);
    failedPasswordChanges.set(String(userId), { ...entry });
    return {
      isLocked: true,
      remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      attemptsRemaining: 0
    };
  }

  failedPasswordChanges.set(key, entry);
  return {
    isLocked: false,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - entry.attempts)
  };
}

function clearPasswordChangeLockout(userId, ip) {
  failedPasswordChanges.delete(`${userId}:${ip}`);
  failedPasswordChanges.delete(String(userId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CONCURRENT SESSIONS MANAGEMENT (CWE-613 Remediation)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tracks active sessions per user across multiple concurrent devices (mobile app, website, etc.).
 * Map: userId (string) -> Map<sessionId, { sessionId, createdAt, lastSeen }>
 */
const activeUserSessions = new Map(); // userId -> Map<sessionId, sessionData>
const revokedSessionIds = new Set();  // Set<sessionId> for explicitly terminated sessions
const userRevocationTimestamps = new Map(); // userId -> timestamp of bulk revocation

const sessionManager = {
  createSession(userId) {
    const sessionId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex");
    const sessionData = {
      sessionId,
      createdAt: Date.now(),
      lastSeen: Date.now()
    };
    const uidStr = String(userId);
    if (!activeUserSessions.has(uidStr)) {
      activeUserSessions.set(uidStr, new Map());
    }
    const userSessions = activeUserSessions.get(uidStr);

    // Keep up to 50 active concurrent sessions per user, evicting the oldest if needed
    if (userSessions.size >= 50) {
      const oldestSessionId = userSessions.keys().next().value;
      userSessions.delete(oldestSessionId);
    }

    userSessions.set(sessionId, sessionData);
    return sessionId;
  },

  isValidSession(userId, sessionId, tokenIat = null) {
    if (!sessionId) return false;
    const uidStr = String(userId);

    // 1. Check if this specific session was explicitly revoked/logged out
    if (revokedSessionIds.has(sessionId)) {
      return false;
    }

    // 2. Check if all sessions for this user were revoked (password reset / terminate-all)
    const userRevokedAt = userRevocationTimestamps.get(uidStr);
    if (userRevokedAt) {
      const session = activeUserSessions.get(uidStr)?.get(sessionId);
      const sessionTime = session ? session.createdAt : (tokenIat ? tokenIat * 1000 : 0);
      if (sessionTime && sessionTime < userRevokedAt) {
        return false;
      }
    }

    // 3. Register or update the session in activeUserSessions (ensures resilience across restarts)
    if (!activeUserSessions.has(uidStr)) {
      activeUserSessions.set(uidStr, new Map());
    }
    const userSessions = activeUserSessions.get(uidStr);
    let session = userSessions.get(sessionId);
    if (!session) {
      session = {
        sessionId,
        createdAt: tokenIat ? tokenIat * 1000 : Date.now(),
        lastSeen: Date.now()
      };
      userSessions.set(sessionId, session);
    } else {
      session.lastSeen = Date.now();
    }

    return true;
  },

  terminateSession(userId, sessionId = null) {
    const uidStr = userId ? String(userId) : null;
    if (sessionId) {
      revokedSessionIds.add(sessionId);
      if (uidStr && activeUserSessions.has(uidStr)) {
        activeUserSessions.get(uidStr).delete(sessionId);
      }
    } else if (uidStr) {
      userRevocationTimestamps.set(uidStr, Date.now());
      activeUserSessions.delete(uidStr);
    }
  },

  terminateAllSessions(userId) {
    const uidStr = String(userId);
    userRevocationTimestamps.set(uidStr, Date.now());
    activeUserSessions.delete(uidStr);
  },

  getActiveSession(userId) {
    const userSessions = activeUserSessions.get(String(userId));
    if (!userSessions || userSessions.size === 0) return null;
    const sessions = Array.from(userSessions.values());
    return sessions[sessions.length - 1] || null;
  },

  getActiveSessions(userId) {
    const userSessions = activeUserSessions.get(String(userId));
    return userSessions ? Array.from(userSessions.values()) : [];
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. SERVER-SIDE INPUT VALIDATION & SANITIZATION (CWE-20 Remediation)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Checks if a string contains HTML tags, script injection, or dangerous event handlers.
 */
function hasDangerousContent(str) {
  if (typeof str !== "string") return false;
  // Reject <tag>, javascript:, data:html, on* handlers, HTML entities
  const pattern = /<[^>]*>|javascript:|data:text\/html|on[a-z]+\s*=|(&lt;|&gt;|&quot;|&#)/i;
  return pattern.test(str);
}

/**
 * Strips dangerous HTML tags and escapes sensitive characters
 */
function sanitizeString(str) {
  if (typeof str !== "string") return str;
  return str
    .replace(/<[^>]*>/g, "")
    .replace(/[<>'"&]/g, (char) => {
      switch (char) {
        case "<": return "";
        case ">": return "";
        case "'": return "";
        case '"': return "";
        case "&": return "";
        default: return "";
      }
    })
    .trim();
}

/**
 * Strict validator for Streetlight device creation & updates
 */
function validateLightInput({ name, serial_number, pole_number, latitude, longitude, gateway_id }) {
  const errors = [];

  // 1. Name validation
  if (name !== undefined && name !== null) {
    if (typeof name !== "string") {
      errors.push("Light name must be a string");
    } else {
      const trimmed = name.trim();
      if (hasDangerousContent(trimmed)) {
        errors.push("Light name contains prohibited script or HTML characters");
      }
      if (trimmed.length > 100) {
        errors.push("Light name cannot exceed 100 characters");
      }
      // Allow alphanumeric, spaces, dashes, dots, underscores, colons, parentheses, hash
      if (trimmed.length > 0 && !/^[a-zA-Z0-9_\-\.\s():#]+$/.test(trimmed)) {
        errors.push("Light name contains invalid characters. Only letters, numbers, spaces, and -_.()# are permitted.");
      }
    }
  }

  // 2. Serial number validation
  if (serial_number !== undefined && serial_number !== null) {
    if (typeof serial_number !== "string") {
      errors.push("Serial number must be a string");
    } else {
      const trimmed = serial_number.trim();
      if (hasDangerousContent(trimmed)) {
        errors.push("Serial number contains prohibited characters");
      }
      if (trimmed.length < 2 || trimmed.length > 100) {
        errors.push("Serial number length must be between 2 and 100 characters");
      }
      if (!/^[a-zA-Z0-9_\-:]+$/.test(trimmed)) {
        errors.push("Serial number can only contain alphanumeric characters, hyphens, colons, and underscores.");
      }
    }
  }

  // 3. Pole number validation
  if (pole_number !== undefined && pole_number !== null) {
    const str = String(pole_number).trim();
    if (hasDangerousContent(str)) {
      errors.push("Pole number contains prohibited characters");
    }
    if (str.length > 50) {
      errors.push("Pole number cannot exceed 50 characters");
    }
    if (str.length > 0 && !/^[a-zA-Z0-9_\-\.\s#]+$/.test(str)) {
      errors.push("Pole number contains invalid characters.");
    }
  }

  // 4. Latitude validation
  if (latitude !== undefined && latitude !== null) {
    const lat = Number(latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push("Latitude must be a valid number between -90 and 90");
    }
  }

  // 5. Longitude validation
  if (longitude !== undefined && longitude !== null) {
    const lng = Number(longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      errors.push("Longitude must be a valid number between -180 and 180");
    }
  }

  // 6. Gateway ID validation
  if (gateway_id !== undefined && gateway_id !== null && gateway_id !== "") {
    const gid = Number(gateway_id);
    if (!Number.isInteger(gid) || gid <= 0) {
      errors.push("Gateway ID must be a positive integer");
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Strict validator for Gateway creation & updates
 */
function validateGatewayInput({ eui, name, description, region, latitude, longitude }) {
  const errors = [];

  if (eui !== undefined && eui !== null) {
    const trimmed = String(eui).trim();
    if (hasDangerousContent(trimmed) || !/^[a-zA-Z0-9_\-:]+$/.test(trimmed) || trimmed.length < 4 || trimmed.length > 100) {
      errors.push("Invalid Gateway EUI format");
    }
  }

  if (name !== undefined && name !== null) {
    const trimmed = String(name).trim();
    if (hasDangerousContent(trimmed) || trimmed.length > 100 || !/^[a-zA-Z0-9_\-\.\s():#]+$/.test(trimmed)) {
      errors.push("Invalid Gateway name format");
    }
  }

  if (description !== undefined && description !== null) {
    const trimmed = String(description).trim();
    if (hasDangerousContent(trimmed) || trimmed.length > 255) {
      errors.push("Invalid Gateway description");
    }
  }

  if (region !== undefined && region !== null) {
    const trimmed = String(region).trim();
    if (hasDangerousContent(trimmed) || trimmed.length > 50) {
      errors.push("Invalid Gateway region");
    }
  }

  if (latitude !== undefined && latitude !== null) {
    const lat = Number(latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push("Latitude must be between -90 and 90");
    }
  }

  if (longitude !== undefined && longitude !== null) {
    const lng = Number(longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      errors.push("Longitude must be between -180 and 180");
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  validatePassword,
  getClientIp,
  // Rate limiters
  loginLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
  // Lockout controls
  checkLoginLockout,
  recordFailedLogin,
  clearLoginLockout,
  checkOtpLockout,
  recordFailedOtp,
  clearOtpLockout,
  checkPasswordChangeLockout,
  recordFailedPasswordChange,
  clearPasswordChangeLockout,
  // Session manager
  sessionManager,
  // Input validation
  hasDangerousContent,
  sanitizeString,
  validateLightInput,
  validateGatewayInput,
};

