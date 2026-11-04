/**
 * Auth Routes — register, login, refresh, logout, me, terminate-sessions
 * Converted for MySQL (using mysql2/promise)
 *
 * Implements security hardening for:
 * - CWE-307: Account Takeover via OTP Brute Force (Finding 001)
 * - CWE-307: Authentication Bypass via Brute Force (Finding 002)
 * - CWE-307: Insufficient Protection Against Email OTP Verification (Finding 003)
 * - CWE-521: Weak Password Policy (Finding 012)
 * - CWE-613: Concurrent Sessions Management (Finding 013)
 */

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");
const {
  validatePassword,
  getClientIp,
  loginLimiter,
  sendOtpLimiter,
  verifyOtpLimiter,
  resetPasswordLimiter,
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
  secure: false, // true for 465, false for 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: {
    rejectUnauthorized: false, // allows self-signed certs
  },
});

const JWT_SECRET = process.env.JWT_SECRET || "landskysecret";
const ACCESS_TOKEN_EXPIRY = "1h";
const REFRESH_TOKEN_EXPIRY_DAYS = 30;
const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── Helpers ──────────────────────────────────────────────────────────────────

function generateAccessToken(user, sessionId) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      parent_id: user.parent_id,
      sessionId: sessionId || null,
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  );
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString("hex");
}

// ── POST /api/auth/send-otp ──────────────────────────────────────────────────

router.post("/send-otp", sendOtpLimiter, async (req, res) => {
  const { email, type = "register" } = req.body;
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim()) || email.length > 255) {
    return res.status(400).json({ error: "A valid email address is required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const ip = getClientIp(req);

  // Check if locked out due to prior failed OTP attempts
  const lockout = checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Too many failed attempts. Temporary lockout active. Please try again after ${lockout.remainingSec} seconds.`
    });
  }

  if (type !== "register" && type !== "reset_password") {
    return res.status(400).json({ error: "Invalid OTP type parameter" });
  }

  try {
    const [existingUsers] = await pool.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);

    if (type === "register") {
      if (existingUsers.length > 0) return res.status(409).json({ error: "Email already registered" });
    } else if (type === "reset_password") {
      if (existingUsers.length === 0) return res.status(404).json({ error: "No account found with this email" });
    }

    // Generate 6-digit cryptographically secure OTP
    const otp = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Upsert into email_verifications
    await pool.query(
      `INSERT INTO email_verifications (email, otp, expires_at, is_verified) 
       VALUES (?, ?, ?, FALSE)
       ON DUPLICATE KEY UPDATE otp = VALUES(otp), expires_at = VALUES(expires_at), is_verified = FALSE`,
      [normalizedEmail, otp, expiresAt]
    );

    // Send email
    if (process.env.SMTP_USER) {
      const subject = type === "reset_password" ? "Your Password Reset OTP" : "Your Registration OTP";
      const text = type === "reset_password" 
        ? `Your OTP to reset your password is: ${otp}\nIt will expire in 10 minutes.`
        : `Your OTP for registration is: ${otp}\nIt will expire in 10 minutes.`;

      await transporter.sendMail({
        from: `"SmartLight - HBeon Labs" <${process.env.SMTP_USER}>`,
        to: normalizedEmail,
        subject,
        text,
      });
    } else {
      console.log(`\n\n[DEV] OTP for ${normalizedEmail}: ${otp}\n\n`);
    }

    res.json({ message: "OTP sent successfully" });
  } catch (err) {
    console.error("❌ Send OTP error:", err.message);
    res.status(500).json({ error: "Failed to send OTP" });
  }
});

// ── POST /api/auth/verify-otp (Finding 003 Remediation) ─────────────────────────

router.post("/verify-otp", verifyOtpLimiter, async (req, res) => {
  const { email, otp } = req.body;
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!otp || !/^[0-9]{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: "A valid 6-digit OTP code is required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp).trim();
  const ip = getClientIp(req);

  // Check brute force lockout
  const lockout = checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Maximum verification attempts exceeded. Account temporarily locked. Please wait ${lockout.remainingSec} seconds.`
    });
  }

  try {
    const [rows] = await pool.query("SELECT * FROM email_verifications WHERE email = ?", [normalizedEmail]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "No pending OTP verification found for this email" });
    }

    const record = rows[0];
    if (new Date() > new Date(record.expires_at)) {
      await pool.query("DELETE FROM email_verifications WHERE email = ?", [normalizedEmail]);
      return res.status(400).json({ error: "OTP has expired. Please request a new one." });
    }

    // Verify OTP code
    if (record.otp !== cleanOtp) {
      const tracker = recordFailedOtp(normalizedEmail, ip);
      if (tracker.isLocked) {
        // Invalidate the OTP immediately after max failed attempts (Finding 003)
        await pool.query("DELETE FROM email_verifications WHERE email = ?", [normalizedEmail]);
        return res.status(429).json({
          error: "Maximum OTP verification attempts exceeded. This OTP has been invalidated for security. Please request a new OTP."
        });
      }
      return res.status(400).json({
        error: `Invalid OTP. ${tracker.attemptsRemaining} attempts remaining before OTP invalidation.`
      });
    }

    // Success: Clear lockout and mark verified
    clearOtpLockout(normalizedEmail, ip);
    await pool.query("UPDATE email_verifications SET is_verified = TRUE WHERE email = ?", [normalizedEmail]);

    res.json({ message: "Email verified successfully" });
  } catch (err) {
    console.error("❌ Verify OTP error:", err.message);
    res.status(500).json({ error: "Failed to verify OTP" });
  }
});

