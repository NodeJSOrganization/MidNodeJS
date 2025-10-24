const { getPool, sql } = require("../config/db");
const {
  getAccountById,
  lockAndGetBalance,
  updateBalance,
  getAccountByUserId,
} = require("../models/accountModel");
const { insertLedger, getLedger } = require("../models/ledgerModel");
const { claimIdempotency } = require("../models/idempotencyModel");
const { get } = require("../routes/ledgerRoute");

async function getBalance(account_id) {
  const acc = await getAccountById(account_id);
  return acc
    ? { account_id: acc.account_id, balance: Number(acc.balance) }
    : null;
}

async function getBalanceByUser(user_id) {
  const acc = await getAccountByUserId(user_id);
  return acc
    ? { account_id: acc.account_id, balance: Number(acc.balance) }
    : null;
}

async function listLedger(account_id, q) {
  return await getLedger(account_id, q);
}

// Bút toán một tài khoản
async function postEntry({
  account_id,
  payment_intent_id,
  amount,
  direction,
  idempotency_key,
}) {
  if (!account_id || !payment_intent_id || !amount || !direction) {
    throw new Error(
      "Missing fields (account_id, payment_intent_id, amount, direction)"
    );
  }
  if (Number(amount) <= 0) throw new Error("Amount must be > 0");

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const idem = await claimIdempotency(payment_intent_id, idempotency_key, tx);
    if (!idem.claimed) {
      // ĐÃ XỬ LÝ: trả về entry gần nhất của intent này
      const r = await new sql.Request(tx)
        .input("pi", sql.UniqueIdentifier, payment_intent_id)
        .query(
          `SELECT TOP 1 * FROM finance.Ledger WHERE payment_intent_id=@pi ORDER BY created_at DESC`
        );
      await tx.commit();
      return r.recordset[0] || null;
    }

    const bal = await lockAndGetBalance(account_id, tx);
    if (bal == null) throw new Error("Account not found");

    const amt = Number(amount);
    let newBal = bal;
    if (direction === "D") {
      if (bal < amt) throw new Error("Insufficient balance");
      newBal = bal - amt;
    } else if (direction === "C") {
      newBal = bal + amt;
    } else {
      throw new Error("Invalid direction");
    }

    await updateBalance(account_id, newBal, tx);

    const row = await insertLedger(
      {
        account_id,
        payment_intent_id,
        amount: amt,
        type: direction === "D" ? "DEBIT" : "CREDIT",
        balance_before: bal,
        balance_after: newBal,
      },
      tx
    );

    await tx.commit();
    return row;
  } catch (e) {
    if (tx._aborted !== true)
      try {
        await tx.rollback();
      } catch (_) {}
    throw e;
  }
}

async function transfer({
  from_account_id,
  to_account_id,
  payment_intent_id,
  amount,
  idempotency_key,
}) {
  if (!from_account_id || !to_account_id || !payment_intent_id || !amount) {
    throw new Error(
      "Missing fields (from_account_id, to_account_id, payment_intent_id, amount)"
    );
  }
  if (from_account_id === to_account_id) throw new Error("Same account");
  if (Number(amount) <= 0) throw new Error("Amount must be > 0");

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const idem = await claimIdempotency(payment_intent_id, idempotency_key, tx);
    if (!idem.claimed) {
      // ĐÃ XỬ LÝ: trả về 2 dòng ledger của intent này
      const r = await new sql.Request(tx)
        .input("pi", sql.UniqueIdentifier, payment_intent_id)
        .query(
          `SELECT * FROM finance.Ledger WHERE payment_intent_id=@pi ORDER BY created_at ASC`
        );
      await tx.commit();
      return r.recordset || [];
    }

    // Khóa 2 account theo thứ tự ổn định để tránh deadlock
    const a = from_account_id < to_account_id ? from_account_id : to_account_id;
    const b = from_account_id < to_account_id ? to_account_id : from_account_id;

    const balA = await lockAndGetBalance(a, tx);
    const balB = await lockAndGetBalance(b, tx);
    if (balA == null || balB == null) throw new Error("Account not found");

    const fromBal = a === from_account_id ? balA : balB;
    const toBal = b === to_account_id ? balB : balA;

    const amt = Number(amount);
    if (fromBal < amt) throw new Error("Insufficient balance");

    const fromNew = fromBal - amt;
    const toNew = toBal + amt;

    await updateBalance(from_account_id, fromNew, tx);
    await updateBalance(to_account_id, toNew, tx);

    const dr = await insertLedger(
      {
        account_id: from_account_id,
        payment_intent_id,
        amount: amt,
        type: "DEBIT",
        balance_before: fromBal,
        balance_after: fromNew,
      },
      tx
    );

    const cr = await insertLedger(
      {
        account_id: to_account_id,
        payment_intent_id,
        amount: amt,
        type: "CREDIT",
        balance_before: toBal,
        balance_after: toNew,
      },
      tx
    );

    await tx.commit();
    return [dr, cr];
  } catch (e) {
    if (tx._aborted !== true)
      try {
        await tx.rollback();
      } catch (_) {}
    throw e;
  }
}

module.exports = {
  getBalance,
  getBalanceByUser,
  listLedger,
  postEntry,
  transfer,
};
