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
  customer: { no_show: 'لم يحضر الفني', quality: 'العمل غير مكتمل أو عاد الخلل', damage: 'ضرر في الممتلكات', behavior: 'سلوك غير لائق', price: 'خلاف على السعر', other: 'أخرى' },
  worker: { unpaid: 'العميل لم يدفع', unsafe: 'الموقع غير آمن', no_show: 'العميل غير موجود', abuse: 'إساءة أو تهديد', other: 'أخرى' },
};
const OPEN = ['open_supervisor', 'open_area', 'open_admin'];
const AREA_HOURS = () => Number(process.env.TICKET_AREA_HOURS || 24);
const ADMIN_HOURS = () => Number(process.env.TICKET_ADMIN_HOURS || 48);
const hasArea = (pid) => { const p = (d().partners || {})[pid]; return !!p && (require('./shopnotify').supervisorsOf(p).some((u) => u.id !== p.userId) || !!(p.test && (d().lab5 || {}).areaTurn)); };   // الاستثناء الأخير للمختبر وحده: سيناريو التصعيد يعطي المشرف دوره
// الدرجة التالية بعد المحل: مشرف الحي إن وُجد، وإلا الإدارة مباشرة
function raise(t, skipArea) {
  const area = !skipArea && t.status !== 'open_area' && hasArea(t.partnerId);
  t.status = area ? 'open_area' : 'open_admin'; t.dueAt = now() + (area ? AREA_HOURS() : ADMIN_HOURS()) * HOUR;
  if (!area && t.reporter === 'customer') require('./mediation').begin(t);
}
const all = () => { const x = d(); x.tickets = x.tickets || {}; return x.tickets; };
const log = (t, text, by) => { t.log = t.log || []; t.log.push({ at: now(), by: by || 'system', text }); };
const partnerOf = (w) => w && w.partnerId && (d().partners || {})[w.partnerId];

// ما يراه العميل: بلا ذكر للمشرفين أو التفاصيل الداخلية
const CUSTOMER_LABEL = {
  open_supervisor: 'وصل بلاغك إلى فريق معلم ونعمل على حله',
  open_area: 'مشرف الحي يتابع بلاغك وسيتواصل معك',
  open_admin: 'بلاغك عند فريق معلم وسنتواصل معك قريباً',
  resolved: 'اتُّخذ إجراء لحل بلاغك',
  upheld: 'تم قبول بلاغك وتعويضك',
  rejected: 'درسنا بلاغك ولم يثبت',
};
function view(t) {
  const r = d().requests[t.requestId];
  return { id: t.id, status: t.status, label: t.status === 'upheld' && !(t.resolution && t.resolution.amount) && !t.compensation ? 'تم قبول بلاغك' : CUSTOMER_LABEL[t.status] || '', category: t.category, resolution: t.resolution ? { type: t.resolution.type, note: t.resolution.note || null, amount: t.resolution.amount || 0 } : null,
    canEscalate: t.status === 'resolved' && now() - (t.resolvedAt || 0) < REOPEN_HOURS() * HOUR && t.reporter === 'customer', replacementRequestId: t.replacementRequestId || null, requestCraft: r ? r.craft : null };
}
const forRequest = (rid, reporter = 'customer') => Object.values(all()).filter((t) => t.requestId === rid && t.reporter === reporter).sort((a, b) => b.createdAt - a.createdAt)[0] || null;

function open({ requestId, reporter, category, text, force, otherWorker }) {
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
    if (otherWorker) t.noSame = true;
    const pt = partnerOf(w);
    if (pt && pt.status === 'active') { t.status = 'open_supervisor'; t.partnerId = pt.id; t.dueAt = now() + SLA() * HOUR; }
    else { t.status = 'open_admin'; t.dueAt = now() + ADMIN_HOURS() * HOUR; }
  } else {
    t.kind = 'worker_report'; const pt = partnerOf(w); if (pt) t.partnerId = pt.id;
    t.status = 'open_supervisor';
    if (pt && pt.status === 'active' && pt.userId) t.dueAt = now() + SLA() * HOUR;   // المحل يتحقق من فنيه أولاً (قرار المالك 2026-12-10)
    else raise(t);
  }
  log(t, reporter === 'customer' ? 'فتح العميل البلاغ' : 'فتح الفني البلاغ', reporter);
  all()[t.id] = t; if (t.status === 'open_admin' && reporter === 'customer' && !t.partnerId) require('./mediation').begin(t);
  store.save(); return { ok: true, ticket: t };
}

