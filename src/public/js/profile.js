// public/js/profile.js
document.addEventListener("DOMContentLoaded", () => {
  initProfile().catch((e) => {
    console.error(e);
    showToast("Không thể tải hồ sơ người dùng!", "error");
  });
});

function getToken() {
  // Ưu tiên token trong localStorage
  const t = localStorage.getItem("token");
  if (t) return t;
  // Fallback: lấy từ cookie nếu server set token=...
  const m = document.cookie.match(/(?:^|;\s*)token=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

async function authFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(url, { ...options, headers, credentials: "include" });
  if (res.status === 401 || res.status === 403) {
    // token thiếu/không hợp lệ → về login
    window.location.href = "/pages/login.html";
    throw new Error("Unauthorized");
  }
  return res;
}

async function initProfile() {
  // 1) Lấy thông tin user
  const meRes = await authFetch("/api/auth/me", { method: "GET" });
  console.log("🔑 Token payload:", JSON.parse(atob(getToken().split(".")[1])));
  const raw = await meRes.json();
  const user = raw?.user || raw?.data?.user || raw?.data || raw || {};

  const name = user.fullname || user.full_name || "-";
  const phone = user.phone || "-";
  const email = user.email || user.mail || user.email_address || "-";
  const mssv = user.mssv || "-";
  const address = user.address || "-";
  const dobRaw = user.day_of_birth || "";

  const profileName = document.getElementById("profileName");
  const profileEmail = document.getElementById("profileEmail");
  const profilePhone = document.getElementById("profilePhone");
  const profileMssv = document.getElementById("profileMssv");
  const profileAddress = document.getElementById("profileAddress");
  const profileDob = document.getElementById("profileDob");
  const profileBalance = document.getElementById("profileBalance");
  const transactionTable = document.getElementById("transactionTable");

  if (profileName) profileName.textContent = name;
  if (profileEmail) profileEmail.textContent = email;
  if (profilePhone) profilePhone.textContent = phone;
  if (profileMssv) profileMssv.textContent = mssv;
  if (profileAddress) profileAddress.textContent = address;
  if (profileDob) profileDob.textContent = fmtDob(dobRaw);

  // 2) Lấy số dư
  let balance = 0;
  try {
    console.log("🔹 Lấy số dư tài khoản...");
    const b1 = await authFetch("/api/accounts/me/balance", { method: "GET" });
    const bj = await b1.json();
    balance = Number(bj?.balance || 0);
  } catch {
    try {
      // fallback: nếu chưa có /me/balance
      const b2 = await authFetch(`/api/accounts/${user.user_id}/balance`, {
        method: "GET",
      });
      const bj2 = await b2.json();
      balance = Number(bj2?.balance || 0);
    } catch (e2) {
      console.warn("Không lấy được số dư:", e2);
    }
  }
  if (profileBalance)
    profileBalance.textContent = Number(balance).toLocaleString();

  // Lịch sử hóa đơn học phí (tuition-service)
  try {
    console.log("🔹 Đang tải lịch sử hóa đơn học phí...");

    const res = await authFetch("/api/tuition/invoices/me", { method: "GET" });

    // Bước 1: Kiểm tra phản hồi thô
    const text = await res.text();
    console.log("📦 Raw response:", text);

    // Bước 2: Parse JSON an toàn
    let json;
    try {
      json = JSON.parse(text);
    } catch (err) {
      console.error("❌ Không parse được JSON:", err);
      transactionTable.innerHTML = `<tr><td colspan="5" class="text-center text-danger">Phản hồi không hợp lệ</td></tr>`;
      return;
    }

    // Bước 3: Lấy mảng dữ liệu
    const arr = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json)
      ? json
      : [];

    console.log("✅ Dữ liệu invoices:", arr);

    // Bước 4: Nếu rỗng, hiển thị thông báo
    if (!arr.length) {
      transactionTable.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">Chưa có hóa đơn học phí</td></tr>`;
      return;
    }

    // Bước 5: Render bảng
    const rows = arr
      .map((inv) => {
        const created =
          inv.created_at || inv.invoice_date || inv.updated_at || "";
        const status = (inv.status || "Không xác định")
          .toString()
          .toLowerCase();
        const amount = Number(inv.amount_due || inv.total || 0).toLocaleString(
          "vi-VN"
        );

        let statusClass = "text-secondary";
        if (status.includes("thành công"))
          statusClass = "text-success fw-semibold";
        else if (status.includes("hủy"))
          statusClass = "text-danger fw-semibold";

        return `
          <tr class="align-middle">
            <td>${fmtDateTime(created)}</td>
            <td>Thanh toán học phí</td>
            <td class="fw-semibold">${amount} VND</td>
            <td>${inv.content || "-"}</td>
            <td class="${statusClass}">${inv.status || "Không xác định"}</td>
          </tr>
        `;
      })
      .join("");

    transactionTable.innerHTML = rows;
  } catch (e) {
    console.error("🚨 Lỗi khi tải invoices:", e);
    transactionTable.innerHTML = `<tr><td colspan="5" class="text-center text-danger">Không tải được danh sách hóa đơn</td></tr>`;
  }
}

function fmtDateTime(s) {
  if (!s) return "";
  try {
    const d = new Date(s);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
  } catch {
    return s;
  }
}

function fmtDob(s) {
  if (!s) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (m) {
    const [, y, mo, d] = m;
    return `${d}/${mo}/${y}`;
  }
  return s;
}

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast-message toast-${type}`;
  toast.innerHTML = `
    <i class="fas ${
      type === "success"
        ? "fa-check-circle"
        : type === "warning"
        ? "fa-exclamation-triangle"
        : "fa-times-circle"
    } me-2"></i> ${message}
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 100);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
