const state = {
  lang: "th",
  user: null,
  settings: {},
  categories: [],
  bookTypes: [],
  books: [],
  top5: [],
  plugins: [],
  bookmarks: [],
  myBorrows: [],
  view: "home",
  tab: "recommended",
  filters: {
    q: "",
    categoryId: "",
    categoryLabel: "",
    bookType: "",
    availableOnly: false,
  },
  slideIndex: 0,
};

const I18N = {
  th: {
    admin_panel: "⚙ หลังบ้านแอดมิน",
    nav_home: "หน้าแรก",
    nav_bookmarks: "รายการบันทึก",
    nav_borrows: "รายการยืมหนังสือ",
    nav_profile: "ข้อมูลส่วนตัว",
    nav_plugins: "ดาวน์โหลด / ปลั๊กอิน",
    nav_guide: "คู่มือการใช้",
    nav_contact: "ติดต่อเรา",
    btn_search: "ค้นหา",
    btn_adv_search: "ค้นหาแบบละเอียด",
    side_user_system: "ระบบผู้ใช้",
    side_categories: "หมวดหนังสือ",
    side_book_types: "ชนิดหนังสือ",
    side_top5: "5 อันดับหนังสือยอดนิยม",
    side_plugins: "ปลั๊กอิน & ดาวน์โหลด",
    tab_recommended: "หนังสือแนะนำ",
    tab_new: "แนะนำหนังสือใหม่",
    tab_all: "หนังสือทั้งหมด",
  },
  en: {
    admin_panel: "⚙ Admin Backend",
    nav_home: "Home",
    nav_bookmarks: "Saved Books",
    nav_borrows: "My Borrows",
    nav_profile: "My Profile",
    nav_plugins: "Downloads / Plugins",
    nav_guide: "User Guide",
    nav_contact: "Contact Us",
    btn_search: "Search",
    btn_adv_search: "Advanced Search",
    side_user_system: "Member Login",
    side_categories: "Book Categories",
    side_book_types: "Book Types",
    side_top5: "Top 5 Popular Books",
    side_plugins: "Plugins & Downloads",
    tab_recommended: "Recommended",
    tab_new: "New Arrivals",
    tab_all: "All Books",
  },
};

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
  window._toastTimer = setTimeout(() => {
    el.className = "toast";
  }, 3200);
}

async function api(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "เกิดข้อผิดพลาดในการเชื่อมต่อ");
  }
  return data;
}

function setLang(lang) {
  state.lang = lang;
  document.getElementById("langThBtn").classList.toggle("active", lang === "th");
  document.getElementById("langEnBtn").classList.toggle("active", lang === "en");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (I18N[lang][key]) {
      el.textContent = I18N[lang][key];
    }
  });
  renderCategories();
  renderMainArea();
}

function applyThemeColor(hex) {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  document.documentElement.style.setProperty("--primary", hex);
  // Darken slightly for gradient bottom
  const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - 40);
  const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - 40);
  const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - 40);
  const darkHex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  document.documentElement.style.setProperty("--primary-dark", darkHex);
}

function switchSlide(idx) {
  state.slideIndex = idx;
  const s = state.settings;
  const slides = [
    {
      img: s.banner_image || "/static/img/banner_default.svg",
      title: s.banner_title || "หอสมุดมหาวิทยาลัย",
      sub: s.banner_subtitle || "ระบบสืบค้นและยืม-คืนหนังสือออนไลน์",
    },
    {
      img: "/static/img/banner_slide2.svg",
      title: "คลังหนังสือดิจิทัล & ยืม-คืนออนไลน์",
      sub: `กำหนดยืมมาตรฐาน ${s.borrow_days || 7} วัน • อัปเดตสถานะแบบเรียลไทม์`,
    },
    {
      img: "/static/img/banner_slide3.svg",
      title: "ปลั๊กอิน & เครื่องมือสำหรับนักศึกษา",
      sub: "ดาวน์โหลดตัวอ่าน E-Book, ตัวช่วยทำบรรณานุกรม และ Snippets สำหรับ VS Code",
    },
  ];
  const cur = slides[idx] || slides[0];
  document.getElementById("bannerImg").src = cur.img;
  document.getElementById("bannerTitle").textContent = cur.title;
  document.getElementById("bannerSubtitle").textContent = cur.sub;
  document.querySelectorAll("#heroDots button").forEach((btn, i) => {
    btn.classList.toggle("active", i === idx);
  });
}

