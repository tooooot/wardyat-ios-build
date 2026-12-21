// محرك الإنذارات: يحسب ما يحتاج تدخل المدير الآن (بلا تخزين؛ يُحسب عند الطلب)
const fs = require('fs');
const store = require('./store');
const { km } = require('./geo');
const cfg = require('./config');
const districts = require('./districts');

const MIN = 60 * 1000;
const ACTIVE = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];
const craftName = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || id;

function diskFreeMB() {
  try { const s = fs.statfsSync('/'); return Math.round((s.bavail * s.bsize) / 1048576); } catch (_) { return null; }
}

function compute(opt = {}) {
  const d = store.data(); const now = Date.now(); const out = [];
  const phone = (id) => (d.users[id] || {}).phone || null;
  const snoozed = d.alertSnooze || {};
  const add = (a) => { if (opt.ignoreSnooze || (snoozed[a.key] || 0) < now) out.push(a); };

  // طلب أقدم من 24 ساعة ولم يتحرك: ليس عاجلاً ولا يستحق دفع إشعار (يبقى ظاهراً في قوائم الطلبات)
  for (const r of Object.values(d.requests).filter((x) => !x.test && !x.internal && now - x.createdAt < 24 * 3600e3)) {
    const age = (now - r.createdAt) / MIN;
    const base = { requestId: r.id, customerPhone: phone(r.customerId), craft: craftName(r.craft) };
    const refs = (r.referrals || []).map((id) => d.referrals[id]).filter(Boolean);
    const nominated = refs.filter((f) => f.status === 'nominated' && !f.rejected);
    // طلب في منطقة متاحوها أقل من الحد (5 افتراضياً: فنيون موثّقون قريبون + مشرف الحي): يبقى تنبيه الترشيح قائماً ما دام الطلب حياً
    const sp = require('./expansion').supply(r);
    if (sp) {
      const fr = districts.forRequest(r); const { have, min } = sp;
      add({ ...base, key: `recruit:${r.id}`, sev: have === 0 ? 'warn' : 'info', title: `طلب ${craftName(r.craft)} في ${fr && fr.district ? 'حي ' + fr.district.name : 'منطقة غير معرّفة'}: متاح ${have} فقط من ${min}`, detail: have === 0 ? 'لا مشرف ولا فني: وثّق مركزاً أو رشّح/وظّف أحداً لهذه الحرفة في هذه المنطقة من غرفة التوسع' : `يلزم ترشيح ${min - have} آخرين لهذه الحرفة في المنطقة (غرفة التوسع ← فنيون للترشيح)`, kind: 'recruit', have, min });
    }
    if (['searching', 'waiting', 'open'].includes(r.status) && !nominated.length && age > 10) {
      add({ ...base, key: `stuck:${r.id}`, sev: age > 30 ? 'critical' : 'warn', title: `طلب ${craftName(r.craft)} بلا ترشيح منذ ${Math.round(age)} دقيقة`, detail: r.path === 'waiting' ? 'لا يوجد مرشحون في المنطقة' : 'نجرّب المحلات تلقائياً', kind: 'stuck' });
    }
    if (['searching', 'waiting'].includes(r.status) && nominated.length) {
      const t = Math.max(...nominated.map((f) => f.nominatedAt || 0));
      if (now - t > 10 * MIN) add({ ...base, key: `noaccept:${r.id}`, sev: 'warn', title: 'ترشيح وصل ولم يقبله العميل', detail: `منذ ${Math.round((now - t) / MIN)} دقيقة`, kind: 'noaccept' });
    }
    if (ACTIVE.includes(r.status)) {
      const w = d.workers[r.assignedWorkerId]; const eta = r.etaMin || 30;
      const since = (now - (r.assignedAt || r.createdAt)) / MIN;
      const wb = { ...base, workerPhone: w && w.phone, workerName: w && w.name };
      if (r.status === 'assigned' && since > 15) add({ ...wb, key: `idle:${r.id}`, sev: 'warn', title: `${w ? w.name : 'العامل'} قُبل ولم يتحرك`, detail: `منذ ${Math.round(since)} دقيقة`, kind: 'idle' });
      if (['assigned', 'enroute'].includes(r.status) && since > 2 * eta + 10) add({ ...wb, key: `late:${r.id}`, sev: 'critical', title: `تأخر ${w ? w.name : 'العامل'} عن موعده`, detail: `الوعد ${eta} دقيقة ومضى ${Math.round(since)}`, kind: 'late' });
      if (w && w.lastSeen && now - w.lastSeen > 3 * MIN) add({ ...wb, key: `lost:${r.id}`, sev: 'critical', title: `انقطع اتصال ${w.name} أثناء مهمة`, detail: `آخر ظهور قبل ${Math.round((now - w.lastSeen) / MIN)} دقيقة`, kind: 'lost' });
    }
    for (const x of r.disputes || []) if (!x.resolved) add({ ...base, key: `dispute:${x.id}`, sev: 'critical', title: 'نزاع جديد', detail: x.text, kind: 'dispute' });
  }
  // طلب بلا تغطية متكرر لحرفة
  const waiting = {};
  Object.values(d.requests).filter((r) => r.status === 'waiting').forEach((r) => { waiting[r.craft] = (waiting[r.craft] || 0) + 1; });
  for (const [c, n] of Object.entries(waiting)) if (n >= 2) add({ key: `demand:${c}`, sev: 'info', title: `${n} طلبات ${craftName(c)} بلا تغطية`, detail: 'رشّح محلات أو عمالاً لهذه الحرفة', kind: 'demand' });

  for (const c of Object.values(d.convos || {})) {
    if (c.needsHuman) add({ key: `convo:${c.phone}`, sev: 'warn', title: `محادثة واتساب تحتاج تدخلاً (${c.role})`, detail: `${c.handoffReason || 'طلب الوكيل تدخلاً بشرياً'} — ${c.phone}`, kind: 'convo' });
  }
  const queued = d.outbox.filter((o) => o.manual && !o.manualSent && d.requests[o.requestId] && !d.requests[o.requestId].test && now - d.requests[o.requestId].createdAt < 24 * 3600e3 && ['searching', 'open'].includes(d.requests[o.requestId].status));
  if (queued.length) {
    const oldest = (now - Math.min(...queued.map((o) => o.at))) / MIN;
    add({ key: 'manual-queue', sev: oldest > 10 ? 'critical' : 'warn', title: `${queued.length} رسالة للمحلات بانتظار إرسالك`, detail: `أقدمها منذ ${Math.round(oldest)} دقيقة. افتح «واتساب» من اليوم`, kind: 'manual' });
  }
  const pend = Object.values(d.workers).filter((w) => !w.verified && w.source === 'join');
  if (pend.length) {
    const oldest = Math.max(...pend.map((w) => (now - w.createdAt) / 3600e3));
    add({ key: 'pending-workers', sev: oldest > 12 ? 'warn' : 'info', title: `${pend.length} ${pend.length === 1 ? 'فني' : 'فنيين'} بانتظار التوثيق`, detail: `أقدمهم منذ ${Math.round(oldest)} ساعة. راجعهم من تبويب الفنيين`, kind: 'pending' });
  }
  const net = require('./network');
  for (const e of net.openErrors()) add({ key: `link:${e.id}`, sev: 'warn', title: `خطأ ربط: ${net.TYPE_AR[e.type] || 'رابط'} ${e.name || ''}`, detail: `${net.KIND_AR[e.kind] || e.kind}: ${e.message} · يزول حين يرتبط من رابطه، أو بعد 7 أيام`, kind: 'link' });
  for (const s of Object.values(d.shops || {})) {
    if (s.status === 'pending' && !s.test) add({ key: `shopreg:${s.id}`, sev: 'warn', title: `محل «${s.name}» سجّل وينتظر اعتمادك (${craftName(s.craft)})`, detail: 'من «المحلات والشركاء» اضغط «اعتمد المحل»', kind: 'shopreg' });
    if (s.status === 'registered' && s.registeredAt && now - s.registeredAt < 72 * 3600e3 && !s.test) add({ key: `shopreg:${s.id}`, sev: 'warn', title: `محل «${s.name}» قبل الدعوة وسجّل (${craftName(s.craft)})`, detail: 'عيّنه مشرفاً من غرفة التوسع ليصله الطلب فوراً', kind: 'shopreg' });
  }
  for (const t of Object.values(d.support || {})) if (t.unread > 0 && (!t.partnerId || now - t.at > 2 * 3600e3)) add({ key: `support:${t.userId}`, sev: 'warn', title: `رسالة من ${t.name} للإدارة (${t.unread})`, detail: 'افتح الرسائل وردّ عليه', kind: 'support' });
  for (const w of Object.values(d.workers)) {
    if (w.vehicle && w.vehicle.status === 'pending' && !w.test) add({ key: `vehicle:${w.id}`, sev: 'info', title: `سيارة ${w.name} بانتظار الاعتماد`, detail: `${w.vehicle.type}${w.vehicle.plate ? ' · ' + w.vehicle.plate : ''}. راجع صورتها من «سيارات الفنيين»`, kind: 'vehicle' });
  }
  const free = diskFreeMB();
  if (free != null && free < 2048) add({ key: 'disk', sev: free < 1024 ? 'critical' : 'warn', title: `مساحة السيرفر قليلة: ${free} ميجا`, detail: 'قد تتوقف الخدمات المشتركة', kind: 'system' });
  // طلب واحد = بطاقة واحدة: إن كان للطلب تنبيه «بلا ترشيح» فلا يتكرر معه تنبيه الترشيح
  const stuckReq = new Set(out.filter((x) => x.kind === 'stuck' && x.requestId).map((x) => x.requestId));
  for (let i = out.length - 1; i >= 0; i--) if (out[i].kind === 'recruit' && stuckReq.has(out[i].requestId)) out.splice(i, 1);
  const rank = { critical: 0, warn: 1, info: 2 };
  // مشاكل الطلب الواحد (تأخر + انقطع + لم يتحرك) بطاقة واحدة بأشدها، وتُجمع تفاصيلها
  const byReq = new Map();
  for (let i = 0; i < out.length; i++) {
    const a = out[i]; if (!a.requestId || !['late', 'lost', 'idle'].includes(a.kind)) continue;
    const k = byReq.get(a.requestId);
    if (!k) { byReq.set(a.requestId, a); continue; }
    const keep = rank[a.sev] < rank[k.sev] ? a : k; const drop = keep === a ? k : a;
    keep.detail = [keep.detail, drop.title + ': ' + drop.detail].filter(Boolean).join(' · '); keep.keys = [...(keep.keys || [keep.key]), drop.key];
    byReq.set(a.requestId, keep); drop._gone = true;
  }
  const list = out.filter((a) => !a._gone);
  for (const a of list) {
    const f = fixFor(a, d); if (f) a.fix = f;
    const cs = a.requestId && d.requests[a.requestId] ? require('./chase').status(d.requests[a.requestId]) : null;
    if (cs && ['late', 'lost', 'idle'].includes(a.kind)) { a.chase = cs; a.detail = `${a.detail} · الملاحقة الآن عند ${cs.levelName}`; }
  }
  return list.sort((a, b) => rank[a.sev] - rank[b.sev]);
}

