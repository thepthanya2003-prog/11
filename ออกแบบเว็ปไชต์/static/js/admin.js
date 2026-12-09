const adminState = {
  user: null,
  section: "dashboard",
  stats: {},
  books: [],
  categories: [],
  borrows: [],
  users: [],
  plugins: [],
  settings: {},
  bookSearch: "",
  userSearch: "",
};

const BOOK_TYPES = [
  "หนังสือเผยแพร่",
  "หนังสือลิขสิทธิ์สำนักพิมพ์",
  "หนังสือหายาก",
  "หนังสือต่างประเทศ",
];

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg, type = "success") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => (el.className = "toast"), 3200);
}

async function api(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "เกิดข้อผิดพลาด");
  return data;
}

function openModal(html) {
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalBackdrop").classList.add("open");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.remove("open");
}

document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

async function initAdmin() {
  const me = await api("/api/auth/me");
  adminState.user = me.user;
  if (!adminState.user || adminState.user.role !== "admin") {
    renderAdminLoginGate();
    return;
  }
  await refreshAllAdminData();
  renderAdminLayout();
}

async function refreshAllAdminData() {
  const [stats, books, categories, borrows, users, plugins, settings] = await Promise.all([
    api("/api/admin/stats"),
    api("/api/books?tab=all"),
    api("/api/categories"),
    api("/api/admin/borrows"),
    api("/api/admin/users"),
    api("/api/plugins?all=1"),
    api("/api/settings"),
  ]);
  adminState.stats = stats;
  adminState.books = books;
  adminState.categories = categories;
  adminState.borrows = borrows;
  adminState.users = users;
  adminState.plugins = plugins;
  adminState.settings = settings;
}

function renderAdminLoginGate() {
  const nonAdminMsg =
    adminState.user && adminState.user.role !== "admin"
      ? `<p style="color:#b91c1c;font-weight:700;">บัญชี "${esc(adminState.user.username)}" ไม่มีสิทธิ์แอดมิน กรุณาเข้าสู่ระบบด้วยบัญชี Admin</p>`
      : "";

  document.getElementById("adminRoot").innerHTML = `
    <div class="login-gate">
      <h2 style="margin-top:0;color:var(--primary);">🛡 เข้าสู่ระบบหลังบ้าน (Admin)</h2>
      ${nonAdminMsg}
      <form class="form-grid" onsubmit="handleAdminLogin(event)">
        <div class="form-field">
          <label>ชื่อผู้ใช้แอดมิน</label>
          <input type="text" id="admUser" placeholder="admin" required>
        </div>
        <div class="form-field">
          <label>รหัสผ่าน</label>
          <input type="password" id="admPass" placeholder="admin1234" required>
        </div>
        <button type="submit" class="btn-primary">เข้าสู่ระบบหลังบ้าน</button>
        <a href="/" class="btn-secondary" style="text-align:center;">← กลับหน้าเว็บห้องสมุด</a>
      </form>
      <p style="margin-top:14px;font-size:12px;color:#64748b;">
        ค่าเริ่มต้น: <code>admin</code> / <code>admin1234</code> (สามารถเปลี่ยนรหัสผ่านได้ในเมนูจัดการผู้ใช้)
      </p>
    </div>
  `;
}

async function handleAdminLogin(e) {
  e.preventDefault();
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("admUser").value.trim(),
        password: document.getElementById("admPass").value,
      }),
    });
    if (res.user.role !== "admin") {
      showToast("บัญชีนี้ไม่ใช่ผู้ดูแลระบบ (Admin)", "error");
      return;
    }
    showToast("เข้าสู่ระบบหลังบ้านสำเร็จ");
    await initAdmin();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleAdminLogout() {
  await api("/api/auth/logout", { method: "POST" });
  adminState.user = null;
  renderAdminLoginGate();
}

function switchSection(sec) {
  adminState.section = sec;
  renderAdminLayout();
}