async function initApp() {
  await Promise.all([
    loadSettings(),
    loadMe(),
    loadCategories(),
    loadBookTypes(),
    loadTop5(),
    loadPlugins(),
  ]);
  await loadBooks();
  renderUserSidebar();
  renderMainArea();
}

async function loadSettings() {
  try {
    state.settings = await api("/api/settings");
    const s = state.settings;
    applyThemeColor(s.primary_color);
    document.getElementById("noticeBar").textContent = s.notice_text || "";
    document.getElementById("footerCopy").textContent =
      `Copyright © 2026 ${s.university_name_th || "สำนักหอสมุดมหาวิทยาลัย"} • SQLite Database & VS Code Ready`;
    switchSlide(0);
  } catch (err) {
    console.error(err);
  }
}

async function loadMe() {
  const res = await api("/api/auth/me");
  state.user = res.user;
  if (state.user) {
    await Promise.all([loadBookmarks(), loadMyBorrows()]);
  } else {
    state.bookmarks = [];
    state.myBorrows = [];
  }
}

async function loadCategories() {
  state.categories = await api("/api/categories");
  renderCategories();
  const sel = document.getElementById("advCategory");
  sel.innerHTML = '<option value="">ทุกหมวดหมู่</option>';
  state.categories.forEach((c) => {
    sel.innerHTML += `<option value="${c.id}">${esc(c.name_th)} (${c.book_count})</option>`;
  });
}

async function loadBookTypes() {
  state.bookTypes = await api("/api/book-types");
  renderBookTypes();
  const sel = document.getElementById("advBookType");
  sel.innerHTML = '<option value="">ทุกชนิด</option>';
  state.bookTypes.forEach((t) => {
    sel.innerHTML += `<option value="${esc(t.name)}">${esc(t.name)} (${t.book_count})</option>`;
  });
}

async function loadTop5() {
  state.top5 = await api("/api/books?tab=top5");
  renderTop5();
}

async function loadPlugins() {
  state.plugins = await api("/api/plugins");
  renderSidebarPlugins();
}

async function loadBookmarks() {
  if (!state.user) return;
  state.bookmarks = await api("/api/bookmarks");
}

async function loadMyBorrows() {
  if (!state.user) return;
  state.myBorrows = await api("/api/borrows/my");
}

async function loadBooks() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set("q", state.filters.q);
  if (state.filters.categoryId) params.set("category_id", state.filters.categoryId);
  if (state.filters.bookType) params.set("book_type", state.filters.bookType);
  if (state.filters.availableOnly) params.set("available_only", "1");

  const hasFilter =
    state.filters.q ||
    state.filters.categoryId ||
    state.filters.bookType ||
    state.filters.availableOnly;
  params.set("tab", hasFilter ? "all" : state.tab);

  state.books = await api(`/api/books?${params.toString()}`);
}

function renderUserSidebar() {
  const box = document.getElementById("userSidebarBody");
  if (!state.user) {
    box.innerHTML = `
      <form class="login-form" onsubmit="handleLogin(event)">
        <div style="font-weight:700;margin-bottom:4px;">เข้าสู่ระบบสมาชิก</div>
        <label>Username</label>
        <input type="text" id="loginUser" placeholder="เช่น student01 หรือ admin" required>
        <label>Password</label>
        <input type="password" id="loginPass" placeholder="รหัสผ่าน" required>
        <div class="login-actions">
          <button type="submit" class="btn-primary">เข้าสู่ระบบ</button>
        </div>
        <div class="login-links">
          <a href="#" onclick="openRegisterModal(event)">สมัครสมาชิก</a>
          <span>|</span>
          <a href="#" onclick="openForgotModal(event)">ลืมรหัสผ่าน</a>
        </div>
      </form>
    `;
    return;
  }

  const activeCount = state.myBorrows.filter((b) => b.status !== "returned").length;
  box.innerHTML = `
    <div class="user-logged-box">
      <div class="user-badge">${state.user.role === "admin" ? "🛡 ผู้ดูแลระบบ (Admin)" : "🎓 สมาชิก / นักศึกษา"}</div>
      <div><strong>${esc(state.user.full_name)}</strong></div>
      <div style="color:#6b7280;font-size:12px;">@${esc(state.user.username)} • รหัส ${esc(state.user.student_id || "-")}</div>
      <div style="margin:8px 0;padding:6px 8px;background:#f9fafb;border-radius:4px;font-size:12px;">
        กำลังยืมอยู่: <strong>${activeCount}</strong> เล่ม<br>
        รายการบันทึก: <strong>${state.bookmarks.length}</strong> เล่ม
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${state.user.role === "admin" ? '<a href="/admin" class="btn-primary" style="text-align:center;">เปิดหน้าหลังบ้าน Admin</a>' : ""}
        <button type="button" class="btn-secondary" onclick="navigateTo('borrows')">ดูรายการยืม-คืน</button>
        <button type="button" class="btn-secondary" onclick="handleLogout()">ออกจากระบบ</button>
      </div>
    </div>
  `;
}

