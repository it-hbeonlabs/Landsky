-- ============================================================
-- Project: landsky (MySQL Version)
-- Converted from PostgreSQL to MySQL
-- ============================================================

-- Note: MySQL does not have CREATE TYPE ... AS ENUM. We define ENUMs inline.

-- -----------------------------------------
-- AUTH INFRASTRUCTURE
-- -----------------------------------------
CREATE TABLE users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  email       VARCHAR(255) UNIQUE NOT NULL,
  phone       VARCHAR(255) UNIQUE,
  password    VARCHAR(255),
  username    VARCHAR(255) UNIQUE,
  first_name  VARCHAR(255),
  last_name   VARCHAR(255),
  role        ENUM('superadmin', 'installer', 'user') DEFAULT 'user',
  parent_id   INT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_parent FOREIGN KEY (parent_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pending_accounts (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  email        VARCHAR(255) UNIQUE NOT NULL,
  password     VARCHAR(255) NOT NULL,
  username     VARCHAR(255) UNIQUE,
  first_name   VARCHAR(255),
  last_name    VARCHAR(255),
  phone        VARCHAR(255),
  role         ENUM('superadmin', 'installer', 'user') NOT NULL,
  parent_email VARCHAR(255) NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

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

CREATE TABLE IF NOT EXISTS security_rate_limits (
  bucket_key VARCHAR(255) PRIMARY KEY,
  hit_count INT NOT NULL DEFAULT 0,
  window_start DATETIME NOT NULL,
  expires_at DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS security_lockouts (
  lock_key VARCHAR(255) PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_attempt DATETIME NOT NULL
);

CREATE INDEX idx_users_first_name ON users (first_name);
CREATE INDEX idx_users_last_name ON users (last_name);

CREATE TABLE refresh_tokens (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  session_id  VARCHAR(128) NULL,
  token_hash  VARCHAR(255) UNIQUE NOT NULL,
  expires_at  TIMESTAMP NOT NULL,
  revoked_at  TIMESTAMP NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at  TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_session ON refresh_tokens (session_id);

-- -----------------------------------------
-- GATEWAYS
-- -----------------------------------------
CREATE TABLE IF NOT EXISTS gateways (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  eui               VARCHAR(255) UNIQUE NOT NULL,
  name              VARCHAR(255) NOT NULL,
  description       VARCHAR(255),
  region            VARCHAR(50),
  connection_status BOOLEAN DEFAULT FALSE,
  last_seen         TIMESTAMP NULL,
  latitude          FLOAT DEFAULT 0.0,
  longitude         FLOAT DEFAULT 0.0,
  installed_by      INT,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (installed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_gateways_eui ON gateways (eui);
CREATE INDEX idx_gateways_installed_by ON gateways (installed_by);

-- -----------------------------------------
-- LIGHTS
-- -----------------------------------------
CREATE TABLE lights (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  name               VARCHAR(255),
  serial_number      VARCHAR(255) UNIQUE NOT NULL,
  pole_number        VARCHAR(255) NOT NULL DEFAULT '0000',
  last_seen_time     TIMESTAMP NULL,
  connection_status  ENUM('on', 'off') DEFAULT 'off',
  fault_status       ENUM('active', 'fault') DEFAULT 'active',
  latitude           FLOAT NOT NULL,
  longitude          FLOAT NOT NULL,
  installer          INT NOT NULL,
  user_id            INT NOT NULL,
  gateway_id         INT NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (installer) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_light_gateway FOREIGN KEY (gateway_id) REFERENCES gateways(id) ON DELETE SET NULL
);

CREATE INDEX idx_lights_installer ON lights (installer);
CREATE INDEX idx_lights_user_id ON lights (user_id);
CREATE INDEX idx_lights_fault_status ON lights (fault_status);
CREATE INDEX idx_lights_installer_fault_status ON lights (installer, fault_status);
CREATE INDEX idx_lights_user_id_fault_status ON lights (user_id, fault_status);

-- -----------------------------------------
-- SCHEDULES
-- -----------------------------------------
CREATE TABLE schedules (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  light         INT NOT NULL,
  is_periodic   ENUM('daily', 'weekly', 'monthly') DEFAULT 'daily',
  start_time    TIME NOT NULL,
  stop_time     TIME NOT NULL,
  days_of_week  JSON, 
  brightness    INT DEFAULT 100,
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    TIMESTAMP NULL,
  FOREIGN KEY (light) REFERENCES lights(id) ON DELETE CASCADE
);

CREATE INDEX idx_schedules_light ON schedules (light);
CREATE INDEX idx_schedules_light_is_active ON schedules (light, is_active);

-- -----------------------------------------
-- ACTION LOGS
-- -----------------------------------------
CREATE TABLE IF NOT EXISTS light_action_logs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  light_id    INT NOT NULL,
  action      VARCHAR(50) NOT NULL,
  dim_value   INT DEFAULT NULL,
  color       VARCHAR(20) DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (light_id) REFERENCES lights(id) ON DELETE CASCADE
);

CREATE INDEX idx_light_action_logs_action ON light_action_logs (action);
CREATE INDEX idx_light_action_logs_dim_value ON light_action_logs (dim_value);

-- -----------------------------------------
-- QR CODES
-- -----------------------------------------
CREATE TABLE qr (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  light_id    INT NOT NULL,
  qr_code     VARCHAR(255) UNIQUE NOT NULL,
  used_at     TIMESTAMP NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (light_id) REFERENCES lights(id) ON DELETE CASCADE
);

-- -----------------------------------------
-- LIGHT STATUS
-- -----------------------------------------
CREATE TABLE light_status (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  light_id              INT NOT NULL UNIQUE,
  brightness_percent    INT,
  fault_status          VARCHAR(255),
  input_current_mA      INT,
  input_frequency_Hz    INT,
  input_power_W         INT,
  input_voltage_V       INT,
  internal_temp_AD      INT,
  internal_temp_C       INT,
  lamp_on_time_hours    INT,
  led_mode              VARCHAR(255),
  led_power_W           INT,
  operating_time_hours  INT,
  output_current_mA     INT,
  output_voltage_V      INT,
  power_factor          DECIMAL(4,2),
  relay_state           VARCHAR(255),
  total_power_saved_kwh DECIMAL(10,4) DEFAULT 0.0000,
  FOREIGN KEY (light_id) REFERENCES lights(id) ON DELETE CASCADE
);

-- -----------------------------------------
-- ALERTS
-- -----------------------------------------
CREATE TABLE alerts (
  id               BIGINT AUTO_INCREMENT PRIMARY KEY,
  light_id         INT NOT NULL,
  alert_type       ENUM(
                     'communication_lost',
                     'lamp_failure',
                     'over_temperature',
                     'under_voltage',
                     'over_voltage',
                     'over_current',
                     'schedule_failed',
                     'device_restart'
                   ) NOT NULL,
  severity         ENUM('low', 'medium', 'high', 'critical') NOT NULL,
  status           ENUM('active', 'acknowledged', 'resolved') DEFAULT 'active',
  message          TEXT NOT NULL,
  acknowledged_by  INT NOT NULL,
  acknowledged_at  TIMESTAMP NULL,
  resolved_by      INT NOT NULL,
  resolved_at      TIMESTAMP NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (light_id) REFERENCES lights(id) ON DELETE CASCADE,
  FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_alerts_light_id ON alerts (light_id);
CREATE INDEX idx_alerts_alert_type ON alerts (alert_type);
CREATE INDEX idx_alerts_severity ON alerts (severity);
CREATE INDEX idx_alerts_status ON alerts (status);
CREATE INDEX idx_alerts_created_at ON alerts (created_at);
CREATE INDEX idx_alerts_light_id_status ON alerts (light_id, status);
CREATE INDEX idx_alerts_status_severity ON alerts (status, severity);
