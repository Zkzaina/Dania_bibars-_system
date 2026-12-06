'use strict';

const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8 9h8M8 13h8M8 17h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6m18 6h-5a2 2 0 0 0 0 4h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  next: '<path d="m15 6-6 6 6 6"/>',
  prev: '<path d="m9 6 6 6-6 6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  event: '<path d="m4 20 3-11 8 8-11 3ZM12 4l1 3m5-4-2 5m5 3-4 2M7 14l3 3"/>',
  henna: '<path d="M12 21c5 0 8-3 8-7-4 0-6 1-8 7Zm0 0c-5 0-8-3-8-7 4 0 6 1 8 7Zm0 0C8 14 8 9 12 5c4 4 4 9 0 16Z"/>',
  rental: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4M12 12 3 8m9 4v9M8 5l9 5"/>',
  sale: '<path d="M4 8h16l1 13H3L4 8Zm5 2V6a3 3 0 0 1 6 0v4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  star: '<path d="m12 3 2.7 5.6 6.3.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.5l6.3-.9L12 3Z"/>',
  chart: '<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  message: '<path d="M20 16a2 2 0 0 1-2 2H9l-5 3V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2ZM8 9h8m-8 4h5"/>',
  settings: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

const views = {
  home: 'لوحة التحكم', bookings: 'الحجوزات', calendar: 'التقويم',
  customers: 'العملاء', finance: 'المالية', cashbox: 'الصندوق اليومي', inventory: 'المخزون', settings: 'الإعدادات',
};
const navigation = [
  [['home', 'home'], ['bookings', 'list'], ['calendar', 'calendar'], ['customers', 'people'],
   ['freelancers', 'people', 'الفري لانسرز'], ['finance', 'wallet'], ['cashbox', 'wallet']],
  [['inventory', 'rental'], ['purchasing', 'sale', 'الموردون والمشتريات'],
   ['catalog', 'list', 'الكتالوج'], ['reviews', 'star', 'التقييمات']],
  [['reports', 'chart', 'التقارير'], ['commissions', 'wallet', 'العمولات والرواتب'],
   ['messages', 'message', 'سجل الرسائل'], ['settings', 'settings']],
];
const pending = Object.fromEntries(navigation.flat().filter(([, , label]) => label)
  .map(([key, , label]) => [key, label]));
const kinds = {event: 'مناسبة', henna: 'رسم حنة', rental: 'تأجير أغراض', sale: 'بيع منتجات'};
const states = {draft: 'مسودة', confirmed: 'مؤكد', delivered: 'مُسلَّم', returned: 'مُرجَع', completed: 'منتهٍ', postponed: 'مؤجل', cancelled: 'ملغى'};
const branches = {souq: 'فرع السوق', mall: 'فرع المول'};
const locations = {warehouse: 'المستودع', ...branches};
const methods = {cash: 'نقداً', cliq: 'كليك', transfer: 'تحويل بنكي'};
const $ = (id) => document.getElementById(id);
const dialog = $('dialog');
const filters = {q: '', branch: '', state: '', payment: '', day: ''};
const dateLabel = new Intl.DateTimeFormat('ar-JO-u-nu-latn', {weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const monthLabel = new Intl.DateTimeFormat('ar-JO-u-nu-latn', {month:'long', year:'numeric', timeZone:'UTC'});
const number = new Intl.NumberFormat('en-JO');
const amount = new Intl.NumberFormat('en-JO', {minimumFractionDigits:3, maximumFractionDigits:3});

const roles = {admin:'المديرة', staff:'موظفة الحجوزات', warehouse:'موظف المستودع'};
const auditActions = {create:'إنشاء الحجز', edit:'تعديل الحجز', pay:'تسجيل دفعة', reschedule:'تغيير الموعد',
  postpone:'تأجيل دون موعد', cancel:'إلغاء الحجز', deliver:'تسليم الأغراض', return:'استلام الأغراض', complete:'إنهاء الحجز'};
let user;
let demo;
let users = [];
let data;
let selectedDay;
let month;
let toastTimer;
let cashBranch = 'souq';
let cashDay;
let cashSummary;
let cashRequest = 0;

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
}

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

function fmtDay(day) {
  return day.split('-').reverse().join('/');
}

function jd(value) {
  return `<bdi class="mono number">${amount.format(value / 1000)}</bdi> <span class="unit">د.أ</span>`;
}

function button(label, action, glyph = '', classes = '') {
  return `<button type="button" class="button ${classes}" data-action="${action}">${glyph ? icon(glyph) : ''}${label}</button>`;
}

function newButton() {
  return button('حجز جديد', 'new', 'plus', 'primary');
}

function status(booking) {
  return `<span class="status ${booking.state}">${states[booking.state]}</span>`;
}

function displayName(booking) {
  return booking.customer || 'بدون عميل';
}

function currentView() {
  const key = location.hash.slice(1);
  return Object.hasOwn(views, key) || Object.hasOwn(pending, key) ? key : 'home';
}

async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && user && !path.endsWith('login')) showSignIn();
    throw Object.assign(new Error(result.error || 'تعذّر تنفيذ الطلب.'), {details: result});
  }
  return result;
}

async function start() {
  const session = await api('/api/session');
  user = session.user;
  demo = session.demo;
  if (user) await refresh();
  else showSignIn();
}

async function refresh() {
  if (user.role === 'warehouse') {
    data = await api('/api/warehouse');
  } else {
    [data, users] = await Promise.all([
      api('/api/bookings'), user.role === 'admin' ? api('/api/users') : Promise.resolve([]),
    ]);
  }
  document.body.classList.remove('signed-out');
  selectedDay ??= data.today;
  month ??= selectedDay.slice(0, 7);
  cashDay ??= data.today;
  render();
}

function showSignIn() {
  user = null;
  data = null;
  users = [];
  cashSummary = null;
  cashRequest++;
  if (dialog.open) dialog.close();
  document.body.classList.add('signed-out');
  $('account').replaceChildren();
  $('nav').replaceChildren();
  $('crumb').textContent = '';
  $('today-label').textContent = '';
  $('main').innerHTML = `<section class="panel sign-in">
    <header><img src="/logo.jpg" alt=""><h1>دانيا بيبرس</h1><p>تسجيل دخول الموظفين</p></header>
    <form id="sign-in-form">
      ${input('اسم المستخدم', 'username', '', 'text', 'required autocomplete="username" maxlength="40" dir="ltr"')}
      ${input('كلمة المرور', 'password', '', 'password', 'required autocomplete="current-password" maxlength="128"')}
      <button class="button primary" type="submit">تسجيل الدخول</button>
      <p id="form-error" class="form-error" role="alert"></p>
    </form>
    ${demo ? `<div class="demo-accounts"><strong>حسابات تجريبية</strong>
      ${button('تجربة دور المديرة', 'demo-admin')}
      ${button('تجربة دور الموظفة', 'demo-staff')}
      ${button('تجربة دور المستودع', 'demo-warehouse')}
    </div>` : ''}
  </section>`;
  const form = $('sign-in-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    submit(form.closest('.sign-in'), '/api/login', fields, start);
  });
}

