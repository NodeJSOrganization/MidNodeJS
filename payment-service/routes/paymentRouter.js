const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/paymentController");

router.post("/otp/send", paymentController.sendOtp);
router.post("/otp/verify", paymentController.verifyOtp);
router.post("/intent", paymentController.createPaymentIntent);
router.post("/confirm", paymentController.confirmOtp);
router.post("/cancel", paymentController.cancelPayment);

module.exports = router;
