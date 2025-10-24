const svc = require("../services/ledgerService");

// GET /accounts/:id/balance
async function getBalance(req, res) {
  try {
    const data = await svc.getBalance(req.params.id);
    if (!data) return res.status(404).json({ message: "Account not found" });
    res.json(data);
  } catch (e) {
    console.error("getBalance error:", e);
    res.status(500).json({ message: e.message });
  }
}

// GET /accounts/me/balance
async function getMyBalance(req, res) {
  try {
    const userId = req.user?.user_id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const data = await svc.getBalanceByUser(userId);
    if (!data) return res.status(404).json({ message: "Account not found" });
    res.json(data);
  } catch (e) {
    console.error("getMyBalance error:", e);
    res.status(500).json({ message: e.message });
  }
}

// GET /accounts/:id/ledger
async function getLedger(req, res) {
  try {
    const rows = await svc.listLedger(req.params.id);
    res.json({ data: rows || [] });
  } catch (e) {
    console.error("getLedger error:", e);
    res.status(500).json({ message: e.message });
  }
}

// POST /ledger/credit
async function credit(req, res) {
  try {
    const row = await svc.postEntry({
      account_id: req.body.account_id,
      payment_intent_id: req.body.payment_intent_id,
      amount: req.body.amount,
      direction: "C",
      idempotency_key: req.headers["idempotency-key"],
    });
    res.json(row);
  } catch (e) {
    console.error("credit error:", e);
    res.status(400).json({ message: e.message });
  }
}

// POST /ledger/debit
async function debit(req, res) {
  try {
    const row = await svc.postEntry({
      account_id: req.body.account_id,
      payment_intent_id: req.body.payment_intent_id,
      amount: req.body.amount,
      direction: "D",
      idempotency_key: req.headers["idempotency-key"],
    });
    res.json(row);
  } catch (e) {
    console.error("debit error:", e);
    res.status(400).json({ message: e.message });
  }
}

// POST /ledger/transfer
async function transfer(req, res) {
  try {
    const rows = await svc.transfer({
      from_account_id: req.body.from_account_id,
      to_account_id: req.body.to_account_id,
      payment_intent_id: req.body.payment_intent_id,
      amount: req.body.amount,
      idempotency_key: req.headers["idempotency-key"],
    });
    res.json({ data: rows });
  } catch (e) {
    console.error("transfer error:", e);
    res.status(400).json({ message: e.message });
  }
}

module.exports = {
  getBalance,
  getMyBalance,
  getLedger,
  credit,
  debit,
  transfer,
};
