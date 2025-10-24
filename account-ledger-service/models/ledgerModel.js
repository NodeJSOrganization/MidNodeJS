const { getPool, sql } = require("../config/db");
const crypto = require("crypto");

async function insertLedger(
  {
    account_id,
    payment_intent_id,
    amount,
    type,
    balance_before,
    balance_after,
  },
  tx
) {
  const req = new sql.Request(tx)
    .input("ledger_id", sql.UniqueIdentifier, crypto.randomUUID())
    .input("account_id", sql.UniqueIdentifier, account_id)
    .input("pi", sql.UniqueIdentifier, payment_intent_id || null)
    .input("amount", sql.Decimal(18, 2), amount)
    .input("before", sql.Decimal(18, 2), balance_before)
    .input("after", sql.Decimal(18, 2), balance_after)
    .input("type", sql.NVarChar(20), type);

  const r = await req.query(`
    INSERT INTO finance.Ledger (ledger_id, account_id, payment_intent_id, amount, balance_before, balance_after, type)
    VALUES (@ledger_id, @account_id, @pi, @amount, @before, @after, @type);
    SELECT * FROM finance.Ledger WHERE ledger_id = @ledger_id;
  `);

  return r.recordset[0];
}

async function getLedger(accountId, { from, to, limit = 50 } = {}) {
  const pool = await getPool();

  let q = `
    SELECT ledger_id, account_id, payment_intent_id, amount, balance_before, balance_after, type, created_at
    FROM finance.Ledger
    WHERE account_id = @id
  `;
  if (from) q += " AND created_at >= @from";
  if (to) q += " AND created_at < @to";
  q += " ORDER BY created_at DESC OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY";

  const req = pool
    .request()
    .input("id", sql.UniqueIdentifier, accountId)
    .input("limit", sql.Int, Math.min(Number(limit) || 50, 200));

  if (from) req.input("from", sql.DateTime2, new Date(from));
  if (to) req.input("to", sql.DateTime2, new Date(to));

  const r = await req.query(q);
  return r.recordset;
}

module.exports = { insertLedger, getLedger };
