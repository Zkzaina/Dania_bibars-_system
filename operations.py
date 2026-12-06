"""Inventory allocation and branch cashbox operations."""
from datetime import date
import hashlib
import json
import sqlite3

LOCATIONS = {'warehouse': 'المستودع', 'souq': 'فرع السوق', 'mall': 'فرع المول'}
METHODS = ('cash', 'cliq', 'transfer')


class Invalid(ValueError):
    pass


class StockConflict(Invalid):
    def __init__(self, warnings, acknowledgement):
        super().__init__('الكمية المطلوبة تتجاوز المتوفر خلال الموعد.')
        self.warnings = warnings
        self.acknowledgement = acknowledgement


def inventory(db):
    return [dict(row) for row in db.execute(
        'SELECT id,name,location,quantity,version FROM inventory_items ORDER BY name,location,id'
    )]


def save_item(db, data, item_id, actor, timestamp):
    name, location, quantity = (data.get(key) for key in ('name','location','quantity'))
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100:
        raise Invalid('أدخلي اسم الغرض.')
    if not isinstance(location, str) or location not in LOCATIONS or type(quantity) is not int or not 0 <= quantity <= 99999:
        raise Invalid('اختاري موقعاً وأدخلي كمية صحيحة من صفر إلى 99999.')
    values = {'name': ' '.join(name.split()), 'location': location, 'quantity': quantity}
    previous = {}
    try:
        if item_id is None:
            cursor = db.execute('INSERT INTO inventory_items(name,location,quantity) VALUES (?,?,?)', tuple(values.values()))
            item_id = cursor.lastrowid
        else:
            row = db.execute('SELECT * FROM inventory_items WHERE id = ?', (item_id,)).fetchone()
            if not row or row['version'] != data.get('version'):
                raise Invalid('تغيّرت بيانات الغرض. حدّثي الصفحة وحاولي مجدداً.')
            previous = {key: row[key] for key in values}
            db.execute('UPDATE inventory_items SET name=?,location=?,quantity=?,version=version+1 WHERE id=?',
                       (*values.values(), item_id))
    except sqlite3.IntegrityError:
        raise Invalid('يوجد غرض بهذا الاسم في الموقع نفسه.') from None
    db.execute('INSERT INTO inventory_audit(item_id,user_id,previous,current,recorded_at) VALUES (?,?,?,?,?)',
               (item_id, actor['id'], json.dumps(previous), json.dumps(values), timestamp))
    return item_id


def rental_lines(db, booking_id=None, values=None):
    if values is None:
        return [dict(row) for row in db.execute("""
            SELECT i.id, i.name, i.location, r.quantity
            FROM rental_items r JOIN inventory_items i ON i.id = r.item_id
            WHERE r.booking_id = ? ORDER BY i.id
        """, (booking_id,))]
    if not isinstance(values, list) or len(values) > 50:
        raise Invalid('اختاري حتى 50 غرضاً مختلفاً.')
    result = []
    seen = set()
    for line in values:
        if not isinstance(line, dict):
            raise Invalid('راجعي أغراض الحجز.')
        item_id, quantity = line.get('id'), line.get('quantity')
        if type(item_id) is not int or not 0 < item_id < 10**18 or type(quantity) is not int or not 1 <= quantity <= 99999:
            raise Invalid('اختاري الغرض وأدخلي كمية موجبة.')
        if item_id in seen:
            raise Invalid('أدخلي كل غرض مرة واحدة مع إجمالي الكمية.')
        row = db.execute('SELECT id,name,location FROM inventory_items WHERE id = ?', (item_id,)).fetchone()
        if not row:
            raise Invalid('أحد الأغراض غير موجود في المخزون.')
        result.append({**dict(row), 'quantity':quantity})
        seen.add(item_id)
    return sorted(result, key=lambda row: row['id'])


def replace_lines(db, booking_id, lines):
    db.execute('DELETE FROM rental_items WHERE booking_id = ?', (booking_id,))
    db.executemany('INSERT INTO rental_items VALUES (?,?,?)',
                   ((booking_id, row['id'], row['quantity']) for row in lines))


def check_stock(db, booking, lines, booking_id, acknowledgement, timestamp):
    start = booking['day'] + 'T' + booking['starts']
    end = booking['return_at']
    warnings = []
    for line in lines:
        stock = db.execute('SELECT quantity FROM inventory_items WHERE id=?', (line['id'],)).fetchone()['quantity']
        reserved = db.execute("""
            SELECT b.reference, b.day || 'T' || b.starts AS starts, b.return_at AS ends, b.state, r.quantity
            FROM rental_items r JOIN bookings b ON b.id=r.booking_id
            WHERE r.item_id=? AND b.id<>? AND b.state IN ('confirmed','delivered')
              AND b.day || 'T' || b.starts < ?
              AND (b.return_at > ? OR (b.state='delivered' AND b.return_at <= ?))
            ORDER BY b.id
        """, (line['id'], booking_id or 0, end, start, timestamp[:16]))
        counts = {}
        periods = []
        for row in reserved:
            begins = max(start, row['starts'])
            until = end if row['state'] == 'delivered' and row['ends'] <= timestamp[:16] else min(end, row['ends'])
            counts[begins] = counts.get(begins, 0) + row['quantity']
            counts[until] = counts.get(until, 0) - row['quantity']
            periods.append((row['reference'], begins, until, row['quantity']))
        current = peak = 0
        conflicts = set()
        for minute, delta in sorted(counts.items()):
            current += delta
            peak = max(peak, current)
            if current + line['quantity'] > stock:
                conflicts.update(ref for ref, begins, until, _ in periods if begins <= minute < until)
        if peak + line['quantity'] > stock:
            warnings.append({'id':line['id'], 'name':line['name'], 'location':line['location'],
                             'stock':stock, 'requested':line['quantity'], 'available':max(0, stock - peak),
                             'references':sorted(conflicts)})
    if warnings:
        fingerprint = hashlib.sha256(json.dumps([booking_id, start, end, warnings], sort_keys=True).encode()).hexdigest()
        if acknowledgement != fingerprint:
            raise StockConflict(warnings, fingerprint)
    return bool(warnings)


