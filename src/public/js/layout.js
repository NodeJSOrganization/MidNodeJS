async function inject(id, url) {
  const el = document.getElementById(id);
  if (!el) return; // trang không có vùng này -> bỏ qua
  try {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    const html = await res.text();
    el.innerHTML = html;

    // gán class nền cho sidebar để CSS hoạt động
    if (id === "sidebar") el.classList.add("app-sidebar");
  } catch (e) {
    console.warn(`[layout] Không load được ${id} từ ${url}:`, e.message);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  inject("header",  "/components/header.html");
  inject("sidebar", "/components/sidebar.html");
  inject("footer",  "/components/footer.html");

  // Toggle sidebar bằng event uỷ quyền (header có #menuToggle, sidebar có #closeSidebar)
  document.addEventListener("click", (e) => {
    if (e.target?.id === "menuToggle") {
      document.getElementById("sidebar")?.classList.add("active");
    }
    if (e.target?.id === "closeSidebar") {
      document.getElementById("sidebar")?.classList.remove("active");
    }
  });
});