// البلاغات والتعويض: سلّم من ثلاث درجات.
// 1) المشرف أولاً (مهلة SLA ساعات): إصلاح مجاني من الفني نفسه، أو فني بديل من فريقه بلا كلفة على العميل، ويتحمل المشرف كلفة البديل بإسقاط حصته (5) عن الطلب الأصلي.
// 2) الإدارة إن صمت المشرف أو لم يرضَ العميل: تعويض من صندوق الضمان بسقف CLAIM_CAP ومخالفة على الفريق عند الثبوت.
// 3) بلاغات الفني (عميل لم يدفع، موقع غير آمن...) تذهب للإدارة مباشرة ويراها المشرف للعلم.
const store = require('./store');
const control = require('./control');

const HOUR = 3600 * 1000;
const SLA = () => Number(process.env.TICKET_SLA_HOURS || 4);
const REOPEN_HOURS = () => Number(process.env.TICKET_REOPEN_HOURS || 72);
const d = () => store.data();
const now = () => Date.now();

const CATS = {
  customer: { no_show: 'لم يحضر الفني', quality: 'العمل غير مكتمل أو عاد الخلل', behavior: 'سلوك غير لائق', price: 'خلاف على السعر', other: 'أخرى' },
  worker: { unpaid: 'العميل لم يدفع', unsafe: 'الموقع غير آمن', no_show: 'العميل غير موجود', abuse: 'إساءة أو تهديد', other: 'أخرى' },
};
const OPEN = ['open_supervisor', 'open_admin'];
const all = () => { const x = d(); x.tickets = x.tickets || {}; return x.tickets; };
const log = (t, text, by) => { t.log = t.log || []; t.log.push({ at: now(), by: by || 'system', text }); };
const partnerOf = (w) => w && w.partnerId && (d().partners || {})[w.partnerId];

// ما يراه العميل: بلا ذكر للمشرفين أو التفاصيل الداخلية
const CUSTOMER_LABEL = {
  open_supervisor: 'وصل بلاغك إلى فريق معلم ونعمل على حله',
  open_admin: 'بلاغك عند فريق معلم وسنتواصل معك قريباً',
  resolved: 'اتُّخذ إجراء لحل بلاغك',
  upheld: 'تم قبول بلاغك وتعويضك',
  rejected: 'درسنا بلاغك ولم يثبت',
};
function view(t) {
  const r = d().requests[t.requestId];
  return { id: t.id, status: t.status, label: CUSTOMER_LABEL[t.status] || '', category: t.category, resolution: t.resolution ? { type: t.resolution.type, note: t.resolution.note || null, amount: t.resolution.amount || 0 } : null,
    canEscalate: t.status === 'resolved' && now() - (t.resolvedAt || 0) < REOPEN_HOURS() * HOUR && t.reporter === 'customer', replacementRequestId: t.replacementRequestId || null, requestCraft: r ? r.craft : null };
}
const forRequest = (rid, reporter = 'customer') => Object.values(all()).filter((t) => t.requestId === rid && t.reporter === reporter).sort((a, b) => b.createdAt - a.createdAt)[0] || null;

function open({ requestId, reporter, category, text, force }) {
  const r = d().requests[requestId]; if (!r) return { ok: false, error: 'الطلب غير موجود' };
  const cats = CATS[reporter]; if (!cats) return { ok: false, error: 'نوع غير صحيح' };
  const cat = cats[category] ? category : 'other';
  const w = d().workers[r.assignedWorkerId]; if (!w) return { ok: false, error: 'لا فني على هذا الطلب' };
  if (!force && reporter === 'customer' && r.status === 'done' && (!r.warrantyUntil || now() > r.warrantyUntil)) return { ok: false, error: 'انتهت مدة الضمان' };
  const prior = forRequest(requestId, reporter); if (prior && OPEN.includes(prior.status)) return { ok: false, error: 'لديك بلاغ مفتوح على هذا الطلب' };
  const t = { id: store.id('t'), requestId, reporter, workerId: w.id, category: cat, text: String(text || '').slice(0, 500), createdAt: now(), log: [] };
  if (reporter === 'customer') {
    if (r.status === 'done') {
      if (!force && (!r.warrantyUntil || now() > r.warrantyUntil)) return { ok: false, error: 'انتهت مدة الضمان' };
      if (r.price > 0 && !r.warrantyJob) { const c = control.claim(r, `${CATS.customer[cat]}: ${t.text}`); if (!c.ok) return c; t.claimId = c.claim.id; t.kind = 'warranty'; }
    }
    t.kind = t.kind || 'complaint';
    const pt = partnerOf(w);
    if (pt && pt.status === 'active') { t.status = 'open_supervisor'; t.partnerId = pt.id; t.dueAt = now() + SLA() * HOUR; }
    else t.status = 'open_admin';
  } else {
    t.kind = 'worker_report'; t.status = 'open_admin'; const pt = partnerOf(w); if (pt) t.partnerId = pt.id;
  }
  log(t, reporter === 'customer' ? 'فتح العميل البلاغ' : 'فتح الفني البلاغ', reporter);
  all()[t.id] = t; if (t.status === 'open_admin' && reporter === 'customer') require('./mediation').begin(t);
  store.save(); return { ok: true, ticket: t };
}

