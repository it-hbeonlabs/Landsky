/**
 * Auth Routes — register, login, refresh, logout, me, sessions, OTP lifecycle
 *
 * Implements security hardening for:
 * - CWE-307: Account Takeover via OTP Brute Force (Finding 001)
 * - CWE-307: Authentication Bypass via Brute Force (Finding 002)
 * - CWE-307: OTP Bypass on Registration (Finding 003)
 * - CWE-521: Weak Password Policy (Finding 012)
 * - CWE-613: Concurrent Sessions Management (Finding 013)
 */

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const pool = require("../config/db");
const { authenticate, JWT_SECRET } = require("../middleware/auth");
const { isOriginAllowed } = require("../middleware/corsConfig");
const { issueSseTicket } = require("../services/eventService");
const {
  logSecurityEvent,
  BCRYPT_SALT_ROUNDS,
  DUMMY_BCRYPT_HASH,
  validatePassword,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getClientIp,
  checkRateLimitBucket,
  loginLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
  resetPasswordLimiter,
  registerLimiter,
  refreshLimiter,
  checkLoginLockout,
  recordFailedLogin,
  clearLoginLockout,
  checkOtpLockout,
  recordFailedOtp,
  clearOtpLockout,
  sessionManager,
  hasDangerousContent,
  sanitizeString,
} = require("../utils/security");

const router = express.Router();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: parseInt(process.env.SMTP_PORT || "587", 10),
  secure: parseInt(process.env.SMTP_PORT || "587", 10) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: {
    rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== "false",
  },
});

const ACCESS_TOKEN_EXPIRY = "1h";
const REFRESH_TOKEN_EXPIRY_DAYS = 30;
const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes (Finding 001)
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds between resends
const MAX_OTP_RESENDS = 5;
const MAX_OTP_VERIFY_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_SELF_REGISTER_ROLES = new Set(["user", "installer"]);

function generateAccessToken(user, sessionId) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      parent_id: user.parent_id ?? null,
      sessionId,
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY, algorithm: "HS256" }
  );
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString("hex");
}

function sleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function isWebsiteClientRequest(req) {
  const clientType = String(req.body?.client_type || "").trim().toLowerCase();
  if (clientType === "website") return true;

  const origin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (origin && isOriginAllowed(origin)) return true;

  const hasBrowserHeaders = Boolean(origin || req.headers.referer || req.headers["sec-fetch-mode"]);
  return clientType !== "app" && hasBrowserHeaders;
}

// ── POST /api/auth/send-otp (Findings 001 & 003) ───────────────────────────────

