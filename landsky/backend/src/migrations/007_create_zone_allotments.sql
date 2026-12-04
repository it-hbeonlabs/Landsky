CREATE TABLE IF NOT EXISTS zone_allotments (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  zone_name    VARCHAR(255) NOT NULL,
  district     VARCHAR(255) NULL,
  nagarpalika  VARCHAR(255) NULL,
  ward         VARCHAR(255) NULL,
  location     VARCHAR(255) NULL,
  area         VARCHAR(255) NULL,
  region       VARCHAR(255) NULL,
  allotted_by  INT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_zone_allotments_user_id (user_id),
  INDEX idx_zone_allotments_allotted_by (allotted_by),
  CONSTRAINT fk_zone_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_zone_allotted_by FOREIGN KEY (allotted_by) REFERENCES users(id) ON DELETE SET NULL
);