// مشرف الفريق: إصلاح مجاني من الفني نفسه، أو فني بديل من فريقه
// مواعيد الزيارة الأخرى (بتوقيت الرياض UTC+3): غداً صباحاً ٩، غداً مساءً ٥، بعد غد صباحاً ٩
const SLOTS = { tm_am: [1, 9, 'غداً صباحاً ٩'], tm_pm: [1, 17, 'غداً مساءً ٥'], d2_am: [2, 9, 'بعد غد صباحاً ٩'] };
function slotAt(k) {
  const x = SLOTS[k]; if (!x) return null;
  const riy = new Date(Date.now() + 3 * 3600e3); const base = Date.UTC(riy.getUTCFullYear(), riy.getUTCMonth(), riy.getUTCDate() + x[0], x[1], 0, 0) - 3 * 3600e3;
  return { at: base, label: x[2] };
}
function supervisorResolve(partner, id, { action, workerId, note, amount, slot }) {
  const t = all()[id]; if (!t || t.partnerId !== partner.id) return { ok: false, error: 'البلاغ غير موجود' };
  if (t.status !== 'open_supervisor') return { ok: false, error: 'لم يعد البلاغ بيدك' };
  if (t.reporter !== 'customer') return { ok: false, error: 'هذا بلاغ من فنيك: تأكد منه أو أغلقه' };
  const r = d().requests[t.requestId]; const out = {};
  if (action === 'replacement') {
    const w = d().workers[workerId];
    if (!w || w.partnerId !== partner.id) return { ok: false, error: 'اختر فنياً من فريقك' };
    if (w.id === t.workerId) return { ok: false, error: 'اختر فنياً غير صاحب العمل' };
    if (!w.verified || !w.claimed || w.paused) return { ok: false, error: 'هذا الفني غير متاح الآن' };
    const j = createWarrantyJob(r, w, t, { stopFirst: true }); t.replacementRequestId = j.id; out.job = j;
    t.stoppedWorkerId = t.workerId; r.warrantyVoid = true;
    const w1 = d().workers[t.workerId]; (r.events = r.events || []).push({ at: now(), type: 'ticket', text: `أُوقف ${w1 ? w1.name : 'الفني الأول'} عن هذا الطلب ولا ضمان على عمله، وفني جديد يكمل العمل` });
  } else if (action === 'compensate') {
    // تعويض مالي مقسّم على الفني والمحل والمشرف (50/30/20) ويصرفه المالك للعميل. سقفه سعر العمل وسقف المطالبات
    const cap = Math.min(Number(process.env.CLAIM_CAP || 200), Number(r && r.price) || 0); const amt = Math.round(Number(amount));
    if (!(cap > 0)) return { ok: false, error: 'لا مبلغ مدفوع على هذا العمل ليُعوَّض منه' };
    if (!(amt >= 1) || amt > cap) return { ok: false, error: `المبلغ من 1 إلى ${cap} ريال` };
    // التقسيم يُسجَّل الآن ويُخصم عند تأكيد المالك الصرف (50% فني، 30% محل، 20% مشرف)
    t.compensation = { amount: amt, status: 'owed', at: now(), charge: true, split: require('./compsplit').plan(t, amt) }; out.amount = amt;
  } else if (action === 'redo_same' && t.noSame) return { ok: false, error: 'العميل لا يريد الفني نفسه: أرسل بديلاً أو عوّضه' };
  else if (action !== 'redo_same') return { ok: false, error: 'إجراء غير معروف' };
  if (t.claimId) control.resolveClaim(t.claimId, { outcome: 'rejected', note: 'حُلّ عبر المشرف' });   // يفكّ تجميد الحصة أولاً
  if (action === 'replacement') { for (const e of (d().ledger || []).filter((x) => x.requestId === r.id && x.kind !== 'compensation' && ['accrued', 'held'].includes(x.status))) e.status = 'void'; }   // يتحمل المشرف كلفة البديل
  if (action === 'redo_same') {
    // دورة طلب الضمان: زيارة ثانية للفني نفسه تُسجَّل في قروب الطلب نفسه (لا طلب جديد للعميل) وتمشي دورتها كاملة
    let sl = null;
    if (slot === 'multi') {
      // العميل هو من يحدد الموعد: المحل يقترح عدة مواعيد بالتنسيق مع الفني (تُستبعد مواعيد انشغاله) ثم يختار العميل واحداً
      const w1 = d().workers[t.workerId]; const busy = Object.values(d().requests).filter((x) => x.assignedWorkerId === (w1 && w1.id) && x.status === 'scheduled' && x.scheduledAt);
      const lab = require('./lab5').isLabReq(r);
      const opts = Object.keys(SLOTS).map((k) => ({ k, ...slotAt(k) })).filter((o) => !busy.some((x) => Math.abs(x.scheduledAt - o.at) < 2 * HOUR));
      if (!opts.length) return { ok: false, error: 'الفني مشغول في كل المواعيد المقترحة: كلّمه واختر موعداً آخر' };
      if (w1 && w1.verified && !w1.paused) {
        const j = createWarrantyJob(r, w1, t, { same: true, options: opts, lab }); t.revisitRequestId = j.id; out.job = j;
        t.revisit = { at: opts[0].at, label: 'مواعيد مقترحة: ' + opts.map((o) => o.label).join(' · '), options: opts.map((o) => o.k), pending: true }; out.revisit = t.revisit;
      }
    } else if (slot) { sl = slotAt(slot); if (!sl) return { ok: false, error: 'موعد غير معروف' }; if (require('./lab5').isLabReq(r)) sl = { at: now() + 15000, label: sl.label }; t.revisit = sl; out.revisit = sl; }
    const w0 = d().workers[t.workerId];
    if (slot !== 'multi' && w0 && w0.verified && !w0.paused) { const j = createWarrantyJob(r, w0, t, sl ? { at: sl.at, label: sl.label, same: true } : { same: true }); t.revisitRequestId = j.id; out.job = j; }
  }
  t.status = 'resolved'; t.resolvedAt = now(); t.resolution = { type: action, note: String(note || '').slice(0, 300), by: 'supervisor', ...(out.amount ? { amount: out.amount } : {}), ...(t.revisit ? { revisit: t.revisit } : {}) };
  log(t, t.revisit && action === 'redo_same' ? (t.revisit.pending ? `اقترح المحل على العميل مواعيد للزيارة بالتنسيق مع الفني، والعميل يختار: ${t.revisit.label.replace('مواعيد مقترحة: ', '')}` : `حدّد المحل زيارة أخرى للفني نفسه: ${t.revisit.label}`) : action === 'replacement' ? 'أرسل المحل فنياً بديلاً' : action === 'compensate' ? `قرّر المحل تعويض العميل ${out.amount} ريال من حصته` : 'قرّر المحل إصلاحاً مجانياً من الفني نفسه', 'supervisor');
  store.save(); return { ok: true, ticket: t, ...out };
}