function renderAdminLayout() {
  const navItems = [
    ["dashboard", "📊 ภาพรวมระบบ"],
    ["books", "📚 จัดการหนังสือ & รูปปก"],
    ["categories", "🗂 จัดการหมวดหมู่"],
    ["borrows", "🔄 จัดการยืม-คืน"],
    ["users", "🔐 จัดการผู้ใช้ & รหัสผ่าน"],
    ["plugins", "🧩 จัดการปลั๊กอินดาวน์โหลด"],
    ["settings", "🎨 ปรับแต่งหน้าเว็บ"],
  ];

  document.getElementById("adminRoot").innerHTML = `
    <div class="admin-shell">
      <aside class="admin-sidebar">
        <div class="admin-brand">
          🏛 Library Admin
          <div style="font-size:12px;font-weight:400;color:#94a3b8;margin-top:4px;">
            ${esc(adminState.user.full_name)}
          </div>
        </div>
        <nav class="admin-nav">
          ${navItems
            .map(
              ([id, label]) => `
            <button type="button" class="${adminState.section === id ? "active" : ""}" onclick="switchSection('${id}')">${label}</button>
          `
            )
            .join("")}
        </nav>
        <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px;padding-top:16px;">
          <a href="/" class="btn-secondary" style="text-align:center;">🌐 ดูหน้าเว็บจริง</a>
          <button type="button" class="btn-secondary" onclick="handleAdminLogout()">ออกจากระบบ</button>
        </div>
      </aside>
      <main class="admin-main" id="adminMain"></main>
    </div>
  `;

  const main = document.getElementById("adminMain");
  if (adminState.section === "dashboard") renderDashboard(main);
  else if (adminState.section === "books") renderBooksSection(main);
  else if (adminState.section === "categories") renderCategoriesSection(main);
  else if (adminState.section === "borrows") renderBorrowsSection(main);
  else if (adminState.section === "users") renderUsersSection(main);
  else if (adminState.section === "plugins") renderPluginsSection(main);
  else if (adminState.section === "settings") renderSettingsSection(main);
}

