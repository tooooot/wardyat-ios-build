// «ملف الإجراء»: نموذج القراءة الجديد للشكوى (قائمة «عليّ الدور» + ملف واحد بخط زمني وبطاقة «المطلوب الآن»).
// لا يغيّر شيئاً: يقرأ ما في التذاكر وملف المشكلة ويصف الإجراءات المتاحة؛ والتنفيذ يمرّ عبر المسارات الموجودة بآثارها كاملة (إشعارات وفنيو الضمان والصندوق).
const store = require('./store'); const tickets = require('./tickets'); const casefile = require('./casefile'); const engine = require('./engine'); const solver = require('./solver'); const compsplit = require('./compsplit');
const d = () => store.data(); const now = () => Date.now();
const MIN = 60000;
const OPEN = tickets.OPEN;
const TURN = { open_supervisor: { role: 's', who: 'المحل', step: 1 }, open_area: { role: 'a', who: 'المشرف', step: 2 }, open_admin: { role: 'm', who: 'المالك', step: 3 } };
const WINDOW = { open_supervisor: () => tickets.SLA() * 60, open_area: () => Number(process.env.TICKET_AREA_HOURS || 24) * 60, open_admin: () => Number(process.env.TICKET_ADMIN_HOURS || 48) * 60 };
const CLOSED = { resolved: 'حُلّت', upheld: 'ثبتت وعُوِّض العميل', rejected: 'رُفضت' };
const STEPS = ['فتح', 'المحل', 'المشرف', 'المالك', 'إغلاق'];

const left = (t) => {
  const w = (WINDOW[t.status] || (() => 60))(); const mins = t.dueAt ? Math.round((t.dueAt - now()) / MIN) : null;
  return { mins, pct: mins == null ? 0 : Math.max(0, Math.min(100, Math.round((mins / w) * 100))), late: mins != null && mins < 0 };
};
const human = (m) => (m == null ? '' : m < 0 ? `تأخر ${Math.abs(m) >= 120 ? Math.round(Math.abs(m) / 60) + ' س' : Math.abs(m) + ' د'}` : m >= 120 ? `باقي ${Math.round(m / 60)} س` : `باقي ${m} د`);

/** القائمة: عليّ الدور / بانتظار غيري / أُغلقت مؤخراً */
function inbox(user, ctx) {
  const mine = []; const others = []; const closed = [];
  for (const t of Object.values(tickets.all()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300)) {
    const c = casefile.open(user, t.requestId, ctx); if (!c || !['s', 'a', 'm', 'e'].includes(c.role)) continue;
    if (c.role === 'm' && c.root.test && !(user.lab || user.test || (ctx.who && ctx.who.lab))) continue;
    const r = tickets.row(t); const base = { requestId: t.requestId, ticketId: t.id, title: `${r.categoryName || 'شكوى'}`, sub: [r.customerName, r.workerName && `الفني ${r.workerName}`, r.partnerName].filter(Boolean).join(' · '), craft: engine.craftName(c.root.craft), at: t.createdAt };
    const tr = TURN[t.status];
    if (tr) {
      const l = left(t); const it = { ...base, turn: tr.who, mine: tr.role === c.role, mins: l.mins, pct: l.pct, late: l.late, left: human(l.mins) };
      (it.mine ? mine : others).push(it);
    } else if (now() - (t.resolvedAt || t.createdAt) < 3 * 86400e3) closed.push({ ...base, outcome: CLOSED[t.status] || t.status, at: t.resolvedAt || t.createdAt });
  }
  mine.sort((a, b) => (a.mins ?? 1e9) - (b.mins ?? 1e9));
  return { mine, others, closed: closed.slice(0, 20), counts: { mine: mine.length, others: others.length } };
}