function createWarrantyJob(orig, w, t, o = {}) {
  const multi = Array.isArray(o.options) && o.options.length; const sched = multi || (o.at && o.at > now());
  const txt = multi ? `اقترح المحل مواعيد لزيارة الضمان بالتنسيق مع ${w.name || 'الفني'}: ${o.options.map((x) => x.label).join(' · ')} · بانتظار اختيارك للموعد` : sched ? `اقترح المحل موعد زيارة الضمان: ${o.label} · ${w.name || 'الفني'} نفسه بلا أي كلفة عليك · بانتظار موافقتك` : o.same ? 'الفني نفسه في طريقه لإصلاح المشكلة بلا أي كلفة عليك' : 'فني الضمان في طريقه إليك بلا أي كلفة عليك';
  const j = { id: store.id('q'), customerId: orig.customerId, craft: orig.craft, lat: orig.lat, lng: orig.lng, desc: `ضمان على الطلب السابق: ${t.text}`.slice(0, 500), photos: [], services: [],
    path: 'warranty', status: sched ? 'scheduled' : 'assigned', createdAt: now(), assignedAt: sched ? null : now(), scheduledAt: sched && !multi ? o.at : null, scheduledLabel: sched && !multi ? o.label : null, slotOptions: multi ? o.options.map((x) => ({ k: x.k, at: x.at, label: x.label })) : null, slotLab: multi ? !!o.lab : false, awaitCustomer: !!sched, assignedWorkerId: w.id, assignedShopId: orig.assignedShopId || null, arrivalCode: String(1000 + require('crypto').randomInt(9000)),
    price: 0, deadline: now() + 24 * HOUR + (sched ? Math.max(0, o.at - now()) : 0), offers: [], referrals: [], round: 0, warrantyJob: true, warrantyOf: orig.id, warrantyKind: o.same ? 'same' : 'new', events: [{ at: now(), type: sched ? 'scheduled' : 'assigned', text: txt }] };
  if (orig.test) j.test = true;
  d().requests[j.id] = j; return j;
}

