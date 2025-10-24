document.addEventListener("DOMContentLoaded", () => {
  initPaymentPage().catch((e) => {
    console.error(e);
    showToast("Không thể khởi tạo trang thanh toán!", "error");
  });
});

function getToken() {
  const t = localStorage.getItem("token");
  if (t) return t;
  const m = document.cookie.match(/(?:^|;\s*)token=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

async function authFetch(
  url,
  options = {},
  opts = { redirectOn401: false, useCookies: false }
) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: opts.useCookies ? "include" : "omit",
  });

  if (res.status === 401 || res.status === 403) {
    if (opts.redirectOn401) {
      window.location.href = "/pages/login.html";
    }
    throw new Error("Unauthorized");
  }
  return res;
}

// Giải mã JWT token để lấy payload (user_id, mssv, account_id)
function parseJwt(token) {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

// Hàm tiện dụng để lấy account_id từ token
function getAccountIdFromToken() {
  const token = getToken();
  const decoded = parseJwt(token);
  return decoded?.account_id || null;
}

// Lấy MSSV/Fullname từ token hoặc từ /api/auth/me
function getMssvFromUserOrToken(user) {
  const decoded = parseJwt(getToken()) || {};
  return user?.mssv || decoded?.mssv || "";
}
function getFullnameFromUserOrToken(user) {
  const decoded = parseJwt(getToken()) || {};
  return (
    user?.fullname ||
    user?.full_name ||
    decoded?.fullname ||
    decoded?.full_name ||
    user?.username ||
    user?.name ||
    ""
  );
}

async function initPaymentPage() {
  // ---- 1) Lấy user đăng nhập (auth-service) ----
  const meRes = await authFetch(
    "/api/auth/me",
    { method: "GET" },
    { redirectOn401: true }
  );
  const raw = await meRes.json();
  const user = raw?.user || raw?.data?.user || raw?.data || raw || {};

  // ⚙️ Kiểm tra nếu người dùng đang có giao dịch chờ xác nhận
  const existingIntent = sessionStorage.getItem("paymentIntentId");
  const existingInvoice = sessionStorage.getItem("invoiceId");
  const otpSentAt = sessionStorage.getItem("otpSentAt");

  if (existingIntent && existingInvoice && otpSentAt) {
    const diff = Math.floor((Date.now() - Number(otpSentAt)) / 1000);
    if (diff < 60) {
      // ✅ OTP vẫn còn hiệu lực
      console.log(
        "🔁 Phát hiện giao dịch đang chờ OTP, chuyển về trang verification"
      );
      showToast("Bạn có giao dịch đang chờ xác nhận OTP!", "warning");
      window.location.href = "/pages/verification.html";
      return;
    } else {
      // ⏰ OTP đã hết hạn → hủy invoice
      try {
        await fetch("/api/payments/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payment_intent_id: existingIntent,
            invoice_id: existingInvoice,
            reason: "OTP expired",
          }),
        });
        console.log("💀 Invoice set to 'Đã hủy' do OTP hết hạn");
      } catch (err) {
        console.warn("Không hủy được invoice:", err);
      }

      // Xóa session cũ để bắt đầu lại
      sessionStorage.removeItem("paymentIntentId");
      sessionStorage.removeItem("invoiceId");
      sessionStorage.removeItem("otpSentAt");
      sessionStorage.removeItem("otpEmail");
    }
  }

  if (!user.account_id) {
    user.account_id = getAccountIdFromToken();
  }

  const payerNameEl = document.getElementById("payerName");
  const payerEmailEl = document.getElementById("payerEmail");
  const payerPhoneEl = document.getElementById("payerPhone");
  const payerBalanceEl = document.getElementById("payerBalance");

  const fullName =
    user.fullname || user.full_name || user.username || user.name || "-";
  const phone =
    user.phone || user.phone_number || user.mobile || user.tel || "-";
  const email = user.email || user.mail || user.email_address || "-";

  if (payerNameEl) payerNameEl.textContent = fullName;
  if (payerEmailEl) payerEmailEl.textContent = email;
  if (payerPhoneEl) payerPhoneEl.textContent = phone;

  // ---- 2) Lấy số dư (account-ledger-service) ----
  let balance = 0;
  try {
    const b1 = await authFetch("/api/accounts/me/balance", { method: "GET" });
    balance = Number((await b1.json())?.balance || 0);
  } catch {
    try {
      const uid = user.user_id;
      const b2 = await authFetch(`/api/accounts/${uid}/balance`, {
        method: "GET",
      });
      balance = Number((await b2.json())?.balance || 0);
    } catch (e2) {
      console.warn("Không lấy được số dư:", e2);
    }
  }
  if (payerBalanceEl) payerBalanceEl.textContent = balance.toLocaleString();
  sessionStorage.setItem("payerBalance", String(balance));

  // ---- 3) DOM refs ----
  const btnFetch = document.getElementById("btnFetchFee");
  const feeBox = document.getElementById("feeBox");
  const feeTable = document.getElementById("feeTable");
  const feeTotal = document.getElementById("feeTotal");
  const agree = document.getElementById("agree");
  const btnConfirm = document.getElementById("btnConfirm");
  const semesterSelect = document.getElementById("semesterSelect");
  const studentNameInp = document.getElementById("studentName");
  const studentIdInp = document.getElementById("studentId");

  // --- Auto-fill Họ tên & MSSV từ user/token ---
  try {
    const autoName = getFullnameFromUserOrToken(user);
    const autoMssv = getMssvFromUserOrToken(user);

    if (studentNameInp && !studentNameInp.value.trim() && autoName) {
      studentNameInp.value = autoName;
      // nếu form của bạn có validate theo sự kiện input:
      studentNameInp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (studentIdInp && !studentIdInp.value.trim() && autoMssv) {
      studentIdInp.value = autoMssv;
      studentIdInp.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // (tuỳ chọn) không cho sửa 2 ô này:
    // studentNameInp.readOnly = true;
    // studentIdInp.readOnly = true;
  } catch (e) {
    console.warn("Auto-fill name/mssv failed:", e);
  }

  if (agree) agree.checked = false;
  if (btnConfirm) btnConfirm.disabled = true;

  let viewedSnapshot = null;

  if (agree && btnConfirm) {
    agree.addEventListener("change", () => {
      const feeBoxVisible = feeBox && feeBox.style.display !== "none";
      btnConfirm.disabled = !(agree.checked && feeBoxVisible);
    });
  }

  // ---- 4) Xem học phí (manual trigger) ----
  if (btnFetch) {
    btnFetch.addEventListener("click", async () => {
      const studentName = studentNameInp.value.trim();
      const mssv = studentIdInp.value.trim();

      if (!studentName || !mssv) {
        showToast("Vui lòng nhập đầy đủ họ tên và MSSV!", "warning");
        return;
      }

      try {
        const resValidate = await authFetch("/api/tuition/validate", {
          method: "POST",
          body: JSON.stringify({ mssv, studentName }),
        });
        const validate = await resValidate.json();
        if (validate.status !== "OK") {
          showToast(
            validate.message || "Thông tin sinh viên không hợp lệ",
            "warning"
          );
          return;
        }

        const resSem = await authFetch(`/api/tuition/${mssv}/semesters`, {
          method: "GET",
        });
        const sem = await resSem.json();
        if (!Array.isArray(sem?.data) || !sem.data.length) {
          showToast("Không tìm thấy học kỳ.", "warning"); // <— sửa câu chữ
          return;
        }

        semesterSelect.innerHTML = sem.data
          .map((s) => `<option value="${s.raw}">${s.display}</option>`)
          .join("");

        await loadCourses(mssv, sem.data[0].raw);

        semesterSelect.onchange = async (e) => {
          await loadCourses(mssv, e.target.value);
        };

        feeBox.style.display = "block";
        agree.disabled = false;
        if (agree.checked) btnConfirm.disabled = false;
      } catch (err) {
        console.error("Fetch semesters error:", err);
        showToast("Lỗi server khi lấy danh sách học kỳ!", "error");
      }
    });
  }

  async function loadCourses(mssv, semester) {
    try {
      const res = await authFetch(`/api/tuition/${mssv}/${semester}`, {
        method: "GET",
      });
      const data = await res.json();

      if (data.status !== "OK") {
        feeTable.innerHTML = "<tr><td colspan='4'>Không có dữ liệu</td></tr>";
        feeTotal.textContent = "0";
        viewedSnapshot = null;
        sessionStorage.removeItem("hasUnpaidCourses");
        return;
      }

      const courses = data.data || [];
      let total = 0;
      let hasUnpaid = false;

      feeTable.innerHTML = courses
        .map((c) => {
          total += Number(c.price || 0);

          // kiểm tra môn học đã thanh toán chưa
          const paid = (c.payment_status || "").toLowerCase();
          if (
            !paid.includes("đã thanh toán") &&
            !paid.includes("đã hoàn thành") &&
            !paid.includes("thành công")
          ) {
            hasUnpaid = true;
          }

          return `
            <tr>
              <td>${c.course_code}</td>
              <td>${c.course_name}</td>
              <td>${Number(c.price).toLocaleString()} VND</td>
              <td>${c.payment_status}</td>
            </tr>`;
        })
        .join("");

      feeTotal.textContent = Number(total).toLocaleString();

      // Lưu thông tin để kiểm tra khi xác nhận thanh toán
      sessionStorage.setItem("feeTotal", String(total));
      sessionStorage.setItem("studentName", studentNameInp.value.trim());
      sessionStorage.setItem("studentId", mssv);
      sessionStorage.setItem("semester", semester);
      sessionStorage.setItem("hasUnpaidCourses", hasUnpaid ? "true" : "false");

      viewedSnapshot = { mssv, name: studentNameInp.value.trim(), semester };
    } catch (err) {
      console.error("Fetch courses error:", err);
      feeTable.innerHTML = "<tr><td colspan='4'>Không có dữ liệu</td></tr>";
      feeTotal.textContent = "0";
      viewedSnapshot = null;
      sessionStorage.removeItem("hasUnpaidCourses");
    }
  }

  // ---- (NEW) Auto-load: tự hiển thị học phí ngay khi đăng nhập (HIỂN THỊ TẤT CẢ) ----
  async function autoLoadTuitionForLoggedInUser(userObj) {
    try {
      if (!studentIdInp || !studentNameInp || !semesterSelect) return;

      // 1) Điền sẵn form từ user/token
      const mssv = getMssvFromUserOrToken(userObj);
      const name = getFullnameFromUserOrToken(userObj);
      if (mssv && !studentIdInp.value.trim()) studentIdInp.value = mssv;
      if (name && !studentNameInp.value.trim()) studentNameInp.value = name;

      if (!mssv || !name) return; // thiếu thông tin thì thôi không auto

      // 2) Validate SV
      const resValidate = await authFetch("/api/tuition/validate", {
        method: "POST",
        body: JSON.stringify({ mssv, studentName: name }),
      });
      const validate = await resValidate.json();
      if (validate.status !== "OK") return;

      // 3) Lấy danh sách học kỳ (KHÔNG LỌC nợ)
      const resSem = await authFetch(`/api/tuition/${mssv}/semesters`, {
        method: "GET",
      });
      const sem = await resSem.json();
      if (!Array.isArray(sem?.data) || !sem.data.length) {
        showToast("Không có học kỳ nào còn nợ học phí!", "warning");
        return;
      }

      // Render tất cả học kỳ
      semesterSelect.innerHTML = sem.data
        .map((s) => `<option value="${s.raw}">${s.display}</option>`)
        .join("");

      // 4) Tự load học kỳ đầu tiên trong danh sách
      await loadCourses(mssv, sem.data[0].raw);

      // Bind onchange (để đổi học kỳ vẫn xem được đủ dữ liệu)
      semesterSelect.onchange = async (e) => {
        await loadCourses(mssv, e.target.value);
      };

      // Hiển thị box + enable nút nếu người dùng đã tick
      if (feeBox) feeBox.style.display = "block";
      if (agree) agree.disabled = false;
      if (agree?.checked && btnConfirm) btnConfirm.disabled = false;
    } catch (err) {
      console.warn("Auto-load tuition failed:", err);
    }
  }

  // GỌI auto-load ở cuối init
  await autoLoadTuitionForLoggedInUser(user);

  // ---- 5) Xác nhận thanh toán → tạo payment intent & chuyển OTP ----
  if (btnConfirm) {
    btnConfirm.addEventListener("click", async () => {
      const studentName = studentNameInp.value.trim();
      const mssv = studentIdInp.value.trim();
      const feeBoxVisible = feeBox && feeBox.style.display !== "none";

      if (!feeBoxVisible) {
        return showToast(
          "Vui lòng bấm 'Xem học phí' trước khi xác nhận!",
          "warning"
        );
      }
      if (
        !viewedSnapshot ||
        viewedSnapshot.mssv !== mssv ||
        viewedSnapshot.name !== studentName
      ) {
        return showToast(
          "Thông tin đã thay đổi. Hãy bấm lại 'Xem học phí' để cập nhật!",
          "warning"
        );
      }
      if (!studentName || !mssv) {
        return showToast(
          "Vui lòng nhập đầy đủ họ tên và MSSV trước khi xác nhận!",
          "warning"
        );
      }

      const hasUnpaid = sessionStorage.getItem("hasUnpaidCourses") === "true";
      if (!hasUnpaid) {
        return showToast(
          "Tất cả các môn học trong học kỳ này đã được thanh toán!",
          "warning"
        );
      }

      const totalFee = Number(sessionStorage.getItem("feeTotal") || 0);
      if (Number(balance) < totalFee) {
        return showToast(
          "Số dư tài khoản không đủ để thanh toán học phí!",
          "error"
        );
      }

      try {
        const idemKey =
          (crypto?.randomUUID && crypto.randomUUID()) ||
          `${Date.now()}-${Math.random()}`;

        // đổi sang /api/payments/create nếu backend bạn dùng route đó
        const res = await authFetch("/api/payments/intent", {
          method: "POST",
          headers: { "Idempotency-Key": idemKey },
          body: JSON.stringify({
            user_id: user.user_id,
            account_id: user.account_id,
            mssv,
            student_name: studentName,
            amount: totalFee,
            semester: viewedSnapshot.semester,
            content: `Thanh toán học phí học kỳ ${viewedSnapshot.semester} - SV: ${studentName} (${mssv})`,
          }),
        });
        // Nếu invoice đang bị khoá bởi phiên OTP khác
        if (res.status === 409) {
          showToast(
            "Hóa đơn đang có phiên OTP khác. Vui lòng thử lại khi OTP hết hạn.",
            "warning"
          );
          return; // dừng, KHÔNG chuyển sang trang OTP
        }

        const data = await res.json();

        if (!data?.success) {
          return showToast(
            data?.message || "Không thể khởi tạo giao dịch!",
            "error"
          );
        }

        const intent = data.data || data;
        sessionStorage.setItem(
          "paymentIntentId",
          intent.payment_intent_id || intent.id || ""
        );
        sessionStorage.setItem("invoiceId", intent.invoice_id || "");
        sessionStorage.setItem("paidAmount", String(totalFee));
        sessionStorage.setItem("paidStudent", studentName);
        sessionStorage.setItem("paidMssv", mssv);
        sessionStorage.setItem("accountId", user.account_id || "");

        window.location.href = "/pages/verification.html";
      } catch (err) {
        console.error("Confirm payment error:", err);
        showToast("Lỗi khi xác nhận thanh toán!", "error");
      }
    });
  }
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
