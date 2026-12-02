/**
 * Comprehensive End-to-End & Unit Security Verification Suite
 * Covers all 13 findings from the Q3 2026 Security Vulnerability Assessment
 * across Backend APIs, Frontend Server, Web UI, Mobile App, and Proxy Configs.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const http = require("http");
const bcrypt = require("bcrypt");

const REPO_ROOT = path.resolve(__dirname, "../../..");

// Set test-safe environment before loading app modules
process.env.NODE_ENV = "production";
process.env.JWT_SECRET = "test-jwt-secret-strong-2026";
process.env.OTP_SECRET = "test-otp-hmac-secret-2026";

const pool = require("../src/config/db");

// ── Lightweight In-Memory MySQL Mock for Offline E2E Verification ────────────
const dbState = {
  users: [],
  pending_accounts: [],
  email_verifications: [],
  user_sessions: [],
  refresh_tokens: [],
  lights: [
    { id: 1, name: "light-org1", serial_number: "SN-ORG1-01", pole_number: "P1", latitude: 28.5, longitude: 77.5, installer: 2, user_id: 2, gateway_id: 1, connection_status: "off", fault_status: "active" },
    { id: 2, name: "light-org2", serial_number: "SN-ORG2-01", pole_number: "P2", latitude: 28.6, longitude: 77.6, installer: 3, user_id: 3, gateway_id: 2, connection_status: "off", fault_status: "active" },
  ],
  gateways: [
    { id: 1, eui: "GW0011223344", name: "gw-org1", installed_by: 2, connection_status: 1 },
    { id: 2, eui: "GW9988776655", name: "gw-org2", installed_by: 3, connection_status: 1 },
  ],
  schedules: [],
  alerts: [],
  rateLimits: new Map(),
  lockouts: new Map(),
  nextId: 10,
};

async function mockQuery(sql, params = []) {
  const s = sql.replace(/\s+/g, " ").trim();

  // Security rate limits
  if (s.startsWith("SELECT hit_count, window_start, expires_at FROM security_rate_limits")) {
    const row = dbState.rateLimits.get(params[0]);
    return [row ? [row] : []];
  }
  if (s.startsWith("INSERT INTO security_rate_limits")) {
    dbState.rateLimits.set(params[0], { hit_count: 1, window_start: params[1], expires_at: params[2] });
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("UPDATE security_rate_limits SET hit_count = hit_count + 1")) {
    const row = dbState.rateLimits.get(params[0]);
    if (row) row.hit_count += 1;
    return [{ affectedRows: row ? 1 : 0 }];
  }

  // Security lockouts
  if (s.startsWith("SELECT lock_key, locked_until FROM security_lockouts")) {
    const matches = params.map((k) => dbState.lockouts.get(k)).filter(Boolean);
    return [matches];
  }
  if (s.startsWith("SELECT attempts, locked_until, last_attempt FROM security_lockouts")) {
    const row = dbState.lockouts.get(params[0]);
    return [row ? [row] : []];
  }
  if (s.startsWith("INSERT INTO security_lockouts")) {
    dbState.lockouts.set(params[0], { lock_key: params[0], attempts: params[1], locked_until: params[2], last_attempt: params[3] });
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("DELETE FROM security_lockouts")) {
    for (const k of params) dbState.lockouts.delete(k);
    return [{ affectedRows: 1 }];
  }

  // Email verifications
  if (s.startsWith("SELECT resend_count, last_sent_at, expires_at FROM email_verifications")) {
    const row = dbState.email_verifications.find((r) => r.email === params[0] && r.purpose === params[1]);
    return [row ? [row] : []];
  }
  if (s.startsWith("INSERT INTO email_verifications")) {
    const [email, purpose, otp, expires_at, resend_count] = params;
    const idx = dbState.email_verifications.findIndex((r) => r.email === email && r.purpose === purpose);
    const row = { email, purpose, otp, expires_at, is_verified: false, attempt_count: 0, resend_count, last_sent_at: new Date() };
    if (idx >= 0) dbState.email_verifications[idx] = row;
    else dbState.email_verifications.push(row);
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("SELECT") && s.includes("FROM email_verifications WHERE email = ? AND purpose =")) {
    const purpose = s.includes("purpose = 'reset_password'")
      ? "reset_password"
      : s.includes("purpose = 'register'")
      ? "register"
      : params[1];
    const row = dbState.email_verifications.find((r) => r.email === params[0] && r.purpose === purpose);
    return [row ? [row] : []];
  }
  if (s.startsWith("UPDATE email_verifications SET attempt_count = ?")) {
    const purpose = s.includes("purpose = 'reset_password'")
      ? "reset_password"
      : s.includes("purpose = 'register'")
      ? "register"
      : params[2];
    const row = dbState.email_verifications.find((r) => r.email === params[1] && r.purpose === purpose);
    if (row) row.attempt_count = params[0];
    return [{ affectedRows: row ? 1 : 0 }];
  }
  if (s.startsWith("UPDATE email_verifications SET is_verified = TRUE")) {
    const purpose = s.includes("purpose = 'reset_password'")
      ? "reset_password"
      : s.includes("purpose = 'register'")
      ? "register"
      : params[1];
    const row = dbState.email_verifications.find((r) => r.email === params[0] && r.purpose === purpose);
    if (row) row.is_verified = true;
    return [{ affectedRows: row ? 1 : 0 }];
  }
  if (s.startsWith("DELETE FROM email_verifications")) {
    const purpose = s.includes("purpose = 'reset_password'")
      ? "reset_password"
      : s.includes("purpose = 'register'")
      ? "register"
      : params[1];
    dbState.email_verifications = dbState.email_verifications.filter(
      (r) => !(r.email === params[0] && r.purpose === purpose)
    );
    return [{ affectedRows: 1 }];
  }

  // Users
  if (s.startsWith("SELECT id FROM users WHERE email = ?")) {
    return [dbState.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id }))];
  }
  if (s.startsWith("SELECT id, email, password, username, first_name, last_name, role, parent_id FROM users WHERE email = ? OR username = ?")) {
    return [dbState.users.filter((u) => u.email === params[0] || u.username === params[1])];
  }
  if (s.startsWith("SELECT id, email, username, role, parent_id, password FROM users WHERE id = ?")) {
    return [dbState.users.filter((u) => u.id === Number(params[0]))];
  }
  if (s.startsWith("SELECT id, email, phone, username, first_name, last_name, role, parent_id, created_at, updated_at FROM users WHERE id = ?")) {
    return [dbState.users.filter((u) => u.id === Number(params[0]))];
  }
  if (s.startsWith("UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE email = ?")) {
    const u = dbState.users.find((x) => x.email === params[1]);
    if (u) { u.password = params[0]; return [{ affectedRows: 1 }]; }
    return [{ affectedRows: 0 }];
  }
  if (s.startsWith("UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")) {
    const u = dbState.users.find((x) => x.id === Number(params[1]));
    if (u) { u.password = params[0]; return [{ affectedRows: 1 }]; }
    return [{ affectedRows: 0 }];
  }

  // Pending accounts
  if (s.startsWith("SELECT id FROM pending_accounts WHERE email = ?")) {
    return [dbState.pending_accounts.filter((p) => p.email === params[0]).map((p) => ({ id: p.id }))];
  }
  if (s.startsWith("INSERT INTO pending_accounts")) {
    const id = ++dbState.nextId;
    dbState.pending_accounts.push({ id, email: params[0], password: params[1], username: params[2], role: params[6], parent_email: params[7] });
    return [{ insertId: id, affectedRows: 1 }];
  }

  // User sessions
  if (s.startsWith("INSERT INTO user_sessions")) {
    dbState.user_sessions.push({
      session_id: params[0],
      user_id: params[1],
      ip_address: params[2],
      user_agent: params[3],
      created_at: new Date(),
      last_seen_at: new Date(),
      expires_at: params[4],
      revoked_at: null,
    });
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("SELECT session_id FROM user_sessions WHERE user_id = ?")) {
    const active = dbState.user_sessions
      .filter((x) => x.user_id === Number(params[0]) && !x.revoked_at && new Date(x.expires_at) > new Date())
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return [active];
  }
  if (s.startsWith("SELECT session_id, created_at, last_seen_at, expires_at, revoked_at FROM user_sessions WHERE session_id = ? AND user_id = ?")) {
    return [dbState.user_sessions.filter((x) => x.session_id === params[0] && x.user_id === Number(params[1]))];
  }
  if (s.startsWith("SELECT session_id, ip_address, user_agent, created_at, last_seen_at, expires_at FROM user_sessions WHERE user_id = ?")) {
    return [dbState.user_sessions.filter((x) => x.user_id === Number(params[0]) && !x.revoked_at && new Date(x.expires_at) > new Date())];
  }
  if (s.startsWith("UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_id IN")) {
    for (const row of dbState.user_sessions) {
      if (params.includes(row.session_id)) row.revoked_at = new Date();
    }
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE session_id = ?")) {
    for (const row of dbState.user_sessions) {
      if (row.session_id === params[0] && (params[1] === null || row.user_id === Number(params[1]))) {
        row.revoked_at = new Date();
      }
    }
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ?")) {
    for (const row of dbState.user_sessions) {
      if (row.user_id === Number(params[0]) && !row.revoked_at) row.revoked_at = new Date();
    }
    return [{ affectedRows: 1 }];
  }
  if (s.startsWith("UPDATE user_sessions SET last_seen_at = CURRENT_TIMESTAMP")) {
    return [{ affectedRows: 1 }];
  }

  // Refresh tokens
  if (s.startsWith("INSERT INTO refresh_tokens")) {
    const id = ++dbState.nextId;
    dbState.refresh_tokens.push({ id, user_id: params[0], session_id: params[1], token_hash: params[2], expires_at: params[3], revoked_at: null, deleted_at: null });
    return [{ insertId: id, affectedRows: 1 }];
  }
  if (s.startsWith("SELECT user_id, session_id FROM refresh_tokens WHERE token_hash = ?")) {
    return [dbState.refresh_tokens.filter((r) => r.token_hash === params[0])];
  }
  if (s.startsWith("UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP")) {
    for (const r of dbState.refresh_tokens) {
      if (s.includes("token_hash = ?") && r.token_hash === params[0]) r.revoked_at = new Date();
      else if (s.includes("session_id = ?") && r.session_id === params[0]) r.revoked_at = new Date();
      else if (s.includes("session_id IN") && params.includes(r.session_id)) r.revoked_at = new Date();
      else if (s.includes("user_id = ?") && r.user_id === Number(params[0])) r.revoked_at = new Date();
    }
    return [{ affectedRows: 1 }];
  }

  // Lights / Gateways / Schedules lookups for IDOR & validation tests
  if (s.includes("FROM lights") && s.includes("WHERE id = ?")) {
    return [dbState.lights.filter((l) => l.id === Number(params[0]))];
  }
  if (s.includes("FROM lights l") && s.includes("WHERE l.id = ?")) {
    return [dbState.lights.filter((l) => l.id === Number(params[0]))];
  }
  if (s.includes("FROM gateways g") && s.includes("WHERE g.id = ?")) {
    return [dbState.gateways.filter((g) => g.id === Number(params[0]))];
  }

  return [[]];
}

pool.query = mockQuery;
pool.getConnection = async () => ({
  query: mockQuery,
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
});

const app = require("../src/app");
const {
  validatePassword,
  validateLightInput,
  validateGatewayInput,
  validateScheduleInput,
  hashOtp,
  verifyOtpHash,
  BCRYPT_SALT_ROUNDS,
} = require("../src/utils/security");

function request(server, { method = "GET", path: reqPath = "/api/health", headers = {}, body = null, rawBody = null }) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = rawBody !== null ? rawBody : body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null && !reqHeaders["Content-Type"]) {
      reqHeaders["Content-Type"] = "application/json";
    }
    if (payload !== null) {
      reqHeaders["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try { json = JSON.parse(text); } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on("error", reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log("=================================================================");
  console.log("🔒 STARTING FULL SECURITY VERIFICATION SUITE (13 FINDINGS)");
  console.log("=================================================================\n");

  // Seed test users with bcrypt cost 12
  const strongPass = "Landsky@Street2026#";
  const passwordHash = await bcrypt.hash(strongPass, BCRYPT_SALT_ROUNDS);
  dbState.users.push(
    { id: 2, email: "org1@landsky.test", username: "org1user", password: passwordHash, role: "user", parent_id: null, first_name: "Org", last_name: "One", phone: "+911234567890" },
    { id: 3, email: "org2@landsky.test", username: "org2user", password: passwordHash, role: "user", parent_id: null, first_name: "Org", last_name: "Two", phone: "+911234567891" }
  );

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });

  // Also load frontend/server.js via dynamic import
  const frontendServerMod = await import("../../frontend/server.js");
  const frontendApp = frontendServerMod.default;
  const frontendServer = await new Promise((resolve) => {
    const srv = frontendApp.listen(0, "127.0.0.1", () => resolve(srv));
  });

  let passed = 0;

  try {
    // ── [001] Account Takeover via OTP Brute Force (Critical) ───────────────
    console.log("▶ [001] Testing OTP Brute Force, Keyed Hash, Purpose Binding & Anti-Enumeration...");
    // 1a. Reset-password send-otp must not enumerate non-existent accounts (even on repeated resends)
    const unknownResetRes = await request(server, {
      method: "POST",
      path: "/api/auth/send-otp",
      body: { email: "doesnotexist@landsky.test", type: "reset_password" },
    });
    assert.strictEqual(unknownResetRes.status, 200, "Unknown email reset_password should return generic 200");
    const unknownResetCooldown = await request(server, {
      method: "POST",
      path: "/api/auth/send-otp",
      body: { email: "doesnotexist@landsky.test", type: "reset_password" },
    });
    assert.strictEqual(unknownResetCooldown.status, 429, "Unknown email resend within cooldown must also return 429 (no enumeration oracle)");

    // 1b. Seed an OTP challenge for org1@landsky.test with purpose='reset_password'
    const realOtp = "482913";
    const storedHash = hashOtp("org1@landsky.test", "reset_password", realOtp);
    assert.strictEqual(storedHash.length, 64, "OTP must be stored as 64-hex HMAC-SHA256 hash");
    assert.notStrictEqual(storedHash, realOtp, "Stored OTP must not be plaintext");
    assert.strictEqual(verifyOtpHash("org1@landsky.test", "register", realOtp, storedHash), false, "Purpose mismatch must fail");

    dbState.email_verifications.push({
      email: "org1@landsky.test",
      purpose: "reset_password",
      otp: storedHash,
      expires_at: new Date(Date.now() + 5 * 60 * 1000),
      is_verified: false,
      attempt_count: 0,
      resend_count: 1,
      last_sent_at: new Date(),
    });

    // 1c. Brute-force 5 wrong OTP guesses even while spoofing X-Forwarded-For on every attempt!
    for (let i = 1; i <= 4; i++) {
      const r = await request(server, {
        method: "POST",
        path: "/api/auth/reset-password",
        headers: { "X-Forwarded-For": `10.0.0.${i}` },
        body: { email: "org1@landsky.test", otp: "000000", new_password: "NewStrong@Password2026" },
      });
      assert.strictEqual(r.status, 400, `Attempt ${i} should return generic 400`);
      assert.ok(!r.text.includes("attempts remaining"), "Must not leak remaining attempts count");
    }
    const fifthOtpRes = await request(server, {
      method: "POST",
      path: "/api/auth/reset-password",
      headers: { "X-Forwarded-For": "10.0.0.99" },
      body: { email: "org1@landsky.test", otp: "000000", new_password: "NewStrong@Password2026" },
    });
    assert.strictEqual(fifthOtpRes.status, 429, "5th failed OTP attempt must trigger 429 lockout");
    assert.strictEqual(
      dbState.email_verifications.filter((r) => r.email === "org1@landsky.test").length,
      0,
      "OTP challenge must be deleted/invalidated on 5th failed attempt"
    );
    dbState.lockouts.clear();
    dbState.rateLimits.clear();
    console.log("  ✅ PASS [001]\n");
    passed++;

    // ── [002] Authentication Bypass via Brute Force (High) ──────────────────
    console.log("▶ [002] Testing Login Brute Force Lockout, Anti-Spoofing & Bcrypt Cost 12...");
    assert.strictEqual(BCRYPT_SALT_ROUNDS, 12, "Bcrypt salt rounds must be >= 12");
    for (let i = 1; i <= 4; i++) {
      const r = await request(server, {
        method: "POST",
        path: "/api/auth/login",
        // Simulate attacker spoofing leftmost X-Forwarded-For while trusted proxy appends real IP 203.0.113.50
        headers: { "X-Forwarded-For": `192.168.50.${i}, 203.0.113.50` },
        body: { email: "org1@landsky.test", password: "WrongPassword@2026" },
      });
      assert.strictEqual(r.status, 401);
      assert.strictEqual(r.json.error, "Invalid credentials.");
    }
    const fifthLoginRes = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      headers: { "X-Forwarded-For": "192.168.50.99, 203.0.113.50" },
      body: { email: "org1@landsky.test", password: "WrongPassword@2026" },
    });
    assert.strictEqual(fifthLoginRes.status, 429, "5th failed login must lock out even with spoofed X-Forwarded-For");
    dbState.lockouts.clear();
    dbState.rateLimits.clear();
    console.log("  ✅ PASS [002]\n");
    passed++;

    // ── [003] OTP Bypass on Registration (Medium) ───────────────────────────
    console.log("▶ [003] Testing Registration OTP Enforcement, Expiry & Role Escalation Guard...");
    // 3a. Register without OTP
    const noOtpReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser@landsky.test", password: strongPass, username: "newuser1", role: "user" },
    });
    assert.strictEqual(noOtpReg.status, 403, "Registration without OTP must be rejected with 403");

    // 3b. Register with expired verified OTP
    dbState.email_verifications.push({
      email: "newuser@landsky.test",
      purpose: "register",
      otp: hashOtp("newuser@landsky.test", "register", "123456"),
      expires_at: new Date(Date.now() - 1000),
      is_verified: true,
      attempt_count: 0,
      resend_count: 1,
      last_sent_at: new Date(),
    });
    const expiredReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser@landsky.test", password: strongPass, username: "newuser1", role: "user" },
    });
    assert.strictEqual(expiredReg.status, 403, "Registration with expired OTP must be rejected");

    // 3c. Register with reset_password verified OTP (purpose mismatch)
    dbState.email_verifications = [{
      email: "newuser@landsky.test",
      purpose: "reset_password",
      otp: hashOtp("newuser@landsky.test", "reset_password", "123456"),
      expires_at: new Date(Date.now() + 300000),
      is_verified: true,
      attempt_count: 0,
      resend_count: 1,
      last_sent_at: new Date(),
    }];
    const mismatchReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser@landsky.test", password: strongPass, username: "newuser1", role: "user" },
    });
    assert.strictEqual(mismatchReg.status, 403, "Registration using reset_password OTP must be rejected");

    // 3d. Attempt superadmin self-registration
    const privEscReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser@landsky.test", password: strongPass, username: "newuser1", role: "superadmin" },
    });
    assert.strictEqual(privEscReg.status, 400, "Self-registration as superadmin must be rejected");

    // 3e. Valid register OTP works once and is consumed atomically
    dbState.email_verifications = [{
      email: "newuser@landsky.test",
      purpose: "register",
      otp: hashOtp("newuser@landsky.test", "register", "654321"),
      expires_at: new Date(Date.now() + 300000),
      is_verified: false,
      attempt_count: 0,
      resend_count: 1,
      last_sent_at: new Date(),
    }];
    const verifyRes = await request(server, {
      method: "POST",
      path: "/api/auth/verify-otp",
      body: { email: "newuser@landsky.test", otp: "654321", type: "register" },
    });
    assert.strictEqual(verifyRes.status, 200);
    const okReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser@landsky.test", password: strongPass, username: "newuser1", role: "user" },
    });
    assert.strictEqual(okReg.status, 201);
    const replayReg = await request(server, {
      method: "POST",
      path: "/api/auth/register",
      body: { email: "newuser2@landsky.test", password: strongPass, username: "newuser2", role: "user" },
    });
    assert.strictEqual(replayReg.status, 403);
    console.log("  ✅ PASS [003]\n");
    passed++;

    // Log in Org1 & Org2 for authenticated tests
    const loginOrg1 = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      body: { email: "org1@landsky.test", password: strongPass },
    });
    assert.strictEqual(loginOrg1.status, 200);
    const org1Token = loginOrg1.json.access_token;
    const org1Refresh = loginOrg1.json.refresh_token;

    const loginOrg2 = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      body: { email: "org2@landsky.test", password: strongPass },
    });
    assert.strictEqual(loginOrg2.status, 200);
    const org2Token = loginOrg2.json.access_token;

    // ── [004] Missing Rate Limiting at Change Password (Low) ────────────────
    console.log("▶ [004] Testing Change-Password Bypass Block, Rate Limiting & Session Rotation...");
    const profilePwBypass = await request(server, {
      method: "PUT",
      path: "/api/users/me",
      headers: { Authorization: `Bearer ${org1Token}` },
      body: { password: "Bypassed@Password2026" },
    });
    assert.strictEqual(profilePwBypass.status, 400, "PUT /api/users/me must reject password changes");

    for (let i = 1; i <= 4; i++) {
      const r = await request(server, {
        method: "PUT",
        path: "/api/users/me/change-password",
        headers: { Authorization: `Bearer ${org1Token}` },
        body: { currentPassword: "WrongCurrent@Password2026", newPassword: "NewValid@Password2026!" },
      });
      assert.strictEqual(r.status, 401);
    }
    const fifthPwRes = await request(server, {
      method: "PUT",
      path: "/api/users/me/change-password",
      headers: { Authorization: `Bearer ${org1Token}` },
      body: { currentPassword: "WrongCurrent@Password2026", newPassword: "NewValid@Password2026!" },
    });
    assert.strictEqual(fifthPwRes.status, 429, "5th failed change-password must trigger lockout");
    dbState.lockouts.clear();
    dbState.rateLimits.clear();

    const okPwChange = await request(server, {
      method: "PUT",
      path: "/api/users/me/change-password",
      headers: { Authorization: `Bearer ${org1Token}` },
      body: { currentPassword: strongPass, newPassword: "Rotated@Password2026#" },
    });
    assert.strictEqual(okPwChange.status, 200);
    assert.ok(okPwChange.json.access_token, "Should issue rotated session token");

    // Old token must be immediately dead!
    const oldTokenUse = await request(server, {
      method: "GET",
      path: "/api/auth/me",
      headers: { Authorization: `Bearer ${org1Token}` },
    });
    assert.strictEqual(oldTokenUse.status, 401, "Prior token must be revoked after password change");
    const activeOrg1Token = okPwChange.json.access_token;
    console.log("  ✅ PASS [004]\n");
    passed++;

    // ── [005] Autocomplete Attributes (Low) ─────────────────────────────────
    console.log("▶ [005] Testing Autocomplete Attributes on Web & Mobile Forms...");
    const loginTsx = fs.readFileSync(path.join(REPO_ROOT, "landsky/frontend/src/pages/Login.tsx"), "utf8");
    const regTsx = fs.readFileSync(path.join(REPO_ROOT, "landsky/frontend/src/pages/Register.tsx"), "utf8");
    const settingsTsx = fs.readFileSync(path.join(REPO_ROOT, "landsky/frontend/src/pages/Settings.tsx"), "utf8");
    const mobileCustomInput = fs.readFileSync(path.join(REPO_ROOT, "StreetlightApp/src/components/CustomInput.jsx"), "utf8");
    const mobileReg = fs.readFileSync(path.join(REPO_ROOT, "StreetlightApp/src/screens/auth/RegisterScreen.jsx"), "utf8");
    const mobileOtp = fs.readFileSync(path.join(REPO_ROOT, "StreetlightApp/src/screens/auth/OtpScreen.jsx"), "utf8");
    const mobilePersonal = fs.readFileSync(path.join(REPO_ROOT, "StreetlightApp/src/screens/setting/PersonalinfoScreen.jsx"), "utf8");

    assert.ok(loginTsx.includes('autoComplete="current-password"'));
    assert.ok(loginTsx.includes('autoComplete="new-password"'));
    assert.ok(loginTsx.includes('autoComplete="one-time-code"'));
    assert.ok(regTsx.includes('autoComplete="new-password"'));
    assert.ok(regTsx.includes('autoComplete="one-time-code"'));
    assert.ok(settingsTsx.includes('autoComplete="current-password"'));
    assert.ok(settingsTsx.includes('autoComplete="new-password"'));
    assert.ok(mobileCustomInput.includes("autoComplete = 'off'"));
    assert.ok(mobileReg.includes('autoComplete="new-password"'));
    assert.ok(mobileOtp.includes('autoComplete="one-time-code"'));
    assert.ok(mobilePersonal.includes('autoComplete="current-password"'));
    console.log("  ✅ PASS [005]\n");
    passed++;

    // ── [006] Clickjacking (Low — Marked Open in PDF) ───────────────────────
    console.log("▶ [006] Testing Clickjacking Protections across Backend, Frontend Server & Proxies...");
    const healthRes = await request(server, { path: "/api/health" });
    assert.strictEqual(healthRes.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(healthRes.headers["content-security-policy"].includes("frame-ancestors 'self'"));

    const feRes = await request(frontendServer, { path: "/" });
    assert.strictEqual(feRes.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(feRes.headers["content-security-policy"].includes("frame-ancestors 'self'"));

    const nginxConf = fs.readFileSync(path.join(REPO_ROOT, "landsky/nginx-smartlight.conf"), "utf8");
    const apacheConf = fs.readFileSync(path.join(REPO_ROOT, "landsky/apache-smartlight.conf"), "utf8");
    assert.ok(nginxConf.includes('X-Frame-Options "SAMEORIGIN"') && nginxConf.includes("frame-ancestors 'self'"));
    assert.ok(apacheConf.includes('X-Frame-Options "SAMEORIGIN"') && apacheConf.includes("frame-ancestors 'self'"));
    console.log("  ✅ PASS [006]\n");
    passed++;

    // ── [007] CORS Misconfiguration (Low) ───────────────────────────────────
    console.log("▶ [007] Testing Strict CORS Origin Allowlist...");
    const evilCors = await request(server, {
      method: "GET",
      path: "/api/health",
      headers: { Origin: "https://evil-attacker.com" },
    });
    assert.strictEqual(evilCors.status, 403);
    assert.strictEqual(evilCors.headers["access-control-allow-origin"], undefined);

    const goodCors = await request(server, {
      method: "OPTIONS",
      path: "/api/health",
      headers: { Origin: "https://ai-streetlight.com", "Access-Control-Request-Method": "GET" },
    });
    assert.strictEqual(goodCors.status, 204);
    assert.strictEqual(goodCors.headers["access-control-allow-origin"], "https://ai-streetlight.com");
    assert.strictEqual(goodCors.headers["access-control-allow-credentials"], "true");
    console.log("  ✅ PASS [007]\n");
    passed++;

    // ── [008] Improper Input Validation & XSS Escaping (Low) ────────────────
    console.log("▶ [008] Testing Server Input Validation & Frontend Map Popup Escaping...");
    assert.strictEqual(validateLightInput({ name: "<script>alert(1)</script>", serial_number: "00-11-22", latitude: 28, longitude: 77 }).valid, false);
    assert.strictEqual(validateGatewayInput({ eui: "ABCD1234", name: "<img src=x onerror=alert(1)>", latitude: 28, longitude: 77 }).valid, false);
    assert.strictEqual(validateScheduleInput({ is_periodic: "hourly", start_time: "99:99", stop_time: "06:00", brightness: 150 }).valid, false);

    const xssLightRes = await request(server, {
      method: "POST",
      path: "/api/lights",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
      body: { name: "<script>alert(1)</script>", serial_number: "AA-BB-CC-11", latitude: 28.5, longitude: 77.5 },
    });
    assert.strictEqual(xssLightRes.status, 400);

    const xssQrRes = await request(server, {
      method: "POST",
      path: "/api/qr/scan",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
      body: { qr_code: "{serialnumber:AA-BB-CC-11,name:<script>alert(1)</script>}", latitude: 28.5, longitude: 77.5 },
    });
    assert.strictEqual(xssQrRes.status, 400);

    const badSchedRes = await request(server, {
      method: "POST",
      path: "/api/schedules",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
      body: { light: 1, is_periodic: "daily", start_time: "25:99", stop_time: "06:00", brightness: 200 },
    });
    assert.strictEqual(badSchedRes.status, 400);

    // Check HTML escaping in all Leaflet map popups
    for (const mapFile of [
      "landsky/frontend/src/components/CityMap.tsx",
      "landsky/frontend/src/pages/WardDetails.tsx",
      "landsky/frontend/src/pages/NagarpalikaDetails.tsx",
      "StreetlightApp/src/screens/map/MapScreen.jsx",
    ]) {
      const content = fs.readFileSync(path.join(REPO_ROOT, mapFile), "utf8");
      assert.ok(content.includes("escapeHtml("), `${mapFile} must escape HTML in map popups`);
    }
    console.log("  ✅ PASS [008]\n");
    passed++;

    // ── [009] Information Disclosure & Auth/IDOR Enforcement (Low) ──────────
    console.log("▶ [009] Testing Info Disclosure Suppression, Auth Enforcement & IDOR Guards...");
    assert.strictEqual(healthRes.headers["x-powered-by"], undefined);
    assert.strictEqual(healthRes.headers["server"], undefined);
    assert.strictEqual(feRes.headers["x-powered-by"], undefined);
    assert.ok(nginxConf.includes("server_tokens off;"));

    // All protected routes must reject unauthenticated calls with 401
    for (const [m, p] of [
      ["GET", "/api/devices"],
      ["GET", "/api/devices/light-org1"],
      ["GET", "/api/schedules"],
      ["GET", "/api/light-status"],
      ["GET", "/api/action-logs"],
      ["POST", "/api/qr/scan"],
      ["POST", "/smartlight/control"],
      ["GET", "/smartlight/all-data"],
      ["GET", "/api/events"],
    ]) {
      const unauth = await request(server, { method: m, path: p, body: m === "POST" ? {} : null });
      assert.strictEqual(unauth.status, 401, `${m} ${p} must require authentication`);
    }

    // Org1 cannot access Org2's light or gateway (IDOR protection)
    const idorLight = await request(server, {
      method: "GET",
      path: "/api/lights/2",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
    });
    assert.strictEqual(idorLight.status, 403, "Org1 must not access Org2 light");

    const idorGw = await request(server, {
      method: "GET",
      path: "/api/gateways/2",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
    });
    assert.strictEqual(idorGw.status, 403, "Org1 must not access Org2 gateway");

    // Malformed JSON returns clean 400 without stack trace
    const badJson = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      rawBody: "{bad-json",
    });
    assert.strictEqual(badJson.status, 400);
    assert.ok(!badJson.text.includes("SyntaxError") && !badJson.text.includes("node_modules"));
    console.log("  ✅ PASS [009]\n");
    passed++;

    // ── [010] Missing Security Headers (Low — Marked Open in PDF) ───────────
    console.log("▶ [010] Testing Security Headers, Tightened CSP & Conditional HSTS...");
    assert.strictEqual(healthRes.headers["x-content-type-options"], "nosniff");
    assert.strictEqual(healthRes.headers["referrer-policy"], "strict-origin-when-cross-origin");
    assert.ok(healthRes.headers["permissions-policy"]);
    assert.strictEqual(healthRes.headers["strict-transport-security"], undefined, "HSTS must NOT be sent over plain HTTP");

    const csp = healthRes.headers["content-security-policy"];
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(!csp.includes("script-src 'self' 'unsafe-inline'") && !csp.includes("'unsafe-eval'"), "script-src must not allow unsafe-inline or unsafe-eval");

    const httpsRes = await request(server, { path: "/api/health", headers: { "X-Forwarded-Proto": "https" } });
    assert.ok(httpsRes.headers["strict-transport-security"]?.includes("max-age=31536000"), "HSTS must be sent over HTTPS");

    assert.ok(nginxConf.includes("proxy_hide_header Content-Security-Policy;"), "Nginx must strip upstream duplicate security headers");
    console.log("  ✅ PASS [010]\n");
    passed++;

    // ── [011] HTTP Methods Enabled (Low — Marked Open in PDF) ───────────────
    console.log("▶ [011] Testing HTTP Method Restrictions on API & Frontend Server...");
    const traceApi = await request(server, { method: "TRACE", path: "/api/health" });
    assert.strictEqual(traceApi.status, 405, "Backend must return 405 for TRACE");
    const traceFe = await request(frontendServer, { method: "TRACE", path: "/" });
    assert.strictEqual(traceFe.status, 405, "Frontend server must return 405 for TRACE");

    // Non-RFC methods (TRACK/PROPFIND) are rejected at Node llhttp parser (400) or middleware (405)
    for (const badMethod of ["TRACK", "PROPFIND"]) {
      const rApi = await request(server, { method: badMethod, path: "/api/health" });
      assert.ok([400, 405].includes(rApi.status), `Backend must reject ${badMethod} (got ${rApi.status})`);
      const rFe = await request(frontendServer, { method: badMethod, path: "/" });
      assert.ok([400, 405].includes(rFe.status), `Frontend server must reject ${badMethod} (got ${rFe.status})`);
    }
    const delHealth = await request(server, { method: "DELETE", path: "/api/health" });
    assert.strictEqual(delHealth.status, 405, "DELETE /api/health must return 405 Method Not Allowed");
    assert.ok(delHealth.headers["allow"]?.includes("GET"));

    const putLogin = await request(server, { method: "PUT", path: "/api/auth/login" });
    assert.strictEqual(putLogin.status, 405, "PUT /api/auth/login must return 405 Method Not Allowed");
    assert.ok(putLogin.headers["allow"]?.includes("POST"));

    const patchLightsUnauth = await request(server, { method: "PATCH", path: "/api/lights" });
    assert.strictEqual(patchLightsUnauth.status, 401, "Unauthenticated PATCH /api/lights must require auth (401)");

    const patchLights = await request(server, {
      method: "PATCH",
      path: "/api/lights",
      headers: { Authorization: `Bearer ${activeOrg1Token}` },
    });
    assert.strictEqual(patchLights.status, 405, "Authenticated PATCH /api/lights must return 405 Method Not Allowed");
    assert.ok(patchLights.headers["allow"]?.includes("GET"));

    const postFrontend = await request(frontendServer, { method: "POST", path: "/" });
    assert.strictEqual(postFrontend.status, 405, "POST on static frontend server must return 405");
    console.log("  ✅ PASS [011]\n");
    passed++;

    // ── [012] Weak Password Policy (Low) ────────────────────────────────────
    console.log("▶ [012] Testing 12-Character Password Policy & Compromised List...");
    assert.strictEqual(validatePassword("password123").valid, false);
    assert.strictEqual(validatePassword("Short@123").valid, false, "< 12 chars must be rejected");
    assert.strictEqual(validatePassword("alllowercase12!").valid, false);
    assert.strictEqual(validatePassword("ALLUPPERCASE12!").valid, false);
    assert.strictEqual(validatePassword("NoDigitsHere!!").valid, false);
    assert.strictEqual(validatePassword("NoSpecialChars123").valid, false);
    assert.strictEqual(validatePassword("Landsky@2026").valid, false, "Common password must be rejected");
    assert.strictEqual(validatePassword("MyOrg1User!2026", { username: "org1user" }).valid, false, "Username reuse in password rejected");
    assert.strictEqual(validatePassword("Landsky@Street2026#").valid, true);
    console.log("  ✅ PASS [012]\n");
    passed++;

    // ── [013] Concurrent Sessions (Low) ─────────────────────────────────────
    console.log("▶ [013] Testing Concurrent Sessions Listing, Remote Logout & Revocation...");
    const sess1Login = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      headers: { "User-Agent": "MobileApp/1.0" },
      body: { email: "org2@landsky.test", password: strongPass },
    });
    const sess2Login = await request(server, {
      method: "POST",
      path: "/api/auth/login",
      headers: { "User-Agent": "WebBrowser/Chrome" },
      body: { email: "org2@landsky.test", password: strongPass },
    });
    assert.strictEqual(sess1Login.status, 200);
    assert.strictEqual(sess2Login.status, 200);

    const tokenA = sess1Login.json.access_token;
    const tokenB = sess2Login.json.access_token;

    // Both concurrent sessions work
    const listRes = await request(server, {
      method: "GET",
      path: "/api/auth/sessions",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.json.sessions.length >= 2, "Multiple concurrent sessions should be active");

    // Remote logout session A specifically from session B
    const jwt = require("jsonwebtoken");
    const tokenASid = jwt.decode(tokenA).sessionId;
    const sessionAToKill = listRes.json.sessions.find((s) => s.session_id === tokenASid);
    assert.ok(sessionAToKill && !sessionAToKill.is_current, "Session A must appear as a non-current active session");
    const killRes = await request(server, {
      method: "DELETE",
      path: `/api/auth/sessions/${encodeURIComponent(sessionAToKill.session_id)}`,
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(killRes.status, 200);

    const useKilledA = await request(server, {
      method: "GET",
      path: "/api/auth/me",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.strictEqual(useKilledA.status, 401, "Remotely terminated session A must be rejected");

    const useActiveB = await request(server, {
      method: "GET",
      path: "/api/auth/me",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(useActiveB.status, 200, "Session B must remain active");

    // Terminate all sessions
    const termAll = await request(server, {
      method: "POST",
      path: "/api/auth/terminate-sessions",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(termAll.status, 200);

    const useKilledB = await request(server, {
      method: "GET",
      path: "/api/auth/me",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(useKilledB.status, 401, "All sessions must be unusable after terminate-sessions");
    console.log("  ✅ PASS [013]\n");
    passed++;

    console.log("=================================================================");
    console.log(`🎉 ALL ${passed}/13 SECURITY VERIFICATION TESTS PASSED SUCCESSFULLY!`);
    console.log("=================================================================");
  } finally {
    server.close();
    frontendServer.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ TEST FAILED:", err);
    process.exit(1);
  });