// الحل المقترح بضغطة واحدة لكل تنبيه: الخادم يختار الأنسب، والتطبيق يعرض زراً واحداً بارزاً
// op: post (ينفّذ مباشرة) · call (اتصال) · open (يفتح الشاشة التي فيها الحل) · resolve (قرار النزاع)
function fixFor(a, d) {
  const r = a.requestId && d.requests[a.requestId];
  switch (a.kind) {
    case 'late': case 'lost': case 'idle':
      if (r && ['assigned', 'enroute'].includes(r.status)) return { label: 'حوّل الطلب لفني آخر', op: 'post', path: `/api/admin/requests/${r.id}/reassign`, why: 'الفني لم يتحرك أو انقطع؛ يُسحب منه الطلب ويبحث النظام عن غيره ويُبلَّغ العميل', confirm: `سحب الطلب من ${a.workerName || 'الفني'} وتحويله لفني آخر؟`, done: 'حُوِّل الطلب وبدأ البحث عن فني آخر' };
      return a.workerPhone ? { label: 'اتصل بالفني', op: 'call', phone: a.workerPhone, why: 'العمل بدأ؛ تأكد منه مباشرة' } : null;
    case 'stuck':
      return r && ['searching', 'waiting', 'open'].includes(r.status) ? { label: 'وسّع البحث لمحلات أكثر', op: 'post', path: `/api/admin/requests/${r.id}/expand`, body: { n: 10 }, why: 'يُرسل الطلب لعشرة محلات قريبة أخرى', done: 'أُرسل الطلب لمحلات أخرى' } : null;
    case 'noaccept':
      return a.customerPhone ? { label: 'اتصل بالعميل', op: 'call', phone: a.customerPhone, why: 'وصله ترشيح ولم يقبله؛ اسأله ما الذي يمنعه' } : null;
    case 'recruit': case 'demand':
      return { label: 'رشّح فنياً لهذا الحي', op: 'open', screen: 'expansion', why: 'يفتح المرشحين الأقرب؛ أرسل دعوة لأولهم' };
    case 'dispute': return r ? { label: 'احسم النزاع', op: 'resolve', path: `/api/admin/requests/${r.id}/resolve`, why: a.detail } : null;
    case 'support': return { label: 'ردّ عليه الآن', op: 'open', screen: 'support', why: 'رسالته تنتظر ردّك' };
    case 'convo': return { label: 'افتح المحادثة', op: 'open', screen: 'convos', why: 'الوكيل طلب تدخلك' };
    case 'manual': return { label: 'أرسل رسائل الواتساب', op: 'open', screen: 'dispatch', why: 'كل رسالة بضغطة' };
    case 'pending': return { label: 'راجع الفنيين', op: 'open', screen: 'workers', why: 'وثّق أو ارفض' };
    case 'vehicle': return { label: 'راجع السيارة', op: 'open', screen: 'vehicles', why: 'صورة السيارة بانتظارك' };
    case 'shopreg': return { label: 'افتح المحل', op: 'open', screen: 'shops', why: a.detail };
    case 'link': return { label: 'تم، أزل التنبيه', op: 'post', path: `/api/admin/linklog/${String(a.key).slice(5)}/resolve`, why: 'يزول وحده حين يرتبط صاحبه من رابطه', done: 'أُزيل التنبيه' };
    default: return null;
  }
}

const computeRaw = compute;
module.exports = { compute: (...a) => require('./nocall').list(computeRaw(...a)), diskFreeMB };
