const { getPool, sql } = require("../db/mssql");

// alias trạng thái đang chờ gửi OTP (tùy DB bạn đang dùng)
const PENDING_ALIASES = ["PENDING_OTP", "PENDING", "Đang chờ xác nhận"];

// trạng thái đang “active” giữ khóa invoice
const ACTIVE_STATUSES = [
  "PENDING_OTP",
  "OTP_SENT",
  // nếu DB của bạn dùng 'PENDING' thay vì 'PENDING_OTP', cho vào active:
  "PENDING",
  "Đang chờ xác nhận",
];

function listToSqlIn(list) {
  return list.map((s) => "N'" + s.replace(/'/g, "''") + "'").join(", ");
}

/**
 * Gate cho nút "Gửi OTP" (atomic):
 * - Lấy user_id & invoice_id của intent hiện tại
 * - Auto-cancel intent hết hạn theo TTL (dùng ISNULL(updated_at, created_at))
 * - Chặn nếu có active của user KHÁC cùng invoice (LOCKED_BY_OTHER_ACCOUNT)
 * - Chặn nếu user hiện có >1 active (OTHER_ACTIVE)
 * - Nếu chỉ còn đúng intent hiện tại:
 *     + UPDATE -> OTP_SENT từ bất kỳ alias chờ (PENDING_OTP/PENDING/Đang chờ xác nhận) (idempotent)
 */
async function otpGateForPaymentIntent(paymentIntentId, ttlSeconds = 60) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    // 0) meta
    const meta = await new sql.Request(tx).input(
      "pid",
      sql.UniqueIdentifier,
      paymentIntentId
    ).query(`
        SELECT user_id, invoice_id, status, created_at, updated_at
        FROM payments.PaymentIntents
        WHERE payment_intent_id = @pid
      `);
    const row = meta.recordset[0];
    if (!row) {
      await tx.rollback();
      return { ok: false, reason: "INTENT_NOT_FOUND" };
    }
    const { user_id: userId, invoice_id: invoiceId } = row;

    // 1) Auto-cancel các intent hết hạn của user (dùng ISNULL(updated_at, created_at))
    await new sql.Request(tx)
      .input("uid", sql.UniqueIdentifier, userId)
      .input("ttl", sql.Int, ttlSeconds).query(`
        UPDATE payments.PaymentIntents
        SET status = N'CANCELLED',
            last_error = N'OTP expired auto-cancel',
            updated_at = SYSUTCDATETIME()
        WHERE user_id = @uid
          AND status IN (${listToSqlIn(ACTIVE_STATUSES)})
          AND DATEDIFF(SECOND, ISNULL(updated_at, created_at), SYSUTCDATETIME()) > @ttl;
      `);

    // 2) Có active của user KHÁC cho cùng invoice?
    const other = await new sql.Request(tx)
      .input("inv", sql.UniqueIdentifier, invoiceId)
      .input("uid", sql.UniqueIdentifier, userId).query(`
        SELECT TOP 1 1
        FROM payments.PaymentIntents
        WHERE invoice_id = @inv
          AND status IN (${listToSqlIn(ACTIVE_STATUSES)})
          AND user_id <> @uid
      `);
    if (other.recordset.length > 0) {
      await tx.rollback();
      return { ok: false, reason: "LOCKED_BY_OTHER_ACCOUNT" };
    }

    // 3) Active của chính user (sau khi dọn)
    const act = await new sql.Request(tx).input(
      "uid",
      sql.UniqueIdentifier,
      userId
    ).query(`
        SELECT payment_intent_id
        FROM payments.PaymentIntents
        WHERE user_id = @uid
          AND status IN (${listToSqlIn(ACTIVE_STATUSES)})
        ORDER BY ISNULL(updated_at, created_at) DESC
      `);
    const active = act.recordset.map((r) =>
      String(r.payment_intent_id).toLowerCase()
    );
    const pid = String(paymentIntentId).toLowerCase();

    if (active.length > 1) {
      await tx.rollback();
      return { ok: false, reason: "OTHER_ACTIVE" };
    }
    if (active.length === 0) {
      await tx.rollback();
      return { ok: false, reason: "INTENT_NOT_ACTIVE" };
    }
    if (active[0] !== pid) {
      await tx.rollback();
      return { ok: false, reason: "OTHER_ACTIVE" };
    }

    // 4) Đưa intent hiện tại -> OTP_SENT nếu đang ở bất kỳ alias chờ
    const up = await new sql.Request(tx).input(
      "pid",
      sql.UniqueIdentifier,
      paymentIntentId
    ).query(`
        UPDATE payments.PaymentIntents
        SET status = N'OTP_SENT', updated_at = SYSUTCDATETIME()
        WHERE payment_intent_id = @pid
          AND status IN (${listToSqlIn(PENDING_ALIASES)});
        SELECT @@ROWCOUNT AS changed;
      `);
    const changed = up.recordset[0]?.changed || 0;

    if (changed === 0) {
      // Nếu không đổi được, chỉ cho qua khi hiện đã ở OTP_SENT sẵn
      const cur = await new sql.Request(tx)
        .input("pid", sql.UniqueIdentifier, paymentIntentId)
        .query(
          `SELECT status FROM payments.PaymentIntents WHERE payment_intent_id = @pid`
        );
      const st = cur.recordset[0]?.status;
      if (st !== "OTP_SENT") {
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

module.exports = { otpGateForPaymentIntent };
