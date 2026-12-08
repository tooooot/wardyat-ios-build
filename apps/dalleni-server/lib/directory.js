// كل حساب مسجَّل يجب أن يظهر للمالك في قائمة. هنا مصدر «العملاء»، وفحص المطابقة، وإعلان التسجيل الجديد
// (خطأ 2026-12-07: «العملاء» كانت تُبنى من الطلبات، فاختفى من سجّل ولم يطلب)
const store = require('./store');
const districts = require('./districts');
const d = () => store.data();
const emailOf = (u) => (u.emailVerified && u.email ? String(u.email).toLowerCase() : '');
// المالك معرَّف في إعدادات الخادم (ADMIN_EMAILS) أو بالربط أو بقائمة الفريق
const envOwners = () => String(process.env.ADMIN_EMAILS || '').split(/[,\s]+/).map((e) => e.toLowerCase()).filter(Boolean);
const ownerEmails = () => new Set([...envOwners(), ...Object.values(d().staff || {}).filter((s) => s.role === 'owner' && !s.test).map((s) => String(s.email || '').toLowerCase()), ...(d().ownerEmails || []).map((e) => String(e).toLowerCase())].filter(Boolean));
const staffEmails = () => new Set([...ownerEmails(), ...Object.values(d().staff || {}).map((s) => String(s.email || '').toLowerCase())].filter(Boolean));

/** دور الحساب كما يراه المالك */
function roleOf(u) {
  if (Object.values(d().workers).some((w) => w.userId === u.id)) return 'worker';
  if (Object.values(d().partners || {}).some((p) => p.userId === u.id)) return 'shop';
  if (Object.values(d().establishments || {}).some((e) => e.userId === u.id)) return 'est';
  if (emailOf(u) && staffEmails().has(emailOf(u))) return 'staff';
  return 'customer';
}

/** العملاء: كل حساب ليس فنياً ولا محلاً ولا مؤسسة ولا موظفاً، ومعه كل من طلب خدمة. scope يقصر المشرف على طلبات أحيائه */
function customers(scope) {
  const by = {};
  for (const r of Object.values(d().requests)) {
    if (r.test || !r.customerId || (scope && !scope(r))) continue;
    const c = (by[r.customerId] = by[r.customerId] || { userId: r.customerId, n: 0, last: null });
    c.n++; if (!c.last || r.createdAt > c.last.createdAt) c.last = r;
  }
  if (!scope) for (const u of Object.values(d().users)) if (!u.test && !by[u.id] && roleOf(u) === 'customer') by[u.id] = { userId: u.id, n: 0, last: null };
  // craft وlastStatus نص دائماً: واجهة نسخة المتجر المضمَّنة تنهار على null
  return Object.values(by).map((c) => {
    const u = d().users[c.userId] || {}; const z = c.last ? districts.nearest(c.last) : null;
    const state = u.id && require('./persons').banned(u) ? 'محظور' : u.suspended ? 'موقوف مؤقتاً' : '';
    return { userId: c.userId, state, name: u.name || u.email || '', phone: u.phone || null, requests: c.n, createdAt: u.createdAt || 0, lastRequestId: c.last ? c.last.id : null, lastAt: c.last ? c.last.createdAt : u.createdAt || 0, lastStatus: c.last ? c.last.status : '', craft: c.last ? c.last.craft : '', districtId: z ? z.id : null, district: c.last ? (z ? z.name : 'خارج الأحياء') : 'لم يطلب بعد' };
  }).sort((a, b) => b.lastAt - a.lastAt);
}

/** مطابقة: لكل حساب حقيقي أين يظهر؟ من لا يظهر في أي قائمة يُذكر في missing */
function reconcile() {
  const people = require('./people'); const by = { type: 'owner', id: 'owner', name: 'إدارة معلم' };
  const shown = new Map();
  const mark = (id, where) => { if (id) shown.set(id, [...(shown.get(id) || []), where]); };
  for (const c of customers()) mark(c.userId, 'customer');
  for (const role of ['shop', 'worker', 'est']) for (const hidden of [false, true]) for (const i of people.list(role, by, { hidden }).items) mark(i.userId, role);
  const users = Object.values(d().users).filter((u) => !u.test);
  for (const u of users) if (emailOf(u) && staffEmails().has(emailOf(u))) mark(u.id, 'staff');
  const row = (u) => ({ id: u.id, name: u.name || u.email || '', role: roleOf(u), createdAt: u.createdAt || 0 });
  // «داخلي»: حساب معلَّم عمداً أنه تجربة داخلية، يظهر في «كل المسجلين» لا في قوائم الأدوار؛ يُذكر ولا يُخفى
  const internalIds = new Set(Object.values(d().workers).filter((w) => w.internal).map((w) => w.userId));
  const rest = users.filter((u) => !shown.has(u.id));
  const missing = rest.filter((u) => !internalIds.has(u.id)).map(row);
  const internal = rest.filter((u) => internalIds.has(u.id)).map(row);
  return { users: users.length, shown: users.length - rest.length, missing, internal };
}

const ROLE_NEW = { customer: ['عميل', 'customers'], worker: ['فني', 'workers'], shop: ['محل', 'shops'], est: ['مؤسسة', 'ests'] };
/** من سجّل خلال ثلاثة أيام: سطور الجرس */
function recent(now = Date.now()) {
  return Object.values(d().users).filter((u) => !u.test && now - (u.createdAt || 0) < 3 * 864e5).sort((a, b) => b.createdAt - a.createdAt)
    .map((u) => ({ u, role: roleOf(u) })).filter((x) => ROLE_NEW[x.role])
    .map(({ u, role }) => ({ title: `سجّل ${ROLE_NEW[role][0]} جديد`, sub: u.name || u.email || '', go: ROLE_NEW[role][1] }));
}

/** إعلان فوري للمالك: تحديث القوائم المفتوحة وإشعار جواله */
function announce(title, name) {
  try {
    require('./realtime').emitStaff('people', {});
    const push = require('./push'); const owners = ownerEmails();
    for (const u of Object.values(d().users)) if (!u.test && owners.has(emailOf(u))) Promise.resolve(push.send(u, { title, body: name || 'افتح معلم', data: { type: 'actions' }, tag: `newuser-${Date.now()}`, urgent: true })).catch(() => {});
  } catch (_) { /* الإعلان لا يُفشل التسجيل */ }
}
module.exports = { roleOf, customers, reconcile, recent, announce };
