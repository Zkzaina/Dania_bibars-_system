import argparse
from contextlib import closing, contextmanager
from datetime import date, datetime, time, timedelta
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import getpass
import json
import mimetypes
from pathlib import Path
import re
import sqlite3
import secrets
import unicodedata
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4, UUID
from zoneinfo import ZoneInfo

import accounts
import operations
from operations import Invalid, StockConflict

ROOT = Path(__file__).resolve().parent
AMMAN = ZoneInfo('Asia/Amman')
KINDS = {'event', 'henna', 'rental', 'sale'}
METHODS = {'cash', 'cliq', 'transfer'}
ASSETS = {'/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css',
          '/logo.jpg': 'logo.jpg', '/arabic-0.ttf': 'arabic-0.ttf',
          '/arabic-1.ttf': 'arabic-1.ttf'}


def now():
    return datetime.now(AMMAN)


def field(data, key, limit=120):
    value = data.get(key, '')
    if not isinstance(value, str) or len(value) > limit:
        raise Invalid('راجعي القيم المدخلة.')
    return value.strip()


def request_key(data):
    try:
        return str(UUID(field(data, 'request_key')))
    except ValueError:
        raise Invalid('تعذّر التحقق من الطلب. أعيدي المحاولة.') from None


def money(data, key):
    value = field(data, key, 14)
    if not value:
        return 0
    if not re.fullmatch(r'[0-9]{1,8}(\.[0-9]{1,3})?', value):
        raise Invalid('أدخلي مبلغاً صالحاً بالدينار، حتى ثلاث خانات عشرية.')
    whole, _, fraction = value.partition('.')
    return int(whole) * 1000 + int(fraction.ljust(3, '0'))


def validate_confirmation(b):
    if b['total'] <= 0:
        raise Invalid('أدخلي السعر النهائي قبل التأكيد.')
    if b['kind'] in {'event', 'henna'} and (
        not b['starts'] or not b['ends'] or b['starts'] == b['ends']
        or (b['kind'] == 'henna' and b['ends'] < b['starts'])
    ):
        raise Invalid('راجعي وقت البداية والنهاية.')
    if b['kind'] == 'event' and not b['venue']:
        raise Invalid('أدخلي مكان المناسبة.')
    if b['kind'] == 'sale' and not b['items']:
        raise Invalid('أضيفي أسماء الأغراض أو المنتجات والكميات.')
    if b['kind'] == 'rental' and (not b['starts'] or not b['return_at']
                                  or b['return_at'] <= f"{b['day']}T{b['starts']}"):
        raise Invalid('حدّدي موعد إرجاع بعد وقت الاستلام.')


def occasion_key(name):
    return ' '.join(unicodedata.normalize('NFKC', name).casefold().split())


def add_occasion(db, data):
    name = ' '.join(unicodedata.normalize('NFC', field(data, 'name', 60)).split())
    if not name or any(unicodedata.category(character).startswith('C') for character in name):
        raise Invalid('أدخلي اسماً صالحاً لنوع المناسبة.')
    cursor = db.execute('INSERT OR IGNORE INTO occasion_types (name, name_key) VALUES (?, ?)',
                        (name, occasion_key(name)))
    if not cursor.rowcount:
        raise Invalid('نوع المناسبة موجود بالفعل.')


