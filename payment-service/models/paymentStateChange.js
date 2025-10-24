const { getPool, sql } = require("../db/mssql");

class PaymentStateChange {
  static async insertChange(payment_intent_id, old_status, new_status) {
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
      request.input("old_status", sql.NVarChar(20), old_status);
      request.input("new_status", sql.NVarChar(20), new_status);

      await request.query(`
        INSERT INTO payments.PaymentStateChange (payment_intent_id, old_status, new_status)
        VALUES (@payment_intent_id, @old_status, @new_status)
      `);
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }
}

module.exports = PaymentStateChange;
