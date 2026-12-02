/**
 * Runtime Security Schema Initializer
 * Ensures security tables and upgraded columns exist in MySQL on startup
 * without requiring manual migration steps on existing databases.
 */

const pool = require("../config/db");

let schemaEnsured = false;

async function ensureSecuritySchema() {
  if (schemaEnsured) return true;

  try {
    // 1. Ensure email_verifications exists with upgraded schema
    await pool.query(`
      CREATE TABLE IF NOT EXISTS email_verifications (
        email VARCHAR(255) NOT NULL,
        purpose VARCHAR(32) NOT NULL DEFAULT 'register',
        otp VARCHAR(128) NOT NULL,
        expires_at DATETIME NOT NULL,
        is_verified BOOLEAN DEFAULT FALSE,
        attempt_count INT NOT NULL DEFAULT 0,
        resend_count INT NOT NULL DEFAULT 0,
        last_sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (email, purpose)
      )
    `);

    // Upgrade legacy email_verifications table if created by migration 005
    const [cols] = await pool.query(`SHOW COLUMNS FROM email_verifications`);
    const colNames = new Set(cols.map((c) => c.Field));

    if (!colNames.has("purpose")) {
      await pool.query(`ALTER TABLE email_verifications ADD COLUMN purpose VARCHAR(32) NOT NULL DEFAULT 'register' AFTER email`);
      try {
        await pool.query(`ALTER TABLE email_verifications DROP PRIMARY KEY, ADD PRIMARY KEY (email, purpose)`);
      } catch (_) {}
    }
    if (!colNames.has("attempt_count")) {
      await pool.query(`ALTER TABLE email_verifications ADD COLUMN attempt_count INT NOT NULL DEFAULT 0`);
    }
    if (!colNames.has("resend_count")) {
      await pool.query(`ALTER TABLE email_verifications ADD COLUMN resend_count INT NOT NULL DEFAULT 0`);
    }
    if (!colNames.has("last_sent_at")) {
      await pool.query(`ALTER TABLE email_verifications ADD COLUMN last_sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    }
    const otpCol = cols.find((c) => c.Field === "otp");
    if (otpCol && !String(otpCol.Type).includes("128")) {
      await pool.query(`ALTER TABLE email_verifications MODIFY COLUMN otp VARCHAR(128) NOT NULL`);
    }

    // 2. Persistent user sessions table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        session_id VARCHAR(128) PRIMARY KEY,
        user_id INT NOT NULL,
        ip_address VARCHAR(64),
        user_agent VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        revoked_at TIMESTAMP NULL,
        INDEX idx_user_sessions_user (user_id, revoked_at),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 3. Link refresh_tokens to session_id if column does not exist
    try {
      const [rtCols] = await pool.query(`SHOW COLUMNS FROM refresh_tokens`);
      const rtColNames = new Set(rtCols.map((c) => c.Field));
      if (!rtColNames.has("session_id")) {
        await pool.query(`ALTER TABLE refresh_tokens ADD COLUMN session_id VARCHAR(128) NULL AFTER user_id`);
        await pool.query(`CREATE INDEX idx_refresh_tokens_session ON refresh_tokens (session_id)`);
      }
    } catch (_) {}

    // 4. Shared rate limit counters
    await pool.query(`
      CREATE TABLE IF NOT EXISTS security_rate_limits (
        bucket_key VARCHAR(255) PRIMARY KEY,
        hit_count INT NOT NULL DEFAULT 0,
        window_start DATETIME NOT NULL,
        expires_at DATETIME NOT NULL
      )
    `);

    // 5. Shared brute-force lockouts
    await pool.query(`
      CREATE TABLE IF NOT EXISTS security_lockouts (
        lock_key VARCHAR(255) PRIMARY KEY,
        attempts INT NOT NULL DEFAULT 0,
        locked_until DATETIME NULL,
        last_attempt DATETIME NOT NULL
      )
    `);

    schemaEnsured = true;
    return true;
  } catch (err) {
    console.warn("⚠️ Security schema auto-init notice (falling back safely if DB offline):", err.message);
    return false;
  }
}

module.exports = { ensureSecuritySchema };