function stat(label, value, glyph, color, filter) {
  return `<button type="button" class="stat" data-action="${filter}"><span><span class="label">${label}</span><span class="number">${value}</span></span><span class="stat-icon ${color}">${icon(glyph)}</span></button>`;
}

function panelTitle(title, subtitle, action = '') {
  return `<header class="panel-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${action}</header>`;
}

function bookingTable(rows, compact = false) {
  if (!rows.length) return '<p class="empty">لا توجد حجوزات مطابقة.</p>';
  return `<div class="scroll-table"><table>
    <thead><tr><th scope="col">الحجز</th><th scope="col">الموعد</th><th scope="col">الفرع</th><th scope="col">الحالة</th>${compact ? '' : '<th scope="col">المتبقي</th>'}<th scope="col" aria-label="التفاصيل"></th></tr></thead>
    <tbody>${rows.map((b) => `<tr data-id="${b.id}">
      <td><div class="inline"><span class="kind-icon ${b.kind}">${icon(b.kind)}</span><div><div class="cell-title">${esc(displayName(b))}</div><div class="cell-sub">${esc(b.occasion || kinds[b.kind])} · <bdi class="mono">${esc(b.reference)}</bdi></div></div></div></td>
      <td>${b.state === 'postponed' ? 'بانتظار موعد' : `<bdi class="mono">${fmtDay(b.day)}</bdi>`}${b.starts && b.state !== 'postponed' ? `<div class="cell-sub"><bdi class="mono">${b.starts}</bdi></div>` : ''}</td>
      <td>${branches[b.branch]}</td><td>${status(b)}</td>${compact ? '' : `<td>${b.state === 'cancelled' ? '—' : jd(b.total - b.paid)}</td>`}
      <td><button class="button flat icon-only" type="button" aria-label="تفاصيل ${esc(b.reference)}" data-id="${b.id}">${icon('next')}</button></td>
    </tr>`).join('')}</tbody></table></div>`;
}

function calendar() {
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const occupied = new Set(data.bookings.filter((b) => !['draft','cancelled','postponed'].includes(b.state)).map((b) => b.day));
  const cells = Array.from({length:days}, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, '0')}`;
    return `<button type="button" class="day ${occupied.has(day) ? 'has-booking' : ''} ${data.today === day ? 'is-today' : ''}" data-day="${day}" aria-label="${dateLabel.format(new Date(day))}" aria-pressed="${selectedDay === day}">${i + 1}</button>`;
  });
  return `<div class="calendar">
    <div class="calendar-toolbar"><button type="button" aria-label="الشهر السابق" data-month="-1">${icon('prev')}</button><strong>${monthLabel.format(first)}</strong><button type="button" aria-label="الشهر التالي" data-month="1">${icon('next')}</button></div>
    <div class="calendar-grid">
      ${['س','ح','ن','ث','ر','خ','ج'].map((d) => `<span class="weekday">${d}</span>`).join('')}
      ${'<span></span>'.repeat((first.getUTCDay() + 1) % 7)}
      ${cells.join('')}
    </div>
  </div>`;
}

function agenda() {
  const rows = data.bookings.filter((b) => !['draft','cancelled','postponed'].includes(b.state) && b.day === selectedDay);
  return `<div class="agenda"><h3>${selectedDay === data.today ? 'مواعيد اليوم' : dateLabel.format(new Date(selectedDay))}</h3>
    ${rows.length ? rows.map((b) => `<button class="agenda-row" type="button" data-id="${b.id}"><span class="inline">${icon(b.kind)} ${esc(displayName(b))}</span><bdi class="mono muted">${b.starts || kinds[b.kind]}</bdi></button>`).join('') : '<p class="empty">لا توجد مواعيد لهذا اليوم.</p>'}</div>`;
}

function home() {
  const active = data.bookings.filter((b) => !['draft', 'completed', 'cancelled'].includes(b.state));
  const upcoming = data.bookings.filter((b) => b.day >= data.today && !['completed','postponed','cancelled'].includes(b.state));
  const today = data.bookings.filter((b) => b.day === data.today && !['draft','postponed','cancelled'].includes(b.state));
  const balance = active.reduce((sum, b) => sum + b.total - b.paid, 0);
  return `<section class="hero">
    <div><div class="eyebrow">إدارة الحجوزات</div><h1>مرحباً، دانيا</h1><p>تابعي حجوزات فرعي السوق والمول من مكان واحد.</p></div>
    ${newButton()}
  </section>
  <section class="stats" aria-label="ملخص الحجوزات">
    ${stat('مواعيد اليوم', number.format(today.length), 'calendar', '', 'today')}
    ${stat('حجوزات مؤكدة', number.format(active.filter((b) => b.state === 'confirmed').length), 'check', 'green', 'confirmed')}
    ${stat('مسودات', number.format(data.bookings.filter((b) => b.state === 'draft').length), 'list', 'blue', 'draft')}
    ${stat('دفعات متبقية', jd(balance), 'wallet', 'rose', 'outstanding')}
  </section>
  <div class="section-grid">
    <section class="panel">
      ${panelTitle('الحجوزات القادمة', 'المواعيد القادمة في الفرعين', '<a class="button flat" href="#bookings">عرض الحجوزات ' + icon('next') + '</a>')}
      ${bookingTable(upcoming.filter((b) => b.state !== 'draft').slice(0, 6), true)}
    </section>
    <section class="panel">
      ${panelTitle('تقويم الحجوزات', '', '<a class="button flat icon-only" href="#calendar" aria-label="فتح التقويم">' + icon('calendar') + '</a>')}
      ${calendar()}${agenda()}
    </section>
  </div>`;
}

function options(values, current, blank) {
  const entries = Array.isArray(values) ? values.map((name) => [name, name]) : Object.entries(values);
  return (blank == null ? '' : `<option value="">${blank}</option>`) +
    entries.map(([value, label]) => `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

