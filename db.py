import sqlite3
from pathlib import Path
from werkzeug.security import generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DATABASE_DIR = BASE_DIR / "database"
DATABASE_PATH = DATABASE_DIR / "library.db"


def get_db() -> sqlite3.Connection:
    """Return a SQLite database connection with Row factory and foreign keys enabled."""
    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    """Initialize database schema and seed sample data if the database is empty."""
    conn = get_db()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            student_id TEXT DEFAULT '',
            faculty TEXT DEFAULT '',
            email TEXT DEFAULT '',
            role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_th TEXT NOT NULL,
            name_en TEXT NOT NULL DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS books (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            author TEXT NOT NULL DEFAULT '',
            publisher TEXT NOT NULL DEFAULT '',
            isbn TEXT NOT NULL DEFAULT '',
            category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
            book_type TEXT NOT NULL DEFAULT 'หนังสือเผยแพร่',
            cover_url TEXT NOT NULL DEFAULT '/static/img/covers/default.svg',
            description TEXT NOT NULL DEFAULT '',
            total_copies INTEGER NOT NULL DEFAULT 3,
            available_copies INTEGER NOT NULL DEFAULT 3,
            view_count INTEGER NOT NULL DEFAULT 0,
            is_recommended INTEGER NOT NULL DEFAULT 1,
            is_new INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS borrows (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
            borrowed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            due_date TEXT NOT NULL,
            returned_at TEXT DEFAULT NULL,
            status TEXT NOT NULL DEFAULT 'borrowed' CHECK (status IN ('borrowed', 'returned', 'overdue')),
            note TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            UNIQUE(user_id, book_id)
        );

        CREATE TABLE IF NOT EXISTS plugins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            version TEXT NOT NULL DEFAULT '1.0.0',
            category TEXT NOT NULL DEFAULT 'Reader',
            description TEXT NOT NULL DEFAULT '',
            file_url TEXT NOT NULL,
            file_size TEXT NOT NULL DEFAULT '12 KB',
            download_count INTEGER NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS site_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        """
    )

    # Seed users if empty
    if cur.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        users_seed = [
            (
                "admin",
                generate_password_hash("admin1234"),
                "ผู้ดูแลระบบห้องสมุด (Admin)",
                "ADMIN-001",
                "สำนักหอสมุดกลาง",
                "admin@university.ac.th",
                "admin",
                1,
            ),
            (
                "student01",
                generate_password_hash("123456"),
                "สมชาย ใจดี",
                "66010001",
                "คณะวิศวกรรมศาสตร์",
                "somchai@university.ac.th",
                "member",
                1,
            ),
            (
                "student02",
                generate_password_hash("123456"),
                "วิภาดา รักเรียน",
                "66020015",
                "คณะบริหารธุรกิจ",
                "wipada@university.ac.th",
                "member",
                1,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO users (username, password_hash, full_name, student_id, faculty, email, role, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            users_seed,
        )

    # Seed categories if empty
    if cur.execute("SELECT COUNT(*) FROM categories").fetchone()[0] == 0:
        categories_seed = [
            ("กฎหมาย", "Law", 1),
            ("การศึกษา", "Education", 2),
            ("การเกษตรและชีววิทยา", "Agriculture & Biology", 3),
            ("การเมืองและการปกครอง", "Politics & Government", 4),
            ("กีฬา ท่องเที่ยว สุขภาพและอาหาร", "Sports, Travel & Health", 5),
            ("คอมพิวเตอร์", "Computer Science", 6),
            ("ธุรกิจ เศรษฐศาสตร์และการจัดการ", "Business & Economics", 7),
            ("จิตวิทยา", "Psychology", 8),
            ("วิทยาศาสตร์", "Science", 9),
            ("ประวัติศาสตร์และอัตชีวประวัติ", "History & Biography", 10),
            ("ภาษาศาสตร์", "Linguistics", 11),
            ("เทคโนโลยี วิศวกรรม อุตสาหกรรม", "Engineering & Technology", 12),
        ]
        cur.executemany(
            "INSERT INTO categories (name_th, name_en, sort_order) VALUES (?, ?, ?)",
            categories_seed,
        )

    # Seed books if empty
    if cur.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0:
        cat_rows = cur.execute("SELECT id, name_th FROM categories").fetchall()
        cat_map = {row["name_th"]: row["id"] for row in cat_rows}

        books_seed = [
            (
                "โครงสร้างข้อมูลและอัลกอริทึมด้วย Python",
                "ผศ.ดร.ธนวัฒน์ วิทยาการ",
                "สำนักพิมพ์มหาวิทยาลัย",
                "978-616-555-001-1",
                cat_map.get("คอมพิวเตอร์"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_python.svg",
                "คู่มือเรียนโครงสร้างข้อมูล อัลกอริทึม กราฟ ต้นไม้ และการวิเคราะห์ความซับซ้อนด้วยภาษา Python สำหรับนักศึกษาสายคอมพิวเตอร์",
                5,
                4,
                2097,
                1,
                1,
            ),
            (
                "พื้นฐานการพัฒนาเว็บแอปพลิเคชันสมัยใหม่",
                "อ.ปิยะพงษ์ โค้ดคลีน",
                "สำนักพิมพ์เทคโนโลยีดิจิทัล",
                "978-616-555-002-8",
                cat_map.get("คอมพิวเตอร์"),
                "หนังสือลิขสิทธิ์สำนักพิมพ์",
                "/static/img/covers/book_web.svg",
                "เรียนรู้ HTML5, CSS3, JavaScript, REST API และฐานข้อมูล SQLite เพื่อสร้างระบบเว็บมหาวิทยาลัยที่แก้ไขต่อได้ใน VS Code",
                4,
                4,
                1745,
                1,
                1,
            ),
            (
                "หลักการจัดการวิศวกรรมและอุตสาหกรรม 4.0",
                "รศ.ดร.สมศักดิ์ อุตสาหการ",
                "สำนักพิมพ์วิศวกรรมไทย",
                "978-616-555-003-5",
                cat_map.get("เทคโนโลยี วิศวกรรม อุตสาหกรรม"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_eng.svg",
                "แนวคิดการบริหารระบบการผลิต ระบบอัตโนมัติ และ IoT ในโรงงานอุตสาหกรรมยุคใหม่",
                3,
                3,
                1482,
                1,
                0,
            ),
            (
                "พิชิต TOEIC 900+ สำหรับนักศึกษามหาวิทยาลัย",
                "เอ็กซ์เปอร์ตอิงลิช",
                "สำนักพิมพ์ภาษาสากล",
                "978-616-555-004-2",
                cat_map.get("ภาษาศาสตร์"),
                "หนังสือลิขสิทธิ์สำนักพิมพ์",
                "/static/img/covers/book_toeic.svg",
                "รวมเทคนิคการฟัง การอ่าน ไวยากรณ์ และแนวข้อสอบ TOEIC พร้อมเฉลยละเอียดสำหรับเตรียมสอบก่อนจบการศึกษา",
                6,
                5,
                1412,
                1,
                1,
            ),
            (
                "เศรษฐศาสตร์ดิจิทัลและการเงินยุคใหม่",
                "ดร.นันทพร เศรษฐกิจ",
                "สำนักพิมพ์บริหารธุรกิจ",
                "978-616-555-005-9",
                cat_map.get("ธุรกิจ เศรษฐศาสตร์และการจัดการ"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_econ.svg",
                "วิเคราะห์เศรษฐกิจแพลตฟอร์ม FinTech กลยุทธ์ธุรกิจออนไลน์ และการจัดการองค์กรสมัยใหม่",
                4,
                4,
                1329,
                1,
                0,
            ),
            (
                "สารานุกรมวิทยาศาสตร์: ฟิสิกส์และทฤษฎีประยุกต์",
                "ดร.คอลลิน โรแนน (แปลไทย)",
                "สำนักพิมพ์วิทยาศาสตร์",
                "978-616-555-006-6",
                cat_map.get("วิทยาศาสตร์"),
                "หนังสือต่างประเทศ",
                "/static/img/covers/book_science.svg",
                "ปูพื้นฐานกลศาสตร์ แม่เหล็กไฟฟ้า อุณหพลศาสตร์ และฟิสิกส์สมัยใหม่พร้อมภาพประกอบเข้าใจง่าย",
                3,
                2,
                980,
                1,
                1,
            ),
            (
                "กฎหมายดิจิทัล PDPA และทรัพย์สินทางปัญญา",
                "ศ.ดร.นิติกร ยุติธรรม",
                "สำนักพิมพ์นิติศาสตร์",
                "978-616-555-007-3",
                cat_map.get("กฎหมาย"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_law.svg",
                "อธิบายพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล กฎหมายคอมพิวเตอร์ และลิขสิทธิ์ซอฟต์แวร์สำหรับนักศึกษาและนักวิจัย",
                4,
                4,
                840,
                0,
                1,
            ),
            (
                "จิตวิทยาการเรียนรู้และการจัดการความเครียด",
                "ผศ.ดร.อารยา สุขใจ",
                "สำนักพิมพ์ศึกษาศาสตร์",
                "978-616-555-008-0",
                cat_map.get("จิตวิทยา"),
                "หนังสือลิขสิทธิ์สำนักพิมพ์",
                "/static/img/covers/book_psych.svg",
                "แนวทางการพัฒนาสมาธิ การบริหารเวลาในการเรียนระดับอุดมศึกษา และสุขภาวะทางจิตของนักศึกษา",
                5,
                5,
                765,
                1,
                1,
            ),
            (
                "เกษตรอัจฉริยะและเทคโนโลยีชีวภาพ",
                "รศ.พนา เกษตรศาสตร์",
                "สำนักพิมพ์มหาวิทยาลัยเกษตร",
                "978-616-555-009-7",
                cat_map.get("การเกษตรและชีววิทยา"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_agri.svg",
                "การประยุกต์ใช้เซนเซอร์ตรวจวัดความชื้น โดรนเกษตร และการปรับปรุงพันธุ์พืชอย่างยั่งยืน",
                3,
                3,
                620,
                0,
                1,
            ),
            (
                "ประวัติศาสตร์สถาปัตยกรรมและมรดกไทย",
                "ศ.ศิลป์ อนุรักษ์",
                "สำนักพิมพ์หอสมุดแห่งชาติ",
                "978-616-555-010-3",
                cat_map.get("ประวัติศาสตร์และอัตชีวประวัติ"),
                "หนังสือหายาก",
                "/static/img/covers/book_history.svg",
                "หนังสือหายากรวบรวมภาพถ่ายเก่าและบันทึกสถาปัตยกรรมไทยโบราณในสมัยรัตนโกสินทร์ตอนต้น",
                2,
                1,
                590,
                1,
                0,
            ),
            (
                "นวัตกรรมการสอนในยุคปัญญาประดิษฐ์ (AI)",
                "ดร.กฤตยา การศึกษา",
                "สำนักพิมพ์ครุศาสตร์",
                "978-616-555-011-0",
                cat_map.get("การศึกษา"),
                "หนังสือเผยแพร่",
                "/static/img/covers/book_edu.svg",
                "ออกแบบการเรียนการสอนเชิงรุก (Active Learning) และการใช้เครื่องมือ AI ช่วยวิจัยและเตรียมบทเรียน",
                4,
                4,
                510,
                0,
                1,
            ),
            (
                "โภชนาการและสุขภาพสำหรับวัยทำงานและนักศึกษา",
                "นพ.ภานุพรรธน์ สุขภาพดี",
                "สำนักพิมพ์น้ำฝน",
                "978-616-555-012-7",
                cat_map.get("กีฬา ท่องเที่ยว สุขภาพและอาหาร"),
                "หนังสือลิขสิทธิ์สำนักพิมพ์",
                "/static/img/covers/book_health.svg",
                "คำแนะนำการจัดสมดุลอาหาร การออกกำลังกาย และสมุนไพรเพื่อเสริมสร้างภูมิคุ้มกันในชีวิตประจำวัน",
                4,
                4,
                470,
                0,
                0,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO books (
                title, author, publisher, isbn, category_id, book_type,
                cover_url, description, total_copies, available_copies,
                view_count, is_recommended, is_new
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            books_seed,
        )

    # Seed downloadable plugins if empty
    if cur.execute("SELECT COUNT(*) FROM plugins").fetchone()[0] == 0:
        plugins_seed = [
            (
                "UniLib Offline E-Book Reader",
                "v2.1.0",
                "Reader",
                "ตัวอ่านเอกสารและคู่มือยืม-คืนแบบออฟไลน์ (ไฟล์ HTML เปิดใช้งานผ่านเบราว์เซอร์ได้ทันที)",
                "/static/plugins/unilib-offline-reader.html",
                "8 KB",
                312,
                1,
            ),
            (
                "Citation Helper (APA / IEEE)",
                "v1.4.2",
                "Citation",
                "สคริปต์ JavaScript ปลั๊กอินสำหรับจัดรูปแบบบรรณานุกรม APA 7th และ IEEE อัตโนมัติ",
                "/static/plugins/citation-helper.js",
                "4 KB",
                245,
                1,
            ),
            (
                "VS Code Library Snippets Pack",
                "v1.0.0",
                "VS Code",
                "ชุด Snippets สำหรับเปิดแก้ไขโครงสร้างเว็บและหน้าฟอร์มใน VS Code ได้เร็วขึ้น",
                "/static/plugins/vscode-library.code-snippets",
                "3 KB",
                189,
                1,
            ),
            (
                "University Library Theme Preset",
                "v1.2.0",
                "Theme",
                "ไฟล์ตั้งค่าธีมสีห้องสมุด (แดงคริมสัน / น้ำเงินกรมท่า / เขียวมหาวิทยาลัย) สำหรับนำเข้าแก้ไข",
                "/static/plugins/library-theme-preset.json",
                "2 KB",
                156,
                1,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO plugins (name, version, category, description, file_url, file_size, download_count, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            plugins_seed,
        )

    # Seed default site settings
    default_settings = {
        "university_name_th": "สำนักหอสมุดมหาวิทยาลัย",
        "university_name_en": "UNIVERSITY DIGITAL LIBRARY",
        "banner_title": "หอสมุดมหาวิทยาลัย",
        "banner_subtitle": "ระบบสืบค้นและยืม-คืนหนังสือออนไลน์ สำหรับนักศึกษาและบุคลากร",
        "banner_image": "/static/img/banner_default.svg",
        "primary_color": "#c41212",
        "borrow_days": "7",
        "contact_email": "library@university.ac.th",
        "contact_phone": "+66 2 000 1234",
        "contact_address": "อาคารสำนักหอสมุดกลาง ชั้น 1-4 มหาวิทยาลัย",
        "notice_text": "เปิดให้บริการยืมหนังสือออนไลน์ตลอด 24 ชั่วโมง • ทดลองเข้าสู่ระบบนักศึกษา: student01 / 123456 • แอดมิน: admin / admin1234",
    }
    for k, v in default_settings.items():
        cur.execute(
            "INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)", (k, v)
        )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()
    print(f"Database initialized at: {DATABASE_PATH}")
