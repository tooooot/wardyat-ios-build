// تقسيم التعويض: 50% فني، 30% محل، 20% مشرف (قرار المالك 2026-12-09).
// يُسجَّل التقسيم عند القرار، ولا يُخصم من أحد إلا عند تأكيد المالك صرفه للعميل. تعويضات الضمان من صندوق الضمان فلا تُقسَّم.
const store = require('./store');
const d = () => store.data(); const now = () => Date.now();
const SHARE = { worker: 0.5, shop: 0.3, supervisor: 0.2 };

// مشرف المحل: بصمة موظف المشرف إن وُجد ولم يكن صاحب المحل نفسه (كما في حصة الإشراف)
function supervisorOf(t) {
  const pt = t.partnerId && (d().partners || {})[t.partnerId]; const shop = pt && pt.shopId && (d().shops || {})[pt.shopId];
  const cov = shop && require('./cover').supOfShop(shop);   // الأصيل، وإلا النائب
  const sup = cov && Object.entries(d().staff || {}).find(([h, s]) => h.startsWith(cov.sid) && !s.test);
  if (!sup || (shop.phone && sup[1].phone && String(shop.phone).replace(/\D/g, '') === String(sup[1].phone).replace(/\D/g, ''))) return null;
  return cov.sid;
}

/** من يتحمل كم. بلا مشرف تعود حصته للمحل؛ بلا محل (فني مستقل) تتحمل المنصة حصة المحل. */
function plan(t, amount) {
  const a = Math.round(Number(amount) || 0); const sid = supervisorOf(t); const hasShop = !!(t.partnerId && (d().partners || {})[t.partnerId]);
  const worker = Math.round(a * SHARE.worker); const supervisor = sid ? Math.round(a * SHARE.supervisor) : 0; const rest = a - worker - supervisor;
  return { amount: a, worker, shop: hasShop ? rest : 0, supervisor, platform: hasShop ? 0 : rest, supervisorId: sid };
}

const line = (p) => `فني ${p.worker} · محل ${p.shop} · مشرف ${p.supervisor}${p.platform ? ` · المنصة ${p.platform}` : ''}`;

/** عند تأكيد المالك الصرف: قيود الخصم على الأطراف (مرة واحدة) */
function apply(t, by) {
  const c = t.compensation; if (!c || c.applied || c.charge === false || !c.split) return null;
  const s = c.split; const base = { at: now(), workerId: t.workerId, requestId: t.requestId, ticketId: t.id };
  d().ledger = d().ledger || []; d().commissions = d().commissions || [];
  if (s.worker > 0) d().commissions.push({ id: store.id('c'), ...base, kind: 'compensation', platform: 0, sponsor: 0, investor: 0, amount: s.worker, status: 'due' });
  if (s.shop > 0) d().ledger.push({ id: store.id('l'), ...base, partnerId: t.partnerId, price: 0, commission: 0, share: -s.shop, status: 'accrued', kind: 'compensation' });
  if (s.supervisor > 0 && s.supervisorId) d().ledger.push({ id: store.id('l'), ...base, kind: 'supervisor', comp: true, staffId: s.supervisorId, fromPartnerId: t.partnerId, price: 0, commission: 0, share: -s.supervisor, status: 'accrued' });
  c.applied = { at: now(), by: by || null }; store.save(); return s;
}

module.exports = { supervisorOf, plan, apply, line, SHARE };
