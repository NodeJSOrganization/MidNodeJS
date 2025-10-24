const { findUserByMssv, findAccountById } = require("../models/userModel");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

function signToken(payload) {
  return jwt.sign(
    payload,
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "2h", algorithm: "HS256" }
  );
}

async function login(mssv, password) {
  const user = await findUserByMssv(mssv.trim());
  if (!user) return { success: false, message: "Sai MSSV hoặc mật khẩu" };

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return { success: false, message: "Sai MSSV hoặc mật khẩu" };

  // Lấy account để gắn vào payload, đồng thời kiểm tra trạng thái
  const account = await findAccountById(user.user_id);
  if (!account) return { success: false, message: "Tài khoản thanh toán chưa khởi tạo" };
  if (account.status === "LOCKED") {
    return { success: false, message: "Tài khoản đã bị khóa" };
  }

  // Tạo payload gọn – đủ cho Gateway/FE hiển thị
  const payload = {
    user_id: user.user_id,
    mssv: user.mssv,
    account_id: account.account_id,
    fullname: user.fullname,
    email: user.email,
    role: user.role || "student",
  };

  const token = signToken(payload);

  return {
    success: true,
    message: "Đăng nhập thành công",
    token,
    user: payload, // FE chỉ cần dùng để hiển thị
  };
}

// Dùng cho /auth/me
function verifyToken(token) {
  try {
    const data = jwt.verify(token, process.env.JWT_SECRET);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: "INVALID_TOKEN" };
  }
}

module.exports = { login, verifyToken };