// مشرف الفريق: إصلاح مجاني من الفني نفسه، أو فني بديل من فريقه
function supervisorResolve(partner, id, { action, workerId, note, amount }) {
  const t = all()[id]; if (!t || t.partnerId !== partner.id) return { ok: false, error: 'البلاغ غير موجود' };
  if (t.status !== 'open_supervisor') return { ok: false, error: 'لم يعد البلاغ بيدك' };
  const r = d().requests[t.requestId]; const out = {};
  if (action === 'replacement') {
    const w = d().workers[workerId];
    if (!w || w.partnerId !== partner.id) return { ok: false, error: 'اختر فنياً من فريقك' };
    if (w.id === t.workerId) return { ok: false, error: 'اختر فنياً غير صاحب العمل' };
    if (!w.verified || !w.claimed || w.paused) return { ok: false, error: 'هذا الفني غير متاح الآن' };
    const j = createWarrantyJob(r, w, t); t.replacementRequestId = j.id; out.job = j;
  } else if (action === 'compensate') {
    // تعويض مالي يتحمله المشرف من حصته: قيد سالب في دفتره، وتصرفه الإدارة للعميل. سقفه سعر العمل وسقف المطالبات
    const cap = Math.min(Number(process.env.CLAIM_CAP || 200), Number(r && r.price) || 0); const amt = Math.round(Number(amount));
    if (!(cap > 0)) return { ok: false, error: 'لا مبلغ مدفوع على هذا العمل ليُعوَّض منه' };
    if (!(amt >= 1) || amt > cap) return { ok: false, error: `المبلغ من 1 إلى ${cap} ريال` };
    d().ledger = d().ledger || [];
    d().ledger.push({ id: store.id('l'), at: now(), partnerId: partner.id, workerId: t.workerId, requestId: r.id, ticketId: t.id, price: 0, commission: 0, share: -amt, status: 'accrued', kind: 'compensation' });
    t.compensation = { amount: amt, status: 'owed', at: now() }; out.amount = amt;
  } else if (action !== 'redo_same') return { ok: false, error: 'إجراء غير معروف' };
  if (t.claimId) control.resolveClaim(t.claimId, { outcome: 'rejected', note: 'حُلّ عبر المشرف' });   // يفكّ تجميد الحصة أولاً
  if (action === 'replacement') { for (const e of (d().ledger || []).filter((x) => x.requestId === r.id && x.kind !== 'compensation' && ['accrued', 'held'].includes(x.status))) e.status = 'void'; }   // يتحمل المشرف كلفة البديل
  t.status = 'resolved'; t.resolvedAt = now(); t.resolution = { type: action, note: String(note || '').slice(0, 300), by: 'supervisor', ...(out.amount ? { amount: out.amount } : {}) };
  log(t, action === 'replacement' ? 'أرسل المشرف فنياً بديلاً' : action === 'compensate' ? `قرّر المشرف تعويض العميل ${out.amount} ريال من حصته` : 'قرّر المشرف إصلاحاً مجانياً من الفني نفسه', 'supervisor');
  store.save(); return { ok: true, ticket: t, ...out };
}

