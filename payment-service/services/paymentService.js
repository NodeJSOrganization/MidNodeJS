const PaymentIntent = require("../models/paymentIntent");
const TuitionInvoice = require("../models/tuitionInvoice");
const PaymentStateChange = require("../models/paymentStateChange");
const TuitionClearancer = require("../models/tuitionClearancer");
const StudentCourse = require("../models/studentCourse");

const paymentService = {
  async createPaymentIntent(
    user_id,
    mssv,
    amount,
    student_name,
    content,
    semester
  ) {
    const existing = await PaymentIntent.findPendingIntent(user_id, mssv);
    if (existing) {
      return {
        reused: true,
        message: "Đã tồn tại một giao dịch đang chờ xác nhận OTP.",
        intent: existing,
      };
    }

    const existingInvoice = await TuitionInvoice.findPendingInvoice(mssv);
    let invoice;
    if (existingInvoice) {
      invoice = existingInvoice;
      console.log(
        "⚠️ Reusing existing pending TuitionInvoice:",
        invoice.invoice_id
      );
    } else {
      invoice = await TuitionInvoice.createInvoice({
        user_id: user_id,
        mssv,
        student_name,
        semester,
        amount_due: amount,
        content,
        status: "Đang chờ xác nhận",
      });
    }
    console.log("Creating invoice:", {
      mssv,
      student_name,
      amount_due: amount,
      content,
      status: "Đang chờ xác nhận",
    });
    // kiểm tra xem invoice đã có phiên OTP hoạt động chưa
    const hasActive = await PaymentIntent.hasActiveForInvoice(
      invoice.invoice_id
    );
    if (hasActive) {
      const err = new Error("Invoice đang có phiên OTP hoạt động.");
      err.status = 409; // để controller map về 409
      err.code = "OTP_SESSION_EXISTS";
      throw err;
    }

    const intent = await PaymentIntent.createPaymentIntent({
      user_id,
      mssv,
      amount,
      invoice_id: invoice.invoice_id,
    });
    console.log("✅ Created PaymentIntent:", intent.payment_intent_id);

    await PaymentStateChange.insertChange(
      intent.payment_intent_id,
      null,
      "PENDING_OTP"
    );
    return {
      reused: false,
      intent,
      invoice,
    };
  },

  async confirmOtp(
    payment_intent_id,
    invoice_id,
    accountId,
    email,
    mssv,
    student_name,
    semester,
    amount
  ) {
    // ====== GUARD TRẠNG THÁI TRƯỚC KHI XỬ LÝ ======
    const [invoiceStatus, intentStatus] = await Promise.all([
      TuitionInvoice.getStatus(invoice_id), // ví dụ trả: 'Đang chờ xác nhận' | 'Thành công' | 'Đã hủy' | 'Chưa thanh toán'
      PaymentIntent.getStatus(payment_intent_id), // ví dụ trả: 'PENDING_OTP' | 'OTP_SENT' | 'SUCCESS' | 'FAILED' | 'EXPIRED' | 'CANCELLED'
    ]);

    // Hóa đơn đã thanh toán/hủy → không cho xác nhận ở tab 2
    if (invoiceStatus === "Thành công" || invoiceStatus === "Đã hủy") {
      const err = new Error(
        "Học phí đã được thanh toán hoặc giao dịch không còn hiệu lực."
      );
      err.code = "INVOICE_NOT_PENDING";
      err.status = 409;
      throw err;
    }

    // Intent không còn active (hết hạn 60s / bị hủy / đã success) → chặn
    if (!["PENDING_OTP", "OTP_SENT"].includes(intentStatus)) {
      const err = new Error(
        "Phiên OTP không còn hiệu lực. Vui lòng thực hiện lại giao dịch."
      );
      err.code = "OTP_NOT_ACTIVE_OR_EXPIRED";
      err.status = 409;
      throw err;
    }

    // (Tùy chọn) gọi core banking ở đây: charge/debit accountId với amount
    // Nếu lỗi, ném Error để rơi xuống catch và đánh FAIL.
    // await coreBank.charge(accountId, amount);

    try {
      // ====== GHI NHẬN THÀNH CÔNG ======
      await PaymentIntent.updateStatus(payment_intent_id, "SUCCESS");
      await PaymentStateChange.insertChange(
        payment_intent_id,
        "PENDING_OTP",
        "SUCCESS"
      );

      await TuitionInvoice.updateStatus(invoice_id, "Thành công");

      await StudentCourse.markAsPaidBySemester(mssv, semester);

      await TuitionClearancer.insertRecord(
        payment_intent_id,
        invoice_id,
        mssv,
        amount
      );

      // Thông báo email qua otp-service
      await fetch("http://otp-service:4003/otp/payment-success", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: email,
          student_name,
          mssv,
          semester,
          amount,
        }),
      });

      return { message: "Thanh toán thành công" };
    } catch (e) {
      // Rollback trạng thái intent & ghi state-change
      await PaymentIntent.updateStatus(payment_intent_id, "FAILED", e.message);
      await PaymentStateChange.insertChange(
        payment_intent_id,
        "PENDING_OTP",
        "FAILED"
      );
      throw new Error("Lỗi trong quá trình xử lý thanh toán: " + e.message);
    }
  },

  async cancelPayment(payment_intent_id, invoice_id) {
    await PaymentIntent.updateStatus(
      payment_intent_id,
      "CANCELLED",
      "User cancelled"
    );
    await PaymentStateChange.insertChange(
      payment_intent_id,
      "PENDING_OTP",
      "CANCELLED"
    );
    await TuitionInvoice.updateStatus(invoice_id, "Đã hủy");
    console.log("🚫 Cancelled payment:", payment_intent_id);
  },

  async expireOtpsIfNeeded(ttlSeconds = 60) {
    await PaymentIntent.expireOtps(ttlSeconds);
  },
};

module.exports = paymentService;
