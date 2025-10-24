const { getPool, sql } = require("../config/db");

async function getAccountById(accountId) {
  const pool = await getPool();
  const r = await pool.request().input("id", sql.UniqueIdentifier, accountId)
    .query(`SELECT account_id, user_id, balance, created_at
            FROM auth.Accounts WHERE account_id=@id`);
  return r.recordset[0] || null;
}

async function updateBalance(accountId, newBalance, tx) {
  const req = (tx ? new sql.Request(tx) : pool.request())
    .input("id", sql.UniqueIdentifier, accountId)
    .input("bal", sql.Decimal(18, 2), newBalance);
  const r = await req.query(`
    UPDATE auth.Accounts
      SET balance=@bal, created_at=created_at
    WHERE account_id=@id;
    SELECT account_id, user_id, balance FROM auth.Accounts WHERE account_id=@id;
  `);
  return r.recordset[0];
}

// Đọc account với khóa chống race
async function lockAndGetBalance(accountId, tx) {
  const req = new sql.Request(tx).input("id", sql.UniqueIdentifier, accountId);
  // khóa hàng: UPDLOCK + HOLDLOCK để serializable row
  const r = await req.query(`
    SELECT balance
    FROM auth.Accounts WITH (UPDLOCK, ROWLOCK, HOLDLOCK)
    WHERE account_id=@id
  `);
  if (!r.recordset[0]) return null;
  return Number(r.recordset[0].balance);
}

async function getAccountByUserId(userId) {
  const pool = await getPool();
  const r = await pool.request().input("uid", sql.UniqueIdentifier, userId)
    .query(`SELECT TOP 1 account_id, user_id, balance, created_at
            FROM auth.Accounts WHERE user_id=@uid ORDER BY created_at ASC`);
  return r.recordset[0] || null;
}

module.exports = {
  getAccountById,
  updateBalance,
  lockAndGetBalance,
  getAccountByUserId,
};