function renderCategories() {
  const ul = document.getElementById("categoryList");
  const totalCount = state.categories.reduce((sum, c) => sum + c.book_count, 0);
  let html = `
    <li>
      <button type="button" class="${!state.filters.categoryId ? "active" : ""}" onclick="filterByCategory('', '')">
        <span>▸ ทั้งหมด</span>
        <span class="count">(${totalCount})</span>
      </button>
    </li>
  `;
  state.categories.forEach((c) => {
    const label = state.lang === "en" && c.name_en ? c.name_en : c.name_th;
    const isAct = String(state.filters.categoryId) === String(c.id);
    html += `
      <li>
        <button type="button" class="${isAct ? "active" : ""}" onclick="filterByCategory('${c.id}', '${esc(c.name_th)}')">
          <span>▸ ${esc(label)}</span>
          <span class="count">(${c.book_count})</span>
        </button>
      </li>
    `;
  });
  ul.innerHTML = html;
}

function renderBookTypes() {
  const ul = document.getElementById("bookTypeList");
  let html = "";
  state.bookTypes.forEach((t) => {
    const isAct = state.filters.bookType === t.name;
    html += `
      <li>
        <button type="button" class="${isAct ? "active" : ""}" onclick="filterByBookType('${esc(t.name)}')">
          <span>▸ ${esc(t.name)}</span>
          <span class="count">(${t.book_count})</span>
        </button>
      </li>
    `;
  });
  ul.innerHTML = html;
}

function renderTop5() {
  const el = document.getElementById("top5List");
  el.innerHTML = state.top5
    .map(
      (b) => `
      <div class="top5-item" onclick="openBookModal(${b.id})">
        <img src="${esc(b.cover_url)}" alt="${esc(b.title)}">
        <div class="top5-info">
          <div class="top5-title">${esc(b.title)}</div>
          <div style="color:#4b5563;">${esc(b.publisher || b.author)}</div>
          <div style="color:#6b7280;">เปิดดู ${b.view_count} ครั้ง</div>
        </div>
      </div>
    `
    )
    .join("");
}

function renderSidebarPlugins() {
  const el = document.getElementById("sidebarPlugins");
  const items = state.plugins.slice(0, 3);
  if (!items.length) {
    el.innerHTML = "<div style='color:#6b7280;font-size:12px;'>ยังไม่มีปลั๊กอิน</div>";
    return;
  }
  el.innerHTML =
    items
      .map(
        (p) => `
      <div class="plugin-mini-item">
        <div>
          <div style="font-weight:700;color:#111827;">${esc(p.name)}</div>
          <div style="font-size:11px;color:#6b7280;">${esc(p.version)} • ${esc(p.file_size)}</div>
        </div>
        <a class="btn-sm borrow" href="/api/plugins/${p.id}/download">โหลด</a>
      </div>
    `
      )
      .join("") +
    `<button type="button" class="btn-secondary" style="width:100%;margin-top:8px;" onclick="navigateTo('plugins')">ดูปลั๊กอินทั้งหมด (${state.plugins.length})</button>`;
}

function navigateTo(view) {
  state.view = view;
  document.querySelectorAll("#mainNav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  renderMainArea();
}

async function filterByCategory(catId, label) {
  state.filters.categoryId = catId;
  state.filters.categoryLabel = label;
  state.view = "home";
  document.querySelectorAll("#mainNav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === "home");
  });
  await loadBooks();
  renderCategories();
  renderMainArea();
}

async function filterByBookType(typeName) {
  state.filters.bookType = state.filters.bookType === typeName ? "" : typeName;
  state.view = "home";
  await loadBooks();
  renderBookTypes();
  renderMainArea();
}

async function switchTab(tab) {
  state.tab = tab;
  await loadBooks();
  renderMainArea();
}