function renderBookingRows() {
  const search = filters.q.trim().toLocaleLowerCase();
  const rows = data.bookings.filter((b) => {
    return (!filters.branch || b.branch === filters.branch)
      && (!filters.state || b.state === filters.state)
      && (!filters.day || (b.day === filters.day && !['draft','postponed','cancelled'].includes(b.state)))
      && (!filters.payment || (b.total > b.paid && !['draft','completed','cancelled'].includes(b.state)))
      && [b.customer, b.reference, b.phone, b.venue, b.occasion, kinds[b.kind]].some((value) => value.toLocaleLowerCase().includes(search));
  });
  $('booking-results').innerHTML = bookingTable(rows);
}

function bookingsPage() {
  return `<header class="page-heading"><div><h1>الحجوزات</h1><p>عرض حجوزات الفرعين وإدارة الدفعات</p></div>${newButton()}</header>
    <section class="panel">
      <div class="filters">
        <input class="control" id="q" aria-label="بحث في الحجوزات" type="search" placeholder="الاسم، الهاتف، رقم الحجز…" value="${esc(filters.q)}">
        <select class="control" id="branch" aria-label="الفرع">${options(branches, filters.branch, 'جميع الفروع')}</select>
        <select class="control" id="state" aria-label="الحالة">${options(states, filters.state, 'جميع الحالات')}</select>
        <input class="control" id="day" aria-label="التاريخ" type="date" value="${filters.day}">
        ${filters.payment ? button('إزالة تصفية الدفعات', 'clear-payment') : ''}
      </div>
      <div id="booking-results"></div>
    </section>`;
}

function calendarPage() {
  return `<header class="page-heading"><div><h1>التقويم</h1><p>اختاري يوماً لعرض حجوزاته أو إضافة حجز</p></div>${newButton()}</header>
    <div class="section-grid calendar-page"><section class="panel">${calendar()}</section><section class="panel">${agenda()}</section></div>`;
}

function customersPage() {
  const customers = new Map();
  for (const b of data.bookings) {
    if (!b.customer && !b.phone) continue;
    const key = b.phone.replace(/[ ()-]/g, '') || b.customer.trim();
    const entry = customers.get(key) || {name: '', phone: b.phone, count: 0, last: b};
    entry.name = b.customer || entry.name;
    entry.count++;
    entry.last = b;
    customers.set(key, entry);
  }
  const rows = [...customers.values()].map((person) => `<tr>
    <td class="cell-title">${esc(person.name || 'بدون اسم')}</td>
    <td><bdi class="mono">${esc(person.phone || '—')}</bdi></td><td>${person.count}</td>
    <td><button type="button" class="button flat" data-id="${person.last.id}">عرض الحجز ${icon('next')}</button></td>
  </tr>`);
  return `<header class="page-heading"><div><h1>العملاء</h1><p>جهات الاتصال المسجلة في الحجوزات</p></div></header>
    <section class="panel">${rows.length ? `<div class="scroll-table"><table>
      <thead><tr><th>الاسم</th><th>الهاتف</th><th>الحجوزات</th><th>آخر موعد</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>` : '<p class="empty">لا توجد بيانات عملاء في الحجوزات.</p>'}</section>`;
}

function financePage() {
  const active = data.bookings.filter((b) => b.state !== 'draft');
  const rows = Object.entries(branches).map(([branch, label]) => {
    const branchBookings = active.filter((b) => b.branch === branch);
    const paid = branchBookings.reduce((sum, b) => sum + b.paid, 0);
    const cancelledPaid = branchBookings.filter((b) => b.state === 'cancelled').reduce((sum, b) => sum + b.paid, 0);
    const balance = branchBookings.filter((b) => b.state !== 'cancelled').reduce((sum, b) => sum + b.total - b.paid, 0);
    return `<tr><td class="cell-title">${label}</td><td>${jd(paid)}</td><td>${jd(balance)}</td><td>${jd(cancelledPaid)}</td></tr>`;
  });
  return `<header class="page-heading"><div><h1>المالية</h1><p>دفعات الحجوزات والمبالغ المتبقية حسب الفرع</p></div><a class="button" href="#cashbox">${icon('wallet')} الصندوق اليومي</a></header>
    <section class="panel"><div class="scroll-table"><table><thead>
      <tr><th>الفرع</th><th>المقبوض من الحجوزات</th><th>المبلغ المتبقي</th><th>دفعات الحجوزات الملغاة (ضمن المقبوض)</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>
    <section class="panel finance-bookings">${panelTitle('حجوزات عليها رصيد متبقٍ', 'افتحي الحجز لعرض الدفعات أو تسجيل دفعة')}
    ${bookingTable(active.filter((b) => b.state !== 'cancelled' && b.total > b.paid))}</section>`;
}

function inventoryPage() {
  const rows = data.inventory.map((item) => `<tr><td class="cell-title">${esc(item.name)}</td><td>${locations[item.location]}</td>
    <td>${number.format(item.quantity)}</td><td>${button('تعديل', 'inventory-' + item.id, '', 'flat')}</td></tr>`).join('');
  return `<header class="page-heading"><div><h1>المخزون</h1><p>أغراض التأجير وكمياتها حسب الموقع</p></div>
    ${button('إضافة غرض', 'inventory-new', 'plus', 'primary')}</header>
    <section class="panel">${rows ? `<div class="scroll-table"><table><thead><tr><th>الغرض</th><th>الموقع</th><th>الكمية</th><th>الإجراء</th></tr></thead>
      <tbody>${rows}</tbody></table></div>` : '<p class="empty">أضيفي أغراض التأجير حتى تظهر في نموذج الحجز.</p>'}</section>`;
}

function inventoryForm(id) {
  const item = data.inventory.find((entry) => entry.id === id);
  showDialog(item ? 'تعديل غرض' : 'إضافة غرض', `<form id="inventory-form"><div class="dialog-body form-grid">
    ${input('اسم الغرض', 'name', item?.name || '', 'text', 'required maxlength="100"')}
    ${select('الموقع', 'location', locations, item?.location || 'warehouse')}
    ${input('الكمية', 'quantity', item?.quantity ?? '', 'number', 'required min="0" max="99999" step="1"')}
    <p id="form-error" class="form-error" role="alert"></p></div>
    <footer class="dialog-actions">${button('إغلاق', 'close')}<button class="button primary" type="submit">حفظ الغرض</button></footer></form>`);
  const form = $('inventory-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    fields.quantity = Number(fields.quantity);
    if (item) fields.version = item.version;
    submit(form, item ? `/api/inventory/${item.id}` : '/api/inventory', fields, async () => {
      await refresh();
      dialog.close();
      notify('حُفظ الغرض');
    });
  });
}

