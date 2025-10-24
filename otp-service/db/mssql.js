require("dotenv").config();
const sql = require("mssql");

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  port: parseInt(process.env.DB_PORT || "1433", 10),
  database: process.env.DB_NAME,
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
};

let poolPromise = null;

async function getPool() {
  try {
    if (!poolPromise) {
      console.log("🔄 Connecting to SQL Server...");
      poolPromise = sql.connect(config);
      await poolPromise;
      console.log("✅ Connected to SQL Server");
    }
    return poolPromise;
  } catch (err) {
    console.error("❌ SQL connection error:", err.message);
    poolPromise = null;
    throw err;
  }
}

module.exports = { getPool, sql };
