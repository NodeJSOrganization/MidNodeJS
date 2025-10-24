const { getPool, sql } = require("../db/mssql");

async function findUserByMssv(mssv) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("mssv", sql.NVarChar, mssv.trim())
    .query("SELECT * FROM auth.Users WHERE mssv = @mssv");
  return result.recordset[0] || null;
}

async function findUserById(userId) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, userId.trim())
    .query("SELECT TOP 1 * FROM auth.Users WHERE user_id = @id");
  return result.recordset[0] || null;
}

async function findAccountById(userId) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("id", sql.UniqueIdentifier, userId.trim())
    .query("SELECT TOP 1 * FROM auth.Accounts WHERE user_id = @id");
  return result.recordset[0] || null;
}

module.exports = { findUserByMssv, findUserById, findAccountById };
