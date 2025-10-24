const authService = require("../services/authService");
  const { findUserById } = require("../models/userModel");

async function login(req, res) {
  try {
    const { mssv, password } = req.body || {};
    if (!mssv || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu mssv hoặc password" });
    }

    const result = await authService.login(mssv, password);
    if (!result.success) {
      return res.status(401).json(result); // sai thông tin -> 401
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ success: false, message: "Lỗi server" });
  }
}

async function me(req, res) {
  try {
    // req.user được gắn bởi authMiddleware sau khi verify JWT
    const userId = req.user?.user_id;
    if (!userId)
      return res
        .status(401)
        .json({ success: false, message: "Chưa đăng nhập" });

    const user = await findUserById(userId);
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy user" });

    return res.status(200).json({
      success: true,
      user: {
        user_id: user.user_id,
        mssv: user.mssv,
        fullname: user.fullname,
        email: user.email,
        phone: user.phone,
        day_of_birth: user.day_of_birth,
        address: user.address,
      },
    });
  } catch (err) {
    console.error("Me error:", err);
    return res.status(500).json({ success: false, message: "Lỗi server" });
  }
}

module.exports = { login, me };