def booking_data(db, data):
    b = {key: field(data, key, limit) for key, limit in {
        'kind': 10, 'occasion': 60, 'branch': 10, 'day': 10,
        'starts': 5, 'ends': 5, 'return_at': 16, 'customer': 120,
        'phone': 32, 'venue': 160, 'items': 1000, 'notes': 1000,
    }.items()}
    if b['kind'] not in KINDS or b['branch'] not in {'souq', 'mall'}:
        raise Invalid('اختاري نوع الحجز والفرع.')
    if b['kind'] == 'event':
        occasion = db.execute('SELECT name FROM occasion_types WHERE name_key = ?',
                              (occasion_key(b['occasion']),)).fetchone()
        if not occasion:
            raise Invalid('اختاري نوع المناسبة.')
        b['occasion'] = occasion['name']
    try:
        if date.fromisoformat(b['day']).isoformat() != b['day']:
            raise ValueError
        for key in ('starts', 'ends'):
            if b[key] and time.fromisoformat(b[key]).isoformat(timespec='minutes') != b[key]:
                raise ValueError
        if b['return_at'] and datetime.fromisoformat(b['return_at']).isoformat(timespec='minutes') != b['return_at']:
            raise ValueError
    except ValueError:
        raise Invalid('راجعي التاريخ والأوقات.') from None
    if b['phone'] and not re.fullmatch(r'\+?[0-9٠-٩][0-9٠-٩ ()-]{6,24}', b['phone']):
        raise Invalid('راجعي رقم الهاتف.')
    if b['kind'] != 'event':
        b['occasion'] = ''
    if b['kind'] != 'rental':
        b['return_at'] = ''
    if b['kind'] in {'rental', 'sale'}:
        b['ends'] = ''
    if b['kind'] == 'sale':
        b['starts'] = ''
    b['total'] = money(data, 'total')
    return b


@contextmanager
def database(path, write=False):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    try:
        with db:
            if write:
                db.execute('BEGIN IMMEDIATE')
            yield db
    finally:
        db.close()


def bookings(db):
    rows = db.execute('''
        SELECT b.*, COALESCE(SUM(p.amount), 0) AS paid
        FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id
        GROUP BY b.id ORDER BY day, starts, b.id
    ''')
    result = [{k: value for k, value in dict(row).items() if k != 'request_key'} for row in rows]
    for booking in result:
        if booking['kind'] == 'rental':
            booking['rental_lines'] = operations.rental_lines(db, booking['id'])
    return result


def record_payment(db, booking_id, key, amount, method, branch, timestamp):
    if branch not in {'souq','mall'}:
        raise Invalid('اختاري صندوق فرع صالحاً.')
    operations.ensure_open(db, branch, timestamp[:10])
    db.execute('INSERT INTO payments (booking_id, request_key, amount, method, recorded_at, cash_branch) VALUES (?,?,?,?,?,?)',
               (booking_id, key, amount, method, timestamp, branch))


def stock_lines(db, booking, data, booking_id=None, confirm=False, existing=None, allow_changes=False):
    if booking['kind'] != 'rental':
        return [], False
    old = operations.rental_lines(db, booking_id)
    legacy = existing is not None and bool(existing['items']) and not old
    lines = (operations.rental_lines(db, booking_id, data.get('rental_lines'))
             if allow_changes else old)
    if confirm and not lines and not legacy:
        raise Invalid('اختاري غرضاً من المخزون قبل تأكيد حجز التأجير.')
    warning = confirm and operations.check_stock(db, booking, lines, booking_id,
                                                  data.get('stock_ack'), now().isoformat(timespec='seconds'))
    return lines, warning


def create(db, data):
    key = request_key(data)
    existing = db.execute('SELECT id FROM bookings WHERE request_key = ?', (key,)).fetchone()
    if existing:
        return existing['id']
    b = booking_data(db, data)
    initial = money(data, 'initial')
    draft = data.get('state') == 'draft'
    if draft:
        if b['kind'] not in {'event', 'rental'} or initial:
            raise Invalid('تُحفظ مسودات المناسبات والتأجير دون دفعة.')
        if b['kind'] == 'rental' and not b['starts']:
            raise Invalid('حدّدي وقت الاستلام.')
    else:
        validate_confirmation(b)
        if b['kind'] in {'event', 'rental'} and not initial:
            raise Invalid('يلزم تسجيل عربون لتأكيد الحجز.')
        if initial > b['total'] or initial and data.get('method') not in METHODS:
            raise Invalid('راجعي مبلغ الدفعة وطريقة الدفع.')
    lines, _ = stock_lines(db, b, data, confirm=not draft, allow_changes=True)
    if b['kind'] == 'rental':
        b['items'] = ''
    timestamp = now()
    prefix = f'DB-{timestamp.year}-'
    last = db.execute('SELECT COUNT(*) FROM bookings WHERE reference LIKE ?', (prefix + '%',)).fetchone()[0]
    b.update(reference=f'{prefix}{last + 1:04}', request_key=key,
             state='draft' if draft else 'confirmed', created_at=timestamp.isoformat(timespec='seconds'))
    columns = ', '.join(b.keys())
    placeholders = ', '.join('?' for _ in b)
    booking_id = db.execute(f'INSERT INTO bookings ({columns}) VALUES ({placeholders})', tuple(b.values())).lastrowid
    operations.replace_lines(db, booking_id, lines)
    if initial:
        record_payment(db, booking_id, key, initial, data['method'], field(data,'cash_branch',10) or b['branch'], b['created_at'])
    return booking_id


