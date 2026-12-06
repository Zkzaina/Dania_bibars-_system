"""Staff identities and revocable, time-limited sessions."""
import hashlib
import hmac
import re
import secrets
import time
from http.cookies import SimpleCookie, CookieError

ROLES = {'admin', 'staff', 'warehouse'}
LIFETIME = 8 * 60 * 60
DEMO_USERS = [('demo-admin', 'دانيا بيبرس', 'admin'),
              ('demo-staff', 'موظفة الحجوزات', 'staff'),
              ('demo-warehouse', 'موظف المستودع', 'warehouse')]


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600_000)


def add_user(db, username, name, role, password):
    if not re.fullmatch(r'[a-z0-9][a-z0-9_.-]{2,39}', username):
        raise ValueError('استخدمي اسم مستخدم من 3 إلى 40 حرفاً إنجليزياً صغيراً أو رقماً.')
    if not name or len(name) > 80 or role not in ROLES or not isinstance(password, str) or not 12 <= len(password) <= 128:
        raise ValueError('راجعي الاسم والدور. كلمة المرور من 12 إلى 128 حرفاً.')
    salt = secrets.token_bytes(16)
    cursor = db.execute('INSERT OR IGNORE INTO users(username,name,role,salt,password_hash) VALUES (?,?,?,?,?)',
                        (username, name, role, salt, password_hash(password, salt)))
    if not cursor.rowcount:
        raise ValueError('اسم المستخدم موجود بالفعل.')


def login(db, username, password):
    user = db.execute('SELECT * FROM users WHERE username = ? AND active = 1', (username,)).fetchone()
    if not user or len(password) > 128:
        return None
    ts = int(time.time())
    recent = ts - user['last_failure'] < 15 * 60
    if recent and user['failures'] >= 8:
        return None
    if not hmac.compare_digest(password_hash(password, user['salt']), user['password_hash']):
        db.execute('UPDATE users SET failures = ?, last_failure = ? WHERE id = ?',
                   (user['failures'] + 1 if recent else 1, ts, user['id']))
        return None
    db.execute('UPDATE users SET failures = 0, last_failure = 0 WHERE id = ?', (user['id'],))
    return user['id']


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def session(db, user_id):
    ts = int(time.time())
    db.execute('DELETE FROM sessions WHERE expires <= ?', (ts,))
    token = secrets.token_urlsafe(32)
    db.execute('INSERT INTO sessions VALUES (?, ?, ?)', (digest(token), user_id, ts + LIFETIME))
    return token


def cookie_token(headers):
    try:
        cookie = SimpleCookie(headers.get('Cookie', ''))
        value = cookie.get('dania_session')
        return value.value if value and re.fullmatch(r'[A-Za-z0-9_-]{43}', value.value) else ''
    except CookieError:
        return ''


def actor(db, token):
    row = db.execute('''SELECT u.id, u.username, u.name, u.role FROM users u
        JOIN sessions s ON s.user_id = u.id
        WHERE s.token = ? AND s.expires > ? AND u.active = 1''',
        (digest(token), int(time.time()))).fetchone()
    return dict(row) if row else None
