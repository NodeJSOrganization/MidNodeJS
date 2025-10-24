document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");
  const mssvEl = document.getElementById("loginMssv");
  const passEl = document.getElementById("loginPassword");
  const alertEl = document.getElementById("loginAlert");
  const submitBtn = form.querySelector('button[type="submit"]');

  function showAlert(msg, type = "danger") {
    alertEl.innerHTML = `<div class="alert alert-${type} mt-2" role="alert">${msg}</div>`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    alertEl.innerHTML = "";

    const mssv = (mssvEl?.value || "").trim();
    const password = passEl?.value || "";

    if (!mssv || !password) {
      showAlert("Vui lòng nhập đủ MSSV và mật khẩu.", "warning");
      return;
    }

    // UX: khóa nút khi đang đăng nhập
    const oldText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Đang đăng nhập...";

    try {
      // dùng helper từ api.js
      const data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ mssv, password }),
      });

      // Nếu backend trả JWT dạng JSON (không dùng cookie httpOnly)
      if (data?.token) {
        localStorage.setItem("token", data.token);
      }

      // Đăng nhập OK → chuyển sang trang payment
      window.location.href = "/pages/payment.html";
    } catch (err) {
      showAlert(
        err.message || "Đăng nhập thất bại. Vui lòng kiểm tra MSSV/mật khẩu."
      );
      console.error("Login error:", err);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = oldText;
    }
  });
});
