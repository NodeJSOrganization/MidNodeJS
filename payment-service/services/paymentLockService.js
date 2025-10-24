// services/paymentLockService.js
const { getPool, sql } = require("../db/mssql");

const OTP_TTL_SEC = 60;

async function cleanupExpiredLocks() {
  const pool = await getPool();
  const request = pool.request();
  request.input("ttl", sql.Int, OTP_TTL_SEC);

  // Hết hạn: intent -> EXPIRED, invoice -> "Đã hủy"
  const q = `
  ;WITH Expired AS (
    SELECT payment_intent_id, invoice_id
    FROM payments.PaymentIntents
    WHERE status IN ('PENDING_OTP','OTP_SENT')
      AND DATEDIFF(SECOND, updated_at, SYSUTCDATETIME()) > @ttl
  )
  UPDATE pi
    SET status = 'EXPIRED',
        last_error = 'OTP expired',
        updated_at = SYSUTCDATETIME()
  FROM payments.PaymentIntents pi
  JOIN Expired e ON e.payment_intent_id = pi.payment_intent_id;

  UPDATE inv
    SET status = N'Đã hủy',
        last_checked_at = SYSUTCDATETIME()
  FROM students.TuitionInvoices inv
  JOIN (
    SELECT DISTINCT invoice_id
    FROM payments.PaymentIntents
    WHERE status = 'EXPIRED'
      AND DATEDIFF(SECOND, updated_at, SYSUTCDATETIME()) <= 5 -- vừa expire
  ) x ON x.invoice_id = inv.invoice_id
  WHERE inv.status = N'Đang chờ xác nhận';
  `;

  await request.query(q);
}

module.exports = { cleanupExpiredLocks, OTP_TTL_SEC };