async function clearFilters() {
  state.filters = { q: "", categoryId: "", categoryLabel: "", bookType: "", availableOnly: false };
  document.getElementById("searchInput").value = "";
  document.getElementById("advCategory").value = "";
  document.getElementById("advBookType").value = "";
  document.getElementById("advAvailableOnly").checked = false;
  await loadBooks();
  renderCategories();
  renderBookTypes();
  renderMainArea();
}

function renderMainArea() {
  const main = document.getElementById("mainArea");
  if (state.view === "home") {
    renderHomeBooks(main);
  } else if (state.view === "bookmarks") {
    renderBookmarksView(main);
  } else if (state.view === "borrows") {
    renderBorrowsView(main);
  } else if (state.view === "profile") {
    renderProfileView(main);
  } else if (state.view === "plugins") {
    renderPluginsView(main);
  } else if (state.view === "guide") {
    renderGuideView(main);
  } else if (state.view === "contact") {
    renderContactView(main);
  }
}

function renderHomeBooks(main) {
  const t = I18N[state.lang];
  const bookmarkedIds = new Set(state.bookmarks.map((b) => b.id));
  const activeFilterTexts = [];
  if (state.filters.q) activeFilterTexts.push(`คำค้น: "${state.filters.q}"`);
  if (state.filters.categoryLabel) activeFilterTexts.push(`หมวด: ${state.filters.categoryLabel}`);
  if (state.filters.bookType) activeFilterTexts.push(`ชนิด: ${state.filters.bookType}`);
  if (state.filters.availableOnly) activeFilterTexts.push("เฉพาะเล่มที่ว่าง");

  let html = `
    <div class="section-tabs">
      <button type="button" class="${state.tab === "recommended" ? "active" : ""}" onclick="switchTab('recommended')">${t.tab_recommended}</button>
      <span style="color:#d1d5db;">|</span>
      <button type="button" class="${state.tab === "new" ? "active" : ""}" onclick="switchTab('new')">${t.tab_new}</button>
      <span style="color:#d1d5db;">|</span>
      <button type="button" class="${state.tab === "all" ? "active" : ""}" onclick="switchTab('all')">${t.tab_all}</button>
      ${
        activeFilterTexts.length
          ? `<span class="filter-chip">${esc(activeFilterTexts.join(" • "))} <button type="button" onclick="clearFilters()">✕</button></span>`
          : ""
      }
    </div>
  `;

  if (!state.books.length) {
    html += `<div class="panel-box"><p>ไม่พบหนังสือที่ตรงกับเงื่อนไขการค้นหา</p><button class="btn-secondary" onclick="clearFilters()">แสดงหนังสือทั้งหมด</button></div>`;
    main.innerHTML = html;
    return;
  }

  html += `<div class="books-grid">`;
  state.books.forEach((b) => {
    const avail = b.available_copies > 0;
    const isSaved = bookmarkedIds.has(b.id);
    html += `
      <article class="book-card">
        <img class="book-cover" src="${esc(b.cover_url)}" alt="${esc(b.title)}" onclick="openBookModal(${b.id})">
        <div class="book-meta">
          <h3 class="book-title" onclick="openBookModal(${b.id})">${esc(b.title)}</h3>
          <div class="book-line">ผู้แต่ง: ${esc(b.author || "-")}</div>
          <div class="book-line">สำนักพิมพ์: ${esc(b.publisher || "-")}</div>
          <div class="book-line">${esc(b.category_name_th)} • ${esc(b.book_type)}</div>
          <div class="book-status-row">
            <span class="status-pill ${avail ? "status-available" : "status-empty"}">
              ${avail ? `ว่าง ${b.available_copies}/${b.total_copies} เล่ม` : "ถูกยืมหมดแล้ว"}
            </span>
          </div>
          <div class="book-card-actions">
            <button type="button" class="btn-sm borrow" ${!avail ? "disabled" : ""} onclick="borrowBook(${b.id})">ยืมหนังสือ</button>
            <button type="button" class="btn-sm" onclick="toggleBookmark(${b.id})">${isSaved ? "★ บันทึกแล้ว" : "☆ บันทึก"}</button>
            <button type="button" class="btn-sm" onclick="openBookModal(${b.id})">รายละเอียด</button>
          </div>
        </div>
      </article>
    `;
  });
  html += `</div>`;
  main.innerHTML = html;
}

