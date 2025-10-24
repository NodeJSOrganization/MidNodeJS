const crypto = require("crypto");
const { getPool, sql } = require("../db/mssql");
const { sendMail } = require("./emailService");
const { otpGateForPaymentIntent } = require("../models/paymentIntent");
const path = require("path");
const fs = require("fs");

const OTP_TTL_SEC = 60; // 1 phút

class OTPService {
  async generateOTP(accountId, paymentIntentId, email) {
    // --- GATE: chặn đa tab & dọn intent hết hạn ---
    // YÊU CẦU: models/paymentIntent.js có hàm otpGateForPaymentIntent(paymentIntentId, ttlSeconds)
    const gate = await otpGateForPaymentIntent(paymentIntentId, OTP_TTL_SEC);
    if (!gate.ok) {
      if (gate.reason === "OTHER_ACTIVE") {
        return {
          status: "FAILED",
          reason: "OTHER_ACTIVE",
          message: "Tài khoản đang ở trong một giao dịch khác",
        };
      }
      if (gate.reason === "INTENT_NOT_ACTIVE") {
        return {
          status: "FAILED",
          reason: "INTENT_NOT_ACTIVE",
          message: "Phiên OTP không còn hiệu lực, vui lòng thực hiện lại",
        };
      }
      return { status: "FAILED", reason: gate.reason || "UNKNOWN" };
    }

    // --- Qua gate -> tạo & lưu OTP cho intent hiện tại ---
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = crypto.createHash("sha256").update(code).digest("hex");
    const expiresAt = new Date(Date.now() + OTP_TTL_SEC * 1000);

    const pool = await getPool();

    // Vô hiệu hoá OTP cũ cho (accountId, paymentIntentId) trước khi tạo OTP mới
    await pool
      .request()
      .input("accountId", sql.UniqueIdentifier, accountId)
      .input("paymentIntentId", sql.UniqueIdentifier, paymentIntentId).query(`
        UPDATE payments.Otps 
        SET valid = 0 
        WHERE account_id = @accountId 
          AND payment_intent_id = @paymentIntentId
      `);

    await pool
      .request()
      .input("accountId", sql.UniqueIdentifier, accountId)
      .input("paymentIntentId", sql.UniqueIdentifier, paymentIntentId)
      .input("codeHash", sql.NVarChar(255), hash)
      .input("expiresAt", sql.DateTime2, expiresAt).query(`
        INSERT INTO payments.Otps (account_id, payment_intent_id, code_hash, expires_at)
        VALUES (@accountId, @paymentIntentId, @codeHash, @expiresAt)
      `);

    // --- Gửi email OTP ---
    const templatePath = path.join(__dirname, "templates", "otpTemplate.html");
    let html = fs.readFileSync(templatePath, "utf8");
    html = html.replace("{{OTP_CODE}}", code);

    const sent = await sendMail(
      email,
      "Xác thực giao dịch thanh toán học phí",
      html
    );

    return sent
      ? { status: "OTP_SENT", ttl: OTP_TTL_SEC }
      : { status: "FAILED", reason: "EMAIL_FAILED" };
  }

  async verifyOTP(accountId, paymentIntentId, code) {
    const hash = crypto.createHash("sha256").update(code).digest("hex");
    const pool = await getPool();

    // Lấy OTP còn hiệu lực
    const result = await pool
      .request()
      .input("accountId", sql.UniqueIdentifier, accountId)
      .input("paymentIntentId", sql.UniqueIdentifier, paymentIntentId)
      .query(
        `SELECT TOP 1 * FROM payments.Otps WHERE account_id = @accountId AND payment_intent_id = @paymentIntentId AND valid = 1 ORDER BY created_at DESC`
      );

    if (result.recordset.length === 0) {
      return { status: "FAILED", reason: "NOT_FOUND" };
    }

    const otp = result.recordset[0];

    // Check hết hạn
    if (new Date() > otp.expires_at) {
      await pool
        .request()
        .input("id", sql.UniqueIdentifier, otp.otp_id)
        .query("UPDATE payments.Otps SET valid = 0 WHERE otp_id = @id");
      return { status: "FAILED", reason: "EXPIRED" };
    }

    // Check attempts
    if (otp.attempts >= 3) {
      await pool
        .request()
        .input("id", sql.UniqueIdentifier, otp.otp_id)
        .query("UPDATE payments.Otps SET valid = 0 WHERE otp_id = @id");
      return { status: "FAILED", reason: "TOO_MANY_ATTEMPTS" };
    }

    // So sánh OTP
    if (otp.code_hash === hash) {
      // đúng mã → vô hiệu hóa
      await pool
        .request()
        .input("id", sql.UniqueIdentifier, otp.otp_id)
        .query("UPDATE payments.Otps SET valid = 0 WHERE otp_id = @id");
      return { status: "VERIFIED" };
    } else {
      // sai mã → tăng attempts
      await pool
        .request()
        .input("id", sql.UniqueIdentifier, otp.otp_id)
        .query(
          "UPDATE payments.Otps SET attempts = attempts + 1 WHERE otp_id = @id"
        );
      return {
        status: "FAILED",
        reason: "WRONG_CODE",
        attempts: otp.attempts + 1,
      };
    }
  }
}

module.exports = new OTPService();