def audit(db, booking_id, actor, action, detail=''):
    db.execute('INSERT INTO booking_audit(booking_id,user_id,action,detail,recorded_at) VALUES (?,?,?,?,?)',
               (booking_id, actor['id'], action, detail, now().isoformat(timespec='seconds')))


def update(db, booking_id, action, data, actor):
    b = db.execute('SELECT * FROM bookings WHERE id = ?', (booking_id,)).fetchone()
    if not b:
        raise Invalid('الحجز غير موجود.')
    if action in {'edit', 'reschedule', 'postpone', 'cancel'} and data.get('version') != b['version']:
        raise Invalid('عُدّل الحجز منذ فتحه. حدّثي الصفحة وحاولي مجدداً.')
    paid = db.execute('SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = ?', (booking_id,)).fetchone()[0]
    if action == 'edit':
        if b['state'] not in {'draft', 'confirmed'}:
            raise Invalid('التعديل غير متاح في حالة الحجز الحالية.')
        fields = booking_data(db, {**data, 'kind': b['kind']})
        if fields['total'] < paid:
            raise Invalid('لا يمكن أن يقل السعر عن المبلغ المدفوع.')
        if b['state'] == 'confirmed':
            validate_confirmation(fields)
            if b['kind'] in {'event', 'rental'} and any(fields[k] != b[k] for k in ('day', 'starts', 'ends', 'return_at')):
                raise Invalid('استخدمي خيار تغيير الموعد لتعديل التاريخ أو الوقت.')
        elif b['kind'] == 'rental' and not fields['starts']:
            raise Invalid('حدّدي وقت الاستلام.')
        lines, warning = stock_lines(db, fields, data, booking_id, b['state'] == 'confirmed', b, allow_changes=True)
        if b['kind'] == 'rental':
            fields['items'] = b['items'] if not lines else ''
        changed = any(fields[key] != b[key] for key in fields)
        changed_lines = b['kind'] == 'rental' and lines != operations.rental_lines(db, booking_id)
        if changed or changed_lines:
            assignments = ', '.join(f'{key} = ?' for key in fields)
            db.execute(f'UPDATE bookings SET {assignments}, version = version + 1 WHERE id = ?',
                       (*fields.values(), booking_id))
            operations.replace_lines(db, booking_id, lines)
            audit(db, booking_id, actor, 'edit', 'تمت متابعة الحجز رغم تعارض المخزون.' if warning else '')
        return
    if action == 'reschedule':
        if b['kind'] not in {'event', 'rental'} or b['state'] not in {'confirmed','postponed'}:
            raise Invalid('تغيير الموعد غير متاح لهذا الحجز.')
        schedule = ('day', 'starts', 'ends', 'return_at')
        fields = booking_data(db, {**dict(b), **{key: data.get(key, '') for key in schedule},
                                   'total': str(b['total'] // 1000) + f".{b['total'] % 1000:03d}"})
        validate_confirmation(fields)
        if b['state'] == 'confirmed' and all(fields[k] == b[k] for k in schedule):
            raise Invalid('اختاري موعداً مختلفاً.')
        _, warning = stock_lines(db, fields, data, booking_id, True, b)
        db.execute("""UPDATE bookings SET day = ?, starts = ?, ends = ?, return_at = ?,
                      state = 'confirmed', version = version + 1 WHERE id = ?""",
                   (*(fields[k] for k in schedule), booking_id))
        previous = 'مؤجل دون موعد' if b['state'] == 'postponed' else f"{b['day']} {b['starts']}"
        detail = f"{previous} ← {fields['day']} {fields['starts']}"
        if warning:
            detail += ' · تمت المتابعة رغم تعارض المخزون.'
        audit(db, booking_id, actor, action, detail)
        return
    if action == 'pay':
        key = request_key(data)
        previous = db.execute('SELECT booking_id FROM payments WHERE request_key = ?', (key,)).fetchone()
        if previous:
            if previous['booking_id'] != booking_id:
                raise Invalid('تعذّر التحقق من الدفعة.')
            return
        amount = money(data, 'amount')
        if b['state'] not in {'draft','confirmed','delivered','returned','postponed'} or not 0 < amount <= b['total'] - paid or data.get('method') not in METHODS:
            raise Invalid('أدخلي دفعة موجبة لا تتجاوز المبلغ المتبقي واختاري طريقة الدفع.')
        warning = False
        if b['state'] == 'draft':
            validate_confirmation(b)
            _, warning = stock_lines(db, b, data, booking_id, True, b)
            db.execute("UPDATE bookings SET state = 'confirmed', version = version + 1 WHERE id = ?", (booking_id,))
        record_payment(db, booking_id, key, amount, data['method'], field(data,'cash_branch',10) or b['branch'], now().isoformat(timespec='seconds'))
        detail = f'{amount // 1000}.{amount % 1000:03d} د.أ'
        if warning:
            detail += ' · تم التأكيد رغم تعارض المخزون.'
        audit(db, booking_id, actor, 'pay', detail)
        return
    detail = ''
    if action == 'postpone' and b['kind'] in {'event','rental'} and b['state'] == 'confirmed':
        state = 'postponed'
    elif action == 'cancel' and b['state'] in {'confirmed','postponed'}:
        detail = field(data, 'reason', 500)
        if not detail:
            raise Invalid('أدخلي سبب الإلغاء.')
        state = 'cancelled'
    elif action == 'deliver' and b['kind'] == 'rental' and b['state'] == 'confirmed':
        state = 'delivered'
    elif action == 'return' and b['kind'] == 'rental' and b['state'] == 'delivered':
        state = 'returned'
    elif action == 'complete' and b['state'] == ('returned' if b['kind'] == 'rental' else 'confirmed'):
        if paid != b['total'] or (b['kind'] == 'event' and b['day'] > now().date().isoformat()):
            raise Invalid('يلزم سداد المبلغ كاملاً وحلول تاريخ المناسبة قبل الإنهاء.')
        state = 'completed'
    else:
        raise Invalid('الإجراء غير متاح في حالة الحجز الحالية.')
    db.execute('UPDATE bookings SET state = ?, version = version + 1 WHERE id = ?', (state, booking_id))
    audit(db, booking_id, actor, action, detail)


def seed(db):
    db.executemany('INSERT OR IGNORE INTO inventory_items(name,location,quantity) VALUES (?,?,?)',
                   [('طقم شمعدانات','warehouse',3), ('حامل زهور','warehouse',8), ('صينية تقديم','souq',6)])
    sample = db.execute("SELECT id FROM inventory_items WHERE name='طقم شمعدانات' AND location='warehouse'").fetchone()['id']
    if db.execute('SELECT 1 FROM bookings LIMIT 1').fetchone():
        return
    today = now().date()
    examples = [
        ('event', 'عرس', 'ليان منصور', 'souq', 0, '17:00', 'قاعة الياسمين', 450, 150, False),
        ('henna', '', 'سارة الخطيب', 'mall', 0, '19:30', 'فرع المول', 60, 60, False),
        ('event', 'خطوبة', 'ريم يوسف', 'mall', 1, '18:00', 'قاعة اللؤلؤ', 320, 100, False),
        ('rental', '', 'هبة محمود', 'souq', 3, '12:00', 'فرع السوق', 85, 30, False),
        ('event', 'حنة', 'جود الحسن', 'souq', 4, '16:00', 'قاعة الورد', 250, 0, True),
        ('sale', '', 'ميرا سمير', 'mall', 5, '', 'فرع المول', 42, 42, False),
    ]
    for kind, occasion, customer, branch, offset, starts, venue, total, initial, draft in examples:
        create(db, dict(kind=kind, occasion=occasion, customer=customer, branch=branch, starts=starts,
                        ends='22:00' if starts else '', day=(today + timedelta(days=offset)).isoformat(),
                        venue=venue, total=str(total), initial=str(initial), method='cash',
                        state='draft' if draft else 'confirmed',
                        return_at=f'{today + timedelta(days=offset + 1)}T17:00' if kind == 'rental' else '',
                        items='علبة هدايا × 6' if kind == 'sale' else '',
                        rental_lines=[{'id':sample,'quantity':2}] if kind == 'rental' else [],
                        request_key=str(uuid4())))


def init_db(path):
    schema = (ROOT / 'schema.sql').read_text()
    with database(path) as db:
        existing = db.execute('PRAGMA table_info(bookings)').fetchall()
        if existing and not any(column['name'] == 'version' for column in existing):
            db.execute('PRAGMA foreign_keys = OFF')
            db.execute('BEGIN IMMEDIATE')
            columns = ', '.join(column['name'] for column in existing)
            definition = schema.split(';', 1)[0].replace('IF NOT EXISTS bookings', 'bookings_next')
            db.execute(definition)
            db.execute(f'INSERT INTO bookings_next ({columns}) SELECT {columns} FROM bookings')
            db.execute('DROP TABLE bookings')
            db.execute('ALTER TABLE bookings_next RENAME TO bookings')
            if db.execute('PRAGMA foreign_key_check').fetchone():
                raise RuntimeError('Booking migration failed its foreign-key checks.')
            db.commit()
            db.execute('PRAGMA foreign_keys = ON')
        db.executescript(schema)
        db.execute('BEGIN IMMEDIATE')
        if not any(column['name'] == 'cash_branch' for column in db.execute('PRAGMA table_info(payments)')):
            db.execute("ALTER TABLE payments ADD COLUMN cash_branch TEXT CHECK(cash_branch IN ('souq','mall'))")
            db.execute('UPDATE payments SET cash_branch = (SELECT branch FROM bookings WHERE id = booking_id)')
        db.execute('CREATE INDEX IF NOT EXISTS payments_cash_day ON payments(cash_branch, substr(recorded_at,1,10))')


def configure_mode(path, demo):
    desired = 'demo' if demo else 'production'
    with database(path, write=True) as db:
        row = db.execute('SELECT mode FROM deployment_mode WHERE singleton = 1').fetchone()
        if row:
            current = row['mode']
        else:
            users = {row['username'] for row in db.execute('SELECT username FROM users')}
            demo_names = {username for username, _, _ in accounts.DEMO_USERS}
            if demo_names <= users:
                current = 'demo'
            elif users or db.execute('SELECT 1 FROM bookings LIMIT 1').fetchone():
                current = 'production'
            else:
                current = desired
        if current != desired:
            raise ValueError(f'The database belongs to {current} mode. Use a separate database for {desired} mode.')
        db.execute('INSERT OR IGNORE INTO deployment_mode VALUES (1, ?)', (desired,))


class Forbidden(Exception):
    pass


class Handler(BaseHTTPRequestHandler):
    timeout = 20

    def send_bytes(self, content, content_type, status=200, cookie=None):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self'; frame-ancestors 'self'")
        if cookie is not None:
            secure = '' if self.server.demo else '; Secure'
            lifetime = accounts.LIFETIME if cookie else 0
            self.send_header('Set-Cookie', f'dania_session={cookie}; Max-Age={lifetime}; Path=/; HttpOnly; SameSite=Strict{secure}')
        self.end_headers()
        self.wfile.write(content)

    def send_json(self, data, status=200, cookie=None):
        self.send_bytes(json.dumps(data, ensure_ascii=False).encode(), 'application/json; charset=utf-8', status, cookie)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/healthz':
            try:
                uri = self.server.db_path.resolve().as_uri() + '?mode=ro'
                with closing(sqlite3.connect(uri, uri=True, timeout=1)) as db:
                    db.execute('SELECT id FROM bookings LIMIT 1').fetchone()
                self.send_json({'status':'ok'})
            except sqlite3.Error:
                self.send_json({'status':'unavailable'}, HTTPStatus.SERVICE_UNAVAILABLE)
            return
        if path in ASSETS:
            asset = ROOT / 'static' / ASSETS[path]
            mime = mimetypes.guess_type(asset)[0] or 'application/octet-stream'
            self.send_bytes(asset.read_bytes(), mime + ('; charset=utf-8' if mime.startswith('text/') else ''))
            return
        if path == '/api/cashbox':
            return self.get_cashbox()
        with database(self.server.db_path) as db:
            actor = accounts.actor(db, accounts.cookie_token(self.headers))
            if path == '/api/session':
                self.send_json({'user': actor, 'demo': self.server.demo})
            elif not actor:
                self.send_json({'error': 'سجّلي الدخول للمتابعة.'}, 401)
            elif path == '/api/warehouse' and actor['role'] == 'warehouse':
                rows = db.execute("""SELECT id, reference, branch, day, starts, return_at, items, state
                    FROM bookings WHERE kind = 'rental' AND state IN ('confirmed','delivered','returned')
                    ORDER BY day, starts, id""")
                rentals = []
                for row in rows:
                    booking = dict(row)
                    lines = operations.rental_lines(db, booking['id'])
                    booking['rental_lines'] = [item for item in lines if item['location'] == 'warehouse']
                    if booking['rental_lines'] or (not lines and booking['items']):
                        rentals.append(booking)
                self.send_json({'today': now().date().isoformat(), 'bookings': rentals})
            elif actor['role'] == 'warehouse':
                self.send_json({'error': 'هذه الصفحة غير متاحة لدور المستودع.'}, 403)
            elif path == '/api/bookings':
                occasion_types = [row['name'] for row in db.execute('SELECT name FROM occasion_types ORDER BY rowid')]
                self.send_json({'today': now().date().isoformat(), 'demo': self.server.demo,
                                'occasion_types': occasion_types, 'bookings': bookings(db),
                                'inventory': operations.inventory(db)})
            elif path == '/api/users' and actor['role'] == 'admin':
                self.send_json([dict(row) for row in db.execute('SELECT id, username, name, role, active FROM users ORDER BY id')])
            elif match := re.fullmatch(r'/api/bookings/([0-9]{1,18})/payments', path):
                rows = db.execute('SELECT amount, method, recorded_at, cash_branch FROM payments WHERE booking_id = ? ORDER BY id',
                                  (int(match[1]),))
                self.send_json([dict(row) for row in rows])
            elif match := re.fullmatch(r'/api/bookings/([0-9]{1,18})/audit', path):
                rows = db.execute("""SELECT a.action, a.detail, a.recorded_at, u.name FROM booking_audit a
                    JOIN users u ON u.id = a.user_id WHERE a.booking_id = ? ORDER BY a.id DESC""", (int(match[1]),))
                self.send_json([dict(row) for row in rows])
            else:
                self.send_json({'error': 'الصفحة غير موجودة.'}, 404)

    def get_cashbox(self):
        with database(self.server.db_path) as db:
            db.execute('BEGIN')
            actor = accounts.actor(db, accounts.cookie_token(self.headers))
            if not actor or actor['role'] == 'warehouse':
                self.send_json({'error':'الصندوق متاح لموظفات الحجوزات والإدارة.'}, 403 if actor else 401)
                return
            params = parse_qs(urlsplit(self.path).query)
            branch, day = (params.get(key, [''])[0] for key in ('branch','day'))
            try:
                operations.cash_scope(branch, day, now().date().isoformat())
            except Invalid as error:
                self.send_json({'error':str(error)}, 400)
                return
            self.send_json(operations.cashbox(db, branch, day))

    def do_POST(self):
        path = urlsplit(self.path).path
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if self.headers.get_content_type() != 'application/json' or not 0 < size <= 16384:
                raise Invalid('الطلب غير صالح.')
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise Invalid('الطلب غير صالح.')
            token = accounts.cookie_token(self.headers)
            with database(self.server.db_path, write=True) as db:
                if path in {'/api/login','/api/demo-login'}:
                    cookie = self.sign_in(db, path, data, token)
                    result = {}
                    status = 200 if cookie else 401
                    if not cookie:
                        result = {'error': 'بيانات الدخول غير صحيحة أو تم تجاوز عدد المحاولات.'}
                elif path == '/api/logout':
                    db.execute('DELETE FROM sessions WHERE token = ?', (accounts.digest(token),))
                    result, status, cookie = {}, 200, ''
                else:
                    actor = accounts.actor(db, token)
                    if not actor:
                        result, status, cookie = {'error': 'سجّلي الدخول للمتابعة.'}, 401, None
                    else:
                        result, status = self.mutate(db, actor, path, data)
                        cookie = None
            self.send_json(result, status, cookie)
        except Forbidden as error:
            self.send_json({'error': str(error)}, 403)
        except StockConflict as error:
            self.send_json({'error':str(error), 'warnings':error.warnings, 'stock_ack':error.acknowledgement}, 409)
        except Invalid as error:
            self.send_json({'error': str(error)}, 400)
        except (ValueError, TypeError):
            self.send_json({'error': 'راجعي القيم المدخلة.'}, 400)
        except sqlite3.OperationalError as error:
            self.log_error('Database operation failed: %s', error)
            self.send_json({'error': 'تعذّر حفظ الطلب الآن. أعيدي المحاولة.'}, HTTPStatus.SERVICE_UNAVAILABLE)

    def sign_in(self, db, path, data, token):
        if path == '/api/demo-login':
            if not self.server.demo:
                raise Forbidden('تسجيل الدخول التجريبي غير متاح.')
            name = field(data, 'username', 40)
            allowed = {username for username, _, _ in accounts.DEMO_USERS}
            row = db.execute('SELECT id FROM users WHERE username = ? AND active = 1', (name,)).fetchone()
            user_id = row['id'] if row and name in allowed else None
        else:
            password = data.get('password', '')
            if not isinstance(password, str):
                raise Invalid('راجعي كلمة المرور.')
            user_id = accounts.login(db, field(data, 'username', 40).lower(), password)
        if not user_id:
            return None
        db.execute('DELETE FROM sessions WHERE token = ?', (accounts.digest(token),))
        return accounts.session(db, user_id)

    def mutate(self, db, actor, path, data):
        if path in {'/api/users','/api/occasion-types'}:
            if actor['role'] != 'admin':
                raise Forbidden('هذا الإجراء متاح للمديرة فقط.')
            if path == '/api/occasion-types':
                add_occasion(db, data)
            else:
                try:
                    accounts.add_user(db, field(data, 'username', 40).lower(), field(data, 'name', 80),
                                      field(data, 'role', 12), data.get('password', ''))
                except ValueError as error:
                    raise Invalid(str(error)) from None
            return {}, 200
        if match := re.fullmatch(r'/api/users/([0-9]{1,18})/deactivate', path):
            target = int(match[1])
            if actor['role'] != 'admin' or target == actor['id']:
                raise Forbidden('لا يمكن تعطيل هذا الحساب.')
            account = db.execute('SELECT username FROM users WHERE id = ?', (target,)).fetchone()
            if not account:
                raise Invalid('الحساب غير موجود.')
            if self.server.demo and account['username'] in {name for name, _, _ in accounts.DEMO_USERS}:
                raise Forbidden('لا يمكن تعطيل الحسابات التجريبية الأساسية.')
            db.execute('UPDATE users SET active = 0 WHERE id = ?', (target,))
            db.execute('DELETE FROM sessions WHERE user_id = ?', (target,))
            return {}, 200
        if actor['role'] == 'warehouse':
            raise Forbidden('هذا الإجراء غير متاح لدور المستودع.')
        timestamp = now().isoformat(timespec='seconds')
        if match := re.fullmatch(r'/api/inventory(?:/([0-9]{1,18}))?', path):
            item_id = int(match[1]) if match[1] else None
            return {'id':operations.save_item(db, data, item_id, actor, timestamp)}, 200
        if path in {'/api/cashbox/close','/api/cashbox/reopen','/api/cashbox/movement'}:
            branch, day = (field(data, key, 10) for key in ('branch','day'))
            operations.cash_scope(branch, day, timestamp[:10])
            if path.endswith('/close'):
                operations.close_cashbox(db, branch, day, actor, timestamp, data.get('revision'))
            elif path.endswith('/movement'):
                operations.record_movement(db, branch, day, field(data,'direction',4), field(data,'method',8),
                                           money(data,'amount'), field(data,'description',160), request_key(data), actor, timestamp)
            else:
                if actor['role'] != 'admin':
                    raise Forbidden('إعادة فتح الصندوق متاحة للمديرة فقط.')
                operations.reopen_cashbox(db, branch, day, actor, timestamp, field(data,'reason',500), data.get('closure_id'))
            return {}, 200
        if path == '/api/bookings':
            existing = db.execute('SELECT id FROM bookings WHERE request_key = ?', (request_key(data),)).fetchone()
            booking_id = create(db, data)
            if not existing:
                audit(db, booking_id, actor, 'create', 'تمت المتابعة رغم تعارض المخزون.' if data.get('stock_ack') else '')
            return {'id': booking_id}, 200
        if match := re.fullmatch(r'/api/bookings/([0-9]{1,18})/(edit|pay|deliver|return|complete|reschedule|postpone|cancel)', path):
            booking_id = int(match[1])
            update(db, booking_id, match[2], data, actor)
            return {'id': booking_id}, 200
        return {'error': 'الصفحة غير موجودة.'}, 404


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=3000)
    parser.add_argument('--db', type=Path)
    parser.add_argument('--demo', action='store_true')
    parser.add_argument('--create-admin', metavar='USERNAME')
    args = parser.parse_args()
    db_path = args.db or ROOT / 'data' / ('demo.sqlite3' if args.demo else 'bookings.sqlite3')
    db_path.parent.mkdir(parents=True, exist_ok=True)
    init_db(db_path)
    try:
        configure_mode(db_path, args.demo)
    except ValueError as error:
        parser.error(str(error))
    if args.create_admin:
        password = getpass.getpass('Administrator password: ')
        if password != getpass.getpass('Confirm password: '):
            parser.error('Passwords do not match.')
        with database(db_path, write=True) as db:
            accounts.add_user(db, args.create_admin.lower(), 'المديرة', 'admin', password)
        return
    if args.demo:
        with database(db_path, write=True) as db:
            seed(db)
            for username, name, role in accounts.DEMO_USERS:
                if not db.execute('SELECT 1 FROM users WHERE username = ?', (username,)).fetchone():
                    accounts.add_user(db, username, name, role, secrets.token_urlsafe(24))
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        server.db_path = db_path
        server.demo = args.demo
        print(f'Listening on {args.host}:{args.port}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
