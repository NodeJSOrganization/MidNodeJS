const express = require("express");
const router = express.Router();
const tuitionController = require("../controllers/tuitionController");
const authenticate = require("../middleware/authMiddleware");

router.get("/debug-test", (req, res) => {
  console.log("✅ /tuition/debug-test reached tuitionRouter");
  res.json({ msg: "Router connected" });
});

router.get("/invoices/me", authenticate, tuitionController.getInvoicesByUserId);

router.post("/validate", tuitionController.validateStudent);

// Lấy danh sách học phí theo sinh viên & học kỳ
router.get("/:mssv/semesters", tuitionController.getUnpaidSemesters);
router.get("/:mssv/:semester", tuitionController.getCoursesBySemester);

// Tạo invoice học phí
router.post("/invoice", tuitionController.createInvoice);

// Gạch nợ học phí sau khi thanh toán thành công
router.put("/clear/:invoiceId", tuitionController.clearInvoice);

module.exports = router;