def cash_scope(branch, day, today):
    if branch not in {'souq','mall'}:
        raise Invalid('اختاري الفرع.')
    try:
        if date.fromisoformat(day).isoformat() != day or day > today:
            raise ValueError
    except (ValueError, TypeError):
        raise Invalid('اختاري تاريخ اليوم أو تاريخاً سابقاً.') from None


def active_closure(db, branch, day):
    return db.execute('SELECT id FROM cash_closures WHERE branch=? AND day=? AND reopened_at IS NULL',
                      (branch, day)).fetchone()


def ensure_open(db, branch, day):
    if active_closure(db, branch, day):
        raise Invalid('صندوق هذا الفرع مقفل لهذا اليوم. اطلبِي من المديرة إعادة فتحه.')


def cashbox(db, branch, day):
    movements = [dict(row) for row in db.execute("""
        SELECT p.recorded_at, 'in' AS direction, p.method, p.amount, b.reference AS description,
               b.id AS booking_id, NULL AS actor
        FROM payments p JOIN bookings b ON b.id=p.booking_id
        WHERE p.cash_branch=? AND substr(p.recorded_at,1,10)=?
        UNION ALL
        SELECT m.recorded_at, m.direction, m.method, m.amount, m.description, NULL, u.name
        FROM cash_movements m JOIN users u ON u.id=m.user_id WHERE m.branch=? AND m.day=?
        ORDER BY recorded_at DESC, booking_id DESC
    """, (branch, day, branch, day))]
    totals = {method: {'in':0,'out':0} for method in METHODS}
    for movement in movements:
        totals[movement['method']][movement['direction']] += movement['amount']
    closures = [dict(row) for row in db.execute("""
        SELECT c.id,c.snapshot,c.closed_at,c.reopened_at,c.reopen_reason,
               closed.name AS closed_name, reopened.name AS reopened_name
        FROM cash_closures c JOIN users closed ON closed.id=c.closed_by
        LEFT JOIN users reopened ON reopened.id=c.reopened_by
        WHERE c.branch=? AND c.day=? ORDER BY c.id DESC
    """, (branch, day))]
    for closure in closures:
        closure['snapshot'] = json.loads(closure['snapshot'])
    revision = hashlib.sha256(json.dumps([movements, closures], sort_keys=True).encode()).hexdigest()
    return {'totals':totals, 'movements':movements, 'closures':closures, 'revision':revision,
            'closed':bool(closures and closures[0]['reopened_at'] is None)}


def record_movement(db, branch, day, direction, method, amount, description, key, actor, timestamp):
    if db.execute('SELECT id FROM cash_movements WHERE request_key=?', (key,)).fetchone():
        return
    if direction not in ('in','out') or method not in METHODS or amount <= 0 or not description:
        raise Invalid('راجعي نوع الحركة وطريقة الدفع والمبلغ والبيان.')
    ensure_open(db, branch, day)
    db.execute("""INSERT INTO cash_movements(request_key,branch,day,direction,method,amount,description,user_id,recorded_at)
        VALUES (?,?,?,?,?,?,?,?,?)""", (key, branch, day, direction, method, amount, description, actor['id'], timestamp))


def close_cashbox(db, branch, day, actor, timestamp, revision):
    ensure_open(db, branch, day)
    current = cashbox(db, branch, day)
    if current['revision'] != revision:
        raise Invalid('تغيّرت حركات الصندوق. أغلقي التأكيد وحدّثي الملخص قبل التسكير.')
    snapshot = current['totals']
    db.execute('INSERT INTO cash_closures(branch,day,snapshot,closed_by,closed_at) VALUES (?,?,?,?,?)',
               (branch, day, json.dumps(snapshot), actor['id'], timestamp))


def reopen_cashbox(db, branch, day, actor, timestamp, reason, closure_id):
    closure = active_closure(db, branch, day)
    if not closure or closure['id'] != closure_id:
        raise Invalid('تغيّرت حالة الصندوق. حدّثي الصفحة وحاولي مجدداً.')
    if not reason:
        raise Invalid('اكتبي سبب إعادة فتح الصندوق.')
    db.execute('UPDATE cash_closures SET reopened_by=?,reopened_at=?,reopen_reason=? WHERE id=?',
               (actor['id'], timestamp, reason, closure_id))
