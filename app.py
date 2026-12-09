import os
import secrets
from datetime import datetime, timedelta
from functools import wraps
from pathlib import Path
from typing import Optional

from flask import (
    Flask,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    session,
)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

from db import BASE_DIR, DATABASE_DIR, get_db, init_db

UPLOAD_DIR = BASE_DIR / "uploads"
COVERS_UPLOAD_DIR = UPLOAD_DIR / "covers"
PLUGINS_UPLOAD_DIR = UPLOAD_DIR / "plugins"

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}
PLUGIN_EXTENSIONS = {".zip", ".js", ".json", ".html", ".txt", ".pdf", ".code-snippets", ".vsix", ".md"}

BOOK_TYPES = [
    "หนังสือเผยแพร่",
    "หนังสือลิขสิทธิ์สำนักพิมพ์",
    "หนังสือหายาก",
    "หนังสือต่างประเทศ",
]


def _load_or_create_secret_key() -> str:
    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    key_file = DATABASE_DIR / ".secret_key"
    if key_file.exists():
        return key_file.read_text(encoding="utf-8").strip()
    new_key = secrets.token_hex(32)
    key_file.write_text(new_key, encoding="utf-8")
    return new_key


app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY") or _load_or_create_secret_key()
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024  # 25 MB max upload

COVERS_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
PLUGINS_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
init_db()


def _current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    conn = get_db()
    user = conn.execute(
        """
        SELECT id, username, full_name, student_id, faculty, email, role, is_active, created_at
        FROM users WHERE id = ?
        """,
        (user_id,),
    ).fetchone()
    conn.close()
    if not user or not user["is_active"]:
        session.pop("user_id", None)
        return None
    return dict(user)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if not user:
            return jsonify({"error": "กรุณาเข้าสู่ระบบก่อนดำเนินการ"}), 401
        return fn(user, *args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if not user:
            return jsonify({"error": "กรุณาเข้าสู่ระบบผู้ดูแลระบบ"}), 401
        if user["role"] != "admin":
            return jsonify({"error": "สิทธิ์ไม่เพียงพอ (ต้องเป็นผู้ดูแลระบบเท่านั้น)"}), 403
        return fn(user, *args, **kwargs)

    return wrapper


def _save_upload(file_storage, target_dir: Path, allowed_exts: set, url_prefix: str) -> Optional[str]:
    if not file_storage or not file_storage.filename:
        return None
    orig_name = secure_filename(file_storage.filename)
    ext = Path(file_storage.filename).suffix.lower()
    if ext not in allowed_exts:
        raise ValueError(f"ไม่รองรับนามสกุลไฟล์ {ext}")
    stem = Path(orig_name).stem or "file"
    unique_name = f"{stem}_{secrets.token_hex(4)}{ext}"
    target_path = target_dir / unique_name
    file_storage.save(target_path)
    return f"{url_prefix}/{unique_name}"


def _format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.1f} MB"


def _sync_overdue_borrows(conn) -> None:
    today = datetime.now().strftime("%Y-%m-%d")
    conn.execute(
        "UPDATE borrows SET status = 'overdue' WHERE status = 'borrowed' AND date(due_date) < date(?)",
        (today,),
    )


# ---------------- Page Routes ----------------

@app.route("/")
def index_page():
    return render_template("index.html")


@app.route("/admin")
def admin_page():
    return render_template("admin.html")


@app.route("/uploads/<subdir>/<path:filename>")
def serve_upload(subdir: str, filename: str):
    if subdir not in {"covers", "plugins"}:
        return jsonify({"error": "Not found"}), 404
    return send_from_directory(UPLOAD_DIR / subdir, filename)


# ---------------- Auth & User Profile API ----------------

@app.route("/api/auth/me", methods=["GET"])
def api_me():
    return jsonify({"user": _current_user()})


@app.route("/api/auth/login", methods=["POST"])
def api_login():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    if not username or not password:
        return jsonify({"error": "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน"}), 400

    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"}), 401
    if not user["is_active"]:
        return jsonify({"error": "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ"}), 403

    session["user_id"] = user["id"]
    return jsonify(
        {
            "message": "เข้าสู่ระบบสำเร็จ",
            "user": {
                "id": user["id"],
                "username": user["username"],
                "full_name": user["full_name"],
                "student_id": user["student_id"],
                "faculty": user["faculty"],
                "email": user["email"],
                "role": user["role"],
            },
        }
    )