/** يحوّل زيارات الضمان المحجوزة التي حان موعدها إلى «مُسنَدة» فتبدأ الملاحقة والتتبع. يُرجع الطلبات التي حان موعدها */
function dueScheduled() {
  const out = [];
  for (const r of Object.values(d().requests)) {
    if (r.status !== 'scheduled' || r.awaitCustomer || r.askWaiting || !r.scheduledAt || r.scheduledAt > now()) continue;
    r.askWaiting = true;   // حان الموعد: الفني ساكن حتى يؤكد العميل أنه بالانتظار
    (r.events = r.events || []).push({ at: now(), type: 'scheduled', text: 'حان موعد زيارة الضمان · بانتظار تأكيد العميل أنه بالانتظار، والفني لا يتحرك قبله' });
    out.push(r);
  }
  if (out.length) store.save();
  return out;
}

/** «أنا بالانتظار»: بعدها فقط يتحرك الفني */
function customerWaiting(r) {
  if (!r || r.status !== 'scheduled' || !r.askWaiting) return { ok: false, error: 'لا زيارة تنتظر تأكيدك' };
  r.askWaiting = false; r.status = 'assigned'; r.assignedAt = now(); r.promiseAt = now() + 30 * 60e3;
  (r.events = r.events || []).push({ at: now(), type: 'assigned', text: 'أكّد العميل أنه بالانتظار · الفني يتحرك إليه الآن' });
  store.save(); return { ok: true, job: r, worker: d().workers[r.assignedWorkerId] };
}

/** موافقة العميل على موعد زيارة الضمان قبل أن يتحرك الفني. الرفض يعيد البلاغ للمحل ليقترح موعداً آخر */
function customerRevisit(r, approve, pick) {
  if (!r || r.status !== 'scheduled' || !r.awaitCustomer) return { ok: false, error: 'لا موعد ينتظر موافقتك' };
  const t = Object.values(all()).find((x) => x.replacementRequestId === r.id || x.revisitRequestId === r.id);
  const w = d().workers[r.assignedWorkerId];
  r.events = r.events || [];
  if (approve && r.slotOptions) {
    const o = r.slotOptions.find((x) => x.k === pick); if (!o) return { ok: false, error: 'اختر أحد المواعيد المقترحة' };
    r.scheduledAt = r.slotLab ? now() + 15000 : o.at; r.scheduledLabel = o.label; r.slotOptions = null; r.awaitCustomer = false; r.deadline = now() + 24 * HOUR + Math.max(0, r.scheduledAt - now());
    r.events.push({ at: now(), type: 'scheduled', text: `اخترتَ موعد زيارة الضمان: ${o.label} · سيصلك تنبيه قبل أن يتحرك الفني` });
    if (t) { t.revisit = { at: r.scheduledAt, label: o.label }; if (t.resolution) t.resolution.revisit = t.revisit; log(t, `اختار العميل موعد الزيارة: ${o.label}`, 'customer'); }
    store.save(); return { ok: true, approved: true, job: r, worker: w, ticket: t };
  }
  if (approve && !r.slotOptions) { r.awaitCustomer = false; r.events.push({ at: now(), type: 'scheduled', text: `وافقتَ على موعد زيارة الضمان: ${r.scheduledLabel} · سيصلك تنبيه قبل أن يتحرك الفني` }); store.save(); return { ok: true, approved: true, job: r, worker: w, ticket: t }; }
  r.status = 'cancelled'; r.cancelReason = 'revisit_declined'; r.awaitCustomer = false;
  r.events.push({ at: now(), type: 'ticket', text: 'لم يناسبك الموعد، وأُعيد الأمر للمحل ليقترح موعداً آخر' });
  if (t) { t.status = 'open_supervisor'; t.revisit = null; t.resolution = null; t.resolvedAt = null; t.revisitRequestId = null; log(t, 'العميل لم يناسبه الموعد المقترح: اقترح موعداً آخر', 'customer'); }
  store.save(); return { ok: true, approved: false, job: r, worker: w, ticket: t };
}

