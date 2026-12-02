-- ============================================================
-- Migration 006: Security Hardening (OTP Lifecycle, Persistent
-- Sessions, Shared Rate Limits & Lockouts)
-- ============================================================

-- 1. Upgrade email_verifications for HMAC-hashed OTPs, purpose binding,
--    attempt tracking, and resend throttling.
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
);

-- 2. Persistent session tracking (Finding 013)
CREATE TABLE IF NOT EXISTS user_sessions (
  session_id VARCHAR(128) PRIMARY KEY,
  user_id INT NOT NULL,
  ip_address VARCHAR(64),
  user_agent VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  revoked_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_user_sessions_user ON user_sessions (user_id, revoked_at);

-- 3. Shared rate limiting counters (Findings 001, 002, 004)
CREATE TABLE IF NOT EXISTS security_rate_limits (
  bucket_key VARCHAR(255) PRIMARY KEY,
  hit_count INT NOT NULL DEFAULT 0,
  window_start DATETIME NOT NULL,
  expires_at DATETIME NOT NULL
);

-- 4. Shared brute-force lockout counters (Findings 001, 002, 004)
CREATE TABLE IF NOT EXISTS security_lockouts (
  lock_key VARCHAR(255) PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_attempt DATETIME NOT NULL
);