@app.route("/api/auth/register", methods=["POST"])
def api_register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()
    student_id = (data.get("student_id") or "").strip()
    faculty = (data.get("faculty") or "").strip()
    email = (data.get("email") or "").strip()

    if len(username) < 3 or len(password) < 4 or not full_name:
        return jsonify({"error": "กรุณากรอกชื่อผู้ใช้ (>=3 ตัว), รหัสผ่าน (>=4 ตัว) และชื่อ-นามสกุล"}), 400

    conn = get_db()
    if conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone():
        conn.close()
        return jsonify({"error": "ชื่อผู้ใช้นี้ถูกใช้งานแล้ว"}), 409

    cur = conn.execute(
        """
        INSERT INTO users (username, password_hash, full_name, student_id, faculty, email, role, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 'member', 1)
        """,
        (username, generate_password_hash(password), full_name, student_id, faculty, email),
    )
    conn.commit()
    user_id = cur.lastrowid
    conn.close()

    session["user_id"] = user_id
    return jsonify({"message": "สมัครสมาชิกสำเร็จ", "user_id": user_id}), 201


@app.route("/api/auth/logout", methods=["POST"])
def api_logout():
    session.pop("user_id", None)
    return jsonify({"message": "ออกจากระบบเรียบร้อย"})


@app.route("/api/auth/profile", methods=["PUT"])
@login_required
def api_update_profile(user):
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or user["full_name"]).strip()
    student_id = (data.get("student_id") or "").strip()
    faculty = (data.get("faculty") or "").strip()
    email = (data.get("email") or "").strip()

    conn = get_db()
    conn.execute(
        "UPDATE users SET full_name = ?, student_id = ?, faculty = ?, email = ? WHERE id = ?",
        (full_name, student_id, faculty, email, user["id"]),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "บันทึกข้อมูลส่วนตัวสำเร็จ", "user": _current_user()})


@app.route("/api/auth/change-password", methods=["POST"])
@login_required
def api_change_password(user):
    data = request.get_json(silent=True) or {}
    old_pw = data.get("old_password") or ""
    new_pw = data.get("new_password") or ""
    if len(new_pw) < 4:
        return jsonify({"error": "รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร"}), 400

    conn = get_db()
    row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
    if not check_password_hash(row["password_hash"], old_pw):
        conn.close()
        return jsonify({"error": "รหัสผ่านเดิมไม่ถูกต้อง"}), 400

    conn.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (generate_password_hash(new_pw), user["id"]),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "เปลี่ยนรหัสผ่านสำเร็จ"})


# ---------------- Public Catalog & Settings API ----------------

@app.route("/api/settings", methods=["GET"])
def api_get_settings():
    conn = get_db()
    rows = conn.execute("SELECT key, value FROM site_settings").fetchall()
    conn.close()
    return jsonify({r["key"]: r["value"] for r in rows})