function rentalLine(line = {}) {
  const choices = data.inventory.map((item) => [String(item.id), `${item.name} · ${locations[item.location]}`]);
  return `<div class="rental-line">
    ${select('الغرض', 'rental_item', Object.fromEntries(choices), String(line.id || ''), 'اختاري غرضاً')}
    ${input('الكمية', 'rental_quantity', line.quantity || 1, 'number', 'required min="1" max="99999" step="1"')}
    ${button('إزالة', 'remove-rental-line', 'close', 'flat')}
  </div>`;
}

function readRentalLines(form) {
  return [...form.querySelectorAll('.rental-line')].filter((row) => row.querySelector('[name="rental_item"]').value)
    .map((row) => ({id:Number(row.querySelector('[name="rental_item"]').value),
      quantity:Number(row.querySelector('[name="rental_quantity"]').value)}));
}

function rentalText(booking) {
  return booking.rental_lines?.length ? booking.rental_lines.map((line) =>
    `${line.name} × ${line.quantity} · ${locations[line.location]}`).join('\n') : booking.items;
}

function cashboxPage() {
  return `<header class="page-heading"><div><h1>الصندوق اليومي</h1><p>حركات كل فرع حسب التاريخ وطريقة الدفع</p></div></header>
    <section class="panel"><div class="filters" id="cashbox-filters">
      ${select('الفرع', 'cash_branch', branches, cashBranch)}
      ${input('التاريخ', 'cash_day', cashDay, 'date', `required max="${data.today}"`)}
      ${button('تحديث', 'refresh-cashbox', '', 'flat')}
    </div><div id="cashbox-summary" aria-live="polite"><p class="empty">جارٍ تحميل الصندوق…</p></div></section>`;
}

function cashTotals(totals) {
  return Object.values(totals).reduce((sum, entry) =>
    ({in:sum.in + entry.in, out:sum.out + entry.out}), {in:0,out:0});
}

function cashboxSummary(box) {
  const totals = cashTotals(box.totals);
  const summary = Object.entries(box.totals).map(([key, value]) => `<tr><td>${methods[key]}</td>
    <td>${jd(value.in)}</td><td>${jd(value.out)}</td><td>${jd(value.in - value.out)}</td></tr>`).join('');
  const ledger = box.movements.map((row) => `<tr><td><bdi class="mono">${row.recorded_at.slice(11,16)}</bdi></td>
    <td>${row.direction === 'in' ? 'مقبوض' : 'مدفوع'}</td><td>${methods[row.method]}</td>
    <td>${jd(row.amount)}</td><td>${row.booking_id ? `<button type="button" class="button flat" data-id="${row.booking_id}"><bdi class="mono">${esc(row.description)}</bdi></button>` : esc(row.description)}</td></tr>`).join('');
  const history = box.closures.map((entry) => {
    const snapshot = cashTotals(entry.snapshot);
    return `<tr><td>${esc(entry.closed_name)} · <bdi class="mono">${entry.closed_at.slice(11,16)}</bdi></td>
      <td>${jd(snapshot.in)}</td><td>${jd(snapshot.out)}</td><td>${jd(snapshot.in - snapshot.out)}</td>
      <td>${entry.reopened_at ? `${esc(entry.reopened_name)} · <bdi class="mono">${entry.reopened_at.slice(11,16)}</bdi> · ${esc(entry.reopen_reason)}` : '—'}</td></tr>`;
  }).join('');
  const closure = box.closures[0];
  const actions = box.closed ? (user.role === 'admin' ? button('إعادة فتح اليوم', 'cash-reopen') : '') :
    button('حركة مستقلة', 'cash-movement', 'plus') + button('تسكير اليوم', 'cash-close', 'check', 'primary');
  return `${panelTitle(box.closed ? 'الصندوق مسكّر' : 'الصندوق مفتوح',
    box.closed ? `${esc(closure.closed_name)} · ${closure.closed_at.slice(11,16)}` : '', `<div class="inline cash-actions">${actions}</div>`)}
    <div class="scroll-table"><table><thead><tr><th>الطريقة</th><th>المقبوض</th><th>المدفوع</th><th>الصافي</th></tr></thead>
      <tbody>${summary}<tr><th>المجموع</th><td>${jd(totals.in)}</td><td>${jd(totals.out)}</td><td>${jd(totals.in - totals.out)}</td></tr></tbody></table></div>
    ${panelTitle('حركات اليوم', '')}
    ${ledger ? `<div class="scroll-table"><table><thead><tr><th>وقت التسجيل</th><th>الحركة</th><th>الطريقة</th><th>المبلغ</th><th>البيان أو الحجز</th></tr></thead><tbody>${ledger}</tbody></table></div>` : '<p class="empty">لا توجد حركات للصندوق في هذا اليوم.</p>'}
    ${panelTitle('سجل التسكير', '')}
    ${history ? `<div class="scroll-table"><table><thead><tr><th>سكّر الصندوق</th><th>المقبوض</th><th>المدفوع</th><th>الصافي</th><th>إعادة الفتح والسبب</th></tr></thead><tbody>${history}</tbody></table></div>` : '<p class="empty">لا يوجد تسكير مسجّل لهذا اليوم.</p>'}`;
}

async function loadCashbox() {
  const request = ++cashRequest;
  cashSummary = null;
  const area = $('cashbox-summary');
  area.innerHTML = '<p class="empty">جارٍ تحميل الصندوق…</p>';
  try {
    const params = new URLSearchParams({branch:cashBranch, day:cashDay});
    const box = await api('/api/cashbox?' + params);
    if (request !== cashRequest || area !== $('cashbox-summary')) return;
    cashSummary = box;
    area.innerHTML = cashboxSummary(box);
  } catch (error) {
    if (request === cashRequest && area === $('cashbox-summary')) {
      area.innerHTML = `<p class="empty" role="alert">${esc(error.message)}</p>`;
    }
  }
}