router.post("/send-otp", sendOtpLimiter, async (req, res) => {
  const { email, type = "register" } = req.body || {};
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim()) || email.length > 255) {
    return res.status(400).json({ error: "A valid email address is required" });
  }

  if (type !== "register" && type !== "reset_password") {
    return res.status(400).json({ error: "Invalid OTP type parameter" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const ip = getClientIp(req);

  const lockout = await checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Too many failed attempts. Temporary lockout active. Please try again after ${lockout.remainingSec} seconds.`,
    });
  }

  try {
    // Enforce uniform resend cooldown & burst cap across BOTH existing and non-existing emails (prevents reset_password enumeration)
    const cooldownStatus = await checkRateLimitBucket(
      `otp-resend-cd:${type}:${normalizedEmail}`,
      OTP_RESEND_COOLDOWN_MS,
      1
    );
    if (cooldownStatus.limited) {
      return res.status(429).json({
        error: "Please wait before requesting another OTP.",
      });
    }

    const [existingUsers] = await pool.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);

    if (type === "register" && existingUsers.length > 0) {
      return res.status(409).json({ error: "Email already registered" });
    }

    // Check resend cooldown and cap
    const [existingChallenges] = await pool.query(
      "SELECT resend_count, last_sent_at, expires_at FROM email_verifications WHERE email = ? AND purpose = ?",
      [normalizedEmail, type]
    );

    let nextResendCount = 1;
    if (existingChallenges.length > 0) {
      const prev = existingChallenges[0];
      const lastSentMs = prev.last_sent_at ? new Date(prev.last_sent_at).getTime() : 0;
      const nowMs = Date.now();

      if (nowMs - lastSentMs < OTP_RESEND_COOLDOWN_MS) {
        return res.status(429).json({
          error: "Please wait before requesting another OTP.",
        });
      }

      const prevExpiresMs = prev.expires_at ? new Date(prev.expires_at).getTime() : 0;
      if (prevExpiresMs > nowMs) {
        nextResendCount = (prev.resend_count || 0) + 1;
        if (nextResendCount > MAX_OTP_RESENDS) {
          logSecurityEvent("OTP_RESEND_LIMIT_EXCEEDED", { email: normalizedEmail, purpose: type, ip });
          return res.status(429).json({
            error: "Maximum OTP resend limit reached. Please try again later.",
          });
        }
      }
    }

    // For reset_password when email does not exist, avoid revealing account existence (Finding 001)
    if (type === "reset_password" && existingUsers.length === 0) {
      return res.json({
        message: "If an account exists for this email, an OTP has been sent.",
      });
    }

    const otp = generateOtpCode();
    const otpHash = hashOtp(normalizedEmail, type, otp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await pool.query(
      `INSERT INTO email_verifications (email, purpose, otp, expires_at, is_verified, attempt_count, resend_count, last_sent_at)
       VALUES (?, ?, ?, ?, FALSE, 0, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         otp = VALUES(otp),
         expires_at = VALUES(expires_at),
         is_verified = FALSE,
         attempt_count = 0,
         resend_count = ?,
         last_sent_at = CURRENT_TIMESTAMP`,
      [normalizedEmail, type, otpHash, expiresAt, nextResendCount, nextResendCount]
    );

    if (process.env.SMTP_USER) {
      const subject = type === "reset_password" ? "Your Password Reset OTP" : "Your Registration OTP";
      const text =
        type === "reset_password"
          ? `Your OTP to reset your password is: ${otp}\nIt will expire in 5 minutes.`
          : `Your OTP for registration is: ${otp}\nIt will expire in 5 minutes.`;

      await transporter.sendMail({
        from: `"SmartLight - HBeon Labs" <${process.env.SMTP_USER}>`,
        to: normalizedEmail,
        subject,
        text,
      });
    } else if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV] OTP generated for ${normalizedEmail} (${type}): ${otp}`);
    }

    if (type === "reset_password") {
      return res.json({
        message: "If an account exists for this email, an OTP has been sent.",
      });
    }

    res.json({ message: "OTP sent successfully" });
  } catch (err) {
    console.error("❌ Send OTP error:", err.message);
    res.status(500).json({ error: "Failed to send OTP" });
  }
});

// ── POST /api/auth/verify-otp (Findings 001 & 003) ─────────────────────────────

