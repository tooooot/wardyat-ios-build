// الفاتورة الشهرية للفني (قرار المالك 2026-12-10): عمولات كل شهر في فاتورة برقم وفترة، تصدر يوم 1 وتُستحق حتى نهاية يوم 5 بتوقيت الرياض.
// الفاتورة مشتقة من العمولات نفسها فلا تختلف عنها أبداً. الاعتراض على عمولة طلب يوقف ملاحقتها حتى يُحسم: المحل ← المشرف ← المالك.
const store = require('./store');
const d = () => store.data();
const r2 = (n) => Math.round(n * 100) / 100;
const DAY = 24 * 3600e3; const TZ = 3 * 3600e3;   // الرياض UTC+3
const DUE_DAY = 5;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const REASONS = { not_paid: 'لم أستلم المبلغ من العميل', cancelled: 'الطلب ملغى أو لم يتم', wrong: 'المبلغ خطأ', other: 'أخرى' };

const ym = (at) => { const x = new Date(at + TZ); return { y: x.getUTCFullYear(), m: x.getUTCMonth() }; };
const periodOf = (at) => { const { y, m } = ym(at); return `${y}-${String(m + 1).padStart(2, '0')}`; };
const labelOf = (period) => { const [y, m] = period.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
/** نهاية يوم 5 من الشهر التالي بتوقيت الرياض */
const dueFor = (at) => { const { y, m } = ym(at); return Date.UTC(y, m + 1, DUE_DAY + 1) - TZ - 1; };
const issuedFor = (at) => { const { y, m } = ym(at); return Date.UTC(y, m + 1, 1) - TZ; };
const monthStart = (now = Date.now()) => { const { y, m } = ym(now); return Date.UTC(y, m, 1) - TZ; };
/** تاريخ استحقاق العمولة: المحدد عليها، وإلا يوم 5 من الشهر التالي */
const dueAt = (c) => c.dueAt || dueFor(c.at || Date.now());
const disputed = (c) => !!(c.dispute && c.dispute.status === 'open');
const credit = (wid) => r2(((d().credits || {})[wid]) || 0);

function forWorker(w, now = Date.now()) {
  const by = {};
  for (const c of (d().commissions || []).filter((x) => x.workerId === w.id && x.kind !== 'compensation')) (by[periodOf(c.at || 0)] = by[periodOf(c.at || 0)] || []).push(c);
  return Object.keys(by).sort().reverse().map((period) => {
    const cs = by[period]; const at = cs[0].at || 0; const sum = (f) => r2(cs.filter(f).reduce((a, c) => a + c.amount, 0));
    const due = sum((c) => c.status === 'due' && !disputed(c));
    const closed = now >= issuedFor(at);
    return { period, label: labelOf(period), no: `F-${String(w.id).slice(-4).toUpperCase()}-${period.replace('-', '')}`, orders: cs.length, total: sum((c) => c.status !== 'void'), paid: sum((c) => c.status === 'paid'), due, disputed: sum((c) => c.status === 'due' && disputed(c)), voided: sum((c) => c.status === 'void'),
      issuedAt: issuedFor(at), dueAt: dueFor(at), closed, status: !closed ? 'open_month' : due <= 0 ? 'paid' : now > dueFor(at) ? 'overdue' : 'due' };
  });
}

/** من يحسم الاعتراض الآن: المحل يومين، ثم المشرف يومين، ثم المالك */
function disputeStage(c, now = Date.now()) {
  const w = d().workers[c.workerId] || {}; const p = w.partnerId && (d().partners || {})[w.partnerId];
  const hasShop = !!(p && p.status === 'active' && p.userId); const hasSup = hasShop && require('./shopnotify').supervisorsOf(p).some((u) => u.id !== p.userId);
  const days = (now - c.dispute.at) / DAY;
  if (hasShop && days < 2) return 'shop';
  if (hasSup && days < 4) return 'supervisor';
  return 'owner';
}
function dispute(w, cid, { reason, text }) {
  const c = (d().commissions || []).find((x) => x.id === cid && x.workerId === w.id); if (!c) return { ok: false, error: 'غير موجود' };
  if (c.status !== 'due') return { ok: false, error: 'الاعتراض على عمولة مستحقة فقط' };
  if (c.dispute) return { ok: false, error: c.dispute.status === 'open' ? 'اعتراضك قيد النظر' : 'حُسم اعتراضك على هذا الطلب' };
  if (!REASONS[reason]) return { ok: false, error: 'اختر السبب' };
  c.dispute = { reason, label: REASONS[reason], text: String(text || '').trim().slice(0, 200), at: Date.now(), status: 'open' };
  store.save(); return { ok: true, commission: c };
}
/** الحسم: «احذف» تُلغى العمولة وحصص المحل والمشرف عن الطلب نفسه، و«ثابتة» تعود للملاحقة */
function decide(cid, ok, by) {
  const c = (d().commissions || []).find((x) => x.id === cid); if (!c || !disputed(c)) return { ok: false, error: 'لا اعتراض مفتوح' };
  c.dispute.status = ok ? 'accepted' : 'rejected'; c.dispute.by = by; c.dispute.decidedAt = Date.now();
  if (ok) { c.status = 'void'; c.voidedBy = by; for (const e of d().ledger || []) if (e.requestId === c.requestId && e.kind !== 'compensation' && e.status === 'accrued') e.status = 'void'; }
  store.save(); return { ok: true, commission: c };
}
/** الرصيد الزائد من حوالة: يُحفظ ويُسدّد به أقدم المستحق */
function addCredit(wid, amount) {
  if (!(amount > 0)) return 0; const cr = (d().credits = d().credits || {}); cr[wid] = r2((cr[wid] || 0) + amount);
  let n = 0;
  for (const c of (d().commissions || []).filter((x) => x.workerId === wid && x.status === 'due' && !disputed(x)).sort((a, b) => a.at - b.at)) { if (cr[wid] + 1e-9 < c.amount) break; c.status = 'paid'; c.paidAt = Date.now(); c.paidBy = 'رصيد'; cr[wid] = r2(cr[wid] - c.amount); n++; }
  store.save(); return n;
}
/** ما يُصرف للمحلات والمشرفين عن الشهور المقفلة */
function payouts(now = Date.now(), lab = false) {
  const before = monthStart(now); const col = require('./collection'); const out = [];
  const L = (d().ledger || []).filter((e) => e.status === 'accrued' && e.at < before && !col.isHeld(e) && e.kind !== 'compensation');
  const byP = {}; const byS = {};
  for (const e of L) { if (e.kind === 'supervisor') (byS[e.staffId] = byS[e.staffId] || []).push(e); else if (e.partnerId) (byP[e.partnerId] = byP[e.partnerId] || []).push(e); }
  for (const [pid, es] of Object.entries(byP)) { const p = (d().partners || {})[pid]; if (p && !!p.test === !!lab) out.push({ kind: 'shop', id: pid, name: p.name, amount: r2(es.reduce((a, e) => a + e.share, 0)), orders: es.length, before }); }
  for (const [sid, es] of Object.entries(byS)) { const s = Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid)); if (s && !!s[1].test === !!lab) out.push({ kind: 'sup', id: sid, name: s[1].name, amount: r2(es.reduce((a, e) => a + e.share, 0)), orders: es.length, before }); }
  return out.filter((x) => x.amount > 0);
}

/** حصة مصروفة لمحل ولم يعترض عليها 3 أيام تُعتبر وصلت (ack:'auto') */
function autoAck(now = Date.now()) {
  let n = 0; const lim = now - 3 * 86400e3;
  for (const e of d().ledger || []) if (e.status === 'paid' && e.partnerId && e.kind !== 'supervisor' && !e.ack && e.paidAt && e.paidAt < lim) { e.ack = 'auto'; n++; }
  return n;
}

module.exports = { autoAck, forWorker, dispute, decide, disputeStage, disputed, addCredit, credit, payouts, dueAt, periodOf, labelOf, monthStart, REASONS, DUE_DAY };