function escalate(id, by, text) {
  const t = all()[id]; if (!t) return { ok: false, error: 'غير موجود' };
  const reopen = t.status === 'resolved' && now() - (t.resolvedAt || 0) < REOPEN_HOURS() * HOUR;
  const overdue = by === 'system' && t.status === 'open_area';
  if (!(t.status === 'open_supervisor' || reopen || overdue)) return { ok: false, error: 'لا يمكن التصعيد الآن' };
  if (text) t.reopenText = String(text).slice(0, 300);
  // فشل إصلاح الفني نفسه: يعود للمحل ليرسل بديلاً أو يعوّض
  if (reopen && t.resolution && t.resolution.type === 'redo_same' && t.partnerId) {
    t.status = 'open_supervisor'; t.noSame = true; t.dueAt = now() + SLA() * HOUR; delete t.shopNotified; delete t.dueWarned;
    log(t, 'لم ينفع الإصلاح: على المحل إرسال بديل أو التعويض', by); store.save(); return { ok: true, ticket: t };
  }
  t.escalatedAt = now(); t.escalatedBy = by; raise(t);
  const where = t.status === 'open_area' ? 'مشرف الحي' : 'الإدارة';
  log(t, by === 'customer' ? `صعّد العميل: لم تُحل المشكلة · إلى ${where}` : `تصعيد تلقائي بعد انتهاء المهلة · إلى ${where}`, by); store.save(); return { ok: true, ticket: t };
}

// مشرف الحي يقترح ولا يقرر: اقتراحه يرفع الملف للمالك
const PROPOSALS = { redo_same: 'إصلاح من الفني نفسه', replacement: 'فني بديل', refund: 'استرداد مبلغ', reject: 'الشكوى لا تثبت', confirm: 'البلاغ ثابت' };
function propose(id, { action, amount, note }, by) {
  const t = all()[id]; if (!t || t.status !== 'open_area') return { ok: false, error: 'الملف ليس عند مشرف الحي' };
  if (!PROPOSALS[action]) return { ok: false, error: 'اختر الاقتراح' };
  const amt = action === 'refund' ? Math.round(Number(amount)) : 0;
  const pcap = Math.max(Number(process.env.CLAIM_CAP || 200), Number((d().requests[t.requestId] || {}).price) || 0);   // الاسترداد الكامل فوق السقف يقرّه المالك
  if (action === 'refund' && !(amt >= 1 && amt <= pcap)) return { ok: false, error: `المبلغ من 1 إلى ${pcap}` };
  t.proposal = { action, label: PROPOSALS[action] + (amt ? ` ${amt} ريال` : ''), amount: amt, note: String(note || '').slice(0, 300), by: by || 'مشرف الحي', at: now() };
  t.escalatedAt = t.escalatedAt || now(); raise(t, true);
  log(t, `اقترح ${t.proposal.by}: ${t.proposal.label}`, 'area'); store.save(); return { ok: true, ticket: t };
}

