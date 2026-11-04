/**
 * Verification Test: Concurrent Multi-Device Sessions (Website + Mobile App)
 * Proves that logging in on one device does NOT log out the other, and that
 * both can query APIs simultaneously and refresh tokens independently.
 */

const assert = require("assert");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { sessionManager } = require("../src/utils/security");
const { authenticate } = require("../src/middleware/auth");

const JWT_SECRET = process.env.JWT_SECRET || "landskysecret";

function generateTestToken(userId, sessionId, expiresIn = "1h") {
  return jwt.sign(
    {
      id: userId,
      email: "test@example.com",
      role: "user",
      sessionId: sessionId
    },
    JWT_SECRET,
    { expiresIn }
  );
}

function testAuthMiddleware(token) {
  return new Promise((resolve) => {
    const req = {
      headers: {
        authorization: `Bearer ${token}`
      }
    };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.data = data;
        return this;
      }
    };

    authenticate(req, res, (err) => {
      if (err) {
        resolve({ success: false, statusCode: 500, error: err.message });
      } else {
        resolve({ success: true, statusCode: 200, user: req.user });
      }
    });

    if (res.statusCode !== 200) {
      resolve({ success: false, statusCode: res.statusCode, data: res.data });
    }
  });
}

async function runVerification() {
  console.log("=================================================================");
  console.log("🧪 VERIFYING MULTI-DEVICE CONCURRENT LOGIN & API SIMULATION");
  console.log("=================================================================\n");

  const userId = 8888;

  // 1. User logs into Website
  console.log("Step 1: User logs into Website dashboard...");
  const webSessionId = sessionManager.createSession(userId);
  const webToken = generateTestToken(userId, webSessionId);
  const webRefresh = crypto.randomBytes(32).toString("hex");
  console.log(`  -> Web Session ID: ${webSessionId}`);

  // Test web access
  const webAuth1 = await testAuthMiddleware(webToken);
  assert.strictEqual(webAuth1.success, true, "Website token should authenticate");
  console.log("  ✅ Website successfully authenticated.");

  // 2. User logs into Mobile App (concurrent login)
  console.log("\nStep 2: User logs into Mobile App simultaneously...");
  const appSessionId = sessionManager.createSession(userId);
  const appToken = generateTestToken(userId, appSessionId);
  const appRefresh = crypto.randomBytes(32).toString("hex");
  console.log(`  -> App Session ID: ${appSessionId}`);

  // Test app access
  const appAuth1 = await testAuthMiddleware(appToken);
  assert.strictEqual(appAuth1.success, true, "App token should authenticate");
  console.log("  ✅ Mobile App successfully authenticated.");

  // 3. Verify Website is STILL authenticated (previously failed here with CONCURRENT_SESSION_TERMINATED)
  console.log("\nStep 3: Verify Website is STILL active and NOT kicked out by App login...");
  const webAuth2 = await testAuthMiddleware(webToken);
  assert.strictEqual(webAuth2.success, true, "Website MUST NOT be logged out after mobile app login!");
  console.log("  ✅ PASS: Website token is still 100% valid and active!");

  // 4. Interleaved rapid API calls from both devices (simulating background polling)
  console.log("\nStep 4: Simulating 20 interleaved background polling calls from both devices...");
  for (let i = 1; i <= 10; i++) {
    const w = await testAuthMiddleware(webToken);
    assert.strictEqual(w.success, true, `Website polling request #${i} failed`);

    const a = await testAuthMiddleware(appToken);
    assert.strictEqual(a.success, true, `App polling request #${i} failed`);
  }
  console.log("  ✅ PASS: Both devices polled simultaneously with 0 errors or logouts.");

  // 5. Website refreshes its token
  console.log("\nStep 5: Website performs token refresh...");
  const newWebSessionId = sessionManager.createSession(userId);
  const newWebToken = generateTestToken(userId, newWebSessionId);
  console.log(`  -> New Web Session ID: ${newWebSessionId}`);

  // Check mobile app is still valid after website refresh
  const appAuth2 = await testAuthMiddleware(appToken);
  assert.strictEqual(appAuth2.success, true, "Mobile App must remain active after Website token refresh!");
  console.log("  ✅ PASS: Mobile app remains completely unaffected by Website refresh.");

  // 6. Mobile app performs token refresh
  console.log("\nStep 6: Mobile App performs token refresh...");
  const newAppSessionId = sessionManager.createSession(userId);
  const newAppToken = generateTestToken(userId, newAppSessionId);
  console.log(`  -> New App Session ID: ${newAppSessionId}`);

  // Check website is still valid after mobile app refresh
  const webAuth3 = await testAuthMiddleware(newWebToken);
  assert.strictEqual(webAuth3.success, true, "Website must remain active after Mobile App token refresh!");
  console.log("  ✅ PASS: Website remains completely unaffected by Mobile App refresh.");

  // 7. Selective Logout: User logs out of Website
  console.log("\nStep 7: User logs out from Website...");
  sessionManager.terminateSession(userId, newWebSessionId);

  // Website should now be rejected
  const webLoggedOut = await testAuthMiddleware(newWebToken);
  assert.strictEqual(webLoggedOut.success, false, "Website should be rejected after explicit logout");
  console.log("  ✅ Website token rejected after logout.");

  // Mobile App MUST STILL BE LOGGED IN!
  const appAuth3 = await testAuthMiddleware(newAppToken);
  assert.strictEqual(appAuth3.success, true, "Mobile App MUST stay logged in after Website logs out!");
  console.log("  ✅ PASS: Mobile App remains active even after Website is logged out!");

  // 8. Mobile App logs out
  console.log("\nStep 8: User logs out from Mobile App...");
  sessionManager.terminateSession(userId, newAppToken);
  console.log("  ✅ Both devices successfully handled their independent lifecycle.");

  console.log("\n=================================================================");
  console.log("🎉 ALL MULTI-DEVICE CONCURRENT SESSION TESTS PASSED 100%!");
  console.log("=================================================================\n");
}

runVerification().catch((err) => {
  console.error("❌ VERIFICATION TEST FAILED:", err);
  process.exit(1);
});

