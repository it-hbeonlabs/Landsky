/**
 * User Routes — Superadmin, User & Self-service user management
 *
 * Implements security hardening for:
 * - Finding 004: Per-user & per-IP rate limiting + reauthentication + session revocation on change-password
 * - Finding 008: Strict input validation on profile fields and IDs
 * - Finding 012: 12-char password complexity + bcrypt cost 12
 * - Finding 013: Revoke all existing sessions on password change
 */

const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const pool = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { generateAccessToken, generateRefreshToken } = require("./authRoutes");
const {
  logSecurityEvent,
  BCRYPT_SALT_ROUNDS,
  validatePassword,
  getClientIp,
  changePasswordLimiter,
  checkPasswordChangeLockout,
  recordFailedPasswordChange,
  clearPasswordChangeLockout,
  sessionManager,
  parsePositiveInt,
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

// All user routes require authentication
router.use(authenticate);

function resolveTargetUserId(rawParam, reqUserId) {
  if (rawParam === "me") return Number(reqUserId);
  return parsePositiveInt(rawParam);
}

// ── GET /api/users/pending ───────────────────────────────────────────────────

router.get("/pending", async (req, res) => {
  try {
    let query = "SELECT id, email, username, first_name, last_name, phone, role, parent_email, created_at FROM pending_accounts";
    const values = [];

    if (req.user.role === "superadmin") {
      query += " ORDER BY created_at DESC";
    } else if (req.user.role === "user") {
      query += " WHERE parent_email = ? ORDER BY created_at DESC";
      values.push(req.user.email);
    } else {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    const [rows] = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error("❌ List pending accounts error:", err.message);
    res.status(500).json({ error: "Failed to list pending accounts" });
  }
});

// ── POST /api/users/approve/:id ──────────────────────────────────────────────

router.post("/approve/:id", async (req, res) => {
  const pendingId = parsePositiveInt(req.params.id);
  if (!pendingId) {
    return res.status(400).json({ error: "Invalid pending account ID" });
  }

  try {
    const [pendingRows] = await pool.query("SELECT * FROM pending_accounts WHERE id = ?", [pendingId]);
    if (pendingRows.length === 0) {
      return res.status(404).json({ error: "Pending account not found" });
    }

    const pendingAcc = pendingRows[0];

    if (req.user.role === "user") {
      if (pendingAcc.parent_email !== req.user.email) {
        return res.status(403).json({ error: "Not authorized to approve this account" });
      }
      // Prevent a standard user from approving a superadmin role even if legacy row existed
      if (pendingAcc.role === "superadmin") {
        return res.status(403).json({ error: "Not authorized to approve superadmin accounts" });
      }
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Not authorized" });
    }

    let parentId = null;
    if (pendingAcc.parent_email) {
      const [parentRows] = await pool.query("SELECT id FROM users WHERE email = ?", [pendingAcc.parent_email]);
      if (parentRows.length > 0) {
        parentId = parentRows[0].id;
      }
    }

    const approvedRole = pendingAcc.role === "superadmin" && req.user.role !== "superadmin" ? "user" : pendingAcc.role;

    await pool.query(
      `INSERT INTO users (email, password, username, first_name, last_name, phone, role, parent_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [pendingAcc.email, pendingAcc.password, pendingAcc.username, pendingAcc.first_name, pendingAcc.last_name, pendingAcc.phone, approvedRole, parentId]
    );

    await pool.query("DELETE FROM pending_accounts WHERE id = ?", [pendingId]);

    res.json({ success: true, message: "Account approved successfully" });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "User with this email or username already exists" });
    }
    console.error("❌ Approve account error:", err.message);
    res.status(500).json({ error: "Failed to approve account" });
  }
});

// ── DELETE /api/users/reject/:id ─────────────────────────────────────────────

router.delete("/reject/:id", async (req, res) => {
  const pendingId = parsePositiveInt(req.params.id);
  if (!pendingId) {
    return res.status(400).json({ error: "Invalid pending account ID" });
  }

  try {
    const [pendingRows] = await pool.query("SELECT * FROM pending_accounts WHERE id = ?", [pendingId]);
    if (pendingRows.length === 0) {
      return res.status(404).json({ error: "Pending account not found" });
    }

    const pendingAcc = pendingRows[0];

    if (req.user.role === "user") {
      if (pendingAcc.parent_email !== req.user.email) {
        return res.status(403).json({ error: "Not authorized to reject this account" });
      }
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Not authorized" });
    }

    await pool.query("DELETE FROM pending_accounts WHERE id = ?", [pendingId]);

    res.json({ success: true, message: "Account rejected" });
  } catch (err) {
    console.error("❌ Reject account error:", err.message);
    res.status(500).json({ error: "Failed to reject account" });
  }
});

// ── GET /api/users ───────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    let query = "SELECT id, email, phone, username, first_name, last_name, role, parent_id, created_at, updated_at FROM users";
    const values = [];

    if (req.user.role === "user") {
      query += " WHERE parent_id = ? ORDER BY id";
      values.push(req.user.id);
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Insufficient permissions" });
    } else {
      query += " ORDER BY id";
    }

    const [rows] = await pool.query(query, values);
    res.json(rows);
  } catch (err) {
    console.error("❌ List users error:", err.message);
    res.status(500).json({ error: "Failed to list users" });
  }
});

// ── GET /api/users/:id ──────────────────────────────────────────────────────

router.get("/:id", authorize("superadmin"), async (req, res) => {
  const targetId = parsePositiveInt(req.params.id);
  if (!targetId) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  try {
    const [rows] = await pool.query(
      "SELECT id, email, phone, username, first_name, last_name, role, created_at, updated_at FROM users WHERE id = ?",
      [targetId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error("❌ Get user error:", err.message);
    res.status(500).json({ error: "Failed to get user" });
  }
});

// ── PUT /api/users/:id ──────────────────────────────────────────────────────

router.put("/:id", async (req, res) => {
  const targetId = resolveTargetUserId(req.params.id, req.user.id);
  if (!targetId) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  if (req.user.role !== "superadmin" && Number(req.user.id) !== targetId) {
    return res.status(403).json({ error: "Insufficient permissions" });
  }

  const { email, phone, username, first_name, last_name, role, password } = req.body || {};

  // Prevent bypassing change-password reauthentication & rate limiting via profile update (Finding 004)
  if (password !== undefined) {
    return res.status(400).json({
      error: "Password cannot be changed through profile update. Please use the change-password endpoint.",
    });
  }

  try {
    const fields = [];
    const values = [];

    if (email !== undefined) {
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 255) {
        return res.status(400).json({ error: "Invalid email format" });
      }
      fields.push("email = ?");
      values.push(email.trim().toLowerCase());
    }

    if (phone !== undefined) {
      if (typeof phone !== "string" || hasDangerousContent(phone) || !/^\+?[0-9\s\-]{7,20}$/.test(phone.trim())) {
        return res.status(400).json({ error: "Invalid phone number format" });
      }
      fields.push("phone = ?");
      values.push(phone.trim());
    }

    if (username !== undefined) {
      if (typeof username !== "string" || hasDangerousContent(username) || !/^[a-zA-Z0-9_\-\.]{3,50}$/.test(username.trim())) {
        return res.status(400).json({ error: "Username must be 3-50 alphanumeric characters, underscores, dots, or dashes" });
      }
      fields.push("username = ?");
      values.push(username.trim());
    }

    if (first_name !== undefined) {
      if (typeof first_name !== "string" || hasDangerousContent(first_name) || first_name.length > 50) {
        return res.status(400).json({ error: "First name contains invalid characters" });
      }
      fields.push("first_name = ?");
      values.push(sanitizeString(first_name));
    }

    if (last_name !== undefined) {
      if (typeof last_name !== "string" || hasDangerousContent(last_name) || last_name.length > 50) {
        return res.status(400).json({ error: "Last name contains invalid characters" });
      }
      fields.push("last_name = ?");
      values.push(sanitizeString(last_name));
    }

    if (role !== undefined && req.user.role === "superadmin") {
      if (!["superadmin", "installer", "user"].includes(role)) {
        return res.status(400).json({ error: "Invalid role" });
      }
      fields.push("role = ?");
      values.push(role);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    values.push(targetId);

    const [result] = await pool.query(
      `UPDATE users SET ${fields.join(", ")} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const [updatedUser] = await pool.query(
      "SELECT id, email, phone, username, first_name, last_name, role, created_at, updated_at FROM users WHERE id = ?",
      [targetId]
    );
    res.json(updatedUser[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY" || err.errno === 1062) {
      return res.status(409).json({ error: "Email or username already exists" });
    }
    console.error("❌ Update user error:", err.message);
    res.status(500).json({ error: "Failed to update user" });
  }
});

// ── PUT /api/users/:id/change-password (Findings 004, 012 & 013) ───────────────

router.put("/:id/change-password", changePasswordLimiter, async (req, res) => {
  try {
    const targetId = resolveTargetUserId(req.params.id, req.user.id);
    if (!targetId) {
      return res.status(400).json({ error: "Invalid user ID" });
    }

    if (req.user.role !== "superadmin" && Number(req.user.id) !== targetId) {
      return res.status(403).json({ error: "Not authorized to change this user's password" });
    }

    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || typeof currentPassword !== "string" || !newPassword || typeof newPassword !== "string") {
      return res.status(400).json({ error: "Current password and new password are required" });
    }

    const ip = getClientIp(req);

    const lockout = await checkPasswordChangeLockout(targetId, ip);
    if (lockout.isLocked) {
      return res.status(429).json({
        error: `Too many failed password change attempts. Feature locked for security. Please try again after ${lockout.remainingSec} seconds.`,
      });
    }

    const [rows] = await pool.query(
      "SELECT id, email, username, role, parent_id, password FROM users WHERE id = ?",
      [targetId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = rows[0];

    const passCheck = validatePassword(newPassword, { email: user.email, username: user.username });
    if (!passCheck.valid) {
      return res.status(400).json({ error: passCheck.message });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: "New password cannot be the same as your current password" });
    }

    const passwordMatch = user.password ? await bcrypt.compare(currentPassword, user.password) : false;
    if (!passwordMatch) {
      const tracker = await recordFailedPasswordChange(targetId, ip);
      if (tracker.isLocked) {
        return res.status(429).json({
          error: "Too many failed attempts. Password change temporarily locked for 15 minutes.",
        });
      }
      return res.status(401).json({
        error: "Current password is incorrect.",
      });
    }

    await clearPasswordChangeLockout(targetId, ip);

    const hashedNew = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await pool.query(
      "UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [hashedNew, targetId]
    );

    // Revoke ALL existing sessions and refresh tokens upon password change (Findings 004 & 013)
    await sessionManager.terminateAllSessions(targetId);
    logSecurityEvent("PASSWORD_CHANGED", { targetUserId: targetId, actorUserId: req.user.id, ip });

    // Notify user via email (non-blocking) if SMTP is configured
    if (process.env.SMTP_USER && user.email) {
      transporter
        .sendMail({
          from: `"SmartLight - HBeon Labs" <${process.env.SMTP_USER}>`,
          to: user.email,
          subject: "Your SmartLight Password Was Changed",
          text: "Your SmartLight account password was just changed and all prior active sessions were signed out. If you did not perform this change, please contact support immediately.",
        })
        .catch(() => {});
    }

    // If user changed their own password, issue a fresh rotated session so their active UI stays usable while old tokens are dead
    let newTokens = {};
    if (Number(req.user.id) === targetId) {
      const newSessionId = await sessionManager.createSession(user.id, {
        role: user.role,
        ip,
        userAgent: req.headers["user-agent"] || null,
      });
      const newAccessToken = generateAccessToken(user, newSessionId);
      const newRawRefresh = generateRefreshToken();
      const newRefreshHash = crypto.createHash("sha256").update(newRawRefresh).digest("hex");
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await pool.query(
        "INSERT INTO refresh_tokens (user_id, session_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
        [user.id, newSessionId, newRefreshHash, expiresAt]
      );
      newTokens = { access_token: newAccessToken, refresh_token: newRawRefresh };
    }

    res.json({
      ok: true,
      message: "Password updated successfully. All prior sessions have been revoked.",
      ...newTokens,
    });
  } catch (err) {
    console.error("❌ Change password error:", err.message);
    res.status(500).json({ error: "Failed to change password" });
  }
});

// ── DELETE /api/users/:id ────────────────────────────────────────────────────

router.delete("/:id", async (req, res) => {
  const targetId = parsePositiveInt(req.params.id);
  if (!targetId) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  try {
    const [rows] = await pool.query(
      "SELECT id, email, parent_id, role FROM users WHERE id = ?",
      [targetId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const targetUser = rows[0];

    if (targetUser.role === "superadmin") {
      return res.status(403).json({ error: "Cannot delete the superadmin account" });
    }

    if (req.user.role === "user") {
      if (targetUser.id !== req.user.id && targetUser.parent_id !== req.user.id) {
        return res.status(403).json({ error: "Not authorized to delete this user" });
      }
    } else if (req.user.role !== "superadmin") {
      return res.status(403).json({ error: "Not authorized" });
    }

    await sessionManager.terminateAllSessions(targetId);
    await pool.query("DELETE FROM users WHERE id = ?", [targetId]);
    res.json({ ok: true, deleted: targetUser });
  } catch (err) {
    console.error("❌ Delete user error:", err.message);
    res.status(500).json({ error: "Failed to delete user" });
  }
});

module.exports = router;
