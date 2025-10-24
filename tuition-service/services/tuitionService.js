const { getPool, sql } = require("../db/mssql");

class TuitionService {
  async getUnpaidSemesters(mssv) {
    const pool = await getPool();
    const result = await pool.request().input("mssv", sql.NVarChar(50), mssv)
      .query(`
        SELECT DISTINCT semester
        FROM students.StudentCourses
        WHERE mssv = @mssv AND payment_status <> N'Đã thanh toán'
        ORDER BY semester DESC
      `);

    // Format: HK2-2024-2025 → HK2/2024-2025
    return result.recordset.map((r) => ({
      raw: r.semester,
      display: r.semester.replace("-", "/"), // thay dấu "-" đầu tiên thành "/"
    }));
  }

  async getCoursesBySemester(mssv, semester) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("mssv", sql.NVarChar(50), mssv)
      .input("semester", sql.NVarChar(20), semester).query(`
        SELECT course_code, course_name, price, payment_status
        FROM students.StudentCourses
        WHERE mssv = @mssv AND semester = @semester
        `);
    return result.recordset;
  }

  async getInvoices(mssv, semester) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("mssv", sql.NVarChar(50), mssv)
      .input("semester", sql.NVarChar(20), semester).query(`
        SELECT * FROM students.TuitionInvoices
        WHERE mssv = @mssv AND semester = @semester
      `);
    return result.recordset;
  }

  async createInvoice(mssv, studentName, amountDue) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("mssv", sql.NVarChar(50), mssv)
      .input("studentName", sql.NVarChar(255), studentName)
      .input("amountDue", sql.Decimal(18, 2), amountDue).query(`
        INSERT INTO students.TuitionInvoices (mssv, student_name, amount_due, status)
        OUTPUT INSERTED.*
        VALUES (@mssv, @studentName, @amountDue, 'UNPAID')
      `);
    return result.recordset[0];
  }

  async clearInvoice(invoiceId, paymentIntentId) {
    const pool = await getPool();

    // Update invoice status = PAID
    await pool
      .request()
      .input("invoiceId", sql.UniqueIdentifier, invoiceId)
      .query(
        "UPDATE students.TuitionInvoices SET status = 'PAID' WHERE invoice_id = @invoiceId"
      );

    // Insert vào TuitionClearancer
    const result = await pool
      .request()
      .input("invoiceId", sql.UniqueIdentifier, invoiceId)
      .input("paymentIntentId", sql.UniqueIdentifier, paymentIntentId).query(`
        INSERT INTO students.TuitionClearancer (invoice_id, payment_intent_id)
        OUTPUT INSERTED.*
        VALUES (@invoiceId, @paymentIntentId)
      `);

    return { status: "CLEARED", data: result.recordset[0] };
  }

  async getCoursesBySemester(mssv, semester) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("mssv", sql.NVarChar(50), mssv)
      .input("semester", sql.NVarChar(20), semester).query(`
        SELECT course_code, course_name, price, payment_status
        FROM students.StudentCourses
        WHERE mssv = @mssv AND semester = @semester
        `);
    return result.recordset;
  }

  async getStudentById(mssv) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("mssv", sql.NVarChar(50), mssv)
      .query(
        `SELECT mssv, fullname as name FROM auth.Users WHERE mssv = @mssv`
      );
    return result.recordset[0];
  }

  async listInvoicesByUserId(user_id) {
    try {
      console.log("🔸 Querying invoices for user_id:", user_id);

      const pool = await getPool();
      const result = await pool
        .request()
        .input("user_id", sql.UniqueIdentifier, user_id).query(`
          SELECT 
            invoice_id,
            user_id,
            mssv,
            student_name,
            amount_due,
            content,
            status,
            created_at
          FROM students.TuitionInvoices
          WHERE user_id = @user_id
          ORDER BY created_at DESC
        `);

      console.log("🔸 SQL result count:", result.recordset.length);
      return result.recordset || [];
    } catch (err) {
      console.error("❌ Error in listInvoicesByUserId:", err.message);
      return [];
    }
  }
}
module.exports = new TuitionService();
