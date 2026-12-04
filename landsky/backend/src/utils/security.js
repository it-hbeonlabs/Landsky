/**
 * Security Utilities & Defense-in-Depth Module
 *
 * Implements remediations for:
 * - CWE-307: Account Takeover & Auth Bypass via Brute Force (DB-backed Rate limiting + Lockout + Progressive Delay)
 * - CWE-521: Weak Password Policy (Min 12 chars, complexity, compromised list, bcrypt cost 12)
 * - CWE-613: Concurrent Sessions Management (DB-backed session lifecycle, idle/absolute expiry, remote logout)
 * - CWE-20:  Strict Server-side Input Validation & Sanitization
 * - CWE-284: Organization & Installer Resource Authorization
 */

const crypto = require("crypto");
const bcrypt = require("bcrypt");
const pool = require("../config/db");

// ─────────────────────────────────────────────────────────────────────────────
// 0. SECURITY MONITORING & ALERTING
// ─────────────────────────────────────────────────────────────────────────────

function logSecurityEvent(eventType, details = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    event: eventType,
    ...details,
  };
  console.warn(`[SECURITY_ALERT] ${JSON.stringify(payload)}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. PASSWORD POLICY & HASHING (Findings 002 & 012)
// ─────────────────────────────────────────────────────────────────────────────

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const BCRYPT_SALT_ROUNDS = 12;
// Pre-computed valid bcrypt hash used for constant-time dummy comparisons on unknown users
const DUMMY_BCRYPT_HASH = bcrypt.hashSync("DummyConstantTime!2026#Check", BCRYPT_SALT_ROUNDS);

const COMMON_PASSWORDS = new Set([
  "password", "password123", "password1", "password1234", "password@123",
  "123456", "12345678", "123456789", "1234567890", "123456789012",
  "qwerty", "qwertyuiop", "qwerty123456", "qwerty@12345",
  "admin", "admin123", "admin@123", "admin@123456", "administrator",
  "welcome", "welcome123", "welcome@123", "welcome@2026",
  "landsky", "landsky123", "landsky@123", "landsky@2026", "landsky123456",
  "streetlight", "streetlight123", "streetlight@123", "smartlight123",
  "letmein", "changeme", "changeme123!", "pass1234", "passw0rd@123",
  "root123", "iloveyou", "secret123", "p@ssw0rd", "p@ssword123",
  "abc123456789", "1q2w3e4r5t6y", "1qaz2wsx3edc", "aa1234567890",
  "test12345678", "user12345678", "india@123456", "hbeonlabs123"
]);

/**
 * Validates password strength (Finding 012):
 * - Minimum 12 characters, max 128 characters
 * - At least one uppercase letter, lowercase letter, numeric digit, and special character
 * - Rejects commonly compromised passwords and user identifier reuse
 */
function validatePassword(password, context = {}) {
  if (!password || typeof password !== "string") {
    return { valid: false, message: "Password is required" };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return { valid: false, message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long` };
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return { valid: false, message: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters` };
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

  const lower = password.toLowerCase().trim();
  const normalizedAlphaNum = lower.replace(/[^a-z0-9]/g, "");
  if (COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(normalizedAlphaNum)) {
    return { valid: false, message: "Password is too common and easily guessed. Please choose a stronger password." };
  }

  if (context.username && String(context.username).trim().length >= 3) {
    const uname = String(context.username).trim().toLowerCase();
    if (lower.includes(uname)) {
      return { valid: false, message: "Password must not contain your username." };
    }
  }

  if (context.email && String(context.email).includes("@")) {
    const localPart = String(context.email).split("@")[0].trim().toLowerCase();
    if (localPart.length >= 3 && lower.includes(localPart)) {
      return { valid: false, message: "Password must not contain your email address." };
    }
  }

  return { valid: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. CRYPTOGRAPHIC OTP LIFECYCLE HELPERS (Findings 001 & 003)
// ─────────────────────────────────────────────────────────────────────────────

function getOtpHmacKey() {
  if (process.env.OTP_SECRET) return process.env.OTP_SECRET;
  const base = process.env.JWT_SECRET || "landskysecret";
  return crypto.createHmac("sha256", base).update("landsky-otp-domain-separation-v1").digest("hex");
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(email, purpose, otp) {
  const normalized = `${String(purpose).trim().toLowerCase()}:${String(email).trim().toLowerCase()}:${String(otp).trim()}`;
  return crypto.createHmac("sha256", getOtpHmacKey()).update(normalized).digest("hex");
}

function verifyOtpHash(email, purpose, otp, storedHash) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const candidateHex = hashOtp(email, purpose, otp);
  const candidateBuf = Buffer.from(candidateHex, "utf8");
  const storedBuf = Buffer.from(storedHash, "utf8");
  if (candidateBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, storedBuf);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CLIENT IP RESOLUTION (Anti-Spoofing) & SHARED RATE LIMITING / LOCKOUTS
// ─────────────────────────────────────────────────────────────────────────────

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes temporary lockout
const LOOPBACK_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

// In-memory fallback stores (used only if DB is unavailable, e.g., offline unit tests)
const failedLogins = new Map();
const failedOtps = new Map();
const failedPasswordChanges = new Map();
const rateLimitBuckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const map of [failedLogins, failedOtps, failedPasswordChanges]) {
    for (const [key, data] of map.entries()) {
      if (data.lockedUntil && now > data.lockedUntil && now - data.lastAttempt > LOCKOUT_DURATION_MS * 2) {
        map.delete(key);
      }
    }
  }
  for (const [key, timestamps] of rateLimitBuckets.entries()) {
    const fresh = timestamps.filter((t) => now - t < 30 * 60 * 1000);
    if (fresh.length === 0) rateLimitBuckets.delete(key);
    else rateLimitBuckets.set(key, fresh);
  }
}, 5 * 60 * 1000).unref();

/**
 * Resolves client IP safely.
 * Only trusts X-Forwarded-For when Express resolved req.ip via `trust proxy` or when
 * the direct socket peer is loopback (local Nginx/Apache reverse proxy), taking the
 * rightmost client hop rather than allowing arbitrary client header spoofing.
 */
function getClientIp(req) {
  const remoteAddr = req.socket?.remoteAddress || req.connection?.remoteAddress || "";
  if (LOOPBACK_IPS.has(remoteAddr) && req.headers["x-forwarded-for"]) {
    const hops = String(req.headers["x-forwarded-for"])
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1];
    }
  }
  return req.ip || remoteAddr || "unknown-ip";
}

function getProgressiveDelayMs(attempts) {
  if (attempts <= 1) return 0;
  return Math.min(1500, 150 * Math.pow(2, attempts - 2));
}

async function checkRateLimitBucket(bucketKey, windowMs, maxRequests) {
  const now = new Date();
  const nowMs = now.getTime();
  const expiresAt = new Date(nowMs + windowMs);

  try {
    const [rows] = await pool.query(
      "SELECT hit_count, window_start, expires_at FROM security_rate_limits WHERE bucket_key = ?",
      [bucketKey]
    );

    if (rows.length === 0 || new Date(rows[0].expires_at).getTime() <= nowMs) {
      await pool.query(
        `INSERT INTO security_rate_limits (bucket_key, hit_count, window_start, expires_at)
         VALUES (?, 1, ?, ?)
         ON DUPLICATE KEY UPDATE hit_count = 1, window_start = VALUES(window_start), expires_at = VALUES(expires_at)`,
        [bucketKey, now, expiresAt]
      );
      return {
        limited: false,
        remaining: Math.max(0, maxRequests - 1),
        resetUnixSec: Math.ceil(expiresAt.getTime() / 1000),
      };
    }

    const row = rows[0];
    const rowExpiresMs = new Date(row.expires_at).getTime();
    if (row.hit_count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((rowExpiresMs - nowMs) / 1000));
      return {
        limited: true,
        remaining: 0,
        retryAfterSec,
        resetUnixSec: Math.ceil(rowExpiresMs / 1000),
      };
    }

    await pool.query(
      "UPDATE security_rate_limits SET hit_count = hit_count + 1 WHERE bucket_key = ?",
      [bucketKey]
    );

    return {
      limited: false,
      remaining: Math.max(0, maxRequests - (row.hit_count + 1)),
      resetUnixSec: Math.ceil(rowExpiresMs / 1000),
    };
  } catch (_) {
    // Offline fallback
    let timestamps = rateLimitBuckets.get(bucketKey) || [];
    timestamps = timestamps.filter((t) => nowMs - t < windowMs);

    if (timestamps.length >= maxRequests) {
      const resetTimeMs = Math.max(0, windowMs - (nowMs - timestamps[0]));
      return {
        limited: true,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil(resetTimeMs / 1000)),
        resetUnixSec: Math.ceil((nowMs + resetTimeMs) / 1000),
      };
    }

    timestamps.push(nowMs);
    rateLimitBuckets.set(bucketKey, timestamps);
    return {
      limited: false,
      remaining: Math.max(0, maxRequests - timestamps.length),
      resetUnixSec: Math.ceil((nowMs + windowMs) / 1000),
    };
  }
}

/**
 * Generic shared rate limiter middleware factory
 */
function createRateLimiter({ windowMs, maxRequests, bucketName, keyGenerator, errorMessage }) {
  return async (req, res, next) => {
    const ip = getClientIp(req);
    const suffix = keyGenerator ? keyGenerator(req, ip) : ip;
    const key = `${bucketName}:${suffix}`;

    const status = await checkRateLimitBucket(key, windowMs, maxRequests);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(status.remaining));
    res.setHeader("X-RateLimit-Reset", String(status.resetUnixSec));

    if (status.limited) {
      res.setHeader("Retry-After", String(status.retryAfterSec));
      logSecurityEvent("RATE_LIMIT_EXCEEDED", { bucket: bucketName, keySuffix: suffix, ip });
      return res.status(429).json({
        error: errorMessage || `Too many requests. Please try again after ${status.retryAfterSec} seconds.`,
        retryAfter: status.retryAfterSec,
      });
    }

    next();
  };
}

const loginLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 10,
  bucketName: "login",
  errorMessage: "Too many login attempts from this network. Please wait a minute before trying again.",
});

const sendOtpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 5,
  bucketName: "send-otp",
  errorMessage: "Too many OTP requests. Please wait before requesting another code.",
});

const verifyOtpLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 10,
  bucketName: "verify-otp",
  errorMessage: "Too many OTP verification attempts. Please wait a few minutes.",
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 10,
  bucketName: "reset-password",
  errorMessage: "Too many reset attempts. Please wait a few minutes.",
});

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  bucketName: "register",
  errorMessage: "Too many registration attempts. Please try again later.",
});

const refreshLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  bucketName: "refresh-token",
  errorMessage: "Too many token refresh requests. Please wait a few minutes.",
});

const changePasswordIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  bucketName: "change-password-ip",
  errorMessage: "Too many password change requests from this IP. Please wait before trying again.",
});

const changePasswordUserLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 8,
  bucketName: "change-password-user",
  keyGenerator: (req, ip) => (req.user?.id ? `uid:${req.user.id}` : ip),
  errorMessage: "Too many password change requests for this account. Please wait before trying again.",
});

const changePasswordLimiter = [changePasswordIpLimiter, changePasswordUserLimiter];

// ── Shared Lockout Helpers (DB-backed with in-memory fallback) ───────────────

async function checkScopedLockout(scope, keys, fallbackMap) {
  const nowMs = Date.now();
  try {
    const placeholders = keys.map(() => "?").join(", ");
    const prefixedKeys = keys.map((k) => `${scope}:${k}`);
    const [rows] = await pool.query(
      `SELECT lock_key, locked_until FROM security_lockouts WHERE lock_key IN (${placeholders})`,
      prefixedKeys
    );
    for (const row of rows) {
      if (row.locked_until && new Date(row.locked_until).getTime() > nowMs) {
        const remainingSec = Math.ceil((new Date(row.locked_until).getTime() - nowMs) / 1000);
        return { isLocked: true, remainingSec };
      }
    }
    return { isLocked: false };
  } catch (_) {
    for (const k of keys) {
      const entry = fallbackMap.get(k);
      if (entry && entry.lockedUntil && nowMs < entry.lockedUntil) {
        return { isLocked: true, remainingSec: Math.ceil((entry.lockedUntil - nowMs) / 1000) };
      }
    }
    return { isLocked: false };
  }
}

async function recordScopedFailure(scope, primaryKey, secondaryKey, fallbackMap) {
  const now = new Date();
  const nowMs = now.getTime();
  const dbKey = `${scope}:${primaryKey}`;

  try {
    const [rows] = await pool.query(
      "SELECT attempts, locked_until, last_attempt FROM security_lockouts WHERE lock_key = ?",
      [dbKey]
    );

    let attempts = 1;
    if (rows.length > 0) {
      const existing = rows[0];
      const expiredLock = existing.locked_until && new Date(existing.locked_until).getTime() <= nowMs;
      const stale = nowMs - new Date(existing.last_attempt).getTime() > LOCKOUT_DURATION_MS * 2;
      attempts = expiredLock || stale ? 1 : existing.attempts + 1;
    }

    const isLocked = attempts >= MAX_FAILED_ATTEMPTS;
    const lockedUntil = isLocked ? new Date(nowMs + LOCKOUT_DURATION_MS) : null;

    await pool.query(
      `INSERT INTO security_lockouts (lock_key, attempts, locked_until, last_attempt)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE attempts = VALUES(attempts), locked_until = VALUES(locked_until), last_attempt = VALUES(last_attempt)`,
      [dbKey, attempts, lockedUntil, now]
    );

    if (isLocked && secondaryKey) {
      await pool.query(
        `INSERT INTO security_lockouts (lock_key, attempts, locked_until, last_attempt)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE attempts = VALUES(attempts), locked_until = VALUES(locked_until), last_attempt = VALUES(last_attempt)`,
        [`${scope}:${secondaryKey}`, attempts, lockedUntil, now]
      );
    }

    if (isLocked) {
      logSecurityEvent("ACCOUNT_LOCKOUT_TRIGGERED", { scope, target: primaryKey, attempts });
    }

    return {
      isLocked,
      attempts,
      remainingSec: isLocked ? Math.ceil(LOCKOUT_DURATION_MS / 1000) : 0,
      attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - attempts),
      delayMs: getProgressiveDelayMs(attempts),
    };
  } catch (_) {
    const prev = fallbackMap.get(primaryKey);
    const expiredOrStale = prev && ((prev.lockedUntil && nowMs >= prev.lockedUntil) || nowMs - prev.lastAttempt > LOCKOUT_DURATION_MS * 2);
    const entry = !prev || expiredOrStale
      ? { attempts: 0, lockedUntil: null, lastAttempt: nowMs }
      : { ...prev };

    entry.attempts += 1;
    entry.lastAttempt = nowMs;

    if (entry.attempts >= MAX_FAILED_ATTEMPTS) {
      entry.lockedUntil = nowMs + LOCKOUT_DURATION_MS;
      fallbackMap.set(primaryKey, entry);
      if (secondaryKey) fallbackMap.set(secondaryKey, { ...entry });
      logSecurityEvent("ACCOUNT_LOCKOUT_TRIGGERED", { scope, target: primaryKey, attempts: entry.attempts });
      return {
        isLocked: true,
        attempts: entry.attempts,
        remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
        attemptsRemaining: 0,
        delayMs: getProgressiveDelayMs(entry.attempts),
      };
    }

    fallbackMap.set(primaryKey, entry);
    return {
      isLocked: false,
      attempts: entry.attempts,
      remainingSec: 0,
      attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - entry.attempts),
      delayMs: getProgressiveDelayMs(entry.attempts),
    };
  }
}

async function clearScopedLockout(scope, keys, fallbackMap) {
  for (const k of keys) fallbackMap.delete(k);
  try {
    const placeholders = keys.map(() => "?").join(", ");
    await pool.query(
      `DELETE FROM security_lockouts WHERE lock_key IN (${placeholders})`,
      keys.map((k) => `${scope}:${k}`)
    );
  } catch (_) {}
}

// Login Lockouts (scoped by identifier:ip to prevent cross-IP victim DoS, while rate limiter caps per-IP attempts)
function checkLoginLockout(identifier, ip) {
  const id = String(identifier || "").toLowerCase();
  return checkScopedLockout("login", [`${id}:${ip}`], failedLogins);
}

function recordFailedLogin(identifier, ip) {
  const id = String(identifier || "").toLowerCase();
  return recordScopedFailure("login", `${id}:${ip}`, null, failedLogins);
}

function clearLoginLockout(identifier, ip) {
  const id = String(identifier || "").toLowerCase();
  return clearScopedLockout("login", [`${id}:${ip}`, id], failedLogins);
}

// OTP Lockouts
function checkOtpLockout(email, ip) {
  const em = String(email || "").toLowerCase();
  return checkScopedLockout("otp", [`${em}:${ip}`, em], failedOtps);
}

function recordFailedOtp(email, ip) {
  const em = String(email || "").toLowerCase();
  return recordScopedFailure("otp", `${em}:${ip}`, em, failedOtps);
}

function clearOtpLockout(email, ip) {
  const em = String(email || "").toLowerCase();
  return clearScopedLockout("otp", [`${em}:${ip}`, em], failedOtps);
}

// Password Change Lockouts
function checkPasswordChangeLockout(userId, ip) {
  return checkScopedLockout("pwchange", [`${userId}:${ip}`, String(userId)], failedPasswordChanges);
}

function recordFailedPasswordChange(userId, ip) {
  return recordScopedFailure("pwchange", `${userId}:${ip}`, String(userId), failedPasswordChanges);
}

function clearPasswordChangeLockout(userId, ip) {
  return clearScopedLockout("pwchange", [`${userId}:${ip}`, String(userId)], failedPasswordChanges);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. CONCURRENT SESSIONS MANAGEMENT (Finding 013 — DB-Backed + In-Memory Fallback)
// ─────────────────────────────────────────────────────────────────────────────

const SESSION_POLICY_BY_ROLE = {
  superadmin: 3,
  user: 5,
  installer: 5,
};
const SESSION_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000;      // 24 hours idle timeout
const SESSION_ABSOLUTE_TIMEOUT_MS = 30 * 24 * 60 * 60 * 1000; // 30 days absolute timeout

const activeUserSessions = new Map();
const revokedSessionIds = new Set();
const userRevocationTimestamps = new Map();

function maxSessionsForRole(role) {
  return SESSION_POLICY_BY_ROLE[String(role || "user").toLowerCase()] || 5;
}

const sessionManager = {
  SESSION_POLICY_BY_ROLE,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_ABSOLUTE_TIMEOUT_MS,

  async createSession(userId, meta = {}) {
    const sessionId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex");
    const uid = Number(userId);
    const uidStr = String(userId);
    const now = Date.now();
    const maxAllowed = maxSessionsForRole(meta.role);
    const expiresAt = new Date(now + SESSION_ABSOLUTE_TIMEOUT_MS);

    try {
      await pool.query(
        `INSERT INTO user_sessions (session_id, user_id, ip_address, user_agent, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          sessionId,
          uid,
          meta.ip ? String(meta.ip).slice(0, 64) : null,
          meta.userAgent ? String(meta.userAgent).slice(0, 255) : null,
          expiresAt,
        ]
      );

      // Enforce per-role concurrent session cap by revoking oldest sessions beyond cap
      const [activeRows] = await pool.query(
        `SELECT session_id FROM user_sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [uid]
      );

      if (activeRows.length > maxAllowed) {
        const toRevoke = activeRows.slice(maxAllowed).map((r) => r.session_id);
        const placeholders = toRevoke.map(() => "?").join(", ");
        await pool.query(
          `UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_id IN (${placeholders})`,
          toRevoke
        );
        await pool.query(
          `UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE session_id IN (${placeholders}) AND revoked_at IS NULL`,
          toRevoke
        );
      }
      return sessionId;
    } catch (_) {
      // Offline fallback
      if (!activeUserSessions.has(uidStr)) {
        activeUserSessions.set(uidStr, new Map());
      }
      const userSessions = activeUserSessions.get(uidStr);
      while (userSessions.size >= maxAllowed) {
        const oldestSessionId = userSessions.keys().next().value;
        userSessions.delete(oldestSessionId);
        revokedSessionIds.add(oldestSessionId);
      }
      userSessions.set(sessionId, {
        sessionId,
        ipAddress: meta.ip || null,
        userAgent: meta.userAgent || null,
        createdAt: now,
        lastSeen: now,
        expiresAt: expiresAt.getTime(),
      });
      return sessionId;
    }
  },

  async isValidSession(userId, sessionId, tokenIat = null) {
    if (!sessionId || !userId) return false;
    const uid = Number(userId);
    const uidStr = String(userId);
    const nowMs = Date.now();

    try {
      const [rows] = await pool.query(
        `SELECT session_id, created_at, last_seen_at, expires_at, revoked_at
         FROM user_sessions
         WHERE session_id = ? AND user_id = ?`,
        [sessionId, uid]
      );

      if (rows.length === 0) return false;
      const session = rows[0];

      if (session.revoked_at) return false;
      if (new Date(session.expires_at).getTime() <= nowMs) return false;

      const lastSeenMs = new Date(session.last_seen_at).getTime();
      if (nowMs - lastSeenMs > SESSION_IDLE_TIMEOUT_MS) {
        await pool.query(
          "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_id = ?",
          [sessionId]
        );
        return false;
      }

      // Throttle DB last_seen_at writes (update every 60s)
      if (nowMs - lastSeenMs > 60 * 1000) {
        pool.query(
          "UPDATE user_sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE session_id = ?",
          [sessionId]
        ).catch(() => {});
      }

      return true;
    } catch (_) {
      if (revokedSessionIds.has(sessionId)) return false;

      const userRevokedAt = userRevocationTimestamps.get(uidStr);
      const userSessions = activeUserSessions.get(uidStr);
      const session = userSessions?.get(sessionId);

      // Never resurrect unknown or evicted sessions!
      if (!session) return false;

      if (userRevokedAt && session.createdAt < userRevokedAt) return false;
      if (session.expiresAt && nowMs >= session.expiresAt) return false;
      if (nowMs - session.lastSeen > SESSION_IDLE_TIMEOUT_MS) {
        userSessions.delete(sessionId);
        revokedSessionIds.add(sessionId);
        return false;
      }

      session.lastSeen = nowMs;
      return true;
    }
  },

  async listSessions(userId) {
    const uid = Number(userId);
    const uidStr = String(userId);
    try {
      const [rows] = await pool.query(
        `SELECT session_id, ip_address, user_agent, created_at, last_seen_at, expires_at
         FROM user_sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
         ORDER BY last_seen_at DESC`,
        [uid]
      );
      return rows;
    } catch (_) {
      const userSessions = activeUserSessions.get(uidStr);
      return userSessions ? Array.from(userSessions.values()) : [];
    }
  },

  async terminateSession(userId, sessionId = null) {
    const uid = userId ? Number(userId) : null;
    const uidStr = userId ? String(userId) : null;

    if (sessionId) {
      revokedSessionIds.add(sessionId);
      if (uidStr && activeUserSessions.has(uidStr)) {
        activeUserSessions.get(uidStr).delete(sessionId);
      }
      try {
        await pool.query(
          "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_id = ? AND (? IS NULL OR user_id = ?)",
          [sessionId, uid, uid]
        );
        await pool.query(
          "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE session_id = ? AND revoked_at IS NULL",
          [sessionId]
        );
      } catch (_) {}
    } else if (uidStr) {
      await sessionManager.terminateAllSessions(userId);
    }
  },

  async terminateAllSessions(userId, exceptSessionId = null) {
    const uid = Number(userId);
    const uidStr = String(userId);
    userRevocationTimestamps.set(uidStr, Date.now());

    if (activeUserSessions.has(uidStr)) {
      const map = activeUserSessions.get(uidStr);
      for (const sid of map.keys()) {
        if (sid !== exceptSessionId) {
          revokedSessionIds.add(sid);
          map.delete(sid);
        }
      }
    }

    try {
      if (exceptSessionId) {
        await pool.query(
          "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND session_id != ? AND revoked_at IS NULL",
          [uid, exceptSessionId]
        );
        await pool.query(
          "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND (session_id IS NULL OR session_id != ?) AND revoked_at IS NULL",
          [uid, exceptSessionId]
        );
      } else {
        await pool.query(
          "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
          [uid]
        );
        await pool.query(
          "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
          [uid]
        );
      }
    } catch (_) {}
  },

  getActiveSessions(userId) {
    const userSessions = activeUserSessions.get(String(userId));
    return userSessions ? Array.from(userSessions.values()) : [];
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. SERVER-SIDE INPUT VALIDATION & SANITIZATION (Finding 008)
// ─────────────────────────────────────────────────────────────────────────────

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === "") return null;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function hasDangerousContent(str) {
  if (typeof str !== "string") return false;
  const pattern = /<[^>]*>|javascript:|data:text\/html|on[a-z]+\s*=|(&lt;|&gt;|&quot;|&#)/i;
  return pattern.test(str);
}

function sanitizeString(str) {
  if (typeof str !== "string") return str;
  return str
    .replace(/<[^>]*>/g, "")
    .replace(/[<>'"&]/g, "")
    .trim();
}

function validateLightInput({ name, serial_number, pole_number, latitude, longitude, gateway_id }) {
  const errors = [];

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
      if (trimmed.length > 0 && !/^[a-zA-Z0-9_\-\.\s():#]+$/.test(trimmed)) {
        errors.push("Light name contains invalid characters. Only letters, numbers, spaces, and -_.()# are permitted.");
      }
    }
  }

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

  if (latitude !== undefined && latitude !== null) {
    const lat = Number(latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push("Latitude must be a valid number between -90 and 90");
    }
  }

  if (longitude !== undefined && longitude !== null) {
    const lng = Number(longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      errors.push("Longitude must be a valid number between -180 and 180");
    }
  }

  if (gateway_id !== undefined && gateway_id !== null && gateway_id !== "") {
    if (!parsePositiveInt(gateway_id)) {
      errors.push("Gateway ID must be a positive integer");
    }
  }

  return { valid: errors.length === 0, errors };
}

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
    if (hasDangerousContent(trimmed) || trimmed.length === 0 || trimmed.length > 100 || !/^[a-zA-Z0-9_\-\.\s():#]+$/.test(trimmed)) {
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
    if (hasDangerousContent(trimmed) || trimmed.length > 50 || (trimmed.length > 0 && !/^[a-zA-Z0-9_\-\s]+$/.test(trimmed))) {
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

  return { valid: errors.length === 0, errors };
}

const VALID_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const VALID_PERIODIC_TYPES = new Set(["daily", "weekly", "monthly", "custom"]);

function validateScheduleInput({ is_periodic, start_time, stop_time, days_of_week, brightness, is_active }) {
  const errors = [];

  if (is_periodic !== undefined && !VALID_PERIODIC_TYPES.has(String(is_periodic))) {
    errors.push("is_periodic must be one of: daily, weekly, monthly");
  }

  if (start_time !== undefined && !VALID_TIME_REGEX.test(String(start_time).trim())) {
    errors.push("start_time must be a valid time in HH:MM or HH:MM:SS format");
  }

  if (stop_time !== undefined && !VALID_TIME_REGEX.test(String(stop_time).trim())) {
    errors.push("stop_time must be a valid time in HH:MM or HH:MM:SS format");
  }

  if (brightness !== undefined && brightness !== null) {
    const b = Number(brightness);
    if (!Number.isInteger(b) || b < 0 || b > 100) {
      errors.push("brightness must be an integer between 0 and 100");
    }
  }

  if (days_of_week !== undefined && days_of_week !== null) {
    if (!Array.isArray(days_of_week) || days_of_week.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      errors.push("days_of_week must be an array of day indices (0-6)");
    }
  }

  if (is_active !== undefined && typeof is_active !== "boolean") {
    errors.push("is_active must be a boolean");
  }

  return { valid: errors.length === 0, errors };
}

const VALID_ALERT_TYPES = new Set([
  "communication_lost",
  "lamp_failure",
  "over_temperature",
  "under_voltage",
  "over_voltage",
  "over_current",
  "schedule_failed",
  "device_restart",
]);
const VALID_ALERT_SEVERITIES = new Set(["low", "medium", "high", "critical"]);

function validateAlertInput({ light_id, alert_type, severity, message }) {
  const errors = [];

  if (!parsePositiveInt(light_id)) {
    errors.push("light_id must be a positive integer");
  }
  if (!VALID_ALERT_TYPES.has(String(alert_type || ""))) {
    errors.push("Invalid alert_type");
  }
  if (!VALID_ALERT_SEVERITIES.has(String(severity || ""))) {
    errors.push("Invalid severity (must be low, medium, high, or critical)");
  }
  if (typeof message !== "string" || !message.trim() || message.length > 1000 || hasDangerousContent(message)) {
    errors.push("message must be a valid non-empty string without prohibited HTML/script characters");
  }

  return { valid: errors.length === 0, errors };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. ORGANIZATION & INSTALLER AUTHORIZATION HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function getOrgUserId(reqUser) {
  return reqUser.parent_id === null || reqUser.parent_id === undefined
    ? reqUser.id
    : reqUser.parent_id;
}

function buildLightScopeCondition(reqUser, lightAlias = "l", installerAlias = "inst") {
  if (!reqUser) {
    return { clause: "1=0", params: [] };
  }
  if (reqUser.role === "superadmin") {
    return { clause: "1=1", params: [] };
  }
  if (reqUser.role === "installer") {
    return {
      clause: `${lightAlias}.installer = ?`,
      params: [Number(reqUser.id)],
    };
  }
  if (reqUser.role === "user") {
    const mainUserId = Number(getOrgUserId(reqUser));
    const uid = Number(reqUser.id);
    return {
      clause: `(${lightAlias}.user_id = ? OR ${lightAlias}.user_id = ? OR ${lightAlias}.installer = ? OR ${installerAlias}.parent_id = ? OR ${installerAlias}.parent_id = ?)`,
      params: [mainUserId, uid, uid, mainUserId, uid],
    };
  }
  return { clause: "1=0", params: [] };
}

function canAccessLightRecord(reqUser, lightRow) {
  if (!reqUser || !lightRow) return false;
  if (reqUser.role === "superadmin") return true;
  if (reqUser.role === "installer") {
    return Number(lightRow.installer) === Number(reqUser.id);
  }
  if (reqUser.role === "user") {
    const mainUserId = Number(getOrgUserId(reqUser));
    const uid = Number(reqUser.id);
    return (
      Number(lightRow.user_id) === mainUserId ||
      Number(lightRow.user_id) === uid ||
      Number(lightRow.installer) === uid ||
      Number(lightRow.installer_parent_id) === mainUserId ||
      Number(lightRow.installer_parent_id) === uid
    );
  }
  return false;
}

function canAccessGatewayRecord(reqUser, gwRow) {
  if (!reqUser || !gwRow) return false;
  if (reqUser.role === "superadmin") return true;
  if (reqUser.role === "installer") {
    return Number(gwRow.installed_by) === Number(reqUser.id);
  }
  if (reqUser.role === "user") {
    const mainUserId = Number(getOrgUserId(reqUser));
    const uid = Number(reqUser.id);
    return (
      Number(gwRow.installed_by) === mainUserId ||
      Number(gwRow.installed_by) === uid ||
      Number(gwRow.installer_parent_id) === mainUserId ||
      Number(gwRow.installer_parent_id) === uid
    );
  }
  return false;
}

module.exports = {
  logSecurityEvent,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  BCRYPT_SALT_ROUNDS,
  DUMMY_BCRYPT_HASH,
  validatePassword,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getClientIp,
  getProgressiveDelayMs,
  // Rate limiters
  checkRateLimitBucket,
  createRateLimiter,
  loginLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
  resetPasswordLimiter,
  registerLimiter,
  refreshLimiter,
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
  // Input validation & authorization
  parsePositiveInt,
  hasDangerousContent,
  sanitizeString,
  validateLightInput,
  validateGatewayInput,
  validateScheduleInput,
  validateAlertInput,
  getOrgUserId,
  buildLightScopeCondition,
  canAccessLightRecord,
  canAccessGatewayRecord,
};
