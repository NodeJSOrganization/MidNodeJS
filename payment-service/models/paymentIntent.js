const { getPool, sql } = require("../db/mssql");
const ACTIVE_STATUSES = ["PENDING_OTP", "OTP_SENT"];

class PaymentIntent {
  static async findPendingIntent(user_id, mssv) {
    const pool = await getPool();
    const request = pool.request();
    request.input("user_id", sql.UniqueIdentifier, user_id);
    request.input("mssv", sql.NVarChar(50), mssv);

    const result = await request.query(`
      SELECT TOP 1 *
      FROM payments.PaymentIntents
      WHERE user_id = @user_id AND mssv = @mssv AND status = 'PENDING_OTP'
      ORDER BY created_at DESC
    `);
    return result.recordset[0] || null;
  }
  // THÊM MỚI dưới findPendingIntent(...)
  static async hasActiveForInvoice(invoice_id) {
    const pool = await getPool();
    const request = pool.request();
    request.input("invoice_id", sql.UniqueIdentifier, invoice_id);

    const result = await request.query(`
      SELECT TOP 1 1
      FROM payments.PaymentIntents
      WHERE invoice_id = @invoice_id
        AND status IN ('PENDING_OTP','OTP_SENT')
    `);
    return !!result.recordset.length;
  }

