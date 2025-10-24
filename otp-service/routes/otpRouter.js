const express = require("express");
const router = express.Router();
const otpController = require("../controllers/otpController");
const emailController = require("../controllers/emailController");

router.post("/generate", otpController.generate);
router.post("/verify", otpController.verify);
router.post("/payment-success", emailController.sendPaymentSuccessEmail);
module.exports = router;
