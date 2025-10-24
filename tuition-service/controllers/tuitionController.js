const tuitionService = require("../services/tuitionService");

exports.getInvoices = async (req, res) => {
  try {
    const { mssv, semester } = req.params;
    const invoices = await tuitionService.getInvoices(mssv, semester);
    res.json(invoices);
  } catch (err) {
    console.error("Error get invoices:", err);
    res.status(500).json({ error: "Server error" });
  }
};

exports.createInvoice = async (req, res) => {
  try {
    const { mssv, studentName, amountDue } = req.body;
    const invoice = await tuitionService.createInvoice(
      mssv,
      studentName,
      amountDue
    );
    res.json(invoice);
  } catch (err) {
    console.error("Error create invoice:", err);
    res.status(500).json({ error: "Server error" });
  }
};

exports.clearInvoice = async (req, res) => {
  try {
    const { invoiceId } = req.params;
    const { paymentIntentId } = req.body;

    const cleared = await tuitionService.clearInvoice(
      invoiceId,
      paymentIntentId
    );
    res.json(cleared);
  } catch (err) {
    console.error("Error clear invoice:", err);
    res.status(500).json({ error: "Server error" });
  }
};

exports.getUnpaidSemesters = async (req, res) => {
  try {
    const { mssv } = req.params;
    const semesters = await tuitionService.getUnpaidSemesters(mssv);

    if (!semesters || semesters.length === 0) {
      return res.json({
        status: "NOT_FOUND",
        message: "Không có học kỳ nợ học phí",
      });
    }

    res.json({ status: "OK", data: semesters });
  } catch (err) {
    console.error("Get unpaid semesters error:", err);
    res.status(500).json({ status: "FAILED", reason: "SERVER_ERROR" });
  }
};

exports.getCoursesBySemester = async (req, res) => {
  try {
    const { mssv, semester } = req.params;
    const courses = await tuitionService.getCoursesBySemester(mssv, semester);
    res.json({ status: "OK", data: courses });
  } catch (err) {
    console.error("Get courses error:", err);
    res.status(500).json({ status: "FAILED", reason: "SERVER_ERROR" });
  }
};

exports.validateStudent = async (req, res) => {
  try {
    const { mssv, studentName } = req.body;
    const student = await tuitionService.getStudentById(mssv);

    if (!student) {
      return res.json({
        status: "NOT_FOUND",
        message: "❌ MSSV không tồn tại",
      });
    }

    if (student.name.trim() !== studentName.trim()) {
      return res.json({
        status: "MISMATCH",
        message: "⚠️ MSSV và họ tên không khớp, vui lòng nhập lại!",
      });
    }

    res.json({ status: "OK", data: student });
  } catch (err) {
    console.error("Validate student error:", err);
    res.status(500).json({ status: "FAILED", reason: "SERVER_ERROR" });
  }
};

exports.getInvoicesByUserId = async (req, res) => {
  try {
    console.log("🔹 [GET /invoices/me] Received request");
    console.log("🔹 req.user =", req.user);

    const user_id = req.user?.user_id;
    if (!user_id) {
      console.warn("⚠️ Missing user_id in token");
      return res.status(401).json({
        status: "FAILED",
        reason: "UNAUTHORIZED",
        message: "Không xác định được người dùng",
      });
    }

    const invoices = await tuitionService.listInvoicesByUserId(user_id);

    if (!invoices || invoices.length === 0) {
      console.log("ℹ️ No invoices found for user_id:", user_id);
      return res.status(200).json({ status: "OK", data: [] });
    }

    console.log(`✅ Found ${invoices.length} invoices for user_id ${user_id}`);
    return res.status(200).json({ status: "OK", data: invoices });
  } catch (err) {
    console.error("❌ Error getInvoicesByUserId:", err);
    return res.status(500).json({
      status: "FAILED",
      reason: "SERVER_ERROR",
      message: "Lỗi khi truy vấn danh sách hóa đơn",
    });
  }
};