function cashForm(action) {
  if (!cashSummary) return;
  const scope = {branch:cashBranch, day:cashDay};
  const box = cashSummary;
  const key = crypto.randomUUID();
  const label = {movement:'حركة مستقلة', close:'تسكير اليوم', reopen:'إعادة فتح اليوم'}[action];
  const contents = {
    movement: `<div class="form-grid">
      ${select('نوع الحركة', 'direction', {out:'مدفوع',in:'مقبوض'}, 'out')}
      ${select('طريقة الدفع', 'method', methods, 'cash')}
      ${input('المبلغ (د.أ)', 'amount', '', 'text', 'required inputmode="decimal" maxlength="12"')}
      ${input('البيان', 'description', '', 'text', 'required maxlength="160"')}
    </div>`,
    close: '<p>بعد التسكير، يتوقف تسجيل الحركات على صندوق هذا اليوم حتى تعيد المديرة فتحه.</p>',
    reopen: textarea('سبب إعادة الفتح', 'reason'),
  };
  showDialog(label, `<form id="cash-form"><div class="dialog-body">
    <p class="form-note">${branches[scope.branch]} · <bdi class="mono">${fmtDay(scope.day)}</bdi></p>
    ${contents[action]}<p id="form-error" class="form-error" role="alert"></p></div>
    <footer class="dialog-actions">${button('رجوع', 'close')}<button class="button primary" type="submit">${action === 'movement' ? 'حفظ الحركة' : label}</button></footer></form>`);
  const form = $('cash-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = {...Object.fromEntries(new FormData(form)), ...scope, request_key:key,
      revision:box.revision, closure_id:box.closures[0]?.id};
    submit(form, '/api/cashbox/' + action, fields, async () => {
      await loadCashbox();
      dialog.close();
      notify('حُفظ إجراء الصندوق');
    });
  });
}

function settingsPage() {
  const types = data.occasion_types.map((name) => `<li>${esc(name)}</li>`).join('');
  const rows = users.map((account) => `<tr>
    <td class="cell-title">${esc(account.name)}</td><td><bdi class="mono">${esc(account.username)}</bdi></td>
    <td>${roles[account.role]}</td><td>${account.active ? 'نشط' : 'معطّل'}</td>
    <td>${account.active && account.id !== user.id && !(demo && account.username.startsWith('demo-'))
      ? button('تعطيل', 'disable-user-' + account.id, '', 'flat') : ''}</td>
  </tr>`).join('');
  return `<header class="page-heading"><h1>الإعدادات</h1></header>
    <section class="panel">
      ${panelTitle('المستخدمون', 'حسابات فريق العمل وصلاحياته', button('إضافة حساب', 'add-user', 'plus', 'primary'))}
      <div class="scroll-table"><table><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الحالة</th><th>الإجراء</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    </section>
    <section class="panel finance-bookings">
      ${panelTitle('أنواع المناسبات', 'تظهر هذه الأنواع في نموذج حجز المناسبة', button('إضافة نوع مناسبة', 'add-occasion', 'plus', 'primary'))}
      <ul class="occasion-types">${types}</ul>
    </section>`;
}

function settingsForm(type) {
  const addingUser = type === 'user';
  const title = addingUser ? 'إضافة حساب' : 'إضافة نوع مناسبة';
  showDialog(title, `<form id="settings-form">
    <div class="dialog-body form-grid">
      ${input(addingUser ? 'الاسم الكامل' : 'اسم نوع المناسبة', 'name', '', 'text', 'required maxlength="60" autofocus')}
      ${addingUser ? input('اسم المستخدم', 'username', '', 'text', 'required maxlength="40" autocomplete="off" dir="ltr"') : ''}
      ${addingUser ? select('الدور', 'role', roles, 'staff') : ''}
      ${addingUser ? input('كلمة المرور (12 حرفاً على الأقل)', 'password', '', 'password', 'required minlength="12" maxlength="128" autocomplete="new-password"') : ''}
      <p id="form-error" class="form-error" role="alert"></p>
    </div>
    <footer class="dialog-actions">${button('إغلاق', 'close')}<button class="button primary" type="submit">حفظ</button></footer>
  </form>`);
  const form = $('settings-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    submit(form, addingUser ? '/api/users' : '/api/occasion-types', fields, async () => {
      await refresh();
      dialog.close();
      notify(addingUser ? 'أُضيف الحساب' : 'أُضيف نوع المناسبة');
    });
  });
}

function disableUser(id) {
  const account = users.find((entry) => entry.id === id);
  if (!account) return;
  showDialog('تعطيل حساب', `<form id="disable-user-form"><div class="dialog-body">
    <p>سيُمنع ${esc(account.name)} من تسجيل الدخول، وتنتهي جلساته الحالية.</p>
    <p id="form-error" class="form-error" role="alert"></p>
    </div><footer class="dialog-actions">${button('رجوع', 'close')}<button class="button primary" type="submit">تعطيل الحساب</button></footer></form>`);
  const form = $('disable-user-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit(form, `/api/users/${id}/deactivate`, {}, async () => {
      await refresh();
      dialog.close();
      notify('عُطّل الحساب');
    });
  });
}

function warehousePage() {
  const rows = data.bookings.map((b) => `<tr>
    <td><bdi class="mono">${esc(b.reference)}</bdi></td><td>${branches[b.branch]}</td>
    <td><bdi class="mono">${fmtDay(b.day)} ${b.starts}</bdi></td>
    <td><bdi class="mono">${esc(b.return_at.replace('T', ' '))}</bdi></td>
    <td>${esc(rentalText(b))}</td><td>${status(b)}</td></tr>`).join('');
  return `<header class="page-heading"><div><h1>المستودع</h1><p>مواعيد استلام وإرجاع حجوزات التأجير</p></div></header>
    <section class="panel">${rows ? `<div class="scroll-table"><table><thead><tr>
      <th>رقم الحجز</th><th>الفرع</th><th>الاستلام</th><th>الإرجاع</th><th>الأغراض</th><th>الحالة</th>
      </tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">لا توجد حجوزات تأجير نشطة.</p>'}</section>`;
}

function pendingPage(label) {
  return `<header class="page-heading"><h1>${label}</h1></header>
    <section class="panel"><p class="empty">هذا القسم قيد التطوير.</p></section>`;
}

