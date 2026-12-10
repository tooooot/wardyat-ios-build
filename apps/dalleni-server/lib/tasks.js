// «مهمة مهمة» (طلب المالك 2026-12-10): كل بند من بنود «اليوم» يُفكّ إلى مهام مفردة، لكل واحدة:
// ماذا حدث (what) · لماذا يهم (why) · المطلوب منك (todo) · الحل الأفضل بزر واحد (fix) · بدائل مخفية (alts).
// الترتيب ترتيب بطاقات «اليوم» نفسه. لا تختفي مهمة إلا بتنفيذ حلها، أو بموعد متابعة سجّله المالك.
// fix.op: post (ينفّذ؛ thenWa يفتح واتساب الدعوة من الرد) · call (اتصال) · wa (رسالة جاهزة يرسلها المالك بيده، لا إرسال آلي) · reply (ردّ نصي في المكان) · open (شاشة الحل)
const store = require('./store');
const actions = require('./actions');
const alerts = require('./alerts');
const cfg = require('./config');
const d = () => store.data();
const DAY = 864e5;

// العدد بصيغته العربية: يوم/يومين/3 أيام/11 يوماً
const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return 'منذ ' + (m >= 1440 ? plural(Math.floor(m / 1440), 'يوم', 'يومين', 'أيام', 'يوماً') : m >= 60 ? plural(Math.floor(m / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : m < 1 ? 'لحظات' : plural(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')); };
const craftName = (id) => ((cfg.crafts || []).find((c) => c.id === id) || {}).name || 'فني';
const call = (phone, label = 'اتصل به') => (phone ? { label, op: 'call', phone: String(phone) } : null);
const snoozed = (inv) => inv && inv.follow && inv.follow.next > Date.now();
// بعد رسالة الواتساب أو الاتصال: يُسجَّل في متابعة الدعوة ويعود بعد يومين إن لم يرتبط
const markPath = (invId, how) => ({ path: '/api/admin/tasks/mark', body: { invite: invId, how } });

// العميل المنتظر بلا فني: الحديث يُوسَّع بحثه، والقديم (يوم فأكثر) لن يجد أحداً فيُغلق ويُعتذر له
function waitingTask(r) {
  const u = d().users[r.customerId] || {}; const dd = require('./districts').nearest(r);
  const old = Date.now() - r.createdAt > DAY;
  const expand = { label: 'وسّع البحث لمحلات أكثر', op: 'post', path: `/api/admin/requests/${r.id}/expand`, body: { n: 10 }, done: 'أُرسل الطلب لعشرة محلات أخرى' };
  const close = { label: 'أغلق الطلب', op: 'post', path: `/api/admin/requests/${r.id}/close`, confirm: `إغلاق طلب ${u.name || 'العميل'}؟ يصله أن طلبه أُغلق`, done: 'أُغلق الطلب' };
  return {
    id: `req:${r.id}`, icon: 'assignment_late', sev: 'critical',
    what: `${u.name || 'عميل'} ينتظر ${craftName(r.craft)}${dd ? ` في حي ${dd.name}` : ''}`,
    why: `طلبه بلا فني ${ago(r.createdAt)}`,
    todo: old ? 'مرّ عليه وقت طويل ولن يجد فنياً الآن: أغلق الطلب، ثم اتصل به واعتذر' : 'أرسل طلبه لمحلات أبعد حتى يقبله أحد',
    fix: old ? close : expand,
    alts: [old ? expand : close, call(u.phone, 'اتصل بالعميل'), { label: 'جنّد فنياً لحيّه', op: 'open', go: 'expansion' }, { label: 'افتح الطلب', op: 'open', go: `request:${r.id}` }].filter(Boolean),
  };
}

// تنبيه طلب جارٍ (تأخر/انقطع/لم يتحرك/لم يقبل/نزاع): الحل من alerts.fixFor
function alertTask(a) {
  const f = a.fix || {};
  const fix = f.op === 'resolve' || (f.op === 'open' && a.requestId && !f.screen)
    ? { label: f.label || 'افتح الطلب', op: 'open', go: `request:${a.requestId}` }
    : f.op === 'open' ? { label: f.label, op: 'open', go: f.screen } : f.op ? { ...f } : a.requestId ? { label: 'افتح الطلب', op: 'open', go: `request:${a.requestId}` } : { label: 'افتح التنبيهات', op: 'open', go: 'alerts' };
  delete fix.why; delete fix.screen;
  const alts = [];
  if (a.workerPhone && fix.op !== 'call') alts.push(call(a.workerPhone, 'اتصل بالفني'));
  if (a.customerPhone && fix.op !== 'call') alts.push(call(a.customerPhone, 'اتصل بالعميل'));
  if (a.requestId && fix.go !== `request:${a.requestId}`) alts.push({ label: 'افتح الطلب', op: 'open', go: `request:${a.requestId}` });
  return { id: `al:${a.key}`, icon: 'assignment_late', sev: a.sev, what: a.title, why: a.detail || '', todo: f.why || 'نفّذ الحل المقترح', fix, alts };
}

function estTasks(owner) {
  const network = require('./network');
  return Object.values(d().establishments || {}).filter((e) => !e.test && !e.confirmedAt && !e.suspendedAt).map((e) => {
    const inv = network.estInvite(e, { type: 'owner', id: owner.id || 'owner', name: owner.name || 'المدير' });
    if (snoozed(inv)) return null;
    const v = network.view(inv); const n = network.workersOfEst(e).length;
    return {
      id: `est:${e.id}`, icon: 'apartment', sev: 'warn',
      what: `مؤسسة «${e.name}» لم تفتح لوحتها بعد`,
      why: `${n ? `فيها ${n} ${n === 1 ? 'فني' : 'فنيين'} ينتظرونها. ` : ''}${inv.openedAt ? 'فتحت الرابط ولم تكمل' : inv.sentAt ? `أُرسل رابطها ${ago(inv.sentAt)}` : 'لم يُرسل لها رابطها'}`,
      todo: 'أرسل لصاحبها رابط لوحته بالواتساب، فتصير المؤسسة معتمدة حين يدخل',
      fix: { label: 'أرسل الرابط بالواتساب', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل الإرسال، ونذكّرك بعد يومين إن لم يدخل' },
      alts: [call(e.phone, 'اتصل بصاحبها') && { ...call(e.phone, 'اتصل بصاحبها'), mark: markPath(inv.id, 'call') }].filter(Boolean),
    };
  }).filter(Boolean);
}

function supInviteTasks() {
  const network = require('./network');
  const STG = (x) => (x.boundAt ? 'سجّل ولم يكمل خطواته' : x.openedAt ? 'فتح الرابط ولم يسجّل' : 'لم يفتح الرابط');
  // قبل يومين من الإرسال ليست مهمة بعد
  return network.supervisorSteps().filter((x) => x.late && !snoozed(x.inv)).map((x) => {
    const inv = x.inv; const v = network.view(inv);
    return {
      id: `sup:${inv.id}`, icon: 'hourglass_bottom', sev: x.late ? 'warn' : 'info',
      what: `المشرف ${inv.name}${x.where ? ` (${x.where})` : ''} لم يرتبط`,
      why: `${STG(inv)} · أُرسلت دعوته ${ago(inv.sentAt || inv.openedAt || inv.boundAt)}`,
      todo: inv.boundAt ? 'ذكّره أن يكمل: يضيف محلات حيّه' : 'ذكّره برسالة قصيرة فيها رابطه نفسه',
      fix: { label: 'ذكّره بالواتساب', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل التذكير، ويعود لك بعد يومين إن لم يرتبط' },
      alts: [
        { ...call(inv.phone, 'اتصل به'), mark: markPath(inv.id, 'call') },
        { label: 'ألغِ دعوته (رقم خطأ أو رفض)', op: 'post', path: `/api/admin/invites/${inv.id}/delete`, confirm: `حذف دعوة ${inv.name}؟`, done: 'حُذفت الدعوة' },
      ].filter((y) => y.op !== 'call' || y.phone),
    };
  });
}

function bareAreaTasks(owner) {
  const areas = require('./areas');
  return areas.bareDistricts().slice(0, 3).map((b) => {
    const top = areas.candidates(b.id, { type: 'owner', id: owner.id, name: owner.name }).items.filter((s) => s.phone)[0];
    return {
      id: `area:${b.id}`, icon: 'how_to_reg', sev: 'info',
      what: `حي ${b.name} بلا مشرف`,
      why: 'فيه محلات مرتبطة ولا أحد يتابعها',
      todo: top ? `ادعُ أفضل محل فيه ليكون مشرف الحي: ${top.name}${top.rating ? ' ★' + top.rating : ''}` : 'لا مرشح محفوظ بعد: افتح الحي واختر محلاً',
      fix: top ? { label: `ادعُ ${top.name} مشرفاً`, op: 'post', path: `/api/admin/areas/${b.id}/invite`, body: { shopId: top.shopId }, thenWa: true, done: 'أُنشئت الدعوة؛ أرسلها من الواتساب' } : { label: 'افتح المرشحين', op: 'open', go: 'areas' },
      alts: top ? [{ label: 'اختر مرشحاً آخر', op: 'open', go: 'areas' }] : [],
    };
  });
}

function shopNoSupTasks() {
  const sv = require('./supervise');
  const all = sv.unsupervised().map((p) => { const sh = (d().shops || {})[p.shopId]; return { p, sh, best: sh ? sv.near(sh)[0] : null }; });
  // ما لا مشرف قريباً منه حلّه واحد (جنّد مشرفاً هناك): مهمة واحدة لها كلها لا مهمة لكل محل
  const far = all.filter((x) => !x.best);
  const out = all.filter((x) => x.best).map(({ p, best }) => {
    return {
      id: `shopsup:${p.id}`, icon: 'supervisor_account', sev: 'warn',
      what: `محل «${p.name}» بلا مشرف`,
      why: best ? `أقرب مشرف: ${best.name} على ${best.km} كم` : (sv.whyNone(sh) || 'لا مشرف قريب'),
      todo: best ? `اطلب من ${best.name} أن يشرف عليه؛ يصله الطلب ويقبله` : 'لا مشرف قريباً: جنّد مشرفاً لحيّه',
      fix: best ? { label: `أسنده إلى ${best.name}`, op: 'post', path: `/api/admin/supervise/${p.id}`, body: { staffId: best.id }, done: `أُرسل الطلب إلى ${best.name}` } : { label: 'جنّد مشرفاً للحي', op: 'open', go: 'areas' },
      alts: [call(p.phone, 'اتصل بالمحل'), { label: 'افتح المحلات', op: 'open', go: 'shops' }].filter(Boolean),
    };
  });
  if (far.length) {
    const dn = [...new Set(far.map((x) => { const z = x.sh && require('./districts').nearest(x.sh); return z ? z.name : null; }).filter(Boolean))];
    out.push({
      id: `shopsfar:${far.map((x) => x.p.id).sort().join(',')}`, icon: 'supervisor_account', sev: 'info',
      what: far.length === 1 ? `محل «${far[0].p.name}» بلا مشرف قريب` : `${far.length} محلات بلا مشرف قريب${dn.length ? ` (${dn.slice(0, 3).join('، ')})` : ''}`,
      why: `${far.map((x) => x.p.name).slice(0, 4).join('، ')} · ${sv.whyNone(far[0].sh) || 'لا مشرف قريب'}`,
      todo: 'لا يوجد مشرف في منطقتها: ادعُ محلاً معروفاً هناك ليكون مشرفها، فتنتقل إليه كلها',
      fix: { label: 'اختر مشرفاً للمنطقة', op: 'open', go: 'areas' },
      alts: [{ label: 'افتح المحلات', op: 'open', go: 'shops' }],
    });
  }
  return out;
}

function supportTasks(owner) {
  return Object.values(d().support || {}).filter((t) => t.unread > 0 && (!owner || !t.partnerId || Date.now() - t.at > 2 * 3600e3)).map((t) => {
    const last = (t.messages || []).filter((m) => m.from !== 'admin').slice(-1)[0];
    const u = d().users[t.userId] || {};
    return {
      id: `support:${t.userId}`, icon: 'forum', sev: 'warn',
      what: `${t.name || 'عميل'} كتب للإدارة`,
      why: last && last.text ? `«${String(last.text).slice(0, 120)}» · ${ago(last.at || t.at)}` : `${t.unread} رسالة ${ago(t.at)}`,
      todo: 'اقرأ رسالته وردّ عليه',
      fix: { label: 'أرسل الرد', op: 'reply', path: `/api/admin/support/${t.userId}`, hint: 'اكتب ردّك هنا', quick: ['وعليكم السلام، كيف نخدمك؟', 'تم، شكراً لك', 'نتابع طلبك الآن'], done: 'أُرسل ردّك' },
      alts: [call(u.phone, 'اتصل به'), { label: 'افتح المحادثة كاملة', op: 'open', go: 'support' }].filter(Boolean),
    };
  });
}

// بند بلا تفكيك خاص: مهمة واحدة تفتح شاشته
const TODO = { payments: 'راجع الحوالة وأكّدها أو ارفضها', comp: 'اصرف التعويض للعميل', identities: 'راجع صورة الهوية ووثّق أو ارفض', services: 'اعتمد الخدمة أو ارفضها', newworker: 'راجع الفني الجديد ووثّقه', workers: 'وثّق الفنيين أو ارفضهم', noshop: 'اربط الفني بمحل', orphans: 'ألحق الفني بمحل', collect: 'تابع العمولة المتأخرة', tickets: 'اقرأ البلاغ واحسمه', manual: 'أرسل رسائل الواتساب بضغطة لكل محل', convos: 'افتح المحادثة وتدخّل', need_tech: 'جنّد فنياً قريباً من الحي', sup_shops: 'ذكّر المشرف بإضافة محلاته', vehicles: 'راجع صورة السيارة', linkerr: 'راجع خطأ الربط', system: 'تنبيه نظام: أخبر الدعم الفني' };
const LABEL = { payments: 'راجع الحوالات', comp: 'افتح التعويضات', identities: 'راجع الهويات', services: 'راجع الخدمات', newworker: 'راجع الفني', workers: 'راجع الفنيين', noshop: 'افتح الفنيين', orphans: 'افتح الفنيين', collect: 'افتح العمولات', tickets: 'افتح البلاغات', manual: 'افتح الواتساب', convos: 'افتح المحادثات', need_tech: 'افتح التوسع', sup_shops: 'افتح المشرفين', vehicles: 'افتح السيارات', linkerr: 'افتح التنبيهات', system: 'افتح التنبيهات' };
const generic = (c) => ({ id: `card:${c.key}`, icon: c.icon, sev: c.sev, what: c.count > 1 ? `${c.title} (${c.count})` : c.title, why: (c.tops || []).join(' · '), todo: TODO[c.key] || 'افتح الشاشة ونفّذ ما فيها', fix: { label: LABEL[c.key] || 'افتح', op: 'open', go: c.go }, alts: [] });

function list(admin, scope) {
  const owner = admin.role === 'owner';
  const { cards } = actions.compute(admin, scope, true);
  const al = (owner || admin.role === 'area') ? alerts.compute({ ignoreSnooze: true }).filter((a) => owner || (a.requestId && scope.inScope(admin, d().requests[a.requestId]))) : [];
  const items = []; const seenReq = new Set();
  const push = (t) => { if (t && !items.some((x) => x.id === t.id)) items.push(t); };
  for (const c of cards) {
    if (c.count <= 0) continue;   // «أضف محلاً» دعوة لا مهمة
    if (c.key === 'waiting') {
      const wait = Object.values(d().requests).filter((r) => !r.test && ['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId && (owner || scope.inScope(admin, r))).sort((a, b) => a.createdAt - b.createdAt);
      for (const r of wait) { seenReq.add(r.id); push(waitingTask(r)); }
    } else if (['stuck', 'dispute', 'linkerr', 'vehicles', 'system'].includes(c.key)) {
      const kinds = { stuck: ['stuck', 'recruit', 'noaccept', 'idle', 'late', 'lost'], dispute: ['dispute'], linkerr: ['link'], vehicles: ['vehicle'], system: ['system'] }[c.key];
      for (const a of al.filter((x) => kinds.includes(x.kind))) { if (a.requestId && seenReq.has(a.requestId) && a.kind !== 'dispute') continue; push(alertTask(a)); }
    } else if (owner && c.key === 'est_wait') estTasks(admin).forEach(push);
    else if (owner && c.key === 'sup_stalled') supInviteTasks().forEach(push);
    else if (owner && c.key === 'nosup') bareAreaTasks(admin).forEach(push);
    else if (owner && c.key === 'shops_nosup') shopNoSupTasks().forEach(push);
    else if (c.key === 'support') supportTasks(owner).forEach(push);
    else push(generic(c));
  }
  return { items, total: items.length };
}

// تسجيل تذكير/اتصال المالك على الدعوة: لا تعود المهمة قبل يومين، وتعود إن لم يرتبط صاحبها
function mark(body) {
  const inv = (d().invites || {})[String(body.invite || '')]; if (!inv) return { error: 'الدعوة غير موجودة' };
  if (inv.doneAt) return { ok: true };
  const f = (inv.follow = inv.follow || { log: [] });
  f.log = [...(f.log || []), { at: Date.now(), text: body.how === 'call' ? 'اتصال' : 'تذكير بالواتساب' }].slice(-30);
  f.next = Date.now() + 2 * DAY;
  if (!inv.sentAt && !inv.openedAt) inv.sentAt = Date.now();
  store.save(); return { ok: true };
}

module.exports = { list, mark };