@app.route("/api/categories", methods=["GET"])
def api_get_categories():
    conn = get_db()
    rows = conn.execute(
        """
        SELECT c.id, c.name_th, c.name_en, c.sort_order, COUNT(b.id) AS book_count
        FROM categories c
        LEFT JOIN books b ON b.category_id = c.id
        GROUP BY c.id
        ORDER BY c.sort_order ASC, c.id ASC
        """
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/book-types", methods=["GET"])
def api_get_book_types():
    conn = get_db()
    rows = conn.execute(
        "SELECT book_type, COUNT(*) AS book_count FROM books GROUP BY book_type"
    ).fetchall()
    conn.close()
    counts = {r["book_type"]: r["book_count"] for r in rows}
    return jsonify([{"name": t, "book_count": counts.get(t, 0)} for t in BOOK_TYPES])


@app.route("/api/books", methods=["GET"])
def api_get_books():
    q = (request.args.get("q") or "").strip()
    category_id = request.args.get("category_id")
    book_type = (request.args.get("book_type") or "").strip()
    tab = (request.args.get("tab") or "all").strip()
    available_only = request.args.get("available_only") == "1"

    sql = """
        SELECT b.*, COALESCE(c.name_th, 'ทั่วไป') AS category_name_th,
               COALESCE(c.name_en, 'General') AS category_name_en
        FROM books b
        LEFT JOIN categories c ON b.category_id = c.id
        WHERE 1=1
    """
    params = []

    if q:
        like_q = f"%{q}%"
        sql += " AND (b.title LIKE ? OR b.author LIKE ? OR b.publisher LIKE ? OR b.isbn LIKE ?)"
        params.extend([like_q, like_q, like_q, like_q])
    if category_id:
        sql += " AND b.category_id = ?"
        params.append(category_id)
    if book_type:
        sql += " AND b.book_type = ?"
        params.append(book_type)
    if available_only:
        sql += " AND b.available_copies > 0"

    if tab == "recommended":
        sql += " AND b.is_recommended = 1 ORDER BY b.view_count DESC, b.id DESC"
    elif tab == "new":
        sql += " AND b.is_new = 1 ORDER BY b.id DESC"
    elif tab == "top5":
        sql += " ORDER BY b.view_count DESC LIMIT 5"
    else:
        sql += " ORDER BY b.id DESC"

    conn = get_db()
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/books/<int:book_id>", methods=["GET"])
def api_get_book_detail(book_id: int):
    track = request.args.get("track") == "1"
    conn = get_db()
    if track:
        conn.execute("UPDATE books SET view_count = view_count + 1 WHERE id = ?", (book_id,))
        conn.commit()
    row = conn.execute(
        """
        SELECT b.*, COALESCE(c.name_th, 'ทั่วไป') AS category_name_th,
               COALESCE(c.name_en, 'General') AS category_name_en
        FROM books b
        LEFT JOIN categories c ON b.category_id = c.id
        WHERE b.id = ?
        """,
        (book_id,),
    ).fetchone()
    conn.close()
    if not row:
        return jsonify({"error": "ไม่พบหนังสือที่ต้องการ"}), 404
    return jsonify(dict(row))


# ---------------- Borrowing & Bookmarks API ----------------

@app.route("/api/borrows/my", methods=["GET"])
@login_required
def api_my_borrows(user):
    conn = get_db()
    _sync_overdue_borrows(conn)
    conn.commit()
    rows = conn.execute(
        """
        SELECT br.*, b.title, b.author, b.publisher, b.cover_url, b.isbn
        FROM borrows br
        JOIN books b ON br.book_id = b.id
        WHERE br.user_id = ?
        ORDER BY CASE WHEN br.status IN ('borrowed', 'overdue') THEN 0 ELSE 1 END, br.id DESC
        """,
        (user["id"],),
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/borrows", methods=["POST"])
@login_required
def api_borrow_book(user):
    data = request.get_json(silent=True) or {}
    book_id = data.get("book_id")
    if not book_id:
        return jsonify({"error": "กรุณาระบุหนังสือที่ต้องการยืม"}), 400

    conn = get_db()
    try:
        book = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not book:
            return jsonify({"error": "ไม่พบหนังสือในระบบ"}), 404
        if book["available_copies"] <= 0:
            return jsonify({"error": "หนังสือเล่มนี้ถูกยืมหมดแล้ว"}), 400

        existing = conn.execute(
            """
            SELECT id FROM borrows
            WHERE user_id = ? AND book_id = ? AND status IN ('borrowed', 'overdue')
            """,
            (user["id"], book_id),
        ).fetchone()
        if existing:
            return jsonify({"error": "คุณกำลังยืมหนังสือเล่มนี้อยู่แล้ว"}), 400

        setting = conn.execute(
            "SELECT value FROM site_settings WHERE key = 'borrow_days'"
        ).fetchone()
        borrow_days = int(setting["value"]) if setting and setting["value"].isdigit() else 7
        due_date = (datetime.now() + timedelta(days=borrow_days)).strftime("%Y-%m-%d")

        conn.execute(
            "UPDATE books SET available_copies = available_copies - 1 WHERE id = ?",
            (book_id,),
        )
        cur = conn.execute(
            """
            INSERT INTO borrows (user_id, book_id, due_date, status, note)
            VALUES (?, ?, ?, 'borrowed', ?)
            """,
            (user["id"], book_id, due_date, (data.get("note") or "").strip()),
        )
        conn.commit()
        return jsonify(
            {
                "message": f"ยืมหนังสือ '{book['title']}' สำเร็จ (กำหนดคืน {due_date})",
                "borrow_id": cur.lastrowid,
                "due_date": due_date,
            }
        ), 201
    finally:
        conn.close()


def _perform_return(conn, borrow_id: int):
    borrow = conn.execute("SELECT * FROM borrows WHERE id = ?", (borrow_id,)).fetchone()
    if not borrow:
        return None, ("ไม่พบรายการยืม", 404)
    if borrow["status"] == "returned":
        return None, ("หนังสือเล่มนี้ถูกคืนไปแล้ว", 400)

    conn.execute(
        """
        UPDATE borrows
        SET status = 'returned', returned_at = datetime('now', 'localtime')
        WHERE id = ?
        """,
        (borrow_id,),
    )
    conn.execute(
        """
        UPDATE books
        SET available_copies = MIN(total_copies, available_copies + 1)
        WHERE id = ?
        """,
        (borrow["book_id"],),
    )
    return borrow, None


@app.route("/api/borrows/<int:borrow_id>/return", methods=["POST"])
@login_required
def api_return_my_book(user, borrow_id: int):
    conn = get_db()
    try:
        borrow = conn.execute("SELECT * FROM borrows WHERE id = ?", (borrow_id,)).fetchone()
        if not borrow:
            return jsonify({"error": "ไม่พบรายการยืม"}), 404
        if borrow["user_id"] != user["id"] and user["role"] != "admin":
            return jsonify({"error": "คุณไม่มีสิทธิ์คืนรายการยืมนี้"}), 403
        _, err = _perform_return(conn, borrow_id)
        if err:
            return jsonify({"error": err[0]}), err[1]
        conn.commit()
        return jsonify({"message": "คืนหนังสือเรียบร้อยแล้ว"})
    finally:
        conn.close()


@app.route("/api/bookmarks", methods=["GET"])
@login_required
def api_get_bookmarks(user):
    conn = get_db()
    rows = conn.execute(
        """
        SELECT b.*, COALESCE(c.name_th, 'ทั่วไป') AS category_name_th, bm.created_at AS bookmarked_at
        FROM bookmarks bm
        JOIN books b ON bm.book_id = b.id
        LEFT JOIN categories c ON b.category_id = c.id
        WHERE bm.user_id = ?
        ORDER BY bm.id DESC
        """,
        (user["id"],),
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/bookmarks/toggle", methods=["POST"])
@login_required
def api_toggle_bookmark(user):
    data = request.get_json(silent=True) or {}
    book_id = data.get("book_id")
    if not book_id:
        return jsonify({"error": "กรุณาระบุ book_id"}), 400

    conn = get_db()
    existing = conn.execute(
        "SELECT id FROM bookmarks WHERE user_id = ? AND book_id = ?",
        (user["id"], book_id),
    ).fetchone()
    if existing:
        conn.execute("DELETE FROM bookmarks WHERE id = ?", (existing["id"],))
        conn.commit()
        conn.close()
        return jsonify({"bookmarked": False, "message": "ลบออกจากรายการบันทึกแล้ว"})

    conn.execute(
        "INSERT INTO bookmarks (user_id, book_id) VALUES (?, ?)",
        (user["id"], book_id),
    )
    conn.commit()
    conn.close()
    return jsonify({"bookmarked": True, "message": "บันทึกรายการหนังสือแล้ว"})


# ---------------- Plugins API ----------------

@app.route("/api/plugins", methods=["GET"])
def api_get_plugins():
    show_all = request.args.get("all") == "1"
    user = _current_user()
    conn = get_db()
    if show_all and user and user["role"] == "admin":
        rows = conn.execute("SELECT * FROM plugins ORDER BY id DESC").fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM plugins WHERE is_active = 1 ORDER BY id DESC"
        ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/plugins/<int:plugin_id>/download", methods=["GET"])
def api_download_plugin(plugin_id: int):
    conn = get_db()
    plugin = conn.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,)).fetchone()
    if not plugin:
        conn.close()
        return jsonify({"error": "ไม่พบปลั๊กอิน"}), 404
    conn.execute(
        "UPDATE plugins SET download_count = download_count + 1 WHERE id = ?",
        (plugin_id,),
    )
    conn.commit()
    conn.close()

    file_url = plugin["file_url"]
    if file_url.startswith("/static/plugins/"):
        fname = file_url.replace("/static/plugins/", "", 1)
        return send_from_directory(BASE_DIR / "static" / "plugins", fname, as_attachment=True)
    if file_url.startswith("/uploads/plugins/"):
        fname = file_url.replace("/uploads/plugins/", "", 1)
        return send_from_directory(PLUGINS_UPLOAD_DIR, fname, as_attachment=True)
    return redirect(file_url)


# ---------------- Admin API ----------------

@app.route("/api/admin/stats", methods=["GET"])
@admin_required
def api_admin_stats(_admin):
    conn = get_db()
    _sync_overdue_borrows(conn)
    conn.commit()
    stats = {
        "total_books": conn.execute("SELECT COUNT(*) FROM books").fetchone()[0],
        "total_copies": conn.execute("SELECT COALESCE(SUM(total_copies), 0) FROM books").fetchone()[0],
        "available_copies": conn.execute("SELECT COALESCE(SUM(available_copies), 0) FROM books").fetchone()[0],
        "total_users": conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
        "active_borrows": conn.execute(
            "SELECT COUNT(*) FROM borrows WHERE status IN ('borrowed', 'overdue')"
        ).fetchone()[0],
        "overdue_borrows": conn.execute(
            "SELECT COUNT(*) FROM borrows WHERE status = 'overdue'"
        ).fetchone()[0],
        "plugin_downloads": conn.execute(
            "SELECT COALESCE(SUM(download_count), 0) FROM plugins"
        ).fetchone()[0],
    }
    conn.close()
    return jsonify(stats)


@app.route("/api/admin/books", methods=["POST"])
@admin_required
def api_admin_create_book(_admin):
    form = request.form if request.form else (request.get_json(silent=True) or {})
    title = (form.get("title") or "").strip()
    if not title:
        return jsonify({"error": "กรุณากรอกชื่อหนังสือ"}), 400

    cover_url = (form.get("cover_url") or "/static/img/covers/default.svg").strip()
    if "cover_file" in request.files and request.files["cover_file"].filename:
        try:
            cover_url = _save_upload(
                request.files["cover_file"],
                COVERS_UPLOAD_DIR,
                IMAGE_EXTENSIONS,
                "/uploads/covers",
            )
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    total_copies = max(1, int(form.get("total_copies") or 1))
    available_copies = min(total_copies, max(0, int(form.get("available_copies") or total_copies)))
    category_id = form.get("category_id") or None
    is_recommended = 1 if str(form.get("is_recommended", "1")).lower() in {"1", "true", "on"} else 0
    is_new = 1 if str(form.get("is_new", "1")).lower() in {"1", "true", "on"} else 0

    conn = get_db()
    cur = conn.execute(
        """
        INSERT INTO books (
            title, author, publisher, isbn, category_id, book_type,
            cover_url, description, total_copies, available_copies,
            is_recommended, is_new
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            title,
            (form.get("author") or "").strip(),
            (form.get("publisher") or "").strip(),
            (form.get("isbn") or "").strip(),
            category_id,
            (form.get("book_type") or BOOK_TYPES[0]).strip(),
            cover_url,
            (form.get("description") or "").strip(),
            total_copies,
            available_copies,
            is_recommended,
            is_new,
        ),
    )
    conn.commit()
    new_id = cur.lastrowid
    conn.close()
    return jsonify({"message": "เพิ่มหนังสือสำเร็จ", "id": new_id}), 201


@app.route("/api/admin/books/<int:book_id>", methods=["PUT"])
@admin_required
def api_admin_update_book(_admin, book_id: int):
    conn = get_db()
    existing = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "ไม่พบหนังสือ"}), 404

    form = request.form if request.form else (request.get_json(silent=True) or {})
    cover_url = (form.get("cover_url") or existing["cover_url"]).strip()
    if "cover_file" in request.files and request.files["cover_file"].filename:
        try:
            cover_url = _save_upload(
                request.files["cover_file"],
                COVERS_UPLOAD_DIR,
                IMAGE_EXTENSIONS,
                "/uploads/covers",
            )
        except ValueError as exc:
            conn.close()
            return jsonify({"error": str(exc)}), 400

    total_copies = max(1, int(form.get("total_copies") or existing["total_copies"]))
    available_copies = min(
        total_copies,
        max(0, int(form.get("available_copies") if form.get("available_copies") is not None else existing["available_copies"])),
    )
    is_recommended = 1 if str(form.get("is_recommended", existing["is_recommended"])).lower() in {"1", "true", "on"} else 0
    is_new = 1 if str(form.get("is_new", existing["is_new"])).lower() in {"1", "true", "on"} else 0

    conn.execute(
        """
        UPDATE books SET
            title = ?, author = ?, publisher = ?, isbn = ?, category_id = ?,
            book_type = ?, cover_url = ?, description = ?, total_copies = ?,
            available_copies = ?, is_recommended = ?, is_new = ?
        WHERE id = ?
        """,
        (
            (form.get("title") or existing["title"]).strip(),
            (form.get("author") if form.get("author") is not None else existing["author"]).strip(),
            (form.get("publisher") if form.get("publisher") is not None else existing["publisher"]).strip(),
            (form.get("isbn") if form.get("isbn") is not None else existing["isbn"]).strip(),
            form.get("category_id") if form.get("category_id") not in (None, "") else existing["category_id"],
            (form.get("book_type") or existing["book_type"]).strip(),
            cover_url,
            (form.get("description") if form.get("description") is not None else existing["description"]).strip(),
            total_copies,
            available_copies,
            is_recommended,
            is_new,
            book_id,
        ),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "อัปเดตข้อมูลหนังสือสำเร็จ"})


@app.route("/api/admin/books/<int:book_id>", methods=["DELETE"])
@admin_required
def api_admin_delete_book(_admin, book_id: int):
    conn = get_db()
    conn.execute("DELETE FROM books WHERE id = ?", (book_id,))
    conn.commit()
    conn.close()
    return jsonify({"message": "ลบหนังสือเรียบร้อย"})


@app.route("/api/admin/categories", methods=["POST"])
@admin_required
def api_admin_create_category(_admin):
    data = request.get_json(silent=True) or {}
    name_th = (data.get("name_th") or "").strip()
    name_en = (data.get("name_en") or "").strip()
    if not name_th:
        return jsonify({"error": "กรุณากรอกชื่อหมวดหมู่ภาษาไทย"}), 400
    conn = get_db()
    cur = conn.execute(
        "INSERT INTO categories (name_th, name_en, sort_order) VALUES (?, ?, ?)",
        (name_th, name_en, int(data.get("sort_order") or 99)),
    )
    conn.commit()
    new_id = cur.lastrowid
    conn.close()
    return jsonify({"message": "เพิ่มหมวดหมู่สำเร็จ", "id": new_id}), 201


@app.route("/api/admin/categories/<int:cat_id>", methods=["DELETE"])
@admin_required
def api_admin_delete_category(_admin, cat_id: int):
    conn = get_db()
    conn.execute("DELETE FROM categories WHERE id = ?", (cat_id,))
    conn.commit()
    conn.close()
    return jsonify({"message": "ลบหมวดหมู่แล้ว"})


@app.route("/api/admin/borrows", methods=["GET"])
@admin_required
def api_admin_borrows(_admin):
    conn = get_db()
    _sync_overdue_borrows(conn)
    conn.commit()
    rows = conn.execute(
        """
        SELECT br.*, u.username, u.full_name, u.student_id,
               b.title AS book_title, b.cover_url
        FROM borrows br
        JOIN users u ON br.user_id = u.id
        JOIN books b ON br.book_id = b.id
        ORDER BY CASE WHEN br.status IN ('borrowed', 'overdue') THEN 0 ELSE 1 END, br.id DESC
        """
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/admin/borrows/<int:borrow_id>/return", methods=["POST"])
@admin_required
def api_admin_return_book(_admin, borrow_id: int):
    conn = get_db()
    try:
        _, err = _perform_return(conn, borrow_id)
        if err:
            return jsonify({"error": err[0]}), err[1]
        conn.commit()
        return jsonify({"message": "บันทึกการรับคืนหนังสือสำเร็จ"})
    finally:
        conn.close()


@app.route("/api/admin/users", methods=["GET"])
@admin_required
def api_admin_users(_admin):
    conn = get_db()
    rows = conn.execute(
        """
        SELECT u.id, u.username, u.full_name, u.student_id, u.faculty, u.email,
               u.role, u.is_active, u.created_at,
               (SELECT COUNT(*) FROM borrows br WHERE br.user_id = u.id AND br.status IN ('borrowed', 'overdue')) AS active_borrows
        FROM users u
        ORDER BY u.id DESC
        """
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/admin/users", methods=["POST"])
@admin_required
def api_admin_create_user(_admin):
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()
    role = data.get("role") if data.get("role") in {"member", "admin"} else "member"

    if len(username) < 3 or len(password) < 4 or not full_name:
        return jsonify({"error": "ข้อมูลผู้ใช้ไม่ครบถ้วน (username >=3, password >=4, ชื่อ-นามสกุล)"}), 400

    conn = get_db()
    if conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone():
        conn.close()
        return jsonify({"error": "ชื่อผู้ใช้นี้มีอยู่แล้ว"}), 409

    cur = conn.execute(
        """
        INSERT INTO users (username, password_hash, full_name, student_id, faculty, email, role, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (
            username,
            generate_password_hash(password),
            full_name,
            (data.get("student_id") or "").strip(),
            (data.get("faculty") or "").strip(),
            (data.get("email") or "").strip(),
            role,
        ),
    )
    conn.commit()
    new_id = cur.lastrowid
    conn.close()
    return jsonify({"message": "สร้างบัญชีผู้ใช้สำเร็จ", "id": new_id}), 201


@app.route("/api/admin/users/<int:user_id>", methods=["PUT"])
@admin_required
def api_admin_update_user(admin_user, user_id: int):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    target = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not target:
        conn.close()
        return jsonify({"error": "ไม่พบผู้ใช้"}), 404

    role = data.get("role") if data.get("role") in {"member", "admin"} else target["role"]
    is_active = int(data.get("is_active")) if data.get("is_active") is not None else target["is_active"]

    if user_id == admin_user["id"] and (role != "admin" or is_active == 0):
        conn.close()
        return jsonify({"error": "ไม่สามารถลดสิทธิ์หรือระงับบัญชีแอดมินที่กำลังใช้งานอยู่ได้"}), 400

    conn.execute(
        """
        UPDATE users SET full_name = ?, student_id = ?, faculty = ?, email = ?, role = ?, is_active = ?
        WHERE id = ?
        """,
        (
            (data.get("full_name") or target["full_name"]).strip(),
            (data.get("student_id") if data.get("student_id") is not None else target["student_id"]).strip(),
            (data.get("faculty") if data.get("faculty") is not None else target["faculty"]).strip(),
            (data.get("email") if data.get("email") is not None else target["email"]).strip(),
            role,
            is_active,
            user_id,
        ),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "อัปเดตข้อมูลผู้ใช้สำเร็จ"})


@app.route("/api/admin/users/<int:user_id>/reset-password", methods=["POST"])
@admin_required
def api_admin_reset_password(_admin, user_id: int):
    data = request.get_json(silent=True) or {}
    new_pw = data.get("new_password") or ""
    if len(new_pw) < 4:
        return jsonify({"error": "รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร"}), 400
    conn = get_db()
    conn.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (generate_password_hash(new_pw), user_id),
    )
    conn.commit()
    conn.close()
    return jsonify({"message": "รีเซ็ตรหัสผ่านผู้ใช้สำเร็จ"})


