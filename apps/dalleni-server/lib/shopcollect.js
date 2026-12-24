// تحصيل العمولة عن طريق المحل (قرار المالك 2026-12-24): المحل يحصّل عمولة الطلب من فنيّه بعد كل طلب،
// ويحتفظ بحصته، ويحوّل للمالك الباقي (حصة المنصة والمستثمر والمشرف والجالب) شهرياً. الفني المستقل بلا محل يسدد للمالك كما كان.
const store = require('./store');
const d = () => store.data();
const r2 = (n) => Math.round(n * 100) / 100;
const now = () => Date.now();

const shopEntry = (c) => (d().ledger || []).find((e) => e.requestId === c.requestId && e.partnerId === c.viaShop && !['supervisor', 'recruiter', 'compensation'].includes(e.kind));
const keepOf = (c) => { const e = shopEntry(c); return e && e.status !== 'void' ? e.share : 0; };
const oweOf = (c) => r2(c.amount - keepOf(c));   // حصة المشرف يدفعها المالك للمشرف من المبلغ الذي يحوّله المحل
/** عمولات فنيي هذا المحل التي تنتظر استلامه */
function waiting(pt) {
  return (d().commissions || []).filter((c) => c.viaShop === pt.id && c.status === 'due' && !(c.dispute && c.dispute.status === 'open')).sort((a, b) => b.at - a.at)
    .map((c) => { const w = d().workers[c.workerId] || {}, q = d().requests[c.requestId] || {}; return { id: c.id, requestId: c.requestId, at: c.at, worker: w.name || 'فني', craft: q.craft || null, price: c.price || q.price || 0, amount: c.amount, keep: keepOf(c) }; });
}
/** ما حصّله المحل ولم يحوّله للمالك */
function owes(pt) {
  const cs = (d().commissions || []).filter((c) => c.viaShop === pt.id && c.collectedByShop && !c.remittedAt && c.status === 'paid');
  const monthStart = require('./invoices').monthStart();
  const closed = cs.filter((c) => (c.at || 0) < monthStart);
  return { amount: r2(cs.reduce((a, c) => a + oweOf(c), 0)), orders: cs.length, dueNow: r2(closed.reduce((a, c) => a + oweOf(c), 0)), dueOrders: closed.length };
}
/** المحل يؤكد: استلمت عمولة الطلب من الفني (بعد «نعم» في الواجهة) */
function collect(pt, cid, by) {
  const c = (d().commissions || []).find((x) => x.id === cid && x.viaShop === pt.id);
  if (!c) return { ok: false, error: 'ليس من فريقك' };
  if (c.status !== 'due') return { ok: false, error: 'سُجّلت من قبل' };
  c.status = 'paid'; c.paidAt = now(); c.paidBy = by || ('المحل ' + pt.name); c.collectedByShop = true;
  const e = shopEntry(c); if (e && e.status === 'accrued') { e.status = 'paid'; e.paidAt = now(); e.ack = 'self'; }   // حصته بيده فلا يصرفها المالك
  store.save(); return { ok: true, commission: c };
}
/** المالك يؤكد استلام حوالة المحل الشهرية */
function remit(ptId, by) {
  const pt = (d().partners || {})[ptId]; if (!pt) return { ok: false, error: 'غير موجود' };
  const cs = (d().commissions || []).filter((c) => c.viaShop === ptId && c.collectedByShop && !c.remittedAt && c.status === 'paid');
  if (!cs.length) return { ok: false, error: 'لا مبلغ على المحل' };
  const amount = r2(cs.reduce((a, c) => a + oweOf(c), 0)); const t = now();
  for (const c of cs) c.remittedAt = t;
  const log = (d().remits = d().remits || []); log.push({ id: store.id('m'), partnerId: ptId, amount, orders: cs.length, at: t, by: by || null });
  store.save(); return { ok: true, amount, orders: cs.length };
}
const remitsOf = (ptId) => (d().remits || []).filter((x) => x.partnerId === ptId).sort((a, b) => b.at - a.at).slice(0, 12);
/** للمالك: كل محل وما عليه */
function allOwes() {
  return Object.values(d().partners || {}).map((pt) => ({ id: pt.id, name: pt.name, test: !!pt.test, ...owes(pt), waiting: waiting(pt).length })).filter((x) => x.orders || x.waiting).sort((a, b) => b.amount - a.amount);
}
module.exports = { waiting, owes, collect, remit, remitsOf, allOwes, oweOf };
