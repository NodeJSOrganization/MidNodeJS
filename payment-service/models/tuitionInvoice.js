const { getPool, sql } = require("../db/mssql");

class TuitionInvoice {
  static async createInvoice({
    user_id,
    mssv,
    student_name,
    semester,
    amount_due,
    content,
    status,
  }) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    try {
      await transaction.begin();
      const request = new sql.Request(transaction);
      request.input("user_id", sql.UniqueIdentifier, user_id);
      request.input("mssv", sql.NVarChar(50), mssv);
      request.input("semester", sql.NVarChar(20), semester);
      request.input("student_name", sql.NVarChar(200), student_name);
      request.input("amount_due", sql.Decimal(18, 2), amount_due);
      request.input("content", sql.NVarChar(200), content);
      request.input("status", sql.NVarChar(20), status);

      const result = await request.query(`
        INSERT INTO students.TuitionInvoices (user_id, mssv, semester, student_name, amount_due, content, status)
        OUTPUT INSERTED.*
        VALUES (@user_id, @mssv, @semester, @student_name, @amount_due, @content, @status)
      `);
      await transaction.commit();
      console.log(
        "✅ Transaction COMMIT for TuitionInvoice:",
        result.recordset[0]
      );
      return result.recordset[0];
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  static async findPendingInvoice(mssv) {
    const pool = await getPool();
    const request = pool.request();
    request.input("mssv", sql.NVarChar(50), mssv);

    const result = await request.query(`
        SELECT TOP 1 *
        FROM students.TuitionInvoices
        WHERE mssv = @mssv AND status = N'Đang chờ xác nhận'
        ORDER BY created_at DESC
      `);
    return result.recordset[0] || null;
  }

  static async updateStatus(invoice_id, new_status) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    try {
      await transaction.begin();
      const request = new sql.Request(transaction);
      request.input("invoice_id", sql.UniqueIdentifier, invoice_id);
      request.input("status", sql.NVarChar(20), new_status);
      await request.query(`
        UPDATE students.TuitionInvoices
        SET status = @status,
            last_checked_at = SYSUTCDATETIME()
        WHERE invoice_id = @invoice_id
      `);
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }
  static async getStatus(invoiceId) {
    const pool = await getPool();
    const r = await pool
      .request()
      .input("invoice_id", sql.UniqueIdentifier, invoiceId).query(`
        SELECT status 
        FROM students.TuitionInvoices 
        WHERE invoice_id = @invoice_id
      `);
    return r.recordset[0]?.status || null;
  }
}

module.exports = TuitionInvoice;