@app.route("/api/admin/users/<int:user_id>", methods=["DELETE"])
@admin_required
def api_admin_delete_user(admin_user, user_id: int):
    if user_id == admin_user["id"]:
        return jsonify({"error": "ไม่สามารถลบบัญชีของตัวเองได้"}), 400
    conn = get_db()
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return jsonify({"message": "ลบผู้ใช้แล้ว"})


@app.route("/api/admin/plugins", methods=["POST"])
@admin_required
def api_admin_create_plugin(_admin):
    form = request.form if request.form else (request.get_json(silent=True) or {})
    name = (form.get("name") or "").strip()
    if not name:
        return jsonify({"error": "กรุณาระบุชื่อปลั๊กอิน"}), 400

    file_url = (form.get("file_url") or "").strip()
    file_size = (form.get("file_size") or "External").strip()

    if "plugin_file" in request.files and request.files["plugin_file"].filename:
        uploaded = request.files["plugin_file"]
        try:
            file_url = _save_upload(
                uploaded, PLUGINS_UPLOAD_DIR, PLUGIN_EXTENSIONS, "/uploads/plugins"
            )
            saved_path = PLUGINS_UPLOAD_DIR / Path(file_url).name
            file_size = _format_size(saved_path.stat().st_size)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    if not file_url:
        return jsonify({"error": "กรุณาอัปโหลดไฟล์ปลั๊กอิน หรือระบุลิงก์ดาวน์โหลด"}), 400

    conn = get_db()
    cur = conn.execute(
        """
        INSERT INTO plugins (name, version, category, description, file_url, file_size, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
        """,
        (
            name,
            (form.get("version") or "v1.0.0").strip(),
            (form.get("category") or "Reader").strip(),
            (form.get("description") or "").strip(),
            file_url,
            file_size,
        ),
    )
    conn.commit()
    new_id = cur.lastrowid
    conn.close()
    return jsonify({"message": "เพิ่มปลั๊กอินสำเร็จ", "id": new_id}), 201


