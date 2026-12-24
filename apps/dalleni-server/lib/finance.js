// السجل المالي وكشوف الحساب: كل طلب مكتمل بمبلغ يولّد قيداً (المحصَّل، حصة المنصة، حصة المشرف، حالة السداد)
const store = require('./store');
const d = () => store.data();
const r2 = (n) => Math.round(n * 100) / 100;

const payments = () => (d().payments = d().payments || []);

// قيود الفني: تفصيل كل طلب مع ما عليه
function workerStatement(w) {
  const cs = (d().commissions || []).filter((c) => c.workerId === w.id);
  const inv = require('./invoices');
  const items = cs.map((c) => { const r = d().requests[c.requestId] || {}; return { id: c.id, period: inv.periodOf(c.at || 0), dispute: c.dispute ? { label: c.dispute.label, status: c.dispute.status } : null, canDispute: c.status === 'due' && !c.dispute, requestId: c.requestId, at: c.at, craft: r.craft || null, collected: c.price != null ? c.price : (r.price || 0), platform: c.platform != null ? c.platform : c.amount, sponsor: c.sponsor || 0, due: c.amount, status: c.status, viaShop: !!c.viaShop }; }).sort((a, b) => b.at - a.at);
  const due = r2(items.filter((x) => x.status === 'due' && !(x.dispute && x.dispute.status === 'open')).reduce((a, x) => a + x.due, 0));
  const paid = r2(items.filter((x) => x.status === 'paid').reduce((a, x) => a + x.due, 0));
  const pays = payments().filter((p) => p.workerId === w.id).sort((a, b) => b.at - a.at);
  const pending = r2(pays.filter((p) => p.status === 'pending').reduce((a, p) => a + p.amount, 0));
  const pt0 = w.partnerId && (d().partners || {})[w.partnerId]; const shop = pt0 && pt0.status === 'active' ? { name: pt0.name } : null;
  return { shop, totals: { orders: items.length, collected: r2(items.reduce((a, x) => a + x.collected, 0)), earned: r2(items.reduce((a, x) => a + x.collected - x.due, 0)), due, paid, pending }, items: items.slice(0, 100), payments: pays.slice(0, 30), invoices: inv.forWorker(w).slice(0, 12), credit: inv.credit(w.id), reasons: inv.REASONS, dueDay: inv.DUE_DAY };
}

