const { getPool, sql } = require("../db/mssql");

class TuitionClearancer {
  static async insertRecord(
    payment_intent_id,
    invoice_id,
    mssv,
    amount,
    status = "Thành công"
  ) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    try {
      await transaction.begin();
      const request = new sql.Request(transaction);
      request.input(
        "payment_intent_id",
        sql.UniqueIdentifier,
        payment_intent_id
      );
      request.input("invoice_id", sql.UniqueIdentifier, invoice_id);
      request.input("mssv", sql.NVarChar(50), mssv);
      request.input("amount", sql.Decimal(18, 2), amount);
      request.input("status", sql.NVarChar(20), status);

      await request.query(`
        INSERT INTO students.TuitionClearancer (payment_intent_id, invoice_id, mssv, amount, status, cleared_at)
        VALUES (@payment_intent_id, @invoice_id, @mssv, @amount, @status, SYSUTCDATETIME())
      `);
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }
}

module.exports = TuitionClearancer;