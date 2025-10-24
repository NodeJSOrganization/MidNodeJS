// Cổng duy nhất frontend sẽ gọi
const API_BASE = "http://localhost:4000/api";

const API_URL = { 
  // Auth
  login: `${API_BASE}/auth/login`,
  profile: `${API_BASE}/auth/me`,

  // Tuition (đồng bộ với gateway)
  tuitionValidate: `${API_BASE}/tuition/validate`,
  tuitionSemesters: (mssv) => `${API_BASE}/tuition/${mssv}/semesters`,
  tuitionCourses: (mssv, semester) => `${API_BASE}/tuition/${mssv}/${semester}`,
  tuitionInvoices: `${API_BASE}/tuition/invoices/me`,

  // Account & Ledger
  accountBalanceMe: `${API_BASE}/accounts/me/balance`,
  accountBalance: (accountId) => `${API_BASE}/accounts/${accountId}/balance`,
  accountLedger: (accountId) => `${API_BASE}/accounts/${accountId}/ledger`,

  // Payments
  createPayment: `${API_BASE}/payments/create`,
  verifyOtp: `${API_BASE}/payments/verify-otp`,
  cancelPayment: `${API_BASE}/payments/cancel`,

  // Students (nếu cần)
  fees: (studentId, semester) =>
    `${API_BASE}/students/${studentId}?semester=${semester}`,
  courses: (studentId) => `${API_BASE}/students/${studentId}/courses`,

  // Support / Contact
  contact: `${API_BASE}/support/contact`,
};

// Hàm fetch chung
// Hàm fetch chung
async function apiFetch(url, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  // Nếu bạn dùng JWT (không cookie), bật 2 dòng dưới:
  const token = localStorage.getItem("token");
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(url, {
    headers,
    credentials: "include", // cookie httpOnly từ gateway
    ...options,
  });

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`API response not JSON (status ${res.status})`);
  }

  if (!res.ok) throw new Error(data.message || "API error");
  return data;
}

// Helper: đảm bảo đã đăng nhập (gọi ở payment.html)
async function ensureAuth() {
  try {
    const me = await apiFetch(API_URL.profile, { method: "GET" });
    return me; // có thể trả user
  } catch {
    // chưa login → quay lại trang đăng nhập
    window.location.href = "login.html";
  }
}
