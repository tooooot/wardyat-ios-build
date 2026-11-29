// قائمة الإشعارات من الجرس: تُحسب من حالة البيانات نفسها، فلا يبقى سطر بعد تنفيذه.
const store = require('./store');
const cfg = require('./config');
const d = () => store.data();
const DAY = 24 * 3600 * 1000;
const craft = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || '';
const OPEN_T = ['open_supervisor', 'open_admin'];

function forUser(user, now = Date.now(), who = {}) {
  const out = [];
  const add = (kind, title, sub, extra) => out.push({ kind, title, sub: sub || '', ...extra });
  const tickets = Object.values(d().tickets || {});
  // العميل
  for (const r of Object.values(d().requests).filter((x) => x.customerId === user.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20)) {
    const x = { requestId: r.id };
    if (r.status === 'open' && (r.offers || []).length) add('offer', 'وصلك عرض', craft(r.craft), { ...x, urgent: true });
    if (r.status === 'quoted') add('bill', 'فاتورة تنتظر موافقتك', craft(r.craft), { ...x, urgent: true });
    if (r.status === 'enroute') add('enroute', 'الفني في الطريق', craft(r.craft), x);
    if (r.status === 'awaiting_payment') add('pay', 'ادفع للفني كاشاً', craft(r.craft), { ...x, urgent: true });
    if (r.status === 'done' && r.warrantyUntil > now && r.warrantyUntil - now < DAY && r.paymentMethod === 'cash') add('warranty', 'ضمانك ينتهي خلال يوم', craft(r.craft), x);
  }
  // الفني
  const w = Object.values(d().workers).find((x) => x.userId === user.id);
  if (w) {
    for (const t of tickets.filter((t) => t.workerId === w.id && t.reporter === 'customer' && OPEN_T.includes(t.status))) add('work_ticket', 'بلاغ على عملك', 'اتصل بالعميل وأصلح المشكلة', { requestId: t.requestId, urgent: true });
    const due = (d().commissions || []).filter((c) => c.workerId === w.id && c.status === 'due').reduce((a, c) => a + c.amount, 0);
    if (due > 0) add('dues', `عليك ${Math.round(due * 100) / 100} ريال`, 'يتوقف استقبال الطلبات عند الحد');
  }
  // المحل
  const p = Object.values(d().partners || {}).find((x) => x.userId === user.id && x.status === 'active');
  if (p) {
    for (const t of tickets.filter((t) => t.partnerId === p.id && t.status === 'open_supervisor')) add('shop_ticket', 'بلاغ على فريقك', (d().workers[t.workerId] || {}).name, { urgent: true, dueAt: t.dueAt || null });
    for (const m of Object.values(d().workers).filter((m) => m.partnerId === p.id && m.claimed && !m.verified && !m.partnerRemoved)) add('pending_worker', `${m.name} ينتظر قبولك`, craft(m.craft));
  }
  // المؤسسة: بلاغ على أحد عمالها
  const est = Object.values(d().establishments || {}).find((x) => x.userId === user.id);
  if (est) {
    const ids = new Set(Object.values(d().workers).filter((x) => x.estId === est.id).map((x) => x.id));
    for (const t of tickets.filter((t) => ids.has(t.workerId) && OPEN_T.includes(t.status))) add('est_ticket', 'بلاغ على أحد عمالك', (d().workers[t.workerId] || {}).name, { urgent: true });
  }
  // المدير: أين وقف كل مشرف دعاه
  if (who.owner) {
    for (const x of require('./network').supervisorSteps(now)) {
      const sub1 = [x.inv.name, x.where].filter(Boolean).join(' · ');
      if (x.late) add('sup_late', x.opened ? 'فتح الرابط ولم يدخل منذ يومين' : 'لم يفتح الدعوة منذ يومين', sub1, { urgent: true });
      else if (x.opened) add('sup_open', 'فتح رابط الدعوة', sub1);
      else if (x.linked && now - x.inv.doneAt < 3 * DAY) add('sup_linked', 'ارتبط المشرف ✓', sub1);
    }
  }
  out.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
  return { items: out.slice(0, 30) };
}
module.exports = { forUser };
