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

    // 6. Role-based Zone Allotments table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS zone_allotments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        zone_name VARCHAR(255) NOT NULL,
        district VARCHAR(255) NULL,
        nagarpalika VARCHAR(255) NULL,
        ward VARCHAR(255) NULL,
        location VARCHAR(255) NULL,
        area VARCHAR(255) NULL,
        region VARCHAR(255) NULL,
        allotted_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_zone_allotments_user_id (user_id),
        INDEX idx_zone_allotments_allotted_by (allotted_by),
        CONSTRAINT fk_zone_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_zone_allotted_by FOREIGN KEY (allotted_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    try {
      const [zaCols] = await pool.query(`SHOW COLUMNS FROM zone_allotments`);
      const zaColNames = new Set(zaCols.map((c) => c.Field));
      if (!zaColNames.has("district")) {
        await pool.query(`ALTER TABLE zone_allotments ADD COLUMN district VARCHAR(255) NULL AFTER zone_name`);
      }
      if (!zaColNames.has("nagarpalika")) {
        await pool.query(`ALTER TABLE zone_allotments ADD COLUMN nagarpalika VARCHAR(255) NULL AFTER district`);
      }
      if (!zaColNames.has("ward")) {
        await pool.query(`ALTER TABLE zone_allotments ADD COLUMN ward VARCHAR(255) NULL AFTER nagarpalika`);
      }
    } catch (_) {}

    // 7. Districts directory table (seeded with default districts if empty)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS districts (
        seq INT AUTO_INCREMENT UNIQUE,
        id VARCHAR(128) PRIMARY KEY,
        state VARCHAR(150) NULL,
        name VARCHAR(150) NOT NULL UNIQUE,
        nagarpalika_count INT NOT NULL DEFAULT 0,
        ward_count INT NOT NULL DEFAULT 0,
        gateway_count INT NOT NULL DEFAULT 0,
        light_count INT NOT NULL DEFAULT 0,
        online_lights INT NOT NULL DEFAULT 0,
        faults INT NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'Active',
        created_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    try {
      const [distCols] = await pool.query(`SHOW COLUMNS FROM districts`);
      const distColNames = new Set(distCols.map((c) => c.Field));
      if (!distColNames.has("state")) {
        await pool.query(`ALTER TABLE districts ADD COLUMN state VARCHAR(150) NULL AFTER id`);
      }
    } catch (_) {}

    const [distCountRows] = await pool.query(`SELECT COUNT(*) AS cnt FROM districts`);
    if (Number(distCountRows[0]?.cnt || 0) === 0) {
      const defaultDistricts = [
        ['nainital', 'Uttarakhand', 'Nainital', 1, 9, 24, 520, 498, 12, 'Active'],
        ['almora', 'Uttarakhand', 'Almora', 0, 0, 0, 0, 0, 0, 'Active'],
        ['bageshwar', 'Uttarakhand', 'Bageshwar', 0, 0, 0, 0, 0, 0, 'Active'],
        ['chamoli', 'Uttarakhand', 'Chamoli', 0, 0, 0, 0, 0, 0, 'Active'],
        ['champawat', 'Uttarakhand', 'Champawat', 0, 0, 0, 0, 0, 0, 'Active'],
        ['dehradun', 'Uttarakhand', 'Dehradun', 0, 0, 0, 0, 0, 0, 'Active'],
        ['haridwar', 'Uttarakhand', 'Haridwar', 0, 0, 0, 0, 0, 0, 'Active'],
        ['pauri-garhwal', 'Uttarakhand', 'Pauri Garhwal', 0, 0, 0, 0, 0, 0, 'Active'],
        ['pithoragarh', 'Uttarakhand', 'Pithoragarh', 0, 0, 0, 0, 0, 0, 'Active'],
        ['rudraprayag', 'Uttarakhand', 'Rudraprayag', 0, 0, 0, 0, 0, 0, 'Active'],
        ['tehri-garhwal', 'Uttarakhand', 'Tehri Garhwal', 0, 0, 0, 0, 0, 0, 'Active'],
        ['udham-singh-nagar', 'Uttarakhand', 'Udham Singh Nagar', 0, 0, 0, 0, 0, 0, 'Active'],
        ['uttarkashi', 'Uttarakhand', 'Uttarkashi', 0, 0, 0, 0, 0, 0, 'Active'],
      ];
      await pool.query(
        `INSERT INTO districts (id, state, name, nagarpalika_count, ward_count, gateway_count, light_count, online_lights, faults, status)
         VALUES ?`,
        [defaultDistricts]
      );
    }

    // 8. Custom added locations (State -> District -> Ward)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS district_locations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        state VARCHAR(150) NOT NULL,
        district_id VARCHAR(128) NOT NULL,
        district_name VARCHAR(150) NOT NULL,
        nagarpalika_id VARCHAR(128) NOT NULL,
        nagarpalika_name VARCHAR(150) NOT NULL,
        ward_id VARCHAR(128) NOT NULL,
        ward_name VARCHAR(150) NOT NULL,
        latitude DOUBLE NULL,
        longitude DOUBLE NULL,
        created_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_district_ward (district_id, ward_name)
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