// ── POST /api/auth/reset-password (Findings 001 & 012 Remediation) ─────────────

router.post("/reset-password", resetPasswordLimiter, async (req, res) => {
  const { email, otp, new_password } = req.body;
  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!otp || !/^[0-9]{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: "A valid 6-digit OTP code is required" });
  }
  if (!new_password || typeof new_password !== "string") {
    return res.status(400).json({ error: "New password is required" });
  }

  // Enforce strong password policy (Finding 012)
  const passCheck = validatePassword(new_password);
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.message });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanOtp = String(otp).trim();
  const ip = getClientIp(req);

  // Check brute force lockout (Finding 001)
  const lockout = checkOtpLockout(normalizedEmail, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Maximum reset attempts exceeded. Temporarily locked for security. Please wait ${lockout.remainingSec} seconds.`
    });
  }

  try {
    // 1. Verify OTP
    const [rows] = await pool.query("SELECT * FROM email_verifications WHERE email = ?", [normalizedEmail]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "No password reset request found for this email" });
    }

    const record = rows[0];
    if (new Date() > new Date(record.expires_at)) {
      await pool.query("DELETE FROM email_verifications WHERE email = ?", [normalizedEmail]);
      return res.status(400).json({ error: "OTP has expired. Please request a new one." });
    }

    if (record.otp !== cleanOtp) {
      const tracker = recordFailedOtp(normalizedEmail, ip);
      if (tracker.isLocked) {
        // Immediately invalidate OTP after 5 failed attempts (Finding 001)
        await pool.query("DELETE FROM email_verifications WHERE email = ?", [normalizedEmail]);
        return res.status(429).json({
          error: "Maximum OTP attempts exceeded. For security, this reset code has been invalidated. Please request a new OTP."
        });
      }
      return res.status(400).json({
        error: `Invalid OTP. ${tracker.attemptsRemaining} attempts remaining before reset code is invalidated.`
      });
    }

    // Success: Clear lockout
    clearOtpLockout(normalizedEmail, ip);

    // 2. Hash new password
    const hashedPassword = await bcrypt.hash(new_password, SALT_ROUNDS);

    // 3. Update user
    const [updateResult] = await pool.query(
      "UPDATE users SET password = ? WHERE email = ?",
      [hashedPassword, normalizedEmail]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    // 4. Delete OTP record
    await pool.query("DELETE FROM email_verifications WHERE email = ? OR NOW() > expires_at", [normalizedEmail]);

    // 5. Revoke all active sessions and refresh tokens for this user (Finding 013)
    const [userRows] = await pool.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (userRows.length > 0) {
      const uid = userRows[0].id;
      await pool.query(
        "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
        [uid]
      );
      sessionManager.terminateSession(uid);
    }

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    console.error("❌ Reset password error:", err.message);
    res.status(500).json({ error: "Failed to reset password" });
  }
});

// ── POST /api/auth/register (Finding 012 Remediation) ─────────────────────────

router.post("/register", async (req, res) => {
  const { email, password, username, first_name, last_name, phone, role, parent_email } = req.body;

  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (!password || typeof password !== "string") {
    return res.status(400).json({ error: "Password is required" });
  }

  // Enforce strong password policy (Finding 012)
  const passCheck = validatePassword(password);
  if (!passCheck.valid) {
    return res.status(400).json({ error: passCheck.message });
  }

  // Validate fields for injection / malicious inputs (Finding 008)
  if (username && (hasDangerousContent(username) || !/^[a-zA-Z0-9_\-\.]{3,50}$/.test(username.trim()))) {
    return res.status(400).json({ error: "Username must be 3-50 alphanumeric characters, underscores, or dashes" });
  }
  if (first_name && (hasDangerousContent(first_name) || first_name.length > 50)) {
    return res.status(400).json({ error: "First name contains disallowed characters" });
  }
  if (last_name && (hasDangerousContent(last_name) || last_name.length > 50)) {
    return res.status(400).json({ error: "Last name contains disallowed characters" });
  }
  if (phone && (hasDangerousContent(phone) || !/^\+?[0-9\s\-]{7,20}$/.test(phone.trim()))) {
    return res.status(400).json({ error: "Invalid phone number format" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const userRole = role || "user";

  if ((userRole === "installer" || parent_email) && !parent_email) {
    return res.status(400).json({ error: "Primary Client Email is required for installers or sub-users" });
  }

  try {
    // Check if user already exists in users or pending_accounts
    const [existingUsers] = await pool.query("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existingUsers.length > 0) {
      return res.status(409).json({ error: "Email already registered" });
    }

    // Check if OTP verified
    const [verifyRows] = await pool.query("SELECT is_verified FROM email_verifications WHERE email = ?", [normalizedEmail]);
    if (verifyRows.length === 0 || !verifyRows[0].is_verified) {
      return res.status(403).json({ error: "Email has not been verified with OTP" });
    }
    
    const [existingPending] = await pool.query("SELECT id FROM pending_accounts WHERE email = ?", [normalizedEmail]);
    if (existingPending.length > 0) {
      return res.status(409).json({ error: "An account request with this email is already pending" });
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Insert into pending_accounts
    await pool.query(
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
        parent_email ? parent_email.trim().toLowerCase() : null
      ]
    );

    // Clean up OTP
    await pool.query("DELETE FROM email_verifications WHERE email = ?", [normalizedEmail]);

    res.status(201).json({
      message: "Registration request sent successfully. Pending approval.",
    });
  } catch (err) {
    console.error("❌ Register error:", err.message);
    res.status(500).json({ error: "Registration failed" });
  }
});

// ── POST /api/auth/login (Findings 002 & 013 Remediation) ───────────────────────

router.post("/login", loginLimiter, async (req, res) => {
  const identifier = req.body.email || req.body.username;
  const password = req.body.password;

  if (!identifier || !password) {
    return res.status(400).json({ error: "username/email and password are required" });
  }

  const cleanId = String(identifier).trim();
  const ip = getClientIp(req);

  // Check login lockout (Finding 002)
  const lockout = checkLoginLockout(cleanId, ip);
  if (lockout.isLocked) {
    return res.status(429).json({
      error: `Too many failed login attempts. Account temporarily locked for security. Please try again after ${lockout.remainingSec} seconds.`
    });
  }

  try {
    const [rows] = await pool.query(
      "SELECT id, email, password, username, first_name, last_name, role, parent_id FROM users WHERE email = ? OR username = ?",
      [cleanId, cleanId]
    );

    if (rows.length === 0) {
      const tracker = recordFailedLogin(cleanId, ip);
      if (tracker.isLocked) {
        return res.status(429).json({
          error: "Too many failed login attempts. Account temporarily locked for 15 minutes."
        });
      }
      return res.status(401).json({
        error: `Invalid credentials. ${tracker.attemptsRemaining} attempts remaining before account lockout.`
      });
    }

    let authenticatedUser = null;

    for (const row of rows) {
      const passwordMatch = await bcrypt.compare(password, row.password);
      if (passwordMatch) {
        authenticatedUser = row;
        break;
      }
    }

    if (!authenticatedUser) {
      const tracker = recordFailedLogin(cleanId, ip);
      if (tracker.isLocked) {
        return res.status(429).json({
          error: "Too many failed login attempts. Account temporarily locked for 15 minutes."
        });
      }
      return res.status(401).json({
        error: `Invalid credentials. ${tracker.attemptsRemaining} attempts remaining before account lockout.`
      });
    }

    const user = authenticatedUser;

    // Login succeeded: Clear failed attempts
    clearLoginLockout(cleanId, ip);

    // ── Multi-Device Concurrent Sessions Support ───────────────────────────────
    // Establish fresh active session in SessionManager for this device/client (without invalidating other devices)
    const sessionId = sessionManager.createSession(user.id);
    const accessToken = generateAccessToken(user, sessionId);

    // Create new refresh token
    const rawRefreshToken = generateRefreshToken();
    const refreshHash = crypto.createHash("sha256").update(rawRefreshToken).digest("hex");
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
      [user.id, refreshHash, expiresAt]
    );

    // Don't return the hashed password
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

router.post("/refresh", async (req, res) => {
  const { refresh_token } = req.body;

  if (!refresh_token) {
    return res.status(400).json({ error: "refresh_token is required" });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(refresh_token).digest("hex");

    const [rows] = await pool.query(
      `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at,
              u.email, u.role, u.username, u.first_name, u.last_name, u.parent_id
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ? AND rt.deleted_at IS NULL`,
      [tokenHash]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const row = rows[0];

    if (row.revoked_at) {
      return res.status(401).json({ error: "Refresh token has been revoked" });
    }
    if (new Date(row.expires_at) < new Date()) {
      return res.status(401).json({ error: "Refresh token expired" });
    }

    // Revoke the old refresh token (rotate)
    await pool.query(
      "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?",
      [row.id]
    );

    // Refresh active session in SessionManager
    const sessionId = sessionManager.createSession(row.user_id);
    const user = { id: row.user_id, email: row.email, role: row.role, parent_id: row.parent_id };
    const newAccessToken = generateAccessToken(user, sessionId);

    const newRawRefresh = generateRefreshToken();
    const newRefreshHash = crypto.createHash("sha256").update(newRawRefresh).digest("hex");
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
      [row.user_id, newRefreshHash, expiresAt]
    );

    res.json({
      access_token: newAccessToken,
      refresh_token: newRawRefresh,
    });
  } catch (err) {
    console.error("❌ Refresh error:", err.message);
    res.status(500).json({ error: "Token refresh failed" });
  }
});

// ── POST /api/auth/logout ────────────────────────────────────────────────────

router.post("/logout", async (req, res) => {
  const { refresh_token } = req.body;

  if (!refresh_token) {
    return res.status(400).json({ error: "refresh_token is required" });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(refresh_token).digest("hex");

    const [rows] = await pool.query(
      "SELECT user_id FROM refresh_tokens WHERE token_hash = ?",
      [tokenHash]
    );

    // If an authorization token with sessionId was sent with logout, terminate only that device's session
    let sessionIdToTerminate = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const decoded = jwt.decode(authHeader.slice(7));
        if (decoded && decoded.sessionId) {
          sessionIdToTerminate = decoded.sessionId;
        }
      } catch (e) {}
    }

    if (rows.length > 0 && sessionIdToTerminate) {
      sessionManager.terminateSession(rows[0].user_id, sessionIdToTerminate);
    }

    // Revoke only this device's specific refresh token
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

// ── POST /api/auth/terminate-sessions (Finding 013 Remediation) ────────────────

router.post("/terminate-sessions", authenticate, async (req, res) => {
  try {
    // Revoke all active refresh tokens for this user
    await pool.query(
      "UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
      [req.user.id]
    );

    // Terminate all in-memory active sessions for this user
    sessionManager.terminateAllSessions(req.user.id);

    res.json({ ok: true, message: "All sessions have been terminated." });
  } catch (err) {
    console.error("❌ Terminate sessions error:", err.message);
    res.status(500).json({ error: "Failed to terminate sessions" });
  }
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