function renderBookmarksView(main) {
  if (!state.user) {
    main.innerHTML = `<div class="panel-box"><h2>รายการบันทึก</h2><p>กรุณาเข้าสู่ระบบด้านซ้ายมือเพื่อดูหนังสือที่คุณบันทึกไว้</p></div>`;
    return;
  }
  if (!state.bookmarks.length) {
    main.innerHTML = `<div class="panel-box"><h2>รายการบันทึก</h2><p>ยังไม่มีหนังสือในรายการบันทึก</p></div>`;
    return;
  }
  main.innerHTML = `
    <div class="panel-box">
      <h2>รายการบันทึกของคุณ (${state.bookmarks.length} เล่ม)</h2>
      <div class="books-grid">
        ${state.bookmarks
          .map(
            (b) => `
          <article class="book-card">
            <img class="book-cover" src="${esc(b.cover_url)}" onclick="openBookModal(${b.id})">
            <div class="book-meta">
              <h3 class="book-title" onclick="openBookModal(${b.id})">${esc(b.title)}</h3>
              <div class="book-line">${esc(b.author)}</div>
              <div class="book-line">${esc(b.category_name_th)}</div>
              <div class="book-card-actions">
                <button class="btn-sm borrow" ${b.available_copies <= 0 ? "disabled" : ""} onclick="borrowBook(${b.id})">ยืมหนังสือ</button>
                <button class="btn-sm" onclick="toggleBookmark(${b.id})">นำออก</button>
              </div>
            </div>
          </article>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderBorrowsView(main) {
  if (!state.user) {
    main.innerHTML = `<div class="panel-box"><h2>รายการยืมหนังสือ</h2><p>กรุณาเข้าสู่ระบบเพื่อดูประวัติและกำหนดคืนหนังสือ</p></div>`;
    return;
  }
  if (!state.myBorrows.length) {
    main.innerHTML = `<div class="panel-box"><h2>รายการยืมหนังสือ</h2><p>คุณยังไม่มีประวัติการยืมหนังสือ</p></div>`;
    return;
  }
  const statusMap = {
    borrowed: '<span class="status-pill" style="background:#dbeafe;color:#1e40af;">กำลังยืม</span>',
    overdue: '<span class="status-pill status-empty">เกินกำหนดคืน</span>',
    returned: '<span class="status-pill status-available">คืนแล้ว</span>',
  };
  main.innerHTML = `
    <div class="panel-box">
      <h2>รายการยืม-คืนหนังสือของคุณ</h2>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>หนังสือ</th>
              <th>วันที่ยืม</th>
              <th>กำหนดคืน</th>
              <th>สถานะ</th>
              <th>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${state.myBorrows
              .map(
                (br) => `
              <tr>
                <td>
                  <strong>${esc(br.title)}</strong><br>
                  <span style="font-size:12px;color:#6b7280;">${esc(br.author)}</span>
                </td>
                <td>${esc(br.borrowed_at)}</td>
                <td>${esc(br.due_date)}</td>
                <td>${statusMap[br.status] || esc(br.status)}</td>
                <td>
                  ${
                    br.status !== "returned"
                      ? `<button class="btn-sm borrow" onclick="returnMyBook(${br.id})">คืนหนังสือ</button>`
                      : `<span style="color:#6b7280;font-size:12px;">คืนเมื่อ ${esc(br.returned_at || "-")}</span>`
                  }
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

function renderProfileView(main) {
  if (!state.user) {
    main.innerHTML = `<div class="panel-box"><h2>ข้อมูลส่วนตัว</h2><p>กรุณาเข้าสู่ระบบก่อนแก้ไขข้อมูลส่วนตัวหรือเปลี่ยนรหัสผ่าน</p></div>`;
    return;
  }
  const u = state.user;
  main.innerHTML = `
    <div class="panel-box" style="margin-bottom:14px;">
      <h2>ข้อมูลส่วนตัว (@${esc(u.username)})</h2>
      <form class="form-grid" onsubmit="handleUpdateProfile(event)">
        <div class="form-field">
          <label>ชื่อ-นามสกุล</label>
          <input type="text" id="profFullName" value="${esc(u.full_name)}" required>
        </div>
        <div class="form-field">
          <label>รหัสนักศึกษา / บุคลากร</label>
          <input type="text" id="profStudentId" value="${esc(u.student_id)}">
        </div>
        <div class="form-field">
          <label>คณะ / หน่วยงาน</label>
          <input type="text" id="profFaculty" value="${esc(u.faculty)}">
        </div>
        <div class="form-field">
          <label>อีเมล</label>
          <input type="email" id="profEmail" value="${esc(u.email)}">
        </div>
        <div>
          <button type="submit" class="btn-primary">บันทึกข้อมูลส่วนตัว</button>
        </div>
      </form>
    </div>

    <div class="panel-box">
      <h2>เปลี่ยนรหัสผ่าน</h2>
      <form class="form-grid" onsubmit="handleChangePassword(event)">
        <div class="form-field">
          <label>รหัสผ่านเดิม</label>
          <input type="password" id="oldPassword" required>
        </div>
        <div class="form-field">
          <label>รหัสผ่านใหม่</label>
          <input type="password" id="newPassword" minlength="4" required>
        </div>
        <div>
          <button type="submit" class="btn-primary">อัปเดตรหัสผ่าน</button>
        </div>
      </form>
    </div>
  `;
}

function renderPluginsView(main) {
  main.innerHTML = `
    <div class="panel-box">
      <h2>ปลั๊กอิน &amp; เครื่องมือดาวน์โหลด (Plugins &amp; Extensions)</h2>
      <p style="color:#4b5563;">ดาวน์โหลดปลั๊กอินเสริมสำหรับอ่าน E-Book, จัดทำบรรณานุกรม หรือไฟล์สำหรับนักพัฒนาใน VS Code (แอดมินสามารถอัปโหลดปลั๊กอินเพิ่มได้จากระบบหลังบ้าน)</p>
      <div class="plugins-grid">
        ${state.plugins
          .map(
            (p) => `
          <div class="plugin-card">
            <div class="plugin-card-head">
              <div>
                <strong style="font-size:15px;color:var(--primary);">${esc(p.name)}</strong>
                <div style="font-size:12px;color:#6b7280;">เวอร์ชัน ${esc(p.version)} • ขนาด ${esc(p.file_size)}</div>
              </div>
              <span class="plugin-badge">${esc(p.category)}</span>
            </div>
            <p style="margin:0;font-size:13px;color:#374151;">${esc(p.description)}</p>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:8px;">
              <span style="font-size:12px;color:#6b7280;">ดาวน์โหลดแล้ว ${p.download_count} ครั้ง</span>
              <a class="btn-primary" href="/api/plugins/${p.id}/download" onclick="setTimeout(loadPlugins, 600)">⬇ ดาวน์โหลด</a>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderGuideView(main) {
  main.innerHTML = `
    <div class="panel-box">
      <h2>คู่มือการใช้งานระบบหอสมุดมหาวิทยาลัย</h2>
      <ol style="line-height:1.8;">
        <li><strong>เข้าสู่ระบบ / สมัครสมาชิก:</strong> กรอก Username และ Password ที่กล่อง <em>ระบบผู้ใช้</em> ด้านซ้ายมือ (บัญชีทดลอง: <code>student01 / 123456</code> หรือ <code>admin / admin1234</code>)</li>
        <li><strong>ค้นหาและยืมหนังสือ:</strong> ค้นหาจากช่องด้านบน เลือกหมวดหมู่ หรือกดปุ่ม <strong>ยืมหนังสือ</strong> ระบบจะหักจำนวนคงเหลือในฐานข้อมูล SQLite และคำนวณวันครบกำหนดคืนให้อัตโนมัติ</li>
        <li><strong>คืนหนังสือ:</strong> ไปที่เมนู <strong>รายการยืมหนังสือ</strong> แล้วกดปุ่ม <strong>คืนหนังสือ</strong> หรือให้เจ้าหน้าที่กดรับคืนจากระบบหลังบ้าน</li>
        <li><strong>ดาวน์โหลดปลั๊กอิน:</strong> เลือกเมนู <strong>ดาวน์โหลด / ปลั๊กอิน</strong> เพื่อโหลดตัวอ่านออฟไลน์, สคริปต์ทำบรรณานุกรม หรือ Snippets สำหรับ VS Code</li>
        <li><strong>การแก้ไขและปรับแต่งใน VS Code:</strong> เปิดโฟลเดอร์โปรเจกต์นี้ใน VS Code แล้วกด <code>F5</code> เพื่อรันเซิร์ฟเวอร์ หรือเข้าไปที่ <a href="/admin">หลังบ้านแอดมิน</a> เพื่อเพิ่มหนังสือ อัปโหลดรูปปก จัดการรหัสล็อกอิน และตั้งค่าสี/ชื่อเว็บได้ทันที</li>
      </ol>
    </div>
  `;
}

function renderContactView(main) {
  const s = state.settings;
  main.innerHTML = `
    <div class="panel-box">
      <h2>ติดต่อเรา - ${esc(s.university_name_th || "สำนักหอสมุดมหาวิทยาลัย")}</h2>
      <p><strong>ที่อยู่:</strong> ${esc(s.contact_address || "-")}</p>
      <p><strong>โทรศัพท์:</strong> ${esc(s.contact_phone || "-")}</p>
      <p><strong>อีเมล:</strong> ${esc(s.contact_email || "-")}</p>
      <p style="color:#6b7280;font-size:13px;">หากลืมรหัสผ่านหรือต้องการเพิ่มสิทธิ์เจ้าหน้าที่ กรุณาติดต่อผู้ดูแลระบบหอสมุด หรือจัดการผ่านหน้า <a href="/admin">Admin Backend</a></p>
    </div>
  `;
}

// -------- Actions --------

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById("loginUser").value.trim();
  const password = document.getElementById("loginPass").value;
  try {
    await api("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    showToast("เข้าสู่ระบบสำเร็จ");
    await loadMe();
    renderUserSidebar();
    renderMainArea();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  state.user = null;
  state.bookmarks = [];
  state.myBorrows = [];
  showToast("ออกจากระบบแล้ว");
  renderUserSidebar();
  renderMainArea();
}

async function borrowBook(bookId) {
  if (!state.user) {
    showToast("กรุณาเข้าสู่ระบบก่อนยืมหนังสือ", "error");
    return;
  }
  try {
    const res = await api("/api/borrows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book_id: bookId }),
    });
    showToast(res.message);
    await Promise.all([loadBooks(), loadMyBorrows()]);
    renderUserSidebar();
    renderMainArea();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function returnMyBook(borrowId) {
  try {
    const res = await api(`/api/borrows/${borrowId}/return`, { method: "POST" });
    showToast(res.message);
    await Promise.all([loadBooks(), loadMyBorrows()]);
    renderUserSidebar();
    renderMainArea();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function toggleBookmark(bookId) {
  if (!state.user) {
    showToast("กรุณาเข้าสู่ระบบก่อนบันทึกรายการ", "error");
    return;
  }
  try {
    const res = await api("/api/bookmarks/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book_id: bookId }),
    });
    showToast(res.message);
    await loadBookmarks();
    renderUserSidebar();
    renderMainArea();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  try {
    const res = await api("/api/auth/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: document.getElementById("profFullName").value,
        student_id: document.getElementById("profStudentId").value,
        faculty: document.getElementById("profFaculty").value,
        email: document.getElementById("profEmail").value,
      }),
    });
    state.user = res.user;
    showToast(res.message);
    renderUserSidebar();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleChangePassword(e) {
  e.preventDefault();
  try {
    const res = await api("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        old_password: document.getElementById("oldPassword").value,
        new_password: document.getElementById("newPassword").value,
      }),
    });
    showToast(res.message);
    e.target.reset();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// -------- Modals --------

function openModal(html) {
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalBackdrop").classList.add("open");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.remove("open");
}

async function openBookModal(bookId) {
  try {
    const b = await api(`/api/books/${bookId}?track=1`);
    loadTop5();
    const avail = b.available_copies > 0;
    openModal(`
      <div style="display:flex;gap:16px;flex-wrap:wrap;">
        <img src="${esc(b.cover_url)}" style="width:130px;height:180px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;">
        <div style="flex:1;min-width:220px;">
          <h2 style="margin:0 0 8px;color:var(--primary);font-size:19px;">${esc(b.title)}</h2>
          <p style="margin:4px 0;"><strong>ผู้แต่ง:</strong> ${esc(b.author || "-")}</p>
          <p style="margin:4px 0;"><strong>สำนักพิมพ์:</strong> ${esc(b.publisher || "-")}</p>
          <p style="margin:4px 0;"><strong>ISBN:</strong> ${esc(b.isbn || "-")}</p>
          <p style="margin:4px 0;"><strong>หมวดหมู่:</strong> ${esc(b.category_name_th)} (${esc(b.book_type)})</p>
          <p style="margin:4px 0;"><strong>สถานะ:</strong>
            <span class="status-pill ${avail ? "status-available" : "status-empty"}">
              ${avail ? `ว่าง ${b.available_copies} / ${b.total_copies} เล่ม` : "ถูกยืมหมดแล้ว"}
            </span>
          </p>
          <p style="margin:4px 0;font-size:12px;color:#6b7280;">เปิดดู ${b.view_count} ครั้ง</p>
        </div>
      </div>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid #e5e7eb;">
        <strong>เรื่องย่อ / รายละเอียด:</strong>
        <p style="color:#374151;margin-top:4px;">${esc(b.description || "ไม่มีคำอธิบายเพิ่มเติม")}</p>
      </div>
      <div style="display:flex;gap:8px;margin-top:14px;">
        <button class="btn-primary" ${!avail ? "disabled" : ""} onclick="borrowBook(${b.id});closeModal();">ยืมหนังสือเล่มนี้</button>
        <button class="btn-secondary" onclick="toggleBookmark(${b.id})">บันทึกหนังสือ</button>
      </div>
    `);
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openRegisterModal(e) {
  if (e) e.preventDefault();
  openModal(`
    <h2 style="margin-top:0;color:var(--primary);">สมัครสมาชิกหอสมุดมหาวิทยาลัย</h2>
    <form class="form-grid" onsubmit="handleRegister(event)">
      <div class="form-field"><label>ชื่อผู้ใช้ (Username) *</label><input type="text" id="regUser" minlength="3" required></div>
      <div class="form-field"><label>รหัสผ่าน (Password) *</label><input type="password" id="regPass" minlength="4" required></div>
      <div class="form-field"><label>ชื่อ-นามสกุล *</label><input type="text" id="regName" required></div>
      <div class="form-field"><label>รหัสนักศึกษา</label><input type="text" id="regSid" placeholder="เช่น 67010099"></div>
      <div class="form-field"><label>คณะ / สาขาวิชา</label><input type="text" id="regFaculty"></div>
      <div class="form-field"><label>อีเมล</label><input type="email" id="regEmail"></div>
      <button type="submit" class="btn-primary">ยืนยันการสมัครสมาชิก</button>
    </form>
  `);
}

async function handleRegister(e) {
  e.preventDefault();
  try {
    await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("regUser").value.trim(),
        password: document.getElementById("regPass").value,
        full_name: document.getElementById("regName").value.trim(),
        student_id: document.getElementById("regSid").value.trim(),
        faculty: document.getElementById("regFaculty").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
      }),
    });
    closeModal();
    showToast("สมัครสมาชิกและเข้าสู่ระบบสำเร็จ!");
    await loadMe();
    renderUserSidebar();
    renderMainArea();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openForgotModal(e) {
  if (e) e.preventDefault();
  openModal(`
    <h2 style="margin-top:0;color:var(--primary);">ลืมรหัสผ่าน?</h2>
    <p>เพื่อความปลอดภัยของข้อมูลนักศึกษา หากลืมรหัสผ่าน สามารถแจ้งเจ้าหน้าที่บรรณารักษ์ให้ช่วยรีเซ็ตรหัสผ่านได้ที่เมนู <strong>หลังบ้านแอดมิน &gt; จัดการผู้ใช้ &amp; รหัสผ่าน</strong></p>
    <p style="font-size:13px;color:#4b5563;">ติดต่อ: ${esc(state.settings.contact_email || "library@university.ac.th")} | ${esc(state.settings.contact_phone || "")}</p>
    <button class="btn-primary" onclick="closeModal()">ตกลง</button>
  `);
}

// -------- Event Bindings --------

document.querySelectorAll("#mainNav button").forEach((btn) => {
  btn.addEventListener("click", () => navigateTo(btn.dataset.view));
});

document.getElementById("searchBtn").addEventListener("click", async () => {
  state.filters.q = document.getElementById("searchInput").value.trim();
  state.view = "home";
  await loadBooks();
  renderMainArea();
});

document.getElementById("searchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    document.getElementById("searchBtn").click();
  }
});

document.getElementById("advSearchToggle").addEventListener("click", () => {
  document.getElementById("advSearchPanel").classList.toggle("open");
});

document.getElementById("advApplyBtn").addEventListener("click", async () => {
  const catSel = document.getElementById("advCategory");
  state.filters.categoryId = catSel.value;
  state.filters.categoryLabel = catSel.value ? catSel.options[catSel.selectedIndex].text.split(" (")[0] : "";
  state.filters.bookType = document.getElementById("advBookType").value;
  state.filters.availableOnly = document.getElementById("advAvailableOnly").checked;
  state.filters.q = document.getElementById("searchInput").value.trim();
  state.view = "home";
  await loadBooks();
  renderCategories();
  renderBookTypes();
  renderMainArea();
});

document.getElementById("advResetBtn").addEventListener("click", clearFilters);

document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

initApp();
