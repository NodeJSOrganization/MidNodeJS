const { sql, getPool } = require("../config/db");

async function claimIdempotency(payment_intent_id, keyValue, tx) {
  const pool = await getPool();

  // Nếu có transaction thì request dùng tx, ngược lại dùng pool
  const req = tx ? new sql.Request(tx) : pool.request();

  req
    .input("id", sql.UniqueIdentifier, payment_intent_id)
    .input("k", sql.NVarChar(200), keyValue);

  try {
    await req.query(`
      INSERT INTO payments.IdempotencyKeys (payment_intent_id, key_value)
      VALUES (@id, @k);
    `);
    return { claimed: true };
  } catch (e) {
    // 2601/2627 = unique violation => key đã tồn tại
    if (e && (e.number === 2601 || e.number === 2627)) {
      return { claimed: false };
    }
    throw e;
  }
}

module.exports = { claimIdempotency };