router.post("/verify-otp", verifyOtpLimiter, async (req, res) => {
  const { email, otp, type = "register" } = req.body || {};
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!otp || !/^[0-9]{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: "A valid 6-digit OTP code is required" });
  }
  if (type !== "register" && type !== "reset_password") {
    return res.status(400).json({ error: "Invalid OTP type parameter" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp).trim();
  const ip = getClientIp(req);

  const lockout = await checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Maximum verification attempts exceeded. Temporarily locked. Please wait ${lockout.remainingSec} seconds.`,
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT email, purpose, otp, expires_at, attempt_count, is_verified FROM email_verifications WHERE email = ? AND purpose = ? FOR UPDATE",
      [normalizedEmail, type]
    );

    if (rows.length === 0) {
      const tracker = await recordFailedOtp(normalizedEmail, ip);
      await connection.commit();
      if (tracker.isLocked) {
        return res.status(429).json({ error: "Maximum OTP verification attempts exceeded. Please try again later." });
      }
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    const record = rows[0];
    if (new Date() > new Date(record.expires_at)) {
      await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = ?", [normalizedEmail, type]);
      await connection.commit();
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    if (record.attempt_count >= MAX_OTP_VERIFY_ATTEMPTS) {
      await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = ?", [normalizedEmail, type]);
      await recordFailedOtp(normalizedEmail, ip);
      await connection.commit();
      logSecurityEvent("OTP_CHALLENGE_INVALIDATED", { email: normalizedEmail, purpose: type, ip });
      return res.status(429).json({
        error: "Maximum OTP verification attempts exceeded. Please request a new OTP.",
      });
    }

    const isMatch = verifyOtpHash(normalizedEmail, type, cleanOtp, record.otp);
    if (!isMatch) {
      const nextAttempts = (record.attempt_count || 0) + 1;
      const tracker = await recordFailedOtp(normalizedEmail, ip);

      if (nextAttempts >= MAX_OTP_VERIFY_ATTEMPTS || tracker.isLocked) {
        await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = ?", [normalizedEmail, type]);
        await connection.commit();
        logSecurityEvent("OTP_CHALLENGE_INVALIDATED", { email: normalizedEmail, purpose: type, ip, attempts: nextAttempts });
        return res.status(429).json({
          error: "Maximum OTP verification attempts exceeded. This OTP has been invalidated. Please request a new OTP.",
        });
      }

      await connection.query(
        "UPDATE email_verifications SET attempt_count = ? WHERE email = ? AND purpose = ?",
        [nextAttempts, normalizedEmail, type]
      );
      await connection.commit();
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    await clearOtpLockout(normalizedEmail, ip);
    await connection.query(
      "UPDATE email_verifications SET is_verified = TRUE WHERE email = ? AND purpose = ?",
      [normalizedEmail, type]
    );
    await connection.commit();

    res.json({ message: "Email verified successfully" });
  } catch (err) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("❌ Verify OTP error:", err.message);
    res.status(500).json({ error: "Failed to verify OTP" });
  } finally {
    if (connection) connection.release();
  }
});

// ── POST /api/auth/reset-password (Findings 001, 012 & 013) ───────────────────

router.post("/reset-password", resetPasswordLimiter, async (req, res) => {
  const { email, otp, new_password } = req.body || {};
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!otp || !/^[0-9]{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: "A valid 6-digit OTP code is required" });
  }
  if (!new_password || typeof new_password !== "string") {
    return res.status(400).json({ error: "New password is required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp).trim();
  const ip = getClientIp(req);

  const passCheck = validatePassword(new_password, { email: normalizedEmail });
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.message });
  }

  const lockout = await checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Maximum reset attempts exceeded. Temporarily locked. Please wait ${lockout.remainingSec} seconds.`,
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT email, purpose, otp, expires_at, attempt_count FROM email_verifications WHERE email = ? AND purpose = 'reset_password' FOR UPDATE",
      [normalizedEmail]
    );

    if (rows.length === 0) {
      const tracker = await recordFailedOtp(normalizedEmail, ip);
      await connection.commit();
      if (tracker.isLocked) {
        return res.status(429).json({ error: "Maximum OTP attempts exceeded. Please try again later." });
      }
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    const record = rows[0];
    if (new Date() > new Date(record.expires_at)) {
      await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = 'reset_password'", [normalizedEmail]);
      await connection.commit();
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    if (record.attempt_count >= MAX_OTP_VERIFY_ATTEMPTS) {
      await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = 'reset_password'", [normalizedEmail]);
      await recordFailedOtp(normalizedEmail, ip);
      await connection.commit();
      logSecurityEvent("RESET_OTP_INVALIDATED", { email: normalizedEmail, ip });
      return res.status(429).json({
        error: "Maximum OTP attempts exceeded. For security, this reset code has been invalidated.",
      });
    }

    const isMatch = verifyOtpHash(normalizedEmail, "reset_password", cleanOtp, record.otp);
    if (!isMatch) {
      const nextAttempts = (record.attempt_count || 0) + 1;
      const tracker = await recordFailedOtp(normalizedEmail, ip);

      if (nextAttempts >= MAX_OTP_VERIFY_ATTEMPTS || tracker.isLocked) {
        await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = 'reset_password'", [normalizedEmail]);
        await connection.commit();
        logSecurityEvent("RESET_OTP_INVALIDATED", { email: normalizedEmail, ip, attempts: nextAttempts });
        return res.status(429).json({
          error: "Maximum OTP attempts exceeded. For security, this reset code has been invalidated. Please request a new OTP.",
        });
      }

      await connection.query(
        "UPDATE email_verifications SET attempt_count = ? WHERE email = ? AND purpose = 'reset_password'",
        [nextAttempts, normalizedEmail]
      );
      await connection.commit();
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    await clearOtpLockout(normalizedEmail, ip);

    const hashedPassword = await bcrypt.hash(new_password, BCRYPT_SALT_ROUNDS);
    const [updateResult] = await connection.query(
      "UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE email = ?",
      [hashedPassword, normalizedEmail]
    );

    if (updateResult.affectedRows === 0) {
      await connection.rollback();
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    // Consume OTP atomically (single-use)
    await connection.query(
      "DELETE FROM email_verifications WHERE (email = ? AND purpose = 'reset_password') OR NOW() > expires_at",
      [normalizedEmail]
    );

    const [userRows] = await connection.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    await connection.commit();

    if (userRows.length > 0) {
      const uid = userRows[0].id;
      await sessionManager.terminateAllSessions(uid);
      logSecurityEvent("PASSWORD_RESET_SUCCESS", { userId: uid, ip });
    }

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("❌ Reset password error:", err.message);
    res.status(500).json({ error: "Failed to reset password" });
  } finally {
    if (connection) connection.release();
  }
});

// ── POST /api/auth/register (Findings 003, 008 & 012) ──────────────────────────

router.post("/register", registerLimiter, async (req, res) => {
  const { email, password, username, first_name, last_name, phone, role, parent_email } = req.body || {};

  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim()) || email.length > 255) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!password || typeof password !== "string") {
    return res.status(400).json({ error: "Password is required" });
  }

  const normalizedEmail = email.trim().toLowerCase();

  const passCheck = validatePassword(password, { username, email: normalizedEmail });
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.message });
  }

  if (username !== undefined && username !== null && username !== "") {
    if (typeof username !== "string" || hasDangerousContent(username) || !/^[a-zA-Z0-9_\-\.]{3,50}$/.test(username.trim())) {
      return res.status(400).json({ error: "Username must be 3-50 alphanumeric characters, underscores, dots, or dashes" });
    }
  }
  if (first_name !== undefined && first_name !== null) {
    if (typeof first_name !== "string" || hasDangerousContent(first_name) || first_name.length > 50) {
      return res.status(400).json({ error: "First name contains disallowed characters" });
    }
  }
  if (last_name !== undefined && last_name !== null) {
    if (typeof last_name !== "string" || hasDangerousContent(last_name) || last_name.length > 50) {
      return res.status(400).json({ error: "Last name contains disallowed characters" });
    }
  }
  if (phone !== undefined && phone !== null && phone !== "") {
    if (typeof phone !== "string" || hasDangerousContent(phone) || !/^\+?[0-9\s\-]{7,20}$/.test(phone.trim())) {
      return res.status(400).json({ error: "Invalid phone number format" });
    }
  }

  const userRole = role || "user";
  // Never allow self-registration as superadmin (Privilege Escalation guard)
  if (!ALLOWED_SELF_REGISTER_ROLES.has(userRole)) {
    return res.status(400).json({ error: "Invalid registration role" });
  }

  if (userRole === "installer" && (!parent_email || !EMAIL_REGEX.test(String(parent_email).trim()))) {
    return res.status(400).json({ error: "Valid Primary Client Email is required for installers" });
  }
  if (parent_email && (!EMAIL_REGEX.test(String(parent_email).trim()) || String(parent_email).length > 255)) {
    return res.status(400).json({ error: "Invalid Primary Client Email format" });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Verify OTP was confirmed for purpose='register' and has not expired (Finding 003)
    const [verifyRows] = await connection.query(
      "SELECT is_verified, expires_at FROM email_verifications WHERE email = ? AND purpose = 'register' FOR UPDATE",
      [normalizedEmail]
    );

    if (
      verifyRows.length === 0 ||
      !verifyRows[0].is_verified ||
      new Date() > new Date(verifyRows[0].expires_at)
    ) {
      await connection.rollback();
      return res.status(403).json({ error: "Email verification is required or has expired. Please verify your OTP." });
    }

    const [existingUsers] = await connection.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existingUsers.length > 0) {
      await connection.rollback();
      return res.status(409).json({ error: "Email already registered" });
    }

    const [existingPending] = await connection.query("SELECT id FROM pending_accounts WHERE email = ?", [normalizedEmail]);
    if (existingPending.length > 0) {
      await connection.rollback();
      return res.status(409).json({ error: "An account request with this email is already pending" });
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    await connection.query(
      `INSERT INTO pending_accounts (email, password, username, first_name, last_name, phone, role, parent_email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalizedEmail,
        hashedPassword,
        username ? username.trim() : null,
        first_name ? sanitizeString(first_name) : null,
        last_name ? sanitizeString(last_name) : null,
        phone ? phone.trim() : null,
        userRole,
        parent_email ? String(parent_email).trim().toLowerCase() : null,
      ]
    );

    // Consume verification record atomically
    await connection.query("DELETE FROM email_verifications WHERE email = ? AND purpose = 'register'", [normalizedEmail]);
    await connection.commit();

    res.status(201).json({
      message: "Registration request sent successfully. Pending approval.",
    });
  } catch (err) {
    if (connection) await connection.rollback().catch(() => {});
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Username or email is already in use" });
    }
    console.error("❌ Register error:", err.message);
    res.status(500).json({ error: "Registration failed" });
  } finally {
    if (connection) connection.release();
  }
});

// ── POST /api/auth/login (Findings 002 & 013) ──────────────────────────────────

router.post("/login", loginLimiter, async (req, res) => {
  const identifier = req.body?.email || req.body?.username;
  const password = req.body?.password;

  if (!identifier || typeof identifier !== "string" || !password || typeof password !== "string") {
    return res.status(400).json({ error: "username/email and password are required" });
  }

  const cleanId = identifier.trim();
  if (!cleanId || cleanId.length > 255 || password.length > 128) {
    return res.status(400).json({ error: "Invalid login input" });
  }

  const ip = getClientIp(req);

  const lockout = await checkLoginLockout(cleanId, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Too many failed login attempts. Temporarily locked for security. Please try again after ${lockout.remainingSec} seconds.`,
    });
  }

  try {
    const [rows] = await pool.query(
      "SELECT id, email, password, username, first_name, last_name, role, parent_id FROM users WHERE email = ? OR username = ?",
      [cleanId, cleanId]
    );

    if (rows.length === 0) {
      // Perform constant-time dummy hash check to prevent user enumeration via timing
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      const tracker = await recordFailedLogin(cleanId, ip);
      await sleep(tracker.delayMs);
      if (tracker.isLocked) {
        return res.status(429).json({
          error: "Too many failed login attempts. Temporarily locked for 15 minutes.",
        });
      }
      return res.status(401).json({ error: "Invalid credentials." });
    }

    let authenticatedUser = null;
    for (const row of rows) {
      if (row.password && (await bcrypt.compare(password, row.password))) {
        authenticatedUser = row;
        break;
      }
    }

    if (!authenticatedUser) {
      const tracker = await recordFailedLogin(cleanId, ip);
      await sleep(tracker.delayMs);
      if (tracker.isLocked) {
        return res.status(429).json({
          error: "Too many failed login attempts. Temporarily locked for 15 minutes.",
        });
      }
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const user = authenticatedUser;
    await clearLoginLockout(cleanId, ip);

    if (isWebsiteClientRequest(req) && String(user.role || "").toLowerCase().trim() === "installer") {
      logSecurityEvent("INSTALLER_WEBSITE_LOGIN_BLOCKED", {
        userId: user.id,
        email: user.email,
        ip,
      });
      return res.status(403).json({
        error: "Installers are not allowed to log in to the website. Please use the mobile app.",
        code: "INSTALLER_WEBSITE_RESTRICTED",
      });
    }

    const sessionId = await sessionManager.createSession(user.id, {
      role: user.role,
      ip,
      userAgent: req.headers["user-agent"] || null,
    });
    const accessToken = generateAccessToken(user, sessionId);

    const rawRefreshToken = generateRefreshToken();
    const refreshHash = crypto.createHash("sha256").update(rawRefreshToken).digest("hex");
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    await pool.query(
      `INSERT INTO refresh_tokens (user_id, session_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
      [user.id, sessionId, refreshHash, expiresAt]
    );

    const { password: _, ...safeUser } = user;

    res.json({
      user: safeUser,
      access_token: accessToken,
      refresh_token: rawRefreshToken,
    });
  } catch (err) {
    console.error("❌ Login error:", err.message);
    res.status(500).json({ error: "Login failed" });
  }
});

// ── POST /api/auth/refresh ───────────────────────────────────────────────────

router.post("/refresh", refreshLimiter, async (req, res) => {
  const { refresh_token } = req.body || {};

  if (!refresh_token || typeof refresh_token !== "string") {
    return res.status(400).json({ error: "refresh_token is required" });
  }

  let connection;
  try {
    const tokenHash = crypto.createHash("sha256").update(refresh_token).digest("hex");
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT rt.id, rt.user_id, rt.session_id, rt.expires_at, rt.revoked_at,
              u.email, u.role, u.username, u.first_name, u.last_name, u.parent_id
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ? AND rt.deleted_at IS NULL
       FOR UPDATE`,
      [tokenHash]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const row = rows[0];
    if (row.revoked_at || new Date(row.expires_at) < new Date()) {
      await connection.rollback();
      return res.status(401).json({ error: "Refresh token expired or revoked" });
    }

    if (isWebsiteClientRequest(req) && String(row.role || "").toLowerCase().trim() === "installer") {
      await connection.query("UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
      await connection.commit();
      logSecurityEvent("INSTALLER_WEBSITE_REFRESH_BLOCKED", {
        userId: row.user_id,
        email: row.email,
        ip: getClientIp(req),
      });
      return res.status(403).json({
        error: "Installers are not allowed to access the website. Please use the mobile app.",
        code: "INSTALLER_WEBSITE_RESTRICTED",
      });
    }

    // If tied to a session, ensure the session was not revoked/expired
    let sessionId = row.session_id;
    if (sessionId) {
      const valid = await sessionManager.isValidSession(row.user_id, sessionId);
      if (!valid) {
        await connection.query("UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?", [row.id]);
        await connection.commit();
        return res.status(401).json({ error: "Session terminated or expired" });
      }
    } else {
      sessionId = await sessionManager.createSession(row.user_id, {
        role: row.role,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"] || null,
      });
    }

    // Rotate refresh token atomically
    await connection.query(
      "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?",
      [row.id]
    );

    const user = { id: row.user_id, email: row.email, role: row.role, parent_id: row.parent_id };
    const newAccessToken = generateAccessToken(user, sessionId);

    const newRawRefresh = generateRefreshToken();
    const newRefreshHash = crypto.createHash("sha256").update(newRawRefresh).digest("hex");
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    await connection.query(
      `INSERT INTO refresh_tokens (user_id, session_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
      [row.user_id, sessionId, newRefreshHash, expiresAt]
    );
    await connection.commit();

    res.json({
      access_token: newAccessToken,
      refresh_token: newRawRefresh,
    });
  } catch (err) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("❌ Refresh error:", err.message);
    res.status(500).json({ error: "Token refresh failed" });
  } finally {
    if (connection) connection.release();
  }
});

// ── POST /api/auth/logout ────────────────────────────────────────────────────

router.post("/logout", async (req, res) => {
  const { refresh_token } = req.body || {};

  if (!refresh_token || typeof refresh_token !== "string") {
    return res.status(400).json({ error: "refresh_token is required" });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(refresh_token).digest("hex");

    const [rows] = await pool.query(
      "SELECT user_id, session_id FROM refresh_tokens WHERE token_hash = ?",
      [tokenHash]
    );

    let sessionIdToTerminate = rows.length > 0 ? rows[0].session_id : null;
    let userIdToTerminate = rows.length > 0 ? rows[0].user_id : null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const verified = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET, { algorithms: ["HS256"] });
        if (verified?.sessionId) {
          sessionIdToTerminate = verified.sessionId;
          userIdToTerminate = verified.id;
        }
      } catch (_) {}
    }

    if (userIdToTerminate && sessionIdToTerminate) {
      await sessionManager.terminateSession(userIdToTerminate, sessionIdToTerminate);
    }

    await pool.query(
      "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND revoked_at IS NULL",
      [tokenHash]
    );

    res.json({ ok: true, message: "Logged out" });
  } catch (err) {
    console.error("❌ Logout error:", err.message);
    res.status(500).json({ error: "Logout failed" });
  }
});

// ── Session Management Routes (Finding 013) ───────────────────────────────────

router.get("/sessions", authenticate, async (req, res) => {
  try {
    const sessions = await sessionManager.listSessions(req.user.id);
    const formatted = sessions.map((s) => ({
      session_id: s.session_id || s.sessionId,
      ip_address: s.ip_address || s.ipAddress || null,
      user_agent: s.user_agent || s.userAgent || null,
      created_at: s.created_at || s.createdAt,
      last_seen_at: s.last_seen_at || s.lastSeen,
      expires_at: s.expires_at || s.expiresAt,
      is_current: (s.session_id || s.sessionId) === req.user.sessionId,
    }));
    res.json({
      policy: {
        max_concurrent_sessions: sessionManager.SESSION_POLICY_BY_ROLE[req.user.role] || 5,
        idle_timeout_minutes: Math.round(sessionManager.SESSION_IDLE_TIMEOUT_MS / 60000),
      },
      sessions: formatted,
    });
  } catch (err) {
    console.error("❌ List sessions error:", err.message);
    res.status(500).json({ error: "Failed to list active sessions" });
  }
});

router.delete("/sessions/:sessionId", authenticate, async (req, res) => {
  const sessionId = String(req.params.sessionId || "").trim();
  if (!sessionId || sessionId.length > 128) {
    return res.status(400).json({ error: "Invalid session ID" });
  }
  try {
    await sessionManager.terminateSession(req.user.id, sessionId);
    res.json({ ok: true, message: "Session terminated." });
  } catch (err) {
    console.error("❌ Terminate session error:", err.message);
    res.status(500).json({ error: "Failed to terminate session" });
  }
});

router.post("/terminate-sessions", authenticate, async (req, res) => {
  try {
    await sessionManager.terminateAllSessions(req.user.id);
    res.json({ ok: true, message: "All sessions have been terminated." });
  } catch (err) {
    console.error("❌ Terminate sessions error:", err.message);
    res.status(500).json({ error: "Failed to terminate sessions" });
  }
});

// ── POST /api/auth/sse-ticket (Authenticated single-use ticket for EventSource) ─

router.post("/sse-ticket", authenticate, (req, res) => {
  const ticket = issueSseTicket(req.user);
  res.json({ ticket });
});

// ── GET /api/auth/me ─────────────────────────────────────────────────────────

router.get("/me", authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, email, phone, username, first_name, last_name, role, parent_id, created_at, updated_at FROM users WHERE id = ?",
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("❌ Get profile error:", err.message);
    res.status(500).json({ error: "Failed to get profile" });
  }
});

module.exports = router;
module.exports.generateAccessToken = generateAccessToken;
module.exports.generateRefreshToken = generateRefreshToken;
