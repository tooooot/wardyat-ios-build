// مستثمر الحي: لوحة صادقة بأرقام الحي الفعلية وتقدير مفصّل للتكلفة والربح، وخطة إعلانات من ميزانيته.
// لا وعود: التقدير مبني على افتراضات ظاهرة وتُستبدل بالأرقام الفعلية (صرف التسويق وعملاؤه) كلما سُجّلت.
const store = require('./store');
const districts = require('./districts');
const cfg = require('./config');
const d = () => store.data();
const map = () => (d().investors = d().investors || {});
const r2 = (n) => Math.round(n * 100) / 100;
const flat = () => Number(process.env.INVESTOR_FLAT || 5);   // عمولة المستثمر على كل طلب منفذ بحيّه، تُحمَّل على الفني كعمولة الكفيل
const forDistrict = (id) => Object.values(map()).find((i) => i.districtId === id) || null;
const DAY = 24 * 3600e3;
const DEFAULTS = { cac: 30, ordersPerCustomer: 1.5, fixedMonthly: 500 };   // افتراضات أولية معلنة للتعديل، لا قياسات
const MIX = { ac: 35, plumbing: 25, electric: 20, paint: 10, carpentry: 10 };
const CHANNELS = [['سناب شات وميتا (إعلان بالموقع)', 40], ['إعلان خرائط قوقل المحلي', 25], ['مجموعات واتساب وحسابات الحي (يدوي)', 20], ['ملصقات QR عند محلات المواد', 15]];

function create({ name, phone, districtId, budget, by }) {
  const dd = (d().districts || {})[districtId]; if (!dd) return { ok: false, error: 'الحي غير موجود' };
  const nm = String(name || '').trim().slice(0, 60); if (!nm) return { ok: false, error: 'الاسم مطلوب' };
  const b = Number(budget); if (!(b >= 0) || b > 1e6) return { ok: false, error: 'الميزانية غير صحيحة' };
  const x = { id: store.id('iv'), token: store.token(), name: nm, phone: phone || null, districtId, budget: b, assume: { ...DEFAULTS }, spend: [], by: by || null, createdAt: Date.now() };
  map()[x.id] = x; store.save(); return { ok: true, investor: x };
}
function update(x, body) {
  if (body.budget != null) { const b = Number(body.budget); if (!(b >= 0) || b > 1e6) return { ok: false, error: 'الميزانية غير صحيحة' }; x.budget = b; }
  for (const k of Object.keys(DEFAULTS)) if (body[k] != null) { const v = Number(body[k]); if (!(v >= 0) || v > 1e5) return { ok: false, error: 'قيمة غير صحيحة: ' + k }; x.assume[k] = v; }
  store.save(); return { ok: true };
}
function payout(x, { amount, note }, by) {
  const a = Number(amount); const v = view(x);
  if (!(a > 0) || a > v.earnings.balance + 0.001) return { ok: false, error: 'المبلغ أكبر من الرصيد المستحق' };
  (x.payouts = x.payouts || []).push({ id: store.id('po'), at: Date.now(), amount: a, note: String(note || '').slice(0, 120), by: by || null }); store.save(); return { ok: true };
}
function addSpend(x, { amount, channel, newCustomers, note }, by) {
  const a = Number(amount), n = Number(newCustomers || 0);
  if (!(a > 0) || a > 1e6 || !(n >= 0) || n > 1e5) return { ok: false, error: 'المبلغ وعدد العملاء غير صحيحين' };
  x.spend.push({ id: store.id('sp'), at: Date.now(), amount: a, channel: String(channel || '').slice(0, 40), newCustomers: n, note: String(note || '').slice(0, 120), by: by || null }); store.save(); return { ok: true };
}