/** بطاقة «المطلوب الآن» حسب الدور والحالة: كل خيار يصف المسار الذي ينفّذه */
function nowCard(c, t, row, v) {
  if (!t) return null;
  const cap = Number(process.env.CLAIM_CAP || 200); const price = Number(c.root.price) || 0;
  const sv = solver.solve(solver.contextOf(d(), c, t));
  const rank = (o) => { const i = sv.order.indexOf(o.key); return i < 0 ? 99 : i; };
  const rate = (opts) => opts.map((o) => ({ ...o, rank: rank(o), star: !o.disabled && sv.order.filter((k) => opts.some((x) => x.key === k && !x.disabled))[0] === o.key, starWhy: sv.why[o.key] || null }))
    .sort((a, b) => (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || a.rank - b.rank);
  if (c.role === 's' && t.status === 'open_supervisor' && c.shop && c.shop.token) {
    const team = require('./partners').workersOf(c.shop).filter((x) => x.verified && x.claimed && !x.paused && x.id !== t.workerId).map((x) => ({ id: x.id, name: x.name }));
    const ep = `/api/partner/${c.shop.token}/tickets/${t.id}/resolve`; const max = Math.min(cap, price); const sa = Math.min(sv.amount, max);
    const askPh = t.reporter === 'customer' && !t.photoAsk && !t.photoSent && t.category !== 'damage'
      ? [{ key: 'ask_photos', label: 'اطلب من العميل صوراً للمشكلة', sub: 'يصوّر العميل ويصلك في القروب', effect: 'قبل أن تقرّر', endpoint: `/api/partner/${c.shop.token}/tickets/${t.id}/act`, body: { a: 'ask_photos' } }] : [];
    return { who: 'المطلوب منك الآن', title: 'العميل يقول إن المشكلة لم تُحل. اخترنا لك الأنسب أولاً', options: rate([
      ...askPh,
      { key: 'redo_same', label: 'إصلاح مجاني من الفني نفسه', sub: 'بلا كلفة على العميل', effect: 'كلفته وقت الفني فقط', disabled: !!t.noSame, why: t.noSame ? 'العميل لا يريد الفني نفسه' : null, endpoint: ep, body: { action: 'redo_same' } },
      { key: 'revisit_multi', label: 'اقترح على العميل مواعيد للزيارة', sub: 'بالتنسيق مع الفني · العميل يختار', effect: 'يصل العميل المواعيد ويختار واحداً', disabled: !!t.noSame, endpoint: ep, body: { action: 'redo_same', slot: 'multi' } },
      { key: 'replacement', label: 'أرسل فنياً بديلاً من فريقك', sub: team.length ? `${team.length} متاح` : 'لا فني متاح الآن', effect: 'زيارة بلا رسوم على العميل', disabled: !team.length, endpoint: ep, body: { action: 'replacement' }, needs: 'worker', workers: team },
      { key: 'compensate', label: 'تعويض العميل من حصتك', sub: price > 0 ? `حتى ${max} ريال · المقترح ${sa}` : 'لا مبلغ مدفوع', effect: price > 0 ? `يُقسَّم عند صرف المالك: ${compsplit.line(compsplit.plan(t, sa))}` : null, disabled: !(price > 0), endpoint: ep, body: { action: 'compensate' }, needs: 'amount', max, suggestAmount: sa },
    ]) };
  }
  if (c.role === 'a' && t.status === 'open_area') {
    const ep = `/api/me/case/${c.root.id}/propose`; const sa = Math.min(sv.amount, cap);
    return { who: 'المطلوب منك الآن', title: 'اقترح حلاً، وقراره للمالك', options: rate([
      { key: 'redo_same', label: 'إصلاح من الفني نفسه', sub: 'أسرع حل', effect: 'بلا كلفة مالية', disabled: !!t.noSame, endpoint: ep, body: { action: 'redo_same' } },
      { key: 'replacement', label: 'فني بديل', sub: 'يختاره المالك', effect: 'بلا كلفة على العميل', endpoint: ep, body: { action: 'replacement' } },
      { key: 'refund', label: 'استرداد مبلغ للعميل', sub: `حتى ${cap} ريال · المقترح ${sa}`, effect: price > 0 ? `يُقسَّم: ${compsplit.line(compsplit.plan(t, sa))}` : null, disabled: !(price > 0), endpoint: ep, body: { action: 'refund' }, needs: 'amount', max: cap, suggestAmount: sa },
      { key: 'reject', label: 'الشكوى لا تثبت', sub: 'مع ذكر السبب', effect: 'تُغلق بلا تعويض', endpoint: ep, body: { action: 'reject' } },
    ]) };
  }
  if (c.role === 'm' && OPEN.includes(t.status)) {
    const ep = `/api/admin/tickets/${t.id}/resolve`; const pr = t.proposal; const sa = Math.min(sv.amount, cap);
    const amt = Math.min(pr && pr.amount ? pr.amount : sa, Math.min(cap, price));
    return { who: 'المطلوب منك الآن', title: pr ? `${pr.by} اقترح: ${pr.label}` : 'القرار لك. هذا ما نقترحه', options: [
      { key: 'upheld', label: amt > 0 ? `أعتمد وأصرف ${amt} ريال` : 'تثبت الشكوى', sub: pr && pr.amount > amt ? `اقترح ${pr.amount} وسقف هذا الطلب ${amt}` : amt > 0 ? 'يُقسَّم على الفني والمحل والمشرف عند تأكيدك الصرف' : 'بلا مبلغ مدفوع', effect: amt > 0 ? `يُقسَّم: ${compsplit.line(compsplit.plan(t, amt))}` : null, star: !!pr ? pr.action !== 'reject' : sv.order[0] !== 'reject', starWhy: pr ? 'اقتراح المشرف' : (sv.why[sv.order[0]] || null), endpoint: ep, body: { outcome: 'upheld', ...(pr && pr.amount ? { amount: amt } : {}) }, needs: pr && pr.amount ? null : 'amount', max: Math.min(cap, price), optionalAmount: true, suggestAmount: pr && pr.amount ? null : Math.min(sa, Math.min(cap, price)) },
      { key: 'rejected', label: 'أرفض الشكوى', sub: 'لا تثبت', effect: 'تُغلق بلا تعويض', star: !!pr && pr.action === 'reject', starWhy: pr && pr.action === 'reject' ? 'اقتراح المشرف' : null, endpoint: ep, body: { outcome: 'rejected' } },
    ] };
  }
  return null;
}

/** الملف: ترويسة + أدلة + بطاقة المطلوب + خط زمني */
function fileView(c) {
  const v = casefile.view(c, { noActs: true }); const t = c.ticket; const row = t ? tickets.row(t) : null; const tr = t && TURN[t.status];
  const l = t && tr ? left(t) : null;
  // قبل: صور العميل الأصلية للطلب؛ بعد: صورة الفني في تقرير الزيارة الأخيرة بختم وقتها وموقعها
  const root = c.root; const rq = [...(c.chain || [])].reverse().find((r) => r.report && r.report.photo) || null; const rp = rq ? rq.report : null;
  const before = (root.photos || []).length || root.video ? { n: (root.photos || []).length, video: !!root.video, path: `/api/requests/${root.id}/photo/0`, at: root.createdAt } : null;
  const after = rp ? { name: rp.photo, at: rp.at, geo: rp.geo || null, by: (d().workers[rp.workerId] || {}).name || null, video: !!rp.video, rid: rq.id } : null;
  const photos = [before && before.n ? 1 : 0, after ? 1 : 0].reduce((a, b) => a + b, 0);
  const timeline = (v.items || []).filter((x) => !['open'].includes(x.id)).map((x) => ({ at: x.at, text: x.text || (x.photo ? 'أُرفقت صورة' : x.voice ? 'تسجيل صوتي' : x.type === 'report' ? `تقرير الزيارة: ${x.resultName || ''}` : ''), who: x.name || '', kind: x.flag ? 'bad' : x.ok ? 'ok' : x.type === 'money' ? 'money' : 'info', photo: x.photo || null }))
    .filter((x) => x.text).slice(-60).reverse();
  return {
    id: c.root.id, role: c.role, ticketId: t ? t.id : null, title: row ? `${row.categoryName || 'شكوى'} · ${v.craft}` : v.title, craft: v.craft,
    complaint: row ? { text: row.text, customer: row.customerName, worker: row.workerName, shop: row.partnerName, price: row.price, noSame: !!t.noSame } : null,
    status: t ? (tr ? 'open' : 'closed') : 'none', outcome: t && !tr ? (CLOSED[t.status] || t.status) : null,
    step: t ? (tr ? tr.step : 4) : 0, steps: STEPS,
    turn: tr ? { who: tr.who, mine: tr.role === c.role, left: human(l.mins), pct: l.pct, late: l.late, text: tr.role === c.role ? 'عليك الدور الآن' : `الدور على ${tr.who}` } : { who: '', mine: false, text: t ? 'أُغلقت' : '' },
    evidence: { before, after, photos },
    now: nowCard(c, t, row, v), proposal: t && t.proposal || null, timeline, calls: v.calls || [],
  };
}

module.exports = { inbox, fileView };