// الإدارة: ثبوت البلاغ (تعويض + مخالفة) أو رفضه
function adminResolve(id, { outcome, amount, note }, by) {
  const t = all()[id]; if (!t || !OPEN.includes(t.status)) return { ok: false, error: 'غير موجود أو محسوم' };
  const f = control.fund(); let paid = 0;
  if (outcome === 'upheld') {
    // قرار المالك 2026-12-10: كل تعويض مالي يُقسَّم 50/30/20 ولا يُصرف من صندوق الضمان (الصندوق لزيارة فني الضمان المجانية).
    // السقف سعر العمل وسقف المطالبات، ومبلغ فوقه يُرفض صراحة بدل قصّه بصمت.
    const r = d().requests[t.requestId];
    const cap = Number(r && r.price) || 0;   // المالك يقرّ حتى كامل المبلغ (2026-12-10)
    const want = Math.round(Number(amount) || 0);
    if (want < 0 || want > cap) return { ok: false, error: cap > 0 ? `المبلغ من 0 إلى ${cap} ريال (سقف هذا الطلب)` : 'لا مبلغ مدفوع على هذا الطلب ليُعوَّض منه' };
    const open = t.claimId && f.claims.find((c) => c.id === t.claimId && c.status === 'open');
    if (open) control.resolveClaim(t.claimId, { outcome: 'split', note });   // يُغلق المطالبة ويفكّ تجميد الحصص بلا صرف من الصندوق
    paid = want;
    if (paid > 0) t.compensation = { amount: paid, status: 'owed', at: now(), charge: true, source: 'owner', split: require('./compsplit').plan(t, paid) };
    t.status = 'upheld';
    // «العميل لم يدفع» وثبت: توقف طلباته حتى يسدد، ولا عمولة على الفني
    if (t.reporter === 'worker' && t.category === 'unpaid') {
      const q = d().requests[t.requestId]; const u = q && d().users[q.customerId]; if (u) u.unpaidHold = { ticketId: t.id, at: now() };
      for (const c of d().commissions || []) if (c.requestId === t.requestId && c.status === 'due') c.status = 'void';
    }
  } else if (outcome === 'rejected') {
    const oc = t.claimId && control.fund().claims.find((c) => c.id === t.claimId && c.status === 'open');
    if (oc) control.resolveClaim(t.claimId, { outcome: 'rejected', note });
    t.status = 'rejected';
  } else return { ok: false, error: 'قرار غير معروف' };
  t.resolvedAt = now(); t.resolution = { type: outcome, amount: paid, note: String(note || '').slice(0, 300), by: by || 'admin' };
  log(t, outcome === 'upheld' ? `ثبت البلاغ${paid ? ` وعُوّض ${paid} ريال` : ''}` : 'رُفض البلاغ', by || 'admin'); store.save(); return { ok: true, ticket: t, paid };
}

/** المحل بضغطة من سكرتيره (2026-12-10). بلاغ العميل: استرجاع كامل أو نصف، أو «لا يثبت» فيصعد.
 *  بلاغ فنيه: «تأكدت» فيصعد بإثبات، أو «أغلقه». الإصلاح والبديل عبر supervisorResolve */
function shopAct(partner, id, { a, workerId, slot }) {
  const t = all()[id]; if (!t || t.partnerId !== partner.id) return { ok: false, error: 'البلاغ غير موجود' };
  if (t.status !== 'open_supervisor') return { ok: false, error: 'لم يعد البلاغ بيدك' };
  const r = d().requests[t.requestId] || {}; const price = Number(r.price) || 0; const cap = Math.min(Number(process.env.CLAIM_CAP || 200), price);
  if (t.reporter === 'customer') {
    if (['redo_same', 'replacement'].includes(a)) return supervisorResolve(partner, id, { action: a, workerId, slot });
    if (a === 'refund_half') return supervisorResolve(partner, id, { action: 'compensate', amount: Math.max(1, Math.min(cap, Math.round(price / 2))) });
    if (a === 'refund_full') {
      if (!(price > 0)) return { ok: false, error: 'لا مبلغ مدفوع على هذا الطلب' };
      if (price <= cap) return supervisorResolve(partner, id, { action: 'compensate', amount: price });
      t.proposal = { action: 'refund', label: `استرداد كامل ${price} ريال`, amount: price, by: partner.name, at: now() }; raise(t, true);
      log(t, `طلب ${partner.name} استرداداً كاملاً ${price} ريال فوق السقف: ينتظر موافقة المالك`, 'supervisor'); store.save(); return { ok: true, ticket: t, up: true };
    }
    if (a === 'ask_photos') {
      if (t.photoAsk) return { ok: false, error: 'طُلبت الصور من قبل' };
      t.photoAsk = { at: now(), by: partner.name }; log(t, `طلب ${partner.name} صوراً من العميل لتوضيح المشكلة`, 'supervisor'); store.save(); return { ok: true, ticket: t, askPhotos: true };
    }
    if (a === 'deny') { t.proposal = { action: 'reject', label: PROPOSALS.reject, by: partner.name, at: now() }; raise(t); log(t, `قال ${partner.name}: الشكوى لا تثبت، فصعدت للتحقق`, 'supervisor'); store.save(); return { ok: true, ticket: t, up: true }; }
  } else {
    if (a === 'confirm') { t.proposal = { action: 'confirm', label: PROPOSALS.confirm, by: partner.name, at: now() }; raise(t); log(t, `تأكد ${partner.name} من بلاغ فنيه`, 'supervisor'); store.save(); return { ok: true, ticket: t, up: true }; }
    if (a === 'dismiss') { t.status = 'rejected'; t.resolvedAt = now(); t.resolution = { type: 'rejected', by: partner.name, note: 'أغلقه المحل' }; log(t, `أغلق ${partner.name} بلاغ فنيه`, 'supervisor'); store.save(); return { ok: true, ticket: t }; }
  }
  return { ok: false, error: 'إجراء غير معروف' };
}
/** ردّ الفني على بلاغ العميل، وجواب العميل على «لم يدفع»: بضغطة */
function answer(t, side, text) {
  const v = String(text || '').trim().slice(0, 300); if (!v) return { ok: false, error: 'اختر جواباً' };
  if (side === 't') { if (t.workerReply) return { ok: false, error: 'سجّلنا ردّك من قبل' }; t.workerReply = { text: v, at: now() }; log(t, `ردّ الفني: ${v}`, 'worker'); }
  else { if (t.customerAnswer) return { ok: false, error: 'سجّلنا جوابك من قبل' }; t.customerAnswer = { text: v, at: now() }; log(t, `جواب العميل: ${v}`, 'customer'); }
  store.save(); return { ok: true, ticket: t };
}

