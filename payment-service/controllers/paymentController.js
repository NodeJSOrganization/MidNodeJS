const paymentService = require("../services/paymentService");
const {
  checkAndLockStudent,
  unlockStudent,
} = require("../services/paymentLockService");

const OTP_SERVICE_URL =
  process.env.OTP_SERVICE_URL || "http://otp-service:4002/otp";

exports.sendOtp = async (req, res) => {
  try {
    const { account_id, payment_intent_id, email } = req.body;
    if (!account_id || !payment_intent_id || !email) {
      return res.status(400).json({ success: false, code: "MISSING_PARAMS" });
    }
    const { data } = await axios.post(`${OTP_SERVICE_URL}/generate`, {
      accountId: account_id,
      paymentIntentId: payment_intent_id,
      email,
    });
    if (data.status === "OTP_SENT") {
      return res.json({ success: true, ttl: data.ttl });
    }
    // map lỗi cho FE dễ hiểu
    const map = {
      OTHER_ACTIVE:
        "Tab khác đã giành quyền OTP. Vui lòng đợi hoặc thử lại sau.",
      INTENT_NOT_ACTIVE: "Phiên OTP không còn hiệu lực. Hãy tạo lại giao dịch.",
      LOCKED_BY_OTHER_ACCOUNT: "Hoá đơn đang bị khoá bởi tài khoản khác.",
    };
    return res.status(409).json({
      success: false,
      code: data.reason,
      message: map[data.reason] || "Không thể gửi OTP.",
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, code: "OTP_SERVICE_ERROR" });
  }
};

exports.createPaymentIntent = async (req, res) => {
  try {
    const { user_id, mssv, student_name, amount, semester, content } = req.body;
    const result = await paymentService.createPaymentIntent(
      user_id,
      mssv,
      amount,
      student_name,
      content,
      semester
    );
    //await checkAndLockStudent(mssv, result.intent.payment_intent_id);
    res.json({
      success: true,
      reused: result.reused || false,
      data: result.intent,
      invoice: result.invoice,
    });
  } catch (err) {
    // Map lỗi xung đột (đã có OTP active)
    if (
      err?.status === 409 ||
      err?.code === "OTP_SESSION_EXISTS" ||
      err?.number === 2601 ||
      err?.number === 2627
    ) {
      return res.status(409).json({
        success: false,
        code: "OTP_SESSION_EXISTS",
        message:
          "Hóa đơn đang có phiên OTP hoạt động. Vui lòng thử lại sau khi OTP hết hạn hoặc hủy.",
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
};

// 2) Xác minh OTP → nếu VERIFIED thì chốt thanh toán (CAS)
exports.verifyOtp = async (req, res) => {
  try {
    const { account_id, payment_intent_id, code } = req.body;
    if (!account_id || !payment_intent_id || !code) {
      return res.status(400).json({ success: false, code: "MISSING_PARAMS" });
    }

    // a) hỏi otp-service
    const { data } = await axios.post(`${OTP_SERVICE_URL}/verify`, {
      accountId: account_id,
      paymentIntentId: payment_intent_id,
      code,
    });
    if (data.status !== "VERIFIED") {
      return res
        .status(400)
        .json({ success: false, code: data.reason || "OTP_FAILED" });
    }

    // b) OTP ok → xác nhận thanh toán (giống confirmOtp cũ nhưng thêm CAS OTP_SENT→SUCCESS)
    const intent = await PaymentIntent.findById(payment_intent_id);
    if (!intent)
      return res.status(404).json({ success: false, code: "INTENT_NOT_FOUND" });

    // chỉ cho thanh toán nếu intent hiện đang OTP_SENT (tab thắng)
    const changed = await PaymentIntent.markSuccessIfOtpSent(payment_intent_id);
    if (!changed) {
      return res.status(409).json({
        success: false,
        code: "OTP_NOT_ACTIVE_OR_EXPIRED",
        message: "Phiên đã được xử lý bởi tab khác.",
      });
    }

    // lấy invoice + học kỳ
    const inv = await TuitionInvoice.findById(intent.invoice_id);
    if (!inv)
      return res
        .status(404)
        .json({ success: false, code: "INVOICE_NOT_FOUND" });
    if (inv.status !== "Đang chờ xác nhận") {
      return res
        .status(409)
        .json({ success: false, code: "INVOICE_NOT_PENDING" });
    }

    // ghi state change
    await PaymentStateChange.insertChange(
      payment_intent_id,
      "OTP_SENT",
      "SUCCESS"
    );

    // cập nhật invoice → “Thành công”
    await TuitionInvoice.updateStatus(inv.invoice_id, "Thành công");

    // đánh dấu các môn của (mssv, semester) đã thanh toán
    await StudentCourse.markAsPaidBySemester(inv.mssv, inv.semester);

    // clearancer
    await TuitionClearancer.insertRecord(
      payment_intent_id,
      inv.invoice_id,
      inv.mssv,
      intent.amount
    );

    // (tuỳ chọn) gửi email thành công qua otp-service
    // await axios.post(`${OTP_SERVICE_URL}/payment-success`, { ...payload });

    return res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, code: "SERVER_ERROR" });
  }
};

exports.confirmOtp = async (req, res) => {
  try {
    const {
      payment_intent_id,
      invoice_id,
      accountId,
      email,
      mssv,
      student_name,
      semester,
      amount,
    } = req.body;
    const account_id = req.user?.account_id;
    const result = await paymentService.confirmOtp(
      payment_intent_id,
      invoice_id,
      accountId,
      email,
      mssv,
      student_name,
      semester,
      amount,
      account_id
    );

    //await unlockStudent(mssv);
    res.json({ success: true, data: result });
  } catch (err) {
    if (err.status === 409 && err.code === "INVOICE_NOT_PENDING") {
      return res.status(409).json({
        success: false,
        code: "INVOICE_NOT_PENDING",
        message:
          "Học phí đã được thanh toán hoặc phiên giao dịch không còn hiệu lực.",
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.cancelPayment = async (req, res) => {
  try {
    const { payment_intent_id, invoice_id, mssv } = req.body;
    await paymentService.cancelPayment(payment_intent_id, invoice_id);
    //await unlockStudent(mssv);
    res.json({ success: true, message: "Giao dịch đã bị hủy." });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
