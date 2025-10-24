const emailService = require("../services/emailService");

exports.sendPaymentSuccessEmail = async (req, res) => {
  const { to, student_name, mssv, semester, amount } = req.body;

  if (!to) {
    return res
      .status(400)
      .json({ success: false, message: "Thiếu email người nhận" });
  }

  try {
    await emailService.sendPaymentSuccessEmail({
      to,
      student_name,
      mssv,
      semester,
      amount,
    });

    res.json({ success: true, message: "Email thanh toán đã được gửi" });
  } catch (err) {
    console.error("❌ Lỗi gửi email:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