function createWarrantyJob(orig, w, t) {
  const j = { id: store.id('q'), customerId: orig.customerId, craft: orig.craft, lat: orig.lat, lng: orig.lng, desc: `ضمان على الطلب السابق: ${t.text}`.slice(0, 500), photos: [], services: [],
    path: 'warranty', status: 'assigned', createdAt: now(), assignedAt: now(), assignedWorkerId: w.id, assignedShopId: orig.assignedShopId || null, arrivalCode: String(1000 + require('crypto').randomInt(9000)),
    price: 0, deadline: now() + 24 * HOUR, offers: [], referrals: [], round: 0, warrantyJob: true, warrantyOf: orig.id, events: [{ at: now(), type: 'assigned', text: 'فني الضمان في طريقه إليك بلا أي كلفة عليك' }] };
  if (orig.test) j.test = true;
  d().requests[j.id] = j; return j;
}

function escalate(id, by, text) {
  const t = all()[id]; if (!t) return { ok: false, error: 'غير موجود' };
  if (!(t.status === 'open_supervisor' || (t.status === 'resolved' && now() - (t.resolvedAt || 0) < REOPEN_HOURS() * HOUR))) return { ok: false, error: 'لا يمكن التصعيد الآن' };
  t.status = 'open_admin'; t.escalatedAt = now(); t.escalatedBy = by; if (text) t.reopenText = String(text).slice(0, 300);
  log(t, by === 'customer' ? 'صعّد العميل: لم تُحل المشكلة' : 'تصعيد تلقائي بعد انتهاء المهلة', by); if (t.reporter === 'customer') require('./mediation').begin(t); store.save(); return { ok: true, ticket: t };
}

// الإدارة: ثبوت البلاغ (تعويض + مخالفة) أو رفضه
function adminResolve(id, { outcome, amount, note }, by) {
  const t = all()[id]; if (!t || !OPEN.includes(t.status)) return { ok: false, error: 'غير موجود أو محسوم' };
  const f = control.fund(); let paid = 0;
  if (outcome === 'upheld') {
    const cap = Number(process.env.CLAIM_CAP || 200);
    const open = t.claimId && f.claims.find((c) => c.id === t.claimId && c.status === 'open');
    if (open) { const rc = control.resolveClaim(t.claimId, { outcome: 'upheld', amount, note }); paid = rc.ok ? rc.claim.paid : 0; }
    else { paid = Math.max(0, Math.min(Number(amount) || 0, f.in - f.out, cap)); f.out += paid; }   // المطالبة حُسمت عبر المشرف ثم صُعّدت: يُصرف من الصندوق مباشرة
    t.status = 'upheld';
  } else if (outcome === 'rejected') {
    const oc = t.claimId && control.fund().claims.find((c) => c.id === t.claimId && c.status === 'open');
    if (oc) control.resolveClaim(t.claimId, { outcome: 'rejected', note });
    t.status = 'rejected';
  } else return { ok: false, error: 'قرار غير معروف' };
  t.resolvedAt = now(); t.resolution = { type: outcome, amount: paid, note: String(note || '').slice(0, 300), by: by || 'admin' };
  log(t, outcome === 'upheld' ? `ثبت البلاغ${paid ? ` وعُوّض ${paid} ريال` : ''}` : 'رُفض البلاغ', by || 'admin'); store.save(); return { ok: true, ticket: t, paid };
}

// المهلة: بلاغ بيد المشرف تجاوز SLA يصعَّد للإدارة تلقائياً
function sweep() {
  const out = [];
  for (const t of Object.values(all())) if (t.status === 'open_supervisor' && t.dueAt && now() > t.dueAt) { escalate(t.id, 'system'); out.push(t); }
  return out;
}

const upheldFor = (requestId) => Object.values(all()).some((t) => t.requestId === requestId && t.status === 'upheld');

function row(t) {
  const r = d().requests[t.requestId]; const w = d().workers[t.workerId]; const pt = t.partnerId && (d().partners || {})[t.partnerId]; const c = d().users[r && r.customerId];
  return { id: t.id, kind: t.kind, status: t.status, reporter: t.reporter, category: t.category, categoryName: (CATS[t.reporter] || {})[t.category] || t.category, text: t.text, createdAt: t.createdAt, dueAt: t.dueAt || null,
    requestId: t.requestId, craft: r ? r.craft : null, price: r ? r.price || 0 : 0, workerName: w ? w.name : '', workerId: t.workerId, partnerName: pt ? pt.name : null, customerName: c ? c.name : null, claimId: t.claimId || null,
    resolution: t.resolution || null, log: (t.log || []).slice(-6), reopenText: t.reopenText || null, replacementRequestId: t.replacementRequestId || null };
}

module.exports = { CATS, open, supervisorResolve, escalate, adminResolve, sweep, forRequest, view, upheldFor, row, all, SLA };
