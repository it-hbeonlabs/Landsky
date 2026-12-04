const bcrypt = require("bcrypt");
const mysql = require("mysql2/promise");
const { validatePassword, BCRYPT_SALT_ROUNDS } = require("./src/utils/security");
require("dotenv").config();

const pool = mysql.createPool({
  user: process.env.DB_USER || "root",
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME || "landsky",
  password: process.env.DB_PASSWORD || "root",
  port: process.env.DB_PORT || 3306,
});

async function run() {
  try {
    const newPassword = process.env.RESET_ADMIN_PASSWORD || process.argv[2];
    if (!newPassword) {
      throw new Error("Provide password via RESET_ADMIN_PASSWORD env var or CLI argument.");
    }
    const passCheck = validatePassword(newPassword);
    if (!passCheck.valid) {
      throw new Error(`Password policy check failed: ${passCheck.message}`);
    }

    const hash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    await pool.query("UPDATE users SET password = ? WHERE username = 'superadmin'", [hash]);

    const [rows] = await pool.query(
      "SELECT id, username, email FROM users WHERE username = 'superadmin'"
    );

    console.log("Updated superadmin password. DB output:", rows[0]);
  } catch (err) {
    console.error("Error:", err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
