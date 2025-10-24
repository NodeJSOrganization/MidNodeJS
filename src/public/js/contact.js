document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("contactForm");
  const alertBox = document.getElementById("contactAlert");

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.innerHTML = "";

      const name = document.getElementById("contactName").value.trim();
      const email = document.getElementById("contactEmail").value.trim();
      const message = document.getElementById("contactMessage").value.trim();

      try {
        await apiFetch(API_URL.contact, {
          method: "POST",
          body: JSON.stringify({ name, email, message })
        });
        alertBox.innerHTML = `<div class="alert alert-success">Liên hệ đã được gửi thành công!</div>`;
        form.reset();
      } catch (err) {
        alertBox.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
      }
    });
  }
});