@app.route("/api/admin/plugins/<int:plugin_id>", methods=["PUT"])
@admin_required
def api_admin_toggle_plugin(_admin, plugin_id: int):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    plugin = conn.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,)).fetchone()
    if not plugin:
        conn.close()
        return jsonify({"error": "ไม่พบปลั๊กอิน"}), 404
    is_active = int(data.get("is_active")) if data.get("is_active") is not None else (0 if plugin["is_active"] else 1)
    conn.execute("UPDATE plugins SET is_active = ? WHERE id = ?", (is_active, plugin_id))
    conn.commit()
    conn.close()
    return jsonify({"message": "อัปเดตสถานะปลั๊กอินแล้ว"})


@app.route("/api/admin/plugins/<int:plugin_id>", methods=["DELETE"])
@admin_required
def api_admin_delete_plugin(_admin, plugin_id: int):
    conn = get_db()
    conn.execute("DELETE FROM plugins WHERE id = ?", (plugin_id,))
    conn.commit()
    conn.close()
    return jsonify({"message": "ลบปลั๊กอินแล้ว"})


@app.route("/api/admin/settings", methods=["PUT", "POST"])
@admin_required
def api_admin_update_settings(_admin):
    form = request.form if request.form else (request.get_json(silent=True) or {})
    conn = get_db()

    if "banner_file" in request.files and request.files["banner_file"].filename:
        try:
            banner_url = _save_upload(
                request.files["banner_file"],
                COVERS_UPLOAD_DIR,
                IMAGE_EXTENSIONS,
                "/uploads/covers",
            )
            conn.execute(
                "INSERT OR REPLACE INTO site_settings (key, value) VALUES ('banner_image', ?)",
                (banner_url,),
            )
        except ValueError as exc:
            conn.close()
            return jsonify({"error": str(exc)}), 400

    allowed_keys = {
        "university_name_th",
        "university_name_en",
        "banner_title",
        "banner_subtitle",
        "banner_image",
        "primary_color",
        "borrow_days",
        "contact_email",
        "contact_phone",
        "contact_address",
        "notice_text",
    }
    for key in allowed_keys:
        if key in form and form.get(key) is not None:
            conn.execute(
                "INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)",
                (key, str(form.get(key)).strip()),
            )
    conn.commit()
    conn.close()
    return jsonify({"message": "บันทึกการตั้งค่าเว็บไซต์สำเร็จ"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
