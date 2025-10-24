const { getPool, sql } = require("../db/mssql");

class StudentCourse {
  static async markAsPaidBySemester(mssv, semester) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    try {
      await transaction.begin();
      const request = new sql.Request(transaction);
      request.input("mssv", sql.NVarChar(50), mssv);
      request.input("semester", sql.NVarChar(20), semester);

      await request.query(`
        UPDATE students.StudentCourses
        SET payment_status = N'Đã hoàn thành',
            updated_at = SYSUTCDATETIME()
        WHERE mssv = @mssv AND semester = @semester
      `);
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }
}

module.exports = StudentCourse;