// أرقام الحي الفعلية آخر 90 يوماً (دون طلبات الاختبار)
function actual(districtId) {
  const since = Date.now() - 90 * DAY;
  const rs = Object.values(d().requests).filter((r) => !r.test && !r.internal && r.createdAt >= since && (districts.nearest(r) || {}).id === districtId);
  const done = rs.filter((r) => r.status === 'done');
  const cust = {}; done.forEach((r) => { cust[r.customerId] = (cust[r.customerId] || 0) + 1; });
  const nc = Object.keys(cust).length;
  const ws = Object.values(d().workers).filter((w) => !w.test && !w.internal && w.verified && (districts.nearest(w) || {}).id === districtId);
  const prices = done.map((r) => Number(r.price)).filter((p) => p > 0);
  return { requests: rs.length, done: done.length, customers: nc, repeatCustomers: Object.values(cust).filter((n) => n > 1).length, workers: ws.length,
    avgPrice: prices.length ? r2(prices.reduce((a, b) => a + b, 0) / prices.length) : null,
    ordersPerCustomer: nc ? r2(done.length / nc) : null, small: done.length < 30 };
}

function view(x) {
  const dd = (d().districts || {})[x.districtId] || {}; const act = actual(x.districtId);
  const spent = r2(x.spend.reduce((a, s) => a + s.amount, 0)), newC = x.spend.reduce((a, s) => a + s.newCustomers, 0);
  const realCac = newC >= 10 ? r2(spent / newC) : null;   // لا نعتمد التكلفة الفعلية قبل 10 عملاء
  const cac = realCac != null ? realCac : x.assume.cac;
  const opc = (act.ordersPerCustomer && !act.small) ? act.ordersPerCustomer : x.assume.ordersPerCustomer;
  const fixed = x.assume.fixedMonthly, B = x.budget, perOrder = flat();
  const sc = (name, cm, om) => { const c = cac * cm; const cust = c > 0 ? B / c : 0; const orders = cust * opc * om; const rev = orders * perOrder; return { name, cac: r2(c), customers: Math.round(cust), orders: Math.round(orders), revenue: r2(rev), profit: r2(rev - B - fixed) }; };
  const active = String(process.env.ACTIVE_CRAFTS || '').split(',').filter(Boolean); const mixKeys = active.length ? active.filter((k) => MIX[k]) : Object.keys(MIX);
  const tot = mixKeys.reduce((a, k) => a + MIX[k], 0) || 1;
  const plan = mixKeys.map((k) => { const amt = r2(B * MIX[k] / tot); return { craft: k, craftName: (cfg.crafts.find((c) => c.id === k) || {}).name || k, budget: amt, expectedCustomers: cac > 0 ? Math.round(amt / cac) : 0 }; });
  const cm = (d().commissions || []).filter((c) => c.investorId === x.id); const earned = r2(cm.reduce((a, c) => a + (c.investor || 0), 0));
  const paidOut = r2((x.payouts || []).reduce((a, p) => a + p.amount, 0));
  const be = r2(perOrder * opc);
  return { earnings: { orders: cm.length, earned, paidOut, balance: r2(earned - paidOut), payouts: (x.payouts || []).slice(-10).reverse() }, id: x.id, name: x.name, districtId: x.districtId, district: dd.name || '', budget: B, assume: x.assume, perOrder, orders: opc, actual: act,
    cac: { used: cac, real: realCac, assumed: x.assume.cac, spent, newCustomers: newC, source: realCac != null ? 'فعلي من صرفك المسجّل' : 'افتراض أولي' },
    breakEvenCac: be, losing: cac > be, scenarios: [sc('متحفظ', 1.6, 0.7), sc('أساسي', 1, 1), sc('متفائل', 0.6, 1.3)],
    plan: plan.map((p) => ({ ...p, channels: CHANNELS.map(([n, w]) => ({ name: n, budget: r2(p.budget * w / 100) })) })), spend: x.spend.slice(-30).reverse(), createdAt: x.createdAt, by: x.by };
}
module.exports = { forDistrict, payout, flat, map, create, update, addSpend, view, actual, DEFAULTS };
