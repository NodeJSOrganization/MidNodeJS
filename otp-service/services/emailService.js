const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
});

async function sendMail(to, subject, html) {
  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to,
      subject,
      html,
    });
    console.log("📧 Email sent to:", to);
    return true;
  } catch (err) {
    console.error("❌ Send email failed:", err);
    return false;
  }
}

async function sendPaymentSuccessEmail({
  to,
  student_name,
  mssv,
  semester,
  amount,
}) {
  const templatePath = path.join(__dirname, "templates", "paymentSuccess.html");
  let html = fs.readFileSync(templatePath, "utf8");

  // 2. Thay thế placeholder bằng dữ liệu thực tế
  html = html
    .replace(/{{STUDENT_NAME}}/g, student_name)
    .replace(/{{MSSV}}/g, mssv)
    .replace(/{{SEMESTER}}/g, semester)
    .replace(/{{AMOUNT}}/g, Number(amount).toLocaleString("vi-VN"))
    .replace(/{{TIME}}/g, new Date().toLocaleString("vi-VN"));

  // 3. Gửi email
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  const mailOptions = {
    from: `"iBanking" <${process.env.MAIL_USER}>`,
    to,
    subject: "Xác nhận thanh toán học phí thành công",
    html,
  };

  const info = await transporter.sendMail(mailOptions);
  console.log(
    `📧 Email thanh toán gửi thành công tới ${to}: ${info.messageId}`
  );
}

module.exports = { sendMail, sendPaymentSuccessEmail };
