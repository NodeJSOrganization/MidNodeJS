const otpService = require("../services/otpService");
const emailService = require("../services/emailService");

exports.generate = async (req, res) => {
  try {
    const { accountId, paymentIntentId, email } = req.body;
    if (!accountId || !paymentIntentId || !email) {
      return res
        .status(400)
        .json({ status: "FAILED", reason: "MISSING_PARAMS" });
    }

    const result = await otpService.generateOTP(
      accountId,
      paymentIntentId,
      email
    );
    res.json(result);
  } catch (err) {
    console.error("OTP Generate Error:", err);
    res.status(500).json({ status: "FAILED", reason: "SERVER_ERROR" });
  }
};

exports.verify = async (req, res) => {
  try {
    const { accountId, paymentIntentId, code } = req.body;
    if (!accountId || !paymentIntentId || !code) {
      return res
        .status(400)
        .json({ status: "FAILED", reason: "MISSING_PARAMS" });
    }

    const result = await otpService.verifyOTP(accountId, paymentIntentId, code);
    res.json(result);
  } catch (err) {
    console.error("OTP Verify Error:", err);
    res.status(500).json({ status: "FAILED", reason: "SERVER_ERROR" });
  }
};