function renderDashboard(main) {
  const s = adminState.stats;
  const recentBorrows = adminState.borrows.slice(0, 6);
  main.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-num">${s.total_books}</div><div class="stat-label">รายชื่อหนังสือทั้งหมด</div></div>
      <div class="stat-card"><div class="stat-num">${s.available_copies} / ${s.total_copies}</div><div class="stat-label">เล่มว่าง / ทั้งหมด</div></div>
      <div class="stat-card"><div class="stat-num">${s.total_users}</div><div class="stat-label">สมาชิกในระบบ</div></div>
      <div class="stat-card"><div class="stat-num">${s.active_borrows}</div><div class="stat-label">กำลังถูกยืม (เกินกำหนด ${s.overdue_borrows})</div></div>
      <div class="stat-card"><div class="stat-num">${s.plugin_downloads}</div><div class="stat-label">ยอดดาวน์โหลดปลั๊กอิน</div></div>
    </div>

    <div class="admin-card">
      <h2>รายการยืม-คืนล่าสุด</h2>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr><th>ผู้ยืม</th><th>หนังสือ</th><th>วันที่ยืม</th><th>กำหนดคืน</th><th>สถานะ</th></tr></thead>
          <tbody>
            ${recentBorrows
              .map(
                (br) => `
              <tr>
                <td>${esc(br.full_name)} (@${esc(br.username)})</td>
                <td>${esc(br.book_title)}</td>
                <td>${esc(br.borrowed_at)}</td>
                <td>${esc(br.due_date)}</td>
                <td>${esc(br.status)}</td>
              </tr>
            `
              )
              .join("") || '<tr><td colspan="5">ยังไม่มีรายการยืม</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// -------- Books & Cover Upload --------

function renderBooksSection(main) {
  const filtered = adminState.books.filter((b) => {
    const q = adminState.bookSearch.toLowerCase();
    return !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
  });

  main.innerHTML = `
    <div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <h2 style="margin:0;border:none;padding:0;">จัดการหนังสือและอัปโหลดรูปปก (${filtered.length} เล่ม)</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input type="text" placeholder="ค้นหาหนังสือ..." value="${esc(adminState.bookSearch)}"
            oninput="adminState.bookSearch=this.value;renderBooksSection(document.getElementById('adminMain'))"
            style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:4px;">
          <button type="button" class="btn-primary" onclick="openBookFormModal()">+ เพิ่มหนังสือใหม่ / แอดรูป</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>รูปปก</th>
              <th>ชื่อหนังสือ / ผู้แต่ง</th>
              <th>หมวดหมู่ / ชนิด</th>
              <th>คงเหลือ</th>
              <th>แท็ก</th>
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (b) => `
              <tr>
                <td><img src="${esc(b.cover_url)}" style="width:46px;height:62px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;"></td>
                <td>
                  <strong>${esc(b.title)}</strong><br>
                  <span style="font-size:12px;color:#64748b;">${esc(b.author)} • ${esc(b.publisher)}</span>
                </td>
                <td>${esc(b.category_name_th)}<br><span style="font-size:11px;color:#64748b;">${esc(b.book_type)}</span></td>
                <td>${b.available_copies} / ${b.total_copies}</td>
                <td>
                  ${b.is_recommended ? '<span class="status-pill status-available">แนะนำ</span>' : ""}
                  ${b.is_new ? '<span class="status-pill" style="background:#dbeafe;color:#1e40af;">ใหม่</span>' : ""}
                </td>
                <td>
                  <button class="btn-sm" onclick="openBookFormModal(${b.id})">แก้ไข / เปลี่ยนรูป</button>
                  <button class="btn-sm" style="color:#b91c1c;" onclick="deleteBook(${b.id})">ลบ</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openBookFormModal(bookId = null) {
  const b = bookId ? adminState.books.find((x) => x.id === bookId) : null;
  const catOptions = adminState.categories
    .map(
      (c) =>
        `<option value="${c.id}" ${b && String(b.category_id) === String(c.id) ? "selected" : ""}>${esc(c.name_th)}</option>`
    )
    .join("");
  const typeOptions = BOOK_TYPES.map(
    (t) => `<option value="${esc(t)}" ${b && b.book_type === t ? "selected" : ""}>${esc(t)}</option>`
  ).join("");

  openModal(`
    <h2 style="margin-top:0;color:var(--primary);">${b ? "แก้ไขหนังสือ" : "เพิ่มหนังสือใหม่ & อัปโหลดรูปปก"}</h2>
    <form class="form-grid" onsubmit="saveBook(event, ${b ? b.id : "null"})">
      <div style="display:flex;gap:14px;align-items:center;">
        <img id="coverPreviewImg" class="cover-preview" src="${esc(b ? b.cover_url : "/static/img/covers/default.svg")}">
        <div class="form-field" style="flex:1;">
          <label>อัปโหลดรูปปกหนังสือ (PNG, JPG, WEBP, SVG)</label>
          <input type="file" id="bkCoverFile" accept="image/*" onchange="previewSelectedCover(this)">
          <label style="margin-top:6px;">หรือระบุ URL รูปปก</label>
          <input type="text" id="bkCoverUrl" value="${esc(b ? b.cover_url : "/static/img/covers/default.svg")}">
        </div>
      </div>

      <div class="form-field"><label>ชื่อหนังสือ *</label><input type="text" id="bkTitle" value="${esc(b ? b.title : "")}" required></div>
      <div class="two-col-form">
        <div class="form-field"><label>ผู้แต่ง</label><input type="text" id="bkAuthor" value="${esc(b ? b.author : "")}"></div>
        <div class="form-field"><label>สำนักพิมพ์</label><input type="text" id="bkPublisher" value="${esc(b ? b.publisher : "")}"></div>
      </div>
      <div class="two-col-form">
        <div class="form-field"><label>ISBN</label><input type="text" id="bkIsbn" value="${esc(b ? b.isbn : "")}"></div>
        <div class="form-field"><label>หมวดหมู่</label><select id="bkCategory">${catOptions}</select></div>
      </div>
      <div class="two-col-form">
        <div class="form-field"><label>ชนิดหนังสือ</label><select id="bkType">${typeOptions}</select></div>
        <div class="two-col-form">
          <div class="form-field"><label>จำนวนทั้งหมด</label><input type="number" id="bkTotal" min="1" value="${b ? b.total_copies : 3}"></div>
          <div class="form-field"><label>จำนวนว่าง</label><input type="number" id="bkAvail" min="0" value="${b ? b.available_copies : 3}"></div>
        </div>
      </div>
      <div class="form-field"><label>คำอธิบาย / เรื่องย่อ</label><textarea id="bkDesc" rows="3">${esc(b ? b.description : "")}</textarea></div>
      <div style="display:flex;gap:16px;">
        <label><input type="checkbox" id="bkRec" ${!b || b.is_recommended ? "checked" : ""}> แสดงในหนังสือแนะนำ</label>
        <label><input type="checkbox" id="bkNew" ${!b || b.is_new ? "checked" : ""}> แสดงในหนังสือใหม่</label>
      </div>
      <button type="submit" class="btn-primary">${b ? "บันทึกการแก้ไข" : "เพิ่มหนังสือเข้าฐานข้อมูล"}</button>
    </form>
  `);
}

function previewSelectedCover(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById("coverPreviewImg").src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function saveBook(e, bookId) {
  e.preventDefault();
  const fd = new FormData();
  fd.append("title", document.getElementById("bkTitle").value.trim());
  fd.append("author", document.getElementById("bkAuthor").value.trim());
  fd.append("publisher", document.getElementById("bkPublisher").value.trim());
  fd.append("isbn", document.getElementById("bkIsbn").value.trim());
  fd.append("category_id", document.getElementById("bkCategory").value);
  fd.append("book_type", document.getElementById("bkType").value);
  fd.append("total_copies", document.getElementById("bkTotal").value);
  fd.append("available_copies", document.getElementById("bkAvail").value);
  fd.append("description", document.getElementById("bkDesc").value.trim());
  fd.append("cover_url", document.getElementById("bkCoverUrl").value.trim());
  fd.append("is_recommended", document.getElementById("bkRec").checked ? "1" : "0");
  fd.append("is_new", document.getElementById("bkNew").checked ? "1" : "0");

  const fileInput = document.getElementById("bkCoverFile");
  if (fileInput.files[0]) {
    fd.append("cover_file", fileInput.files[0]);
  }

  try {
    const url = bookId ? `/api/admin/books/${bookId}` : "/api/admin/books";
    const method = bookId ? "PUT" : "POST";
    const res = await api(url, { method, body: fd });
    showToast(res.message);
    closeModal();
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteBook(bookId) {
  if (!confirm("ต้องการลบหนังสือเล่มนี้ใช่หรือไม่?")) return;
  try {
    await api(`/api/admin/books/${bookId}`, { method: "DELETE" });
    showToast("ลบหนังสือเรียบร้อย");
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// -------- Categories --------

function renderCategoriesSection(main) {
  main.innerHTML = `
    <div class="admin-card">
      <h2>เพิ่มหมวดหมู่หนังสือ</h2>
      <form style="display:flex;gap:10px;flex-wrap:wrap;" onsubmit="createCategory(event)">
        <input type="text" id="catTh" placeholder="ชื่อหมวดภาษาไทย *" required style="flex:1;padding:7px 10px;border:1px solid #cbd5e1;border-radius:4px;">
        <input type="text" id="catEn" placeholder="English Name" style="flex:1;padding:7px 10px;border:1px solid #cbd5e1;border-radius:4px;">
        <button type="submit" class="btn-primary">+ เพิ่มหมวดหมู่</button>
      </form>
    </div>
    <div class="admin-card">
      <h2>หมวดหมู่ทั้งหมด (${adminState.categories.length})</h2>
      <table class="data-table">
        <thead><tr><th>ชื่อภาษาไทย</th><th>ชื่อภาษาอังกฤษ</th><th>จำนวนหนังสือ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${adminState.categories
            .map(
              (c) => `
            <tr>
              <td><strong>${esc(c.name_th)}</strong></td>
              <td>${esc(c.name_en || "-")}</td>
              <td>${c.book_count}</td>
              <td><button class="btn-sm" style="color:#b91c1c;" onclick="deleteCategory(${c.id})">ลบ</button></td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

async function createCategory(e) {
  e.preventDefault();
  try {
    await api("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name_th: document.getElementById("catTh").value.trim(),
        name_en: document.getElementById("catEn").value.trim(),
      }),
    });
    showToast("เพิ่มหมวดหมู่สำเร็จ");
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteCategory(id) {
  if (!confirm("ยืนยันลบหมวดหมู่นี้?")) return;
  await api(`/api/admin/categories/${id}`, { method: "DELETE" });
  showToast("ลบหมวดหมู่แล้ว");
  await refreshAllAdminData();
  renderAdminLayout();
}

// -------- Borrows --------

function renderBorrowsSection(main) {
  main.innerHTML = `
    <div class="admin-card">
      <h2>จัดการรายการยืม-คืนหนังสือทั้งหมด</h2>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr><th>ผู้ยืม</th><th>หนังสือ</th><th>วันยืม</th><th>กำหนดคืน</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
          <tbody>
            ${adminState.borrows
              .map(
                (br) => `
              <tr>
                <td><strong>${esc(br.full_name)}</strong><br><span style="font-size:12px;color:#64748b;">@${esc(br.username)} • ${esc(br.student_id)}</span></td>
                <td>${esc(br.book_title)}</td>
                <td>${esc(br.borrowed_at)}</td>
                <td>${esc(br.due_date)}</td>
                <td>
                  <span class="status-pill ${br.status === "returned" ? "status-available" : br.status === "overdue" ? "status-empty" : ""}"
                    style="${br.status === "borrowed" ? "background:#dbeafe;color:#1e40af;" : ""}">
                    ${br.status === "borrowed" ? "กำลังยืม" : br.status === "overdue" ? "เกินกำหนด" : "คืนแล้ว"}
                  </span>
                </td>
                <td>
                  ${
                    br.status !== "returned"
                      ? `<button class="btn-sm borrow" onclick="adminReturnBook(${br.id})">รับคืนหนังสือ</button>`
                      : `<span style="font-size:12px;color:#64748b;">คืนเมื่อ ${esc(br.returned_at || "-")}</span>`
                  }
                </td>
              </tr>
            `
              )
              .join("") || '<tr><td colspan="6">ไม่มีรายการยืม</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function adminReturnBook(borrowId) {
  try {
    const res = await api(`/api/admin/borrows/${borrowId}/return`, { method: "POST" });
    showToast(res.message);
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// -------- Users & Passwords --------

function renderUsersSection(main) {
  const filtered = adminState.users.filter((u) => {
    const q = adminState.userSearch.toLowerCase();
    return (
      !q ||
      u.username.toLowerCase().includes(q) ||
      u.full_name.toLowerCase().includes(q) ||
      (u.student_id || "").toLowerCase().includes(q)
    );
  });

  main.innerHTML = `
    <div class="admin-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <h2 style="margin:0;border:none;padding:0;">จัดการบัญชีผู้ใช้ &amp; รหัสล็อกอิน (${filtered.length})</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input type="text" placeholder="ค้นหา username, ชื่อ, รหัส..." value="${esc(adminState.userSearch)}"
            oninput="adminState.userSearch=this.value;renderUsersSection(document.getElementById('adminMain'))"
            style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:4px;">
          <button type="button" class="btn-primary" onclick="openCreateUserModal()">+ สร้างผู้ใช้ใหม่</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Username</th>
              <th>ชื่อ-นามสกุล / คณะ</th>
              <th>สิทธิ์</th>
              <th>สถานะ</th>
              <th>ยืมอยู่</th>
              <th>จัดการรหัสผ่าน / บัญชี</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (u) => `
              <tr>
                <td><strong>@${esc(u.username)}</strong><br><span style="font-size:12px;color:#64748b;">รหัส ${esc(u.student_id || "-")}</span></td>
                <td>${esc(u.full_name)}<br><span style="font-size:12px;color:#64748b;">${esc(u.faculty || "-")}</span></td>
                <td>
                  <select onchange="updateUserRole(${u.id}, this.value)" style="padding:4px;border-radius:4px;">
                    <option value="member" ${u.role === "member" ? "selected" : ""}>สมาชิก (member)</option>
                    <option value="admin" ${u.role === "admin" ? "selected" : ""}>แอดมิน (admin)</option>
                  </select>
                </td>
                <td>
                  <button class="btn-sm" onclick="toggleUserActive(${u.id}, ${u.is_active ? 0 : 1})">
                    ${u.is_active ? "🟢 ใช้งานปกติ" : "🔴 ถูกระงับ"}
                  </button>
                </td>
                <td>${u.active_borrows}</td>
                <td>
                  <button class="btn-sm borrow" onclick="openResetPasswordModal(${u.id}, '${esc(u.username)}')">🔑 รีเซ็ตรหัสผ่าน</button>
                  <button class="btn-sm" style="color:#b91c1c;" onclick="deleteUser(${u.id})">ลบ</button>
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openCreateUserModal() {
  openModal(`
    <h2 style="margin-top:0;color:var(--primary);">สร้างบัญชีผู้ใช้ / รหัสล็อกอินใหม่</h2>
    <form class="form-grid" onsubmit="createUser(event)">
      <div class="two-col-form">
        <div class="form-field"><label>Username *</label><input type="text" id="nuUser" minlength="3" required></div>
        <div class="form-field"><label>Password *</label><input type="password" id="nuPass" minlength="4" required></div>
      </div>
      <div class="form-field"><label>ชื่อ-นามสกุล *</label><input type="text" id="nuName" required></div>
      <div class="two-col-form">
        <div class="form-field"><label>รหัสนักศึกษา / บุคลากร</label><input type="text" id="nuSid"></div>
        <div class="form-field"><label>สิทธิ์การใช้งาน</label>
          <select id="nuRole">
            <option value="member">สมาชิก / นักศึกษา (member)</option>
            <option value="admin">ผู้ดูแลระบบ (admin)</option>
          </select>
        </div>
      </div>
      <div class="two-col-form">
        <div class="form-field"><label>คณะ / หน่วยงาน</label><input type="text" id="nuFaculty"></div>
        <div class="form-field"><label>อีเมล</label><input type="email" id="nuEmail"></div>
      </div>
      <button type="submit" class="btn-primary">สร้างบัญชี</button>
    </form>
  `);
}

async function createUser(e) {
  e.preventDefault();
  try {
    await api("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("nuUser").value.trim(),
        password: document.getElementById("nuPass").value,
        full_name: document.getElementById("nuName").value.trim(),
        student_id: document.getElementById("nuSid").value.trim(),
        role: document.getElementById("nuRole").value,
        faculty: document.getElementById("nuFaculty").value.trim(),
        email: document.getElementById("nuEmail").value.trim(),
      }),
    });
    showToast("สร้างบัญชีผู้ใช้สำเร็จ");
    closeModal();
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openResetPasswordModal(userId, username) {
  openModal(`
    <h2 style="margin-top:0;color:var(--primary);">รีเซ็ตรหัสผ่านให้ @${esc(username)}</h2>
    <form class="form-grid" onsubmit="resetUserPassword(event, ${userId})">
      <div class="form-field">
        <label>รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)</label>
        <input type="password" id="resetNewPass" minlength="4" required>
      </div>
      <button type="submit" class="btn-primary">ยืนยันเปลี่ยนรหัสผ่าน</button>
    </form>
  `);
}

async function resetUserPassword(e, userId) {
  e.preventDefault();
  try {
    const res = await api(`/api/admin/users/${userId}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ new_password: document.getElementById("resetNewPass").value }),
    });
    showToast(res.message);
    closeModal();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function updateUserRole(userId, role) {
  try {
    await api(`/api/admin/users/${userId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    showToast("อัปเดตสิทธิ์ผู้ใช้แล้ว");
    await refreshAllAdminData();
  } catch (err) {
    showToast(err.message, "error");
    renderAdminLayout();
  }
}

async function toggleUserActive(userId, isActive) {
  try {
    await api(`/api/admin/users/${userId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: isActive }),
    });
    showToast(isActive ? "เปิดใช้งานบัญชีแล้ว" : "ระงับบัญชีแล้ว");
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function deleteUser(userId) {
  if (!confirm("ต้องการลบบัญชีผู้ใช้นี้ถาวรหรือไม่?")) return;
  try {
    await api(`/api/admin/users/${userId}`, { method: "DELETE" });
    showToast("ลบผู้ใช้แล้ว");
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// -------- Plugins --------

function renderPluginsSection(main) {
  main.innerHTML = `
    <div class="admin-card">
      <h2>เพิ่ม / อัปโหลดปลั๊กอินให้ผู้ใช้ดาวน์โหลด</h2>
      <form class="form-grid" onsubmit="uploadPlugin(event)">
        <div class="two-col-form">
          <div class="form-field"><label>ชื่อปลั๊กอิน *</label><input type="text" id="plName" required></div>
          <div class="form-field"><label>เวอร์ชัน</label><input type="text" id="plVer" value="v1.0.0"></div>
        </div>
        <div class="two-col-form">
          <div class="form-field"><label>หมวดปลั๊กอิน</label>
            <select id="plCat">
              <option value="Reader">Reader (ตัวอ่าน)</option>
              <option value="Citation">Citation (บรรณานุกรม)</option>
              <option value="VS Code">VS Code Extension / Snippets</option>
              <option value="Theme">Theme Pack</option>
              <option value="Other">อื่นๆ</option>
            </select>
          </div>
          <div class="form-field"><label>อัปโหลดไฟล์ (.zip, .js, .json, .html, .pdf, .vsix)</label><input type="file" id="plFile"></div>
        </div>
        <div class="form-field"><label>หรือลิงก์ดาวน์โหลดภายนอก (ถ้าไม่อัปโหลดไฟล์)</label><input type="text" id="plUrl" placeholder="https://..."></div>
        <div class="form-field"><label>คำอธิบายปลั๊กอิน</label><textarea id="plDesc" rows="2"></textarea></div>
        <div><button type="submit" class="btn-primary">+ เพิ่มปลั๊กอิน</button></div>
      </form>
    </div>

    <div class="admin-card">
      <h2>ปลั๊กอินในระบบ (${adminState.plugins.length})</h2>
      <table class="data-table">
        <thead><tr><th>ชื่อปลั๊กอิน</th><th>หมวด / เวอร์ชัน</th><th>ขนาด</th><th>ยอดโหลด</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${adminState.plugins
            .map(
              (p) => `
            <tr>
              <td><strong>${esc(p.name)}</strong><br><span style="font-size:12px;color:#64748b;">${esc(p.description)}</span></td>
              <td>${esc(p.category)} (${esc(p.version)})</td>
              <td>${esc(p.file_size)}</td>
              <td>${p.download_count}</td>
              <td>
                <button class="btn-sm" onclick="togglePlugin(${p.id}, ${p.is_active ? 0 : 1})">
                  ${p.is_active ? "🟢 เปิดให้โหลด" : "⚪ ซ่อนอยู่"}
                </button>
              </td>
              <td>
                <a class="btn-sm" href="/api/plugins/${p.id}/download">ทดสอบโหลด</a>
                <button class="btn-sm" style="color:#b91c1c;" onclick="deletePlugin(${p.id})">ลบ</button>
              </td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

async function uploadPlugin(e) {
  e.preventDefault();
  const fd = new FormData();
  fd.append("name", document.getElementById("plName").value.trim());
  fd.append("version", document.getElementById("plVer").value.trim());
  fd.append("category", document.getElementById("plCat").value);
  fd.append("file_url", document.getElementById("plUrl").value.trim());
  fd.append("description", document.getElementById("plDesc").value.trim());
  const f = document.getElementById("plFile").files[0];
  if (f) fd.append("plugin_file", f);

  try {
    await api("/api/admin/plugins", { method: "POST", body: fd });
    showToast("เพิ่มปลั๊กอินสำเร็จ");
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function togglePlugin(id, isActive) {
  await api(`/api/admin/plugins/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_active: isActive }),
  });
  await refreshAllAdminData();
  renderAdminLayout();
}

async function deletePlugin(id) {
  if (!confirm("ต้องการลบปลั๊กอินนี้หรือไม่?")) return;
  await api(`/api/admin/plugins/${id}`, { method: "DELETE" });
  showToast("ลบปลั๊กอินแล้ว");
  await refreshAllAdminData();
  renderAdminLayout();
}

// -------- Site Settings & Banner Customization --------

function renderSettingsSection(main) {
  const s = adminState.settings;
  main.innerHTML = `
    <div class="admin-card">
      <h2>ปรับแต่งหน้าเว็บไซต์ &amp; แบนเนอร์มหาวิทยาลัย</h2>
      <form class="form-grid" onsubmit="saveSettings(event)">
        <div class="two-col-form">
          <div class="form-field"><label>ชื่อหอสมุด (ไทย)</label><input type="text" id="setUniTh" value="${esc(s.university_name_th || "")}"></div>
          <div class="form-field"><label>ชื่อหอสมุด (อังกฤษ)</label><input type="text" id="setUniEn" value="${esc(s.university_name_en || "")}"></div>
        </div>
        <div class="two-col-form">
          <div class="form-field"><label>หัวข้อแบนเนอร์</label><input type="text" id="setBanTitle" value="${esc(s.banner_title || "")}"></div>
          <div class="form-field"><label>คำโปรยแบนเนอร์</label><input type="text" id="setBanSub" value="${esc(s.banner_subtitle || "")}"></div>
        </div>
        <div class="two-col-form">
          <div class="form-field"><label>สีหลักของเว็บไซต์ (Theme Color)</label><input type="color" id="setColor" value="${esc(s.primary_color || "#c41212")}" style="height:38px;"></div>
          <div class="form-field"><label>จำนวนวันให้ยืมมาตรฐาน (วัน)</label><input type="number" id="setDays" min="1" max="90" value="${esc(s.borrow_days || "7")}"></div>
        </div>
        <div class="form-field">
          <label>อัปโหลดรูปแบนเนอร์ใหม่ (ถ้าต้องการเปลี่ยนรูปแบนเนอร์หลัก)</label>
          <input type="file" id="setBannerFile" accept="image/*">
        </div>
        <div class="form-field"><label>ข้อความประกาศแถบบนสุด</label><input type="text" id="setNotice" value="${esc(s.notice_text || "")}"></div>
        <div class="two-col-form">
          <div class="form-field"><label>อีเมลติดต่อ</label><input type="email" id="setEmail" value="${esc(s.contact_email || "")}"></div>
          <div class="form-field"><label>เบอร์โทรติดต่อ</label><input type="text" id="setPhone" value="${esc(s.contact_phone || "")}"></div>
        </div>
        <div class="form-field"><label>ที่อยู่หอสมุด</label><input type="text" id="setAddress" value="${esc(s.contact_address || "")}"></div>
        <div><button type="submit" class="btn-primary">💾 บันทึกการตั้งค่าเว็บไซต์</button></div>
      </form>
    </div>
  `;
}

async function saveSettings(e) {
  e.preventDefault();
  const fd = new FormData();
  fd.append("university_name_th", document.getElementById("setUniTh").value.trim());
  fd.append("university_name_en", document.getElementById("setUniEn").value.trim());
  fd.append("banner_title", document.getElementById("setBanTitle").value.trim());
  fd.append("banner_subtitle", document.getElementById("setBanSub").value.trim());
  fd.append("primary_color", document.getElementById("setColor").value);
  fd.append("borrow_days", document.getElementById("setDays").value);
  fd.append("notice_text", document.getElementById("setNotice").value.trim());
  fd.append("contact_email", document.getElementById("setEmail").value.trim());
  fd.append("contact_phone", document.getElementById("setPhone").value.trim());
  fd.append("contact_address", document.getElementById("setAddress").value.trim());

  const bf = document.getElementById("setBannerFile").files[0];
  if (bf) fd.append("banner_file", bf);

  try {
    const res = await api("/api/admin/settings", { method: "POST", body: fd });
    showToast(res.message);
    await refreshAllAdminData();
    renderAdminLayout();
  } catch (err) {
    showToast(err.message, "error");
  }
}

initAdmin();