// الفني يسجّل تحويله: يبقى معلّقاً حتى تؤكده الإدارة
function recordPayment(w, { amount, ref }, receipt, extra = {}) {
  const a = Number(amount); if (!(a > 0) || a > 5000) return { ok: false, error: 'مبلغ غير صحيح' };
  const rf = String(ref || '').trim().slice(0, 60) || 'بلا رقم حوالة';   // الرقم اختياري: المالك يطابق المبلغ مع حسابه البنكي
  const p = { id: store.id('y'), workerId: w.id, amount: r2(a), ref: rf, at: Date.now(), status: 'pending', ...(receipt ? { receipt } : {}), ...extra };
  if (p.hash && payments().some((x) => x.hash === p.hash && x.status !== 'rejected')) p.duplicate = true;   // الصورة نفسها رُفعت من قبل
  payments().push(p); store.save(); return { ok: true, payment: p };
}
const pendingOf = (workerId) => r2(payments().filter((p) => p.workerId === workerId && p.status === 'pending').reduce((a, p) => a + p.amount, 0));
// حساب استلام العمولة: يكتبه المالك ويراه الفني عند «سدّدت». يُتحقق من الآيبان السعودي (SA و22 رقماً ومعامل 97)
function ibanOk(iban) {
  if (!/^SA\d{22}$/.test(iban)) return false;
  let rem = 0;
  for (const ch of iban.slice(4) + '2810' + iban.slice(2, 4)) rem = (rem * 10 + Number(ch)) % 97;   // S=28 و A=10
  return rem === 1;
}
const payTo = () => (d().settings && d().settings.payTo) || null;
function setPayTo({ name, bank, iban }) {
  const clean = String(iban || '').replace(/[\s-]/g, '').toUpperCase().replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  d().settings = d().settings || {};
  if (!clean && !String(name || '').trim()) { delete d().settings.payTo; store.save(); return { ok: true, payTo: null }; }
  const nm = String(name || '').trim().slice(0, 60);
  if (!nm) return { ok: false, error: 'اكتب اسم صاحب الحساب' };
  if (!ibanOk(clean)) return { ok: false, error: 'الآيبان غير صحيح. راجعه: SA ثم 22 رقماً' };
  d().settings.payTo = { name: nm, bank: String(bank || '').trim().slice(0, 40), iban: clean };
  store.save(); return { ok: true, payTo: d().settings.payTo };
}
// رقم متسلسل لكل مبلغ وصل. إيصال استلام وليس فاتورة ضريبية
function nextNumber() { d().settings = d().settings || {}; const n = (d().settings.receiptSeq || 0) + 1; d().settings.receiptSeq = n; return `R-${String(n).padStart(6, '0')}`; }
// استلمه المدير بيده («سوِّ ما وصل»): يُسجَّل مبلغاً مؤكداً برقم
function received(workerId, amount, by) {
  const p = { id: store.id('y'), workerId, amount: r2(amount), ref: 'استلام مباشر', at: Date.now(), status: 'confirmed', number: nextNumber(), by: by || null, confirmedAt: Date.now() };
  payments().push(p); store.save(); return p;
}
// تأكيد الإدارة: تُسدَّد القيود الأقدم أولاً بقدر المبلغ
function confirmPayment(id, by) {
  const p = payments().find((x) => x.id === id); if (!p || p.status !== 'pending') return { ok: false, error: 'غير موجود أو محسوم' };
  let left = p.amount; let n = 0;
  for (const c of (d().commissions || []).filter((x) => x.workerId === p.workerId && x.status === 'due' && !(x.dispute && x.dispute.status === 'open')).sort((a, b) => a.at - b.at)) { if (left + 1e-9 < c.amount) break; c.status = 'paid'; c.paidAt = Date.now(); left = r2(left - c.amount); n++; }
  p.status = 'confirmed'; p.number = nextNumber(); p.settled = n; p.leftover = left;
  if (left > 0) n += require('./invoices').addCredit(p.workerId, left);   /* الزائد رصيد له يُسدّد به ما بعده */ p.by = by || null; p.confirmedAt = Date.now(); store.save(); return { ok: true, payment: p };
}
function rejectPayment(id, note) {
  const p = payments().find((x) => x.id === id); if (!p || p.status !== 'pending') return { ok: false, error: 'غير موجود أو محسوم' };
  p.status = 'rejected'; p.note = String(note || '').slice(0, 200); store.save(); return { ok: true, payment: p };
}
// كشف المشرف: عمولة كل طلب لفريقه وحالتها
function partnerStatement(p) {
  const l = (d().ledger || []).filter((x) => x.partnerId === p.id).sort((a, b) => b.at - a.at);
  const items = l.slice(0, 100).map((x) => { const w = d().workers[x.workerId] || {}; return { requestId: x.requestId, at: x.at, worker: w.name || '', collected: x.price, share: x.share, status: x.status, ack: x.ack || null, kind: x.kind || 'sponsor' }; });
  const sum = (st) => r2(l.filter((x) => x.status === st).reduce((a, x) => a + x.share, 0));
  return { totals: { orders: l.length, accrued: sum('accrued'), held: sum('held'), paid: sum('paid'), void: sum('void') }, items };
}
// تقرير الإدارة الشامل
function report() {
  const cs = d().commissions || []; const sum = (f) => r2(cs.filter(f).reduce((a, c) => a + c.amount, 0));
  const byWorker = {};
  for (const c of cs.filter((x) => x.status === 'due')) { const w = d().workers[c.workerId] || {}; (byWorker[c.workerId] = byWorker[c.workerId] || { workerId: c.workerId, name: w.name || '', phone: w.phone || '', due: 0, count: 0 }); byWorker[c.workerId].due = r2(byWorker[c.workerId].due + c.amount); byWorker[c.workerId].count++; }
  const l = d().ledger || []; const lsum = (st) => r2(l.filter((x) => x.status === st).reduce((a, x) => a + x.share, 0));
  return { orders: cs.length, collectedFromWorkers: sum((c) => c.status === 'paid'), dueFromWorkers: sum((c) => c.status === 'due'), platformShare: r2(cs.reduce((a, c) => a + (c.platform != null ? c.platform : c.amount), 0)), sponsorAccrued: lsum('accrued'), sponsorHeld: lsum('held'), sponsorPaid: lsum('paid'),
    debtors: Object.values(byWorker).sort((a, b) => b.due - a.due).slice(0, 50), pendingPayments: payments().filter((p) => p.status === 'pending').map((p) => ({ ...p, worker: (d().workers[p.workerId] || {}).name || '' })) };
}
module.exports = { received, payTo, setPayTo, ibanOk, pendingOf, workerStatement, recordPayment, confirmPayment, rejectPayment, partnerStatement, report };