// المهلة: بلاغ بيد المشرف تجاوز SLA يصعَّد للإدارة تلقائياً
function sweep() {
  const out = [];
  for (const t of Object.values(all())) if (['open_supervisor', 'open_area'].includes(t.status) && t.dueAt && now() > t.dueAt) { escalate(t.id, 'system'); out.push(t); }
  return out;
}

// إحالة الطلب العالق إلى من وُظّف له من قروبه: المالك ← المشرف الجديد، والمشرف ← المحل الجديد (القانون ١٠: القرار من داخل القروب)
function handover(id, invId, by) {
  const t = all()[id]; const inv = require('./network').invites()[invId];
  if (!t || !inv || !inv.doneAt || !inv.hireFor) return { ok: false, error: 'لا إحالة ممكنة' };
  if (inv.type === 'supervisor' && t.status === 'open_admin' && inv.by.type === 'owner') {
    t.status = 'open_area'; t.dueAt = now() + AREA_HOURS() * HOUR; t.handedTo = { type: 'supervisor', name: inv.name, at: now() };
    log(t, `أحال المالك الطلب إلى المشرف الجديد ${inv.name}`, by || 'owner');
  } else if (inv.type === 'shop' && t.status === 'open_area' && inv.partnerId && inv.by.type === 'supervisor') {
    t.partnerId = inv.partnerId; t.status = 'open_supervisor'; t.noSame = true; t.dueAt = now() + SLA() * HOUR; t.handedTo = { type: 'shop', name: inv.name, at: now() };
    log(t, `أحال المشرف الطلب إلى المحل الجديد ${inv.name}`, by || 'area');
  } else return { ok: false, error: 'لا إحالة ممكنة في هذه المرحلة' };
  store.save(); return { ok: true, ticket: t };
}

const upheldFor = (requestId) => Object.values(all()).some((t) => t.requestId === requestId && t.status === 'upheld');

function row(t) {
  const r = d().requests[t.requestId]; const w = d().workers[t.workerId]; const pt = t.partnerId && (d().partners || {})[t.partnerId]; const c = d().users[r && r.customerId];
  return { id: t.id, kind: t.kind, status: t.status, reporter: t.reporter, category: t.category, categoryName: (CATS[t.reporter] || {})[t.category] || t.category, text: t.text, createdAt: t.createdAt, dueAt: t.dueAt || null,
    requestId: t.requestId, craft: r ? r.craft : null, price: r ? r.price || 0 : 0, workerName: w ? w.name : '', workerId: t.workerId, partnerName: pt ? pt.name : null, customerName: c ? c.name : null, claimId: t.claimId || null,
    proposal: t.proposal || null, workerReply: t.workerReply || null, customerAnswer: t.customerAnswer || null, photos: t.photos || 0, noSame: !!t.noSame, customerHeld: !!(c && c.unpaidHold), resolution: t.resolution || null, log: (t.log || []).slice(-6), reopenText: t.reopenText || null, replacementRequestId: t.replacementRequestId || null };
}

module.exports = { CATS, OPEN, PROPOSALS, shopAct, answer, open, supervisorResolve, dueScheduled, customerWaiting, customerRevisit, escalate, handover, propose, adminResolve, sweep, forRequest, view, upheldFor, row, all, SLA };