  static async createPaymentIntent({ user_id, mssv, amount, invoice_id }) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    try {
      await transaction.begin();

      const request = new sql.Request(transaction);
      request.input("user_id", sql.UniqueIdentifier, user_id);
      request.input("mssv", sql.NVarChar(50), mssv);
      request.input("amount", sql.Decimal(18, 2), amount);
      request.input("invoice_id", sql.NVarChar(50), invoice_id);

      const result = await request.query(`
        INSERT INTO payments.PaymentIntents (user_id, invoice_id, mssv, amount, status)
        OUTPUT INSERTED.*
        VALUES (@user_id, @invoice_id, @mssv, @amount, 'PENDING_OTP')
      `);

      await transaction.commit();
      console.log(
        "✅ Transaction COMMIT for PaymentIntent:",
        result.recordset[0]
      );
      return result.recordset[0];
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  static async updateStatus(payment_intent_id, new_status, last_error = null) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    try {
      await transaction.begin();

      const request = new sql.Request(transaction);
      request.input("id", sql.UniqueIdentifier, payment_intent_id);
      request.input("status", sql.NVarChar(20), new_status);
      request.input("last_error", sql.NVarChar(1000), last_error);

      await request.query(`
        UPDATE payments.PaymentIntents
        SET status = @status,
            last_error = @last_error,
            updated_at = SYSUTCDATETIME()
        WHERE payment_intent_id = @id
      `);

      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  static async hasActiveForInvoice(invoiceId) {
    const pool = await getPool();
    const r = await pool
      .request()
      .input("invoice_id", sql.UniqueIdentifier, invoiceId).query(`
        SELECT TOP(1) 1 AS hasActive
        FROM payments.PaymentIntents
        WHERE invoice_id = @invoice_id
          AND status IN (N'PENDING_OTP', N'OTP_SENT')
      `);
    return !!r.recordset[0];
  }

  static async expireOtps(ttlSeconds = 60) {
    const pool = await getPool();
    await pool.request().input("ttl", sql.Int, ttlSeconds).query(`
        UPDATE payments.PaymentIntents
      SET status = N'CANCELLED',
          last_error = N'OTP expired',
          updated_at = SYSUTCDATETIME()
      WHERE status IN (N'PENDING_OTP', N'OTP_SENT')
        AND DATEDIFF(SECOND, updated_at, SYSUTCDATETIME()) > @ttl
    `);
  }

  static async otpGateForUser(paymentIntentId, ttlSeconds = 60) {
    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();

    try {
      const r0 = await new sql.Request(tx).input(
        "pid",
        sql.UniqueIdentifier,
        paymentIntentId
      ).query(`
          SELECT user_id FROM payments.PaymentIntents WHERE payment_intent_id = @pid
        `);
      const userId = r0.recordset[0]?.user_id;
      if (!userId) {
        await tx.rollback();
        return { ok: false, reason: "INTENT_NOT_FOUND" };
      }
      // 1) Cancel các intent hết hạn của user
      await new sql.Request(tx)
        .input("user_id", sql.UniqueIdentifier, userId)
        .input("ttl", sql.Int, ttlSeconds).query(`
          UPDATE payments.PaymentIntents
          SET status = N'CANCELLED',
              last_error = N'OTP expired auto-cancel',
              updated_at = SYSUTCDATETIME()
          WHERE user_id = @user_id
            AND status IN (N'PENDING_OTP', N'OTP_SENT')
            AND DATEDIFF(SECOND, updated_at, SYSUTCDATETIME()) > @ttl;
        `);

      // 2) Lấy danh sách intent active của user (sau khi dọn)
      const activeRes = await new sql.Request(tx).input(
        "user_id",
        sql.UniqueIdentifier,
        userId
      ).query(`
          SELECT payment_intent_id
          FROM payments.PaymentIntents
          WHERE user_id = @user_id
            AND status IN (N'PENDING_OTP', N'OTP_SENT')
          ORDER BY updated_at DESC
        `);
      const active = activeRes.recordset.map((r) => r.payment_intent_id);

      // Nếu đang có >1 intent active → chặn
      if (active.length > 1) {
        await tx.rollback();
        return { ok: false, reason: "OTHER_ACTIVE" };
      }

      // Nếu không còn active nào → intent hiện tại đã hết hiệu lực
      if (active.length === 0) {
        await tx.rollback();
        return { ok: false, reason: "INTENT_NOT_ACTIVE" };
      }

      // Còn đúng 1 intent active → phải là intent hiện tại mới cho gửi OTP
      const theOnlyActive = active[0];
      if (theOnlyActive.toLowerCase() !== paymentIntentId.toLowerCase()) {
        await tx.rollback();
        return { ok: false, reason: "OTHER_ACTIVE" };
      }

      // 3) Chuyển intent hiện tại sang OTP_SENT (idempotent, chỉ khi còn PENDING_OTP)
      const up = await new sql.Request(tx).input(
        "pid",
        sql.UniqueIdentifier,
        paymentIntentId
      ).query(`
          UPDATE payments.PaymentIntents
          SET status = N'OTP_SENT',
              updated_at = SYSUTCDATETIME()
          WHERE payment_intent_id = @pid
            AND status = N'PENDING_OTP';

          SELECT @@ROWCOUNT AS changed;
        `);
      const changed = up.recordset[0]?.changed || 0;

      // Nếu status vốn đã là OTP_SENT thì vẫn coi là OK (đã gửi/trước đó)
      // Nếu changed=0 và status không phải OTP_SENT → hết hiệu lực
      if (changed === 0) {
        const cur = await new sql.Request(tx).input(
          "pid",
          sql.UniqueIdentifier,
          paymentIntentId
        ).query(`
            SELECT status FROM payments.PaymentIntents WHERE payment_intent_id = @pid
          `);
        const curStatus = cur.recordset[0]?.status;
        if (curStatus !== "OTP_SENT") {
          await tx.rollback();
          return { ok: false, reason: "INTENT_NOT_ACTIVE" };
        }
      }

      await tx.commit();
      return { ok: true };
    } catch (e) {
      try {
        await tx.rollback();
      } catch {}
      throw e;
    }
  }

  static async getStatus(paymentIntentId) {
    if (!paymentIntentId) return null;

    const pool = await getPool();
    const res = await pool
      .request()
      .input("pid", sql.UniqueIdentifier, paymentIntentId).query(`
        SELECT status
        FROM payments.PaymentIntents
        WHERE payment_intent_id = @pid
      `);

    return res.recordset[0]?.status ?? null;
  }
}

module.exports = PaymentIntent;