function render() {
  $('account').innerHTML = `<div><strong>${esc(user.name)}</strong><small>${roles[user.role]}</small></div>${button('خروج', 'logout', '', 'flat')}`;
  if (user.role === 'warehouse') {
    $('nav').innerHTML = `<div class="nav-group"><a href="#home" aria-current="page">${icon('rental')} المستودع</a></div>`;
    $('crumb').textContent = 'المستودع';
    $('today-label').textContent = dateLabel.format(new Date(data.today));
    $('main').innerHTML = warehousePage();
    return;
  }
  const requested = currentView();
  const view = requested === 'settings' && user.role !== 'admin' ? 'home' : requested;
  const label = views[view] || pending[view];
  const nav = $('nav');
  const previousView = nav.dataset.view;
  nav.dataset.view = view;
  nav.innerHTML = navigation.map((group) => `<div class="nav-group">${group.filter(([key]) => key !== 'settings' || user.role === 'admin').map(([key, glyph, pendingLabel]) =>
    `<a href="#${key}" ${key === view ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${views[key] || pendingLabel}</span>${pendingLabel ? '<span class="nav-preview" title="قيد التطوير" aria-label="قيد التطوير"></span>' : ''}</a>`
  ).join('')}</div>`).join('');
  if (previousView !== view) {
    nav.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  }
  $('crumb').innerHTML = 'إدارة الحجوزات <b> / ' + label + '</b>';
  $('today-label').innerHTML = icon('calendar') + dateLabel.format(new Date(data.today)) + (data.demo ? ' · بيانات تجريبية' : '');
  const page = {home, bookings:bookingsPage, calendar:calendarPage, customers:customersPage, finance:financePage, cashbox:cashboxPage, inventory:inventoryPage, settings:settingsPage}[view];
  $('main').innerHTML = page ? page() : pendingPage(label);
  if (view === 'bookings') renderBookingRows();
  if (view === 'cashbox') loadCashbox();
}

function showDialog(title, content) {
  dialog.innerHTML = `<header class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="button flat icon-only" type="button" data-action="close" aria-label="إغلاق">${icon('close')}</button></header>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function input(label, key, value = '', type = 'text', attributes = '') {
  return `<label class="field">${label}<input class="control" type="${type}" name="${key}" value="${esc(value)}" ${attributes}></label>`;
}

function select(label, key, values, current, blank) {
  return `<label class="field">${label}<select class="control" name="${key}">${options(values, current, blank)}</select></label>`;
}

function textarea(label, key, value = '') {
  return `<label class="field full">${label}<textarea class="control" name="${key}" maxlength="1000">${esc(value)}</textarea></label>`;
}

function bookingForm(booking, previous = {}) {
  const editing = Boolean(booking);
  const b = {...booking, ...previous};
  const kind = b.kind || 'event';
  const draftAllowed = ['event','rental'].includes(kind);
  const dateLocked = editing && b.state === 'confirmed' && draftAllowed;
  const locked = dateLocked ? 'readonly' : '';
  const today = currentView() === 'calendar' ? selectedDay : data.today;
  const total = b.total === undefined ? '' : editing && typeof b.total === 'number' ? (b.total / 1000).toFixed(3) : b.total;
  const occasionTypes = data.occasion_types;
  showDialog(editing ? (b.state === 'draft' ? 'تعديل المسودة' : 'تعديل الحجز') : 'حجز جديد', `<form id="booking-form">
    <div class="dialog-body"><div class="form-grid">
      ${editing ? '' : select('نوع الحجز', 'kind', kinds, kind)}
      ${select('الفرع', 'branch', branches, b.branch || 'souq')}
      ${kind === 'event' ? select('نوع المناسبة', 'occasion', occasionTypes, b.occasion, 'اختاري نوع المناسبة') : ''}
      ${input('التاريخ', 'day', b.day || today, 'date', 'required ' + locked)}
      ${kind !== 'sale' ? input(kind === 'rental' ? 'وقت الاستلام' : 'وقت البداية', 'starts', b.starts, 'time', locked) : ''}
      ${['event','henna'].includes(kind) ? input('وقت النهاية', 'ends', b.ends, 'time', locked) : ''}
      ${kind === 'rental' ? input('موعد الإرجاع', 'return_at', b.return_at, 'datetime-local', locked) : ''}
      ${input('اسم العميل · اختياري', 'customer', b.customer, 'text', 'maxlength="120"')}
      ${input('رقم الهاتف · اختياري', 'phone', b.phone, 'tel', 'maxlength="32" dir="ltr"')}
      ${kind !== 'sale' ? input('المكان', 'venue', b.venue, 'text', 'maxlength="160"') : ''}
      ${kind === 'sale' ? textarea('المنتجات والكميات', 'items', b.items) : ''}
      ${kind === 'rental' ? `<fieldset class="rental-field"><legend>أغراض التأجير من المخزون</legend>
        ${b.items && !b.rental_lines?.length ? `<p class="muted">الأغراض المسجلة سابقاً: ${esc(b.items)}</p>` : ''}
        <div id="rental-lines">${(b.rental_lines || []).map(rentalLine).join('')}</div>
        ${data.inventory.length ? button('إضافة سطر غرض', 'add-rental-line', 'plus', 'flat') : '<a class="button flat" href="#inventory" data-action="close">إضافة أغراض إلى المخزون</a>'}
      </fieldset>` : ''}
      ${input('السعر النهائي (د.أ)', 'total', total, 'text', 'inputmode="decimal" maxlength="12"')}
      ${editing ? '' : input(draftAllowed ? 'العربون (د.أ)' : 'الدفعة الأولى (د.أ) · اختياري', 'initial', b.initial, 'text', 'inputmode="decimal" maxlength="12"')}
      ${editing ? '' : select('طريقة الدفع', 'method', methods, b.method || 'cash')}
      ${editing ? '' : select('صندوق الدفعة الأولى', 'cash_branch', branches, b.cash_branch, 'فرع الحجز')}
      ${textarea('ملاحظات', 'notes', b.notes)}
    </div><p id="form-error" class="form-error" role="alert"></p></div>
    <footer class="dialog-actions">${button('إغلاق', 'close')}
      ${!editing && draftAllowed ? '<button class="button" type="submit" name="intent" value="draft">حفظ كمسودة</button>' : ''}
      <button class="button primary" type="submit" name="intent" value="confirmed">${editing ? 'حفظ التعديلات' : 'حفظ وتأكيد'}</button>
    </footer>
  </form>`);
  const form = $('booking-form');
  const key = crypto.randomUUID();
  if (!editing) form.elements.kind.addEventListener('change', () => bookingForm(null, {
    ...Object.fromEntries(new FormData(form)), rental_lines:readRentalLines(form),
  }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    fields.state = event.submitter?.value || 'confirmed';
    fields.request_key = key;
    if (kind === 'rental') fields.rental_lines = readRentalLines(form);
    if (editing) fields.version = booking.version;
    submit(form, editing ? `/api/bookings/${booking.id}/edit` : '/api/bookings', fields, async (result) => {
      await refresh();
      await showBooking(result.id);
      notify(editing ? 'حُفظت التعديلات' : 'حُفظ الحجز');
    });
  });
}

function fact(label, value, html = false) {
  return `<div><small>${label}</small><p>${html ? value : esc(value || '—')}</p></div>`;
}

async function showBooking(id) {
  const b = data.bookings.find((item) => item.id === id);
  if (!b) return;
  const [payments, history] = await Promise.all([
    api(`/api/bookings/${id}/payments`), api(`/api/bookings/${id}/audit`),
  ]);
  const canMove = ['event','rental'].includes(b.kind) && ['confirmed','postponed'].includes(b.state);
  const canCancel = ['confirmed','postponed'].includes(b.state);
  const cancelled = b.state === 'cancelled';
  const canComplete = b.state === (b.kind === 'rental' ? 'returned' : 'confirmed');
  showDialog(`تفاصيل الحجز <bdi class="mono">${b.reference}</bdi>`, `
    <div class="dialog-body">
      <div class="facts">
        ${fact('الحالة', status(b), true)}${fact('نوع الحجز', [kinds[b.kind], b.occasion].filter(Boolean).join(' · '))}
        ${fact('العميل', displayName(b))}${fact('رقم الهاتف', b.phone)}
        ${fact('الفرع', branches[b.branch])}${fact('المكان', b.venue)}
        ${fact('الموعد', b.state === 'postponed' ? 'بانتظار تحديد موعد' : [fmtDay(b.day), b.starts, b.ends].filter(Boolean).join(' · '))}
        ${b.return_at && b.state !== 'postponed' ? fact('موعد الإرجاع', b.return_at.replace('T', ' ')) : ''}
        ${fact('السعر النهائي', jd(b.total), true)}${fact('المدفوع', jd(b.paid), true)}${cancelled ? '' : fact('المتبقي', jd(b.total - b.paid), true)}
        ${rentalText(b) ? fact('الأغراض / المنتجات', rentalText(b)) : ''}${b.notes ? fact('ملاحظات', b.notes) : ''}
      </div>
      <section class="payments"><h3>سجل الدفعات</h3>
        ${payments.length ? `<table><thead><tr><th>التاريخ</th><th>الطريقة</th><th>الصندوق</th><th>المبلغ</th></tr></thead><tbody>${payments.map((p) => `<tr><td>${fmtDay(p.recorded_at.slice(0, 10))}</td><td>${methods[p.method]}</td><td>${branches[p.cash_branch]}</td><td>${jd(p.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد دفعات مسجلة.</p>'}
      </section>
      ${cancelled && b.paid ? '<p class="form-note">الدفعات السابقة محفوظة في السجل. تابعي تسويتها يدوياً.</p>' : ''}
      <section class="payments"><h3>سجل إجراءات الحجز</h3>
        ${history.length ? `<ul class="audit-list">${history.map((entry) => `<li><strong>${auditActions[entry.action]}</strong>
          <span>${esc(entry.name)} · <bdi class="mono">${fmtDay(entry.recorded_at.slice(0, 10))} ${entry.recorded_at.slice(11, 16)}</bdi></span>
          ${entry.detail ? `<p>${esc(entry.detail)}</p>` : ''}</li>`).join('')}</ul>` : '<p class="muted">لا توجد إجراءات مسجلة لهذا الحجز.</p>'}
      </section>
      <p id="form-error" class="form-error" role="alert"></p>
    </div>
    <footer class="dialog-actions">
      ${button('إغلاق', 'close')}
      ${['draft','confirmed'].includes(b.state) ? button(b.state === 'draft' ? 'تعديل المسودة' : 'تعديل الحجز', 'edit-' + id) : ''}
      ${canMove ? button(b.state === 'postponed' ? 'تحديد الموعد' : 'تغيير الموعد', 'reschedule-' + id) : ''}
      ${canMove && b.state === 'confirmed' ? button('تأجيل دون موعد', 'postpone-' + id) : ''}
      ${canCancel ? button('إلغاء الحجز', 'cancel-' + id) : ''}
      ${!['completed','cancelled'].includes(b.state) && b.total > b.paid ? button(b.state === 'draft' ? 'تسجيل العربون والتأكيد' : 'تسجيل دفعة', 'pay-' + id, 'wallet', 'primary') : ''}
      ${b.kind === 'rental' && b.state === 'confirmed' ? button('تسليم الأغراض', 'deliver-' + id) : ''}
      ${b.kind === 'rental' && b.state === 'delivered' ? button('استلام الأغراض', 'return-' + id) : ''}
      ${canComplete ? button('إنهاء الحجز', 'complete-' + id, 'check') : ''}
    </footer>`);
}

function changeBookingForm(id, action) {
  const b = data.bookings.find((booking) => booking.id === id);
  if (!b) return;
  const label = {cancel:'إلغاء الحجز', postpone:'تأجيل دون موعد', reschedule:'تحديد موعد الحجز'}[action];
  const fields = {
    cancel: textarea('سبب الإلغاء', 'reason') + (b.paid ? '<p class="form-note">ستبقى الدفعات مسجلة. التسوية المالية تُتابَع يدوياً.</p>' : ''),
    postpone: '<p>سيختفي الحجز من التقويم إلى أن تحددي موعداً جديداً، وتبقى دفعاته مسجلة.</p>',
    reschedule: `<div class="form-grid">
      ${input('التاريخ', 'day', b.day, 'date', 'required')}
      ${input(b.kind === 'rental' ? 'وقت الاستلام' : 'وقت البداية', 'starts', b.starts, 'time', 'required')}
      ${b.kind === 'rental' ? input('موعد الإرجاع', 'return_at', b.return_at, 'datetime-local', 'required')
        : input('وقت النهاية', 'ends', b.ends, 'time', 'required')}
    </div>`,
  };
  showDialog(label, `<form id="change-booking-form"><div class="dialog-body">${fields[action]}
    <p id="form-error" class="form-error" role="alert"></p></div>
    <footer class="dialog-actions">${button('رجوع', 'details-' + id)}<button class="button primary" type="submit">${label}</button></footer>
  </form>`);
  const form = $('change-booking-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = {...Object.fromEntries(new FormData(form)), version:b.version};
    submit(form, `/api/bookings/${id}/${action}`, fields, async () => {
      await refresh();
      await showBooking(id);
      notify('حُفظ التغيير');
    });
  });
}

function paymentForm(id) {
  const b = data.bookings.find((item) => item.id === id);
  showDialog('تسجيل دفعة', `<form id="payment-form"><div class="dialog-body">
    <p class="form-note">المبلغ المتبقي ${jd(b.total - b.paid)}${b.state === 'draft' ? ' · يؤكَّد الحجز عند تسجيل العربون.' : ''}</p>
    <div class="form-grid">${input('المبلغ (د.أ)', 'amount', '', 'text', 'required inputmode="decimal" maxlength="12"')}${select('طريقة الدفع', 'method', methods, 'cash')}
    ${select('صندوق الدفعة', 'cash_branch', branches, b.branch)}</div>
    <p id="form-error" class="form-error" role="alert"></p></div>
    <footer class="dialog-actions">${button('رجوع', 'details-' + id)}<button class="button primary" type="submit">حفظ الدفعة</button></footer>
  </form>`);
  const form = $('payment-form');
  const key = crypto.randomUUID();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit(form, `/api/bookings/${id}/pay`, {...Object.fromEntries(new FormData(form)), request_key:key}, async () => {
      await refresh();
      await showBooking(id);
      notify('سُجلت الدفعة');
    });
  });
}

async function submit(container, path, fields, success) {
  if (container.dataset.busy) return;
  container.dataset.busy = 'true';
  const controls = [...container.querySelectorAll('button')].filter((button) => !button.disabled);
  controls.forEach((button) => { button.disabled = true; });
  $('form-error').textContent = '';
  container.querySelector('.stock-warning')?.remove();
  try {
    const result = await api(path, fields);
    await success(result);
  } catch (error) {
    const message = $('form-error');
    if (message && error.details?.stock_ack) {
      const {warnings, stock_ack:acknowledgement} = error.details;
      const warning = document.createElement('div');
      warning.className = 'form-note stock-warning';
      warning.innerHTML = `<strong>${esc(error.message)}</strong><ul>${warnings.map((item) =>
        `<li>${esc(item.name)} · ${locations[item.location]} — المطلوب ${item.requested}، المتوفر ${item.available}${item.references.length ? ` · <bdi class="mono">${esc(item.references.join('، '))}</bdi>` : ''}</li>`).join('')}</ul>
        <button class="button" type="button">متابعة رغم التعارض</button>`;
      message.before(warning);
      const proceed = warning.querySelector('button');
      proceed.addEventListener('click', () => submit(container, path, {...fields, stock_ack:acknowledgement}, success));
      container.addEventListener('input', () => warning.remove(), {once:true});
      warning.scrollIntoView({block:'nearest'});
      proceed.focus({preventScroll:true});
    } else if (message) message.textContent = error.message;
    else notify(error.message);
  } finally {
    delete container.dataset.busy;
    controls.forEach((button) => { button.disabled = false; });
  }
}

function notify(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2800);
}

function openFiltered(filter) {
  Object.assign(filters, {q:'', branch:'', state:'', payment:'', day:''}, filter);
  if (currentView() === 'bookings') render();
  else location.hash = 'bookings';
}

async function handleClick(event) {
  const target = event.target.closest('[data-action],[data-id],[data-day],[data-month]');
  if (!target) return;
  const {id, day, month: offset, action} = target.dataset;
  if (id) return showBooking(Number(id));
  if (day) {
    selectedDay = day;
    render();
    $('main').querySelector(`[data-day="${day}"]`)?.focus();
    return;
  }
  if (offset) {
    const [year, currentMonth] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, currentMonth - 1 + Number(offset), 1)).toISOString().slice(0, 7);
    selectedDay = month === data.today.slice(0, 7) ? data.today : month + '-01';
    render();
    $('main').querySelector(`[data-month="${offset}"]`)?.focus();
    return;
  }
  if (action === 'new') return bookingForm();
  if (action === 'refresh-cashbox') return loadCashbox();
  if (action.startsWith('cash-')) return cashForm(action.slice(5));
  if (action.startsWith('inventory-')) return inventoryForm(Number(action.slice(10)));
  if (action === 'add-rental-line') {
    const lines = $('rental-lines');
    if (lines.children.length < 50) {
      lines.insertAdjacentHTML('beforeend', rentalLine());
      lines.lastElementChild.querySelector('select').focus();
    }
    dialog.querySelector('.stock-warning')?.remove();
    return;
  }
  if (action === 'remove-rental-line') {
    target.closest('.rental-line').remove();
    dialog.querySelector('.stock-warning')?.remove();
    return;
  }
  if (action === 'add-occasion') return settingsForm('occasion');
  if (action === 'add-user') return settingsForm('user');
  if (action.startsWith('disable-user-')) return disableUser(Number(action.slice(13)));
  if (action.startsWith('demo-')) return submit($('sign-in-form').closest('.sign-in'), '/api/demo-login', {username:action}, start);
  if (action === 'logout') {
    await api('/api/logout', {});
    showSignIn();
    return;
  }
  if (action === 'close') return dialog.close();
  if (action === 'today') return openFiltered({day:data.today});
  if (action === 'confirmed' || action === 'draft') return openFiltered({state:action});
  if (action === 'outstanding') return openFiltered({payment:'open'});
  if (action === 'clear-payment') {
    filters.payment = '';
    return render();
  }
  const [verb, key] = action.split('-');
  const bookingId = Number(key);
  if (verb === 'details') return showBooking(bookingId);
  if (verb === 'edit') return bookingForm(data.bookings.find((b) => b.id === bookingId));
  if (verb === 'pay') return paymentForm(bookingId);
  if (['cancel','postpone','reschedule'].includes(verb)) return changeBookingForm(bookingId, verb);
  if (['complete','deliver','return'].includes(verb)) {
    return submit(dialog.querySelector('.dialog-actions'), `/api/bookings/${bookingId}/${verb}`, {}, async () => {
      await refresh();
      await showBooking(bookingId);
      notify('حُدّثت حالة الحجز');
    });
  }
}

document.addEventListener('click', (event) => handleClick(event).catch((error) => notify(error.message)));
dialog.addEventListener('cancel', (event) => {
  if (dialog.querySelector('[data-busy]')) event.preventDefault();
});
$('main').addEventListener('input', (event) => {
  if (!Object.hasOwn(filters, event.target.id)) return;
  filters[event.target.id] = event.target.value;
  renderBookingRows();
});
window.addEventListener('hashchange', () => { if (user && data) render(); });
start().catch((error) => {
  $('main').textContent = 'تعذّر تحميل الحجوزات. ' + error.message;
});

$('main').addEventListener('change', (event) => {
  if (event.target.name === 'cash_branch') cashBranch = event.target.value;
  else if (event.target.name === 'cash_day') {
    if (!event.target.value || !event.target.checkValidity()) {
      event.target.value = cashDay;
      return;
    }
    cashDay = event.target.value;
  } else return;
  loadCashbox();
});
