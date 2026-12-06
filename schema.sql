CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY,
    reference TEXT UNIQUE,
    request_key TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('event','henna','rental','sale')),
    occasion TEXT NOT NULL,
    branch TEXT NOT NULL CHECK(branch IN ('souq','mall')),
    day TEXT NOT NULL,
    starts TEXT NOT NULL,
    ends TEXT NOT NULL,
    return_at TEXT NOT NULL,
    customer TEXT NOT NULL,
    phone TEXT NOT NULL,
    venue TEXT NOT NULL,
    items TEXT NOT NULL,
    notes TEXT NOT NULL,
    total INTEGER NOT NULL CHECK(total >= 0),
    state TEXT NOT NULL CHECK(state IN ('draft','confirmed','delivered','returned','completed','postponed','cancelled')),
    created_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id),
    request_key TEXT UNIQUE NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    method TEXT NOT NULL CHECK(method IN ('cash','cliq','transfer')),
    recorded_at TEXT NOT NULL,
    cash_branch TEXT NOT NULL CHECK(cash_branch IN ('souq','mall'))
);

CREATE TABLE IF NOT EXISTS occasion_types (
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
);
INSERT OR IGNORE INTO occasion_types (name, name_key) VALUES
    ('عرس', 'عرس'), ('خطوبة', 'خطوبة'), ('حنة', 'حنة'), ('تخرج', 'تخرج'), ('أخرى', 'أخرى');

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin','staff','warehouse')),
    salt BLOB NOT NULL,
    password_hash BLOB NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    failures INTEGER NOT NULL DEFAULT 0,
    last_failure INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS booking_audit (
    id INTEGER PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    detail TEXT NOT NULL,
    recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS booking_audit_booking ON booking_audit(booking_id, id);

CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL CHECK(location IN ('warehouse','souq','mall')),
    quantity INTEGER NOT NULL CHECK(quantity >= 0),
    version INTEGER NOT NULL DEFAULT 0,
    UNIQUE(name, location)
);
CREATE TABLE IF NOT EXISTS rental_items (
    booking_id INTEGER NOT NULL REFERENCES bookings(id),
    item_id INTEGER NOT NULL REFERENCES inventory_items(id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    PRIMARY KEY(booking_id, item_id)
);
CREATE INDEX IF NOT EXISTS rental_items_by_item ON rental_items(item_id, booking_id);
CREATE TABLE IF NOT EXISTS inventory_audit (
    id INTEGER PRIMARY KEY,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    previous TEXT NOT NULL,
    current TEXT NOT NULL,
    recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_movements (
    id INTEGER PRIMARY KEY,
    request_key TEXT NOT NULL UNIQUE,
    branch TEXT NOT NULL CHECK(branch IN ('souq','mall')),
    day TEXT NOT NULL,
    direction TEXT NOT NULL CHECK(direction IN ('in','out')),
    method TEXT NOT NULL CHECK(method IN ('cash','cliq','transfer')),
    amount INTEGER NOT NULL CHECK(amount > 0),
    description TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cash_movements_by_day ON cash_movements(branch, day);
CREATE TABLE IF NOT EXISTS cash_closures (
    id INTEGER PRIMARY KEY,
    branch TEXT NOT NULL CHECK(branch IN ('souq','mall')),
    day TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    closed_by INTEGER NOT NULL REFERENCES users(id),
    closed_at TEXT NOT NULL,
    reopened_by INTEGER REFERENCES users(id),
    reopened_at TEXT,
    reopen_reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS active_cash_closure ON cash_closures(branch, day) WHERE reopened_at IS NULL;

CREATE TABLE IF NOT EXISTS deployment_mode (
    singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
    mode TEXT NOT NULL CHECK(mode IN ('demo','production'))
);
