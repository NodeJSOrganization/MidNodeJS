document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("verificationForm");
  const btnSendOtp = document.getElementById("btnSendOtp");
  const otpBox = document.getElementById("otpBox");
  const emailInput = document.getElementById("otpEmail");

  const accountId = sessionStorage.getItem("accountId");
  const paymentIntentId = sessionStorage.getItem("paymentIntentId");
  const invoiceId = sessionStorage.getItem("invoiceId");

  let countdownTimer = null;
  let cancelTimer = null;
  let finished = false;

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

  function startCountdown(seconds) {
    let remaining = seconds;
    btnSendOtp.disabled = true;

    const updateButton = () => {
      btnSendOtp.textContent = `Gửi lại sau ${remaining}s`;
    };
    updateButton();

    countdownTimer = setInterval(() => {
      remaining--;
      updateButton();

      if (remaining <= 0) {
        clearInterval(countdownTimer);
        btnSendOtp.disabled = false;
        btnSendOtp.textContent = "Gửi mã OTP";
        sessionStorage.removeItem("otpSentAt");
      }
    }, 1000);
  }

  const lastSentTime = sessionStorage.getItem("otpSentAt");
  const savedEmail = sessionStorage.getItem("otpEmail");

  if (savedEmail) {
    emailInput.value = savedEmail;
  }

  if (lastSentTime) {
    const diff = Math.floor((Date.now() - Number(lastSentTime)) / 1000);
    if (diff < 60) {
      otpBox.style.display = "block";
      startCountdown(60 - diff);
      showToast(
        `Mã OTP đã được gửi, vui lòng thử lại sau ${60 - diff} giây.`,
        "warning"
      );
    }
  }

  let navigatingInternally = false;

  document.getElementById("btnGoNow")?.addEventListener("click", () => {
    navigatingInternally = true;
    window.location.href = "/pages/payment.html";
  });

  function sendRequestOnExit(url, payload) {
    try {
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      const ok = navigator.sendBeacon(url, blob);

      if (!ok) {
        console.warn(
          `⚠️ Beacon đến ${url} không gửi được, fallback sang fetch()`
        );
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true, // Rất quan trọng!
        });
      } else {
        console.log(`🚀 Gửi beacon thành công đến ${url}`);
      }
    } catch (err) {
      console.warn(`Không gửi được request khi thoát trang đến ${url}:`, err);
    }
  }

  window.addEventListener("pagehide", (e) => {
    if (finished || navigatingInternally) return;
    if (!paymentIntentId || !invoiceId) return;

    const payload = {
      payment_intent_id: paymentIntentId,
      invoice_id: invoiceId,
      mssv: sessionStorage.getItem("paidMssv"),
    };

    const otpWasSent = !!sessionStorage.getItem("otpSentAt");

    if (otpWasSent) {
      console.log("💀 OTP đã gửi, gửi yêu cầu HỦY NGAY LẬP TỨC.");
      sendRequestOnExit("/api/payments/cancel", payload);
    }
  });

  function showSuccessAndRedirect() {
    finished = true; // không cancel khi rời trang

    // Xóa toàn bộ nội dung cũ (form xác thực OTP)
    const container = document.querySelector(".container") || document.body;
    container.innerHTML = "";

    // Tạo box thông báo mới
    const box = document.createElement("div");
    box.className =
      "card shadow-sm p-4 text-center animate__animated animate__fadeIn";
    box.style.maxWidth = "420px";
    box.style.margin = "60px auto";

    box.innerHTML = `
      <div class="d-flex flex-column align-items-center gap-2">
        <i class="fas fa-check-circle text-success fs-1 mb-2"></i>
        <h4 class="text-success mb-1">Thanh toán thành công</h4>
        <p class="text-muted">
          Giao dịch của bạn đã được xác nhận.<br>
          Hệ thống sẽ đưa bạn về trang thanh toán trong <strong id="redirectCountdown">5</strong> giây.
        </p>
        <button id="btnGoNow" class="btn btn-primary px-4 mt-2">Quay về trang thanh toán</button>
      </div>
    `;

    container.appendChild(box);

    const countdownEl = document.getElementById("redirectCountdown");
    const btnGoNow = document.getElementById("btnGoNow");

    const goBack = () => {
      window.location.href = "payment.html";
    };

    // Bấm nút quay về ngay
    btnGoNow.addEventListener("click", goBack);

    // Đếm ngược 5s rồi tự quay về
    let t = 5;
    const timer = setInterval(() => {
      t--;
      if (countdownEl) countdownEl.textContent = t;
      if (t <= 0) {
        clearInterval(timer);
        goBack();
      }
    }, 1000);
  }

  btnSendOtp.addEventListener("click", async () => {
    if (btnSendOtp.disabled) {
      showToast(
        "Vui lòng chờ mã OTP trước đó hết thời gian hiệu lực!",
        "warning"
      );
      return;
    }

    const email = emailInput.value.trim();
    if (!email) return showToast("Vui lòng nhập email của bạn!", "warning");

    // helper: map reason -> message
    const msgByReason = (r) => {
      switch (r) {
        case "OTHER_ACTIVE":
          return "Tài khoản đang ở trong một giao dịch khác";
        case "LOCKED_BY_OTHER_ACCOUNT":
          return "Hóa đơn đang được xác nhận bởi tài khoản khác";
        case "INTENT_NOT_ACTIVE":
          return "Phiên OTP không còn hiệu lực. Vui lòng thực hiện lại";
        case "OTP_SESSION_EXISTS":
          return "Hóa đơn đang bị khóa bởi phiên OTP khác";
        case "EMAIL_FAILED":
          return "Không thể gửi email OTP. Vui lòng thử lại";
        default:
          return "Không gửi được OTP. Vui lòng thử lại!";
      }
    };

    try {
      const res = await fetch("/api/otp/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, paymentIntentId, email }),
      });

      // ---- Trường hợp HTTP 409: đọc body để lấy reason/code ----
      if (res.status === 409) {
        let reason = "UNKNOWN";
        try {
          const j = await res.json();
          reason = j?.reason || j?.code || "UNKNOWN";
        } catch {
          /* ignore */
        }

        showToast(msgByReason(reason), "warning");
        // chặn spam bấm tiếp trong 5s (tuỳ chọn)
        btnSendOtp.disabled = true;
        setTimeout(() => (btnSendOtp.disabled = false), 5000);
        return;
      }

      // ---- Các mã khác: đọc JSON chuẩn ----
      const data = await res.json();
      console.log("Generate OTP:", data);

      if (data.status === "OTP_SENT") {
        otpBox.style.display = "block";
        showToast(
          `OTP đã được gửi đến ${email}. Vui lòng kiểm tra hộp thư!`,
          "success"
        );

        sessionStorage.setItem("otpSentAt", Date.now().toString());
        sessionStorage.setItem("otpEmail", email);

        startCountdown(60);
      } else if (data.status === "FAILED") {
        // Backend trả FAILED + reason trong body
        const reason = data.reason || "UNKNOWN";
        showToast(msgByReason(reason), "warning");
      } else {
        showToast("Không gửi được OTP. Vui lòng thử lại!", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Lỗi server khi gửi OTP!", "error");
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = document.getElementById("otpCode").value.trim();
    if (!code) return showToast("Vui lòng nhập mã OTP!", "warning");

    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, paymentIntentId, code }),
      });

      const data = await res.json();
      console.log("Verify OTP:", data);

      if (data.status === "VERIFIED") {
        const debitRes = await fetch("/api/ledger/debit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
            "idempotency-key": paymentIntentId,
          },
          body: JSON.stringify({
            account_id: accountId,
            payment_intent_id: paymentIntentId,
            amount: sessionStorage.getItem("paidAmount"),
          }),
        });

        const debitData = await debitRes.json();
        console.log("Debit result:", debitData);

        if (debitRes.status !== 200) {
          showToast("Lỗi khi trừ tiền tài khoản!", "error");
          return;
        }

        const confirmRes = await fetch("/api/payments/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payment_intent_id: paymentIntentId,
            invoice_id: invoiceId,
            accountId,
            email: sessionStorage.getItem("otpEmail"),
            mssv: sessionStorage.getItem("paidMssv"),
            student_name: sessionStorage.getItem("studentName"),
            semester: sessionStorage.getItem("semester"),
            amount: sessionStorage.getItem("paidAmount"),
          }),
        });

        const confirmData = await confirmRes.json();
        console.log("Confirm Payment:", confirmData);

        //const ledger = await

        if (confirmData.success) {
          showToast("Thanh toán thành công!", "success");
          sessionStorage.clear();
          showSuccessAndRedirect();
        } else {
          showToast("Lỗi khi xác nhận thanh toán!", "error");
        }
        sessionStorage.removeItem("otpSentAt");
        sessionStorage.removeItem("otpEmail");
      } else if (data.reason === "WRONG_CODE") {
        showToast(`Mã OTP sai. Lần thử: ${data.attempts}/3`, "error");
      } else if (data.reason === "TOO_MANY_ATTEMPTS") {
        showToast("Bạn đã nhập sai quá số lần cho phép.", "warning");
      } else if (data.reason === "EXPIRED") {
        showToast("OTP đã hết hạn. Vui lòng gửi lại mã mới.", "warning");
      } else {
        showToast("Xác thực thất bại. Vui lòng thử lại!", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Lỗi server khi xác thực OTP!", "error");
    }
  });
});
