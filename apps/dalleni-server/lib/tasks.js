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
const suggest = (w) => { try { return require('./partners').suggestFor(w) || []; } catch (e) { return []; } };

// العدد بصيغته العربية: يوم/يومين/3 أيام/11 يوماً
const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return 'منذ ' + (m >= 1440 ? plural(Math.floor(m / 1440), 'يوم', 'يومين', 'أيام', 'يوماً') : m >= 60 ? plural(Math.floor(m / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : m < 1 ? 'لحظات' : plural(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')); };
const craftName = (id) => ((cfg.crafts || []).find((c) => c.id === id) || {}).name || 'فني';
const call = (phone, label = 'اتصل به') => (phone ? { label, op: 'call', phone: String(phone) } : null);
const snoozed = (inv) => inv && inv.follow && inv.follow.next > Date.now();
// بعد رسالة الواتساب أو الاتصال: يُسجَّل في متابعة الدعوة ويعود بعد يومين إن لم يرتبط
const markPath = (invId, how, kind) => ({ path: '/api/admin/tasks/mark', body: { invite: invId, how, ...(kind ? { kind } : {}) } });
// الرسالة التالية لهذا المدعو بحسب مرحلته (2026-12-12): تعريف ورابط ← فيديو تعريفي ← (ينتظر تسجيله) ← فيديو المهام ← (ينتظر انضمامه). يعيد زر الواتساب المناسب
function stageFix(inv, v) {
  const nx = (v.stg || {}).next;
  if (!nx) return { label: 'ذكّره بالواتساب', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل التذكير' };
  const url = nx.kind === 'video' ? v.videoWa : nx.kind === 'tasks' ? v.tasksWa : v.wa;
  return { label: `أرسل ${nx.label}`, op: 'wa', url: url || v.wa, mark: markPath(inv.id, 'wa', nx.kind), done: `سُجّل إرسال ${nx.label}` };
}

// العميل المنتظر بلا فني: الحديث يُوسَّع بحثه، والقديم (يوم فأكثر) لن يجد أحداً فيُغلق ويُعتذر له
const freeTeam = (pt, r) => require('./avail').team(pt, r);
/** أزرار الإرسال: بسعر متفق عليه يُسند مباشرة، وبلا سعر يُنبَّه ليقدّم عرضه */
function sendBtn(r, w, base, from) {
  return Number(r.price) > 0
    ? { label: `أرسل ${w.name}${from ? ` من ${from}` : ''} للطلب الآن`, op: 'post', path: `${base}/requests/${r.id}/send`, body: { workerId: w.id }, confirm: `يُسند الطلب إلى ${w.name} بالسعر المتفق عليه ${r.price} ريال، ويُبلَّغ العميل بالاعتذار. متأكد؟`, done: `أُرسل ${w.name} وأُبلغ العميل` }
    : { label: `نبّه ${w.name}${from ? ` من ${from}` : ''} ليقدّم عرضه`, op: 'post', path: `${base}/requests/${r.id}/nudge`, body: { workerId: w.id }, done: `وصل ${w.name} تنبيه بالطلب` };
}
/** المسحوب منه بلا مبرر ولا تجميد: زر «جمّد حتى يبرر» */
/** كلٌّ يوظّف من تحته (أمر المالك 2026-12-11): طلب صعد للمالك = وظّف مشرفاً للحي ليوظّف محلاً؛ وعند المشرف = رشّح محلاً.
 *  الحل السريع (إرسال/تحويل/توسيع/اتصال) يبقى بديلاً بضغطة */
function roleWait(t, r, st, admin, owner) {
  const quick = [t.fix, ...(t.alts || [])].filter(Boolean);
  let fix = null; let todo = null;
  if (['transfer', 'send', 'nudge'].some((k) => String((t.fix || {}).path || '').endsWith('/' + k))) return t;   // فني متاح فعلاً: الخانة ليست فارغة، فالإرسال هو الحل
  if (owner) {
    const real = st.supId && !st.supActing;
    if (real) {
      const sup = Object.entries(d().staff || {}).find(([h]) => h.startsWith(st.supId)); const nm = (sup && sup[1].name) || 'المشرف'; const ph = sup && sup[1].phone;
      fix = ph ? { label: `اتصل بـ${nm} ليرشّح محلاً`, op: 'call', phone: String(ph) } : { label: 'افتح المشرفين', op: 'open', go: 'areas' };
      todo = `الحي له مشرف (${nm}) ولم يجد محلاً: حرّكه ليرشّح محل ${craftName(r.craft)}، أو بدّله`;
    } else {
      const dd = require('./districts').nearest(r); let top = null;
      try { top = dd ? require('./areas').candidates(dd.id, { type: 'owner', id: admin.id, name: admin.name }).items.filter((x) => x.phone)[0] : null; } catch (e) { top = null; }
      fix = top ? { label: `ادعُ ${top.name} مشرفاً لحي ${dd.name}`, op: 'post', path: `/api/admin/areas/${dd.id}/invite`, body: { shopId: top.shopId }, thenWa: true, done: 'أُنشئت دعوة المشرف؛ أرسلها من الواتساب' } : { label: 'عيّن مشرفاً للحي', op: 'open', go: 'areas' };
      todo = `الخانة فارغة: وظّف مشرفاً ${dd ? `لحي ${dd.name}` : 'للمنطقة'} ليرشّح محل ${craftName(r.craft)}؛ والحل السريع للعميل الآن في «حلول أخرى»`;
    }
  } else if (!['transfer', 'send', 'nudge'].some((k) => String((t.fix || {}).path || '').endsWith('/' + k))) {
    fix = { label: `رشّح محل ${craftName(r.craft)} للحي`, op: 'open', go: 'addshop' };
    todo = `لا محل عنده ${craftName(r.craft)} متاح: رشّح محلاً من الحي؛ والحل السريع للعميل الآن في «حلول أخرى»`;
  }
  if (!fix) return t;
  const alts = quick.filter((a, i, all) => a.label !== fix.label && all.findIndex((b) => b.label === a.label) === i);
  // لا فني للطلب: المالك يملك أيضاً توظيف فني مباشرة (رابط باسمه وجواله) إلى جانب المشرف والمحل (أمر المالك 2026-12-12)
  if (owner) alts.unshift({ label: `رشّح فنياً ${craftName(r.craft)} للحي`, op: 'open', go: 'addworker' });
  return { ...t, fix, todo, alts };
}

function holdBtn(r, base) {
  const last = (r.dropped || [])[(r.dropped || []).length - 1]; const w = last && d().workers[last.workerId];
  if (!w || w.hold || (r.justify || {})[w.id]) return null;
  return { label: `جمّد ${w.name} حتى يبرر`, op: 'post', path: `${base}/requests/${r.id}/hold`, body: { workerId: w.id }, confirm: `يتوقف استقبال ${w.name} للطلبات حتى يكتب سبب تأخره وتقرّر. متأكد؟`, done: `جُمّد ${w.name} حتى يبرر` };
}

function waitingTask(r) {
  const u = d().users[r.customerId] || {}; const dd = require('./districts').nearest(r);
  const old = Date.now() - r.createdAt > DAY;
  const expand = { label: 'وسّع البحث لمحلات أكثر', op: 'post', path: `/api/admin/requests/${r.id}/expand`, body: { n: 10 }, done: 'أُرسل الطلب لعشرة محلات أخرى' };
  const close = { label: 'أغلق الطلب', op: 'post', path: `/api/admin/requests/${r.id}/close`, confirm: `إغلاق طلب ${u.name || 'العميل'}؟ يصله أن طلبه أُغلق`, done: 'أُغلق الطلب' };
  // الفعل قبل القول (أمر المالك 2026-12-10): فني المحل المسؤول، ثم محل آخر عنده فني، ثم ترشيح محل؛ والإغلاق والاتصال آخراً
  const B = '/api/admin'; const p = require('./ladder').people(r);
  const mine = p.pt ? freeTeam(p.pt, r) : [];
  const other = mine.length ? null : Object.values(d().partners || {}).filter((x) => !x.test && x.status === 'active' && x.userId && (!p.pt || x.id !== p.pt.id)).map((x) => ({ x, ws: freeTeam(x, r) })).filter((e) => e.ws.length)[0];
  // ما يحل مشكلة العميل الآن أولاً (نقد 2026-12-11): وسّع البحث، فإن وُسّع حديثاً اتصل به، والقديم يُغلق باعتذار؛ والترشيح بعدها
  const recentExp = r.expandedAt && Date.now() - r.expandedAt < 3 * 3600e3;
  const callC = call(u.phone, 'اتصل بالعميل وطمئنه');
  const recruit = { label: `رشّح محل ${craftName(r.craft)} للحي`, op: 'open', go: 'addshop' };
  if (require('./lab5').isLabReq(r)) expand.label = null;   // التجريبي لا يُرسل لمحلات حقيقية
  const fix = mine.length ? sendBtn(r, mine[0], B, p.pt.name)
    : other ? { label: `حوّل الطلب إلى ${other.x.name} (عنده ${other.ws[0].name})`, op: 'post', path: `${B}/requests/${r.id}/transfer`, body: { partnerId: other.x.id }, done: `صار ${other.x.name} مسؤولاً عن الطلب ووصلته بطاقته` }
      : !recentExp && expand.label ? expand : old ? close : callC || close;
  return {
    id: `req:${r.id}`, icon: 'assignment_late', sev: 'critical',
    what: `${u.name || 'عميل'} ينتظر ${craftName(r.craft)}${dd ? ` في حي ${dd.name}` : ''}`,
    why: `طلبه بلا فني ${ago(r.createdAt)}${p.pt ? ` · المسؤول: ${p.pt.name}${p.ptActing ? ' بالنيابة' : ''}` : ''}`,
    todo: mine.length ? `أرسل فنياً من ${p.pt.name}؛ يُبلَّغ العميل بالاعتذار تلقائياً` : other ? `${p.pt ? `${p.pt.name} بلا فني متاح` : 'لا محل مسؤول'}: حوّله لمحل عنده فني`
      : !recentExp ? `لا محل عنده ${craftName(r.craft)} متاح الآن: وسّع البحث لعشرة محلات أخرى، والترشيح بعدها` : old ? 'وُسّع البحث ولم يقبل أحد، وطال انتظاره: أغلقه باعتذار' : 'وُسّع البحث وننتظر قبول محل: اتصل بالعميل وطمئنه',
    fix,
    alts: [...mine.slice(1, 3).map((w) => sendBtn(r, w, B, p.pt.name)), holdBtn(r, B), fix !== expand && !recentExp && expand.label ? expand : null, old && fix !== close ? close : null, fix !== callC ? callC : null, recruit, { label: 'افتح الطلب', op: 'open', go: `request:${r.id}` }].filter(Boolean),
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
  if (a.kind === 'system') return { id: `al:${a.key}`, icon: 'dns', sev: a.sev, what: a.title, why: a.detail || '', todo: 'هذا عمل تقني لا تحلّه أنت: انسخ العنوان وأرسله لـClaude في جلسة', fix: { label: 'فهمت، التالية', op: 'skip' }, alts: [] };
  return { id: `al:${a.key}`, icon: 'assignment_late', sev: a.sev, what: a.title, why: a.detail || '', todo: f.why || 'نفّذ الحل المقترح', fix, alts };
}

function estTasks(owner) {
  const network = require('./network');
  return Object.values(d().establishments || {}).filter((e) => !e.test && !e.confirmedAt && !e.suspendedAt).map((e) => {
    const inv = network.estInvite(e, { type: 'owner', id: owner.id || 'owner', name: owner.name || 'المدير' });
    if (snoozed(inv)) return null;
    if (Date.now() - (inv.sentAt || inv.createdAt || Date.now()) < require('./ladder').WINDOWS.est[0] * 3600e3) return null;   // السلّم: فنيها يتابعها أولاً
    const v = network.view(inv); const n = network.workersOfEst(e).length;
    return {
      id: `est:${e.id}`, icon: 'apartment', sev: 'warn',
      what: `مؤسسة «${e.name}» لم تفتح لوحتها بعد`,
      why: `${n ? `فيها ${n} ${n === 1 ? 'فني' : 'فنيين'} ينتظرونها. ` : ''}${inv.openedAt ? 'فتحت الرابط ولم تكمل' : inv.sentAt ? `أُرسل رابطها ${ago(inv.sentAt)}` : 'لم يُرسل لها رابطها'}`,
      ...(((inv.follow || {}).log || []).filter((x) => /واتساب/.test(x.text || '')).length >= 2 ? {   // ذُكّر مرتين ولم يدخل: الاتصال أو الحذف (نقد 2026-12-11)
        todo: e.phone ? 'ذُكّر مرتين بالواتساب ولم يدخل: اتصل بصاحبها الآن' : 'ذُكّر مرتين ولم يدخل، ولا رقم له: أرسل الرابط لفنيها ليوصله',
        fix: e.phone ? { ...call(e.phone, 'اتصل بصاحبها'), mark: markPath(inv.id, 'call') } : { label: 'أرسل الرابط بالواتساب', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل الإرسال' },
        alts: e.phone ? [{ label: 'أرسل الرابط مرة أخرى', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل الإرسال' }] : [],
      } : {
        todo: 'أرسل لصاحبها رابط لوحته بالواتساب، فتصير المؤسسة معتمدة حين يدخل',
        fix: { label: 'أرسل الرابط بالواتساب', op: 'wa', url: v.wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل الإرسال، ونذكّرك بعد يومين إن لم يدخل' },
        alts: [call(e.phone, 'اتصل بصاحبها') && { ...call(e.phone, 'اتصل بصاحبها'), mark: markPath(inv.id, 'call') }].filter(Boolean),
      }),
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

// افتتاح حي: المالك يعيّن مشرفاً ثم يتابع الخطة؛ المشرف يرى لكل مهنة المحل التالي بالمراسلة (أمر المالك 2026-12-14)
function launchTasks(admin, owner) {
  const areas = require('./areas'); const out = [];
  const own = owner ? null : areas.mineIds(admin.id);
  for (const id of areas.launchIds()) {
    if (own && !own.has(id)) continue;
    const dd = require('./districts').list().find((x) => x.id === id); if (!dd) continue;
    const sidBy = owner ? null : (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
    const pl = areas.plan(id, owner ? { type: 'owner', id: 'owner' } : { type: 'supervisor', id: sidBy }); if (!pl) continue;
    const have = areas.supervisorsOf(id).length > 0; const total = pl.groups.reduce((n, g) => n + g.target, 0);
    const invited = pl.groups.reduce((n, g) => n + g.invited, 0); const joined = pl.groups.reduce((n, g) => n + g.joined, 0);
    if (owner && !have) {
      out.push({ id: `launch:${id}`, icon: 'flag', sev: 'critical', what: `ابدأ حي ${dd.name}`, why: `المحلات جاهزة: ${total} محلاً في ${pl.groups.filter((g) => g.target).length} مهن`, todo: 'عيّن مشرف الحي أولاً: افتح الحي واختر محلاً أو أضف مشرفاً، فتبدأ خطة التوسع', fix: { label: 'افتح الحي', op: 'open', go: `area:${id}` } });
      continue;
    }
    if (owner) {
      out.push({ id: `launchplan:${id}`, icon: 'flag', sev: 'info', what: `خطة توسع حي ${dd.name}`, why: `دُعي ${invited} من ${total} · انضم ${joined}`, todo: invited ? 'تابع المشرف: من لم يردّ يحلّ محلّه بديل تلقائياً' : 'المشرف لم يبدأ المراسلة بعد: ذكّره', fix: { label: 'افتح الخطة', op: 'open', go: `area:${id}` } });
      continue;
    }
    const todo = pl.groups.filter((g) => g.next); if (!todo.length) continue;
    out.push({ id: `launchhub:${id}`, icon: 'campaign', sev: 'warn', what: `حملة ${dd.name}: ${todo.length} مهن فيها محلات بانتظارك`, why: `دُعي ${invited} من ${total} · انضم ${joined}`, todo: 'افتح الحملة: قائمة لكل مهنة، وبطاقة واحدة للمحل التالي (رسالة ثم فيديو)',
      fix: { label: 'افتح الحملة', op: 'open', go: `area:${id}` } });
  }
  return out;
}

// الرسالة التالية بعد الدعوة فوراً: بعد إرسال الرابط يظهر في «السكرتير» زر إرسال الفيديو التعريفي، ثم فيديو المهام بعد تسجيله (أمر المالك 2026-12-14)
function nextMsgTasks(admin, owner) {
  const network = require('./network'); const out = [];
  const sid = owner ? null : (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
  for (const inv of Object.values(network.invites())) {
    if (inv.doneAt || !inv.sentAt || !inv.by || /\(تجربة\)/.test(inv.name || '')) continue;
    if (owner ? inv.by.type !== 'owner' : !(inv.by.type === 'supervisor' && sid && inv.by.id === sid)) continue;
    const v = network.view(inv); const nx = (v.stg || {}).next; if (!nx || nx.kind === 'intro') continue;
    out.push({ id: `nm:${inv.id}:${nx.kind}`, icon: 'ondemand_video', sev: 'warn', what: `أرسل ${nx.label} إلى «${inv.name}»`, why: nx.kind === 'video' ? 'وصله الرابط؛ الخطوة التالية فيديو يشرح له المعلم' : 'سجّل بالرابط؛ الخطوة التالية فيديو شرح المهام',
      todo: 'تفتح رسالة واتساب جاهزة فيها الفيديو، تُرسلها بنفسك', fix: stageFix(inv, v) });
  }
  return out;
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
  // ما لا مشرف قريباً منه حلّه واحد (رشّح مشرفاً هناك): مهمة واحدة لها كلها لا مهمة لكل محل
  const far = all.filter((x) => !x.best);
  const out = all.filter((x) => x.best).map(({ p, best }) => {
    return {
      id: `shopsup:${p.id}`, icon: 'supervisor_account', sev: 'warn',
      what: `محل «${p.name}» بلا مشرف`,
      why: best ? `أقرب مشرف: ${best.name} على ${best.km} كم` : (sv.whyNone(sh) || 'لا مشرف قريب'),
      todo: best ? `اطلب من ${best.name} أن يشرف عليه؛ يصله الطلب ويقبله` : 'لا مشرف قريباً: رشّح مشرفاً لحيّه',
      fix: best ? { label: `أسنده إلى ${best.name}`, op: 'post', path: `/api/admin/supervise/${p.id}`, body: { staffId: best.id }, done: `أُرسل الطلب إلى ${best.name}` } : { label: 'رشّح مشرفاً للحي', op: 'open', go: 'areas' },
      alts: [call(p.phone, 'اتصل بالمحل'), { label: 'افتح المحلات', op: 'open', go: 'shops' }].filter(Boolean),
    };
  });
  if (far.length) {
    const dn = [...new Set(far.map((x) => { const z = x.sh && require('./districts').nearest(x.sh); return z ? z.name : null; }).filter(Boolean))];
    out.push({
      id: `shopsfar:${far.map((x) => x.p.id).sort().join(',')}`, icon: 'supervisor_account', sev: 'info',
      what: far.length === 1 ? `محل «${far[0].p.name}» بلا مشرف قريب` : `${far.length} محلات بلا مشرف قريب${dn.length ? ` (${dn.slice(0, 3).join('، ')})` : ''}`,
      why: `${far.map((x) => x.p.name).slice(0, 4).join('، ')} · ${sv.whyNone(far[0].sh) || 'لا مشرف قريب'}${(() => { const c = require('./cover').supOfShop(far[0].sh); return c && c.acting ? ` · يغطيها ${c.name} بالنيابة الآن` : ''; })()}`,
      todo: 'لا يوجد مشرف في منطقتها: ادعُ محلاً معروفاً هناك ليكون مشرفها، فتنتقل إليه كلها',
      ...(() => {   // أفضل محل في حيّها يُدعى مشرفاً بضغطة، ورسالة الدعوة تُفتح في واتساب
        const z = far[0].sh && require('./districts').nearest(far[0].sh);
        const top = z && (require('./areas').candidates(z.id, { type: 'owner' }) || { items: [] }).items.filter((x) => x.phone)[0];
        return top ? { todo: `ادعُ ${top.name}${top.rating ? ' ★' + top.rating : ''} ليكون مشرف ${z.name}، فتنتقل إليه هذه المحلات`, fix: { label: `ادعُ ${top.name} مشرفاً`, op: 'post', path: `/api/admin/areas/${z.id}/invite`, body: { shopId: top.shopId }, thenWa: true, done: 'أُنشئت الدعوة؛ أرسلها من الواتساب' }, alts: [{ label: 'اختر مرشحاً آخر', op: 'open', go: 'areas' }] }
          : { fix: { label: 'اختر مشرفاً للمنطقة', op: 'open', go: 'areas' }, alts: [] };
      })(),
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


// ───── حلول تكتمل داخل البطاقة (طلب المالك 2026-12-10: «بعض الإجراءات تفتح صفحة أتوه فيها؛ أوصلني لنهاية كل إجراء»)
// الصورة (هوية/سيارة/إيصال) تُعرض في البطاقة، والقرار بزر. لا فتح صفحة إلا لما هو مسار موجّه بذاته (رحلة المشرف، المنشورات)

function payTasks(lab) {
  // كل عالم يرى حوالاته: حوالة فنيّ التجربة لا تظهر للمالك الحقيقي، وبالعكس
  return (require('./finance').report().pendingPayments || []).filter((p) => !!(d().workers[p.workerId] || {}).test === !!lab).map((p) => ({
    id: `pay:${p.id}`, icon: 'payments', sev: 'critical',
    what: `حوالة ${p.amount || ''} ريال من ${p.worker || 'فني'}`,
    why: [p.ref, p.at ? ago(p.at) : null].filter(Boolean).join(' · '),
    todo: p.receipt ? 'قارن الإيصال بحسابك البنكي: إن وصل المبلغ فأكّده' : 'تأكد من وصول المبلغ لحسابك البنكي، ثم أكّده',
    imageJson: p.receipt ? `/api/admin/payments/${p.id}/receipt` : null,
    fix: { label: 'وصل المبلغ، أكّده', op: 'post', path: `/api/admin/payments/${p.id}/confirm`, done: 'تأكدت الحوالة وأُبلغ الفني' },
    alts: [{ label: 'لم يصل، ارفضه', op: 'post', path: `/api/admin/payments/${p.id}/reject`, body: { note: 'لم يصل المبلغ إلى الحساب' }, confirm: 'رفض الحوالة؟ يُبلَّغ الفني ليرفع إيصالاً صحيحاً', done: 'رُفضت الحوالة وأُبلغ الفني' }],
  }));
}

function compTasks() {
  return Object.values(require('./tickets').all()).filter((t) => t.compensation && t.compensation.status === 'owed').map((t) => {
    const r = d().requests[t.requestId]; const u = (r && d().users[r.customerId]) || {};
    return {
      id: `comp:${t.id}`, icon: 'volunteer_activism', sev: 'warn',
      what: `تعويض ${t.compensation.amount} ريال لـ${u.name || 'العميل'}`,
      why: `ثبت بلاغه${t.text ? `: «${String(t.text).slice(0, 80)}»` : ''}`,
      todo: 'حوّل المبلغ للعميل، ثم اضغط «صُرف»',
      fix: { label: 'حوّلته، صُرف', op: 'post', path: `/api/admin/compensations/${t.id}/paid`, confirm: `هل حوّلت ${t.compensation.amount} ريال لـ${u.name || 'العميل'}؟`, done: 'سُجّل صرف التعويض' },
      alts: [call(u.phone, 'اتصل بالعميل لأخذ حسابه')].filter(Boolean),
    };
  });
}

function identityTasks() {
  return Object.values(d().workers).filter((w) => w.idStatus === 'pending' && !w.test).map((w) => ({
    id: `id:${w.id}`, icon: 'badge', sev: 'warn',
    what: `هوية ${w.name} تنتظر مراجعتك`, why: `${craftName(w.craft)}${w.idAt ? ' · ' + ago(w.idAt) : ''}`,
    todo: 'إن كانت الصورة واضحة والاسم يطابق فوثّقها', image: `/api/admin/identities/${w.id}/image`,
    fix: { label: 'واضحة، وثّقها', op: 'post', path: `/api/admin/identities/${w.id}/approve`, done: 'وُثّقت الهوية وأُبلغ الفني' },
    alts: [{ label: 'غير واضحة، اطلب إعادة رفعها', op: 'post', path: `/api/admin/identities/${w.id}/reject`, body: { note: 'الصورة غير واضحة، أعد رفعها' }, done: 'طُلب منه إعادة الرفع' }, call(w.phone, 'اتصل بالفني')].filter(Boolean),
  }));
}

function vehicleTasks() {
  return Object.values(d().workers).filter((w) => w.vehicle && w.vehicle.status === 'pending' && !w.test).map((w) => ({
    id: `veh:${w.id}`, icon: 'directions_car', sev: 'info',
    what: `سيارة ${w.name} تنتظر الاعتماد`, why: [w.vehicle.type, w.vehicle.color, w.vehicle.plate].filter(Boolean).join(' · '),
    todo: 'إن كانت الصورة سيارة واضحة باللوحة فاعتمدها', image: `/api/admin/vehicles/${w.id}/image`,
    fix: { label: 'اعتمد السيارة', op: 'post', path: `/api/admin/vehicles/${w.id}/approve`, done: 'اعتُمدت السيارة' },
    alts: [{ label: 'ارفض الصورة', op: 'post', path: `/api/admin/vehicles/${w.id}/reject`, body: { note: 'الصورة غير واضحة' }, done: 'رُفضت وأُبلغ الفني' }],
  }));
}

function serviceTasks() {
  return Object.values(d().catalogExtra || {}).flat().filter((x) => x.status === 'pending').map((x) => ({
    id: `svc:${x.id}`, icon: 'storefront', sev: 'warn',
    what: `خدمة مقترحة: ${x.name}`, why: [x.by && x.by.name ? `اقترحها ${x.by.name}` : null, x.price ? `${x.price} ريال` : null].filter(Boolean).join(' · '),
    todo: 'إن كانت خدمة حقيقية باسم واضح فاعتمدها لتظهر للعملاء',
    fix: { label: 'اعتمدها', op: 'post', path: `/api/admin/services/${x.id}/approve`, done: 'اعتُمدت الخدمة' },
    alts: [{ label: 'ارفضها', op: 'post', path: `/api/admin/services/${x.id}/reject`, done: 'رُفضت' }],
  }));
}

function verifyTasks(ws, fresh) {
  return ws.map((w) => {
    const sh = w.partnerId && (d().partners || {})[w.partnerId];
    return {
      id: `ver:${w.id}`, icon: 'engineering', sev: 'warn',
      what: `${fresh ? 'فني جديد' : 'فني'}: ${w.name} ينتظر التوثيق`, why: [craftName(w.craft), sh ? `محله: ${sh.name}` : null, w.createdAt ? `سجّل ${ago(w.createdAt)}` : null].filter(Boolean).join(' · '),
      todo: 'محله قبله؛ وثّقه ليبدأ استقبال الطلبات',
      fix: { label: 'وثّقه', op: 'post', path: `/api/admin/workers/${w.id}/verify`, done: `وُثّق ${w.name}` },
      alts: [call(w.phone, 'اتصل به أولاً')].filter(Boolean),
    };
  });
}

// فني بلا محل: أقرب محل سجّل في التطبيق ويقبل الفنيين، يُطلب منه قبوله
function noShopTasks(ws) {
  return ws.map((w) => {
    const best = suggest(w).filter((s) => s.consent && s.account && s.partnerId !== w.partnerId && s.km != null)[0];   // أقرب محل بلا حد للمسافة
    return {
      id: `noshop:${w.id}`, icon: 'storefront', sev: 'warn',
      what: `${w.name} بلا محل`, why: best ? `أقرب محل في التطبيق: ${best.name} على ${best.km} كم` : 'لا محل قريب سجّل في التطبيق',
      todo: best ? `اربطه بـ${best.name}؛ يصل المحلَ طلبُ قبوله` : 'اتصل به واسأله عن محل يعمل معه',
      fix: best ? { label: `اربطه بـ${best.name}`, op: 'post', path: `/api/admin/control/worker/${w.id}`, body: { action: 'transfer', kind: 'shop', to: best.partnerId }, done: `أُرسل طلب القبول إلى ${best.name}` } : call(w.phone, 'اتصل به') || { label: 'افتح الفنيين', op: 'open', go: 'workers' },
      alts: best ? [call(w.phone, 'اتصل به')].filter(Boolean) : [],
    };
  });
}

function moneyTasks(admin, scope) {
  const inv = require('./invoices'); const owner = admin.role === 'owner'; const out = [];
  for (const c of (d().commissions || []).filter((x) => inv.disputed(x) && !!(d().workers[x.workerId] || {}).test === !!admin.lab)) {
    const st = inv.disputeStage(c); const r = d().requests[c.requestId] || {};
    if (owner ? st !== 'owner' : !(st === 'supervisor' && scope.inScope(admin, r))) continue;
    const w = d().workers[c.workerId] || {}; const u = d().users[r.customerId] || {};
    out.push({ id: `mdsp:${c.id}`, icon: 'gavel', sev: 'warn', what: `${w.name || 'فني'} يعترض على عمولة ${c.amount} ريال`, why: `طلب ${u.name || 'عميل'} · ${craftName(r.craft)} ${r.price || 0} ريال · «${c.dispute.label}${c.dispute.text ? ': ' + c.dispute.text : ''}»`,
      todo: owner ? 'احسمه' : 'احسمه؛ بعد يومين يصعد للمالك',
      fix: { label: 'صحيح، احذف العمولة', op: 'post', path: `/api/admin/commissions/${c.id}/void`, confirm: 'تُحذف عمولة الطلب وحصص المحل والمشرف عنه. متأكد؟', done: 'حُذفت العمولة' },
      alts: [{ label: 'العمولة ثابتة', op: 'post', path: `/api/admin/commissions/${c.id}/keep`, done: 'رُدّ الاعتراض' }, { label: 'اطّلع على الطلب', op: 'open', go: `case:${c.requestId}` }] });
  }
  if (!owner) return out;
  // «صرف الشهر»: حصص كل المحلات والمشرفين مهمة واحدة وتسجيل واحد (قرار 2026-12-12 لتقليل الخطوات: من أربع ضغطات إلى ضغطتين)
  const po = inv.payouts(Date.now(), !!admin.lab);
  if (po.length) {
    const total = Math.round(po.reduce((a, x) => a + x.amount, 0) * 100) / 100; const before = po[0].before;
    out.push({ id: 'pout:all', icon: 'savings', sev: 'warn', what: `اصرف حصص الشهر: ${total} ريال`, why: po.map((x) => `${x.kind === 'shop' ? 'محل' : 'مشرف'} ${x.name} ${x.amount}`).join(' · '),
      todo: 'حوّل المبالغ من بنكك ثم سجّلها بضغطة؛ يصل كلاً منهم إشعار، ويُسأل المحل «هل وصلتك؟»',
      fix: { label: `حوّلت ${total} ريال، سجّلها`, op: 'post', path: '/api/admin/payouts/settle', body: { before }, confirm: `تسجيل صرف ${total} ريال لـ${po.length} ${po.length === 1 ? 'جهة' : 'جهات'}؟`, done: 'سُجّل الصرف' }, alts: [] });
  }
  const miss = {}; for (const e of (d().ledger || []).filter((e) => e.ack === 'missing')) (miss[e.partnerId] = miss[e.partnerId] || []).push(e);
  for (const [pid, es] of Object.entries(miss)) {
    const p = (d().partners || {})[pid] || {}; const sum = Math.round(es.reduce((a, e) => a + e.share, 0) * 100) / 100;
    out.push({ id: `pmis:${pid}`, icon: 'report', sev: 'critical', what: `${p.name || 'محل'} يقول: لم تصله حصته ${sum} ريال`, why: `سجّلتها مصروفة ${es[0].paidBy ? 'باسم ' + es[0].paidBy : ''}`, todo: 'تحقق من بنكك',
      fix: { label: 'لم أحوّلها فعلاً، أعدها مستحقة', op: 'post', path: `/api/admin/partners/${pid}/payout-reopen`, done: 'عادت مستحقة' },
      alts: [{ label: 'حوّلتها، أغلق البلاغ', op: 'post', path: `/api/admin/partners/${pid}/payout-resolved`, done: 'أُغلق' }, call(p.phone, 'اتصل بالمحل')].filter(Boolean) });
  }
  return out;
}

function collectTasks(admin) {
  const col = require('./collection'); const owner = admin.role === 'owner';
  const mineSup = (w) => { const p0 = (d().partners || {})[w.partnerId]; return !!p0 && require('./shopnotify').supervisorsOf(p0).some((u) => Object.values(d().staff || {}).some((x) => x.email === String(u.email || '').toLowerCase() && x.name === admin.name)); };
  return Object.values(d().workers).filter((w) => { if (w.test) return false; const s = col.stageOf(w); return s && !s.covered && (owner ? s.stage === 'manager' : s.stage === 'supervisor' && mineSup(w)); }).map((w) => {
    const s = col.stageOf(w);
    return {
      id: `col:${w.id}`, icon: 'payments', sev: 'critical',
      what: `${w.name} عليه ${s.amount} ريال عمولة`, why: `${s.orders} ${s.orders === 1 ? 'طلب' : 'طلبات'} · متأخرة ${plural(s.days, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}`,
      todo: 'إن سلّمك المبلغ فسجّله بضغطة؛ وإلا ذكّره. استقباله متوقف حتى يسدد',
      fix: { label: `استلمت ${s.amount} ريال منه`, op: 'post', path: `/api/admin/commissions/${w.id}/settle`, confirm: `تسجيل استلام ${s.amount} ريال من ${w.name}؟`, done: 'سُجّل الاستلام' },
      alts: [w.phone ? { label: 'ذكّره برسالة', op: 'wa', url: `https://wa.me/${w.phone}?text=${encodeURIComponent(col.message(w, s.amount))}` } : null, call(w.phone, 'اتصل به')].filter(Boolean),
    };
  });
}

function ticketTasks(admin, scope) {
  const owner = admin.role === 'owner';
  // كل قرار زر (2026-12-10): المشرف يقترح فيصعد للمالك، والمالك يحسم. الاتصال آخراً
  return Object.values(require('./tickets').all()).filter((t) => (owner ? t.status === 'open_admin' : t.status === 'open_area') && (owner || scope.inScope(admin, d().requests[t.requestId]))).map((t) => {
    const r = d().requests[t.requestId] || {}; const w = d().workers[t.workerId] || {}; const u = d().users[r.customerId] || {};
    const price = Number(r.price) || 0; const cust = t.reporter === 'customer'; const pr = t.proposal;
    const res = (label, body, done, confirm) => ({ label, op: 'post', path: `/api/admin/tickets/${t.id}/resolve`, body, done, ...(confirm ? { confirm } : {}) });
    const pro = (label, body, done) => ({ label, op: 'post', path: `/api/admin/tickets/${t.id}/propose`, body, done: done || 'رُفع اقتراحك للمالك' });
    let btns;
    if (owner) {
      const okPaid = res(cust ? (price > 0 ? `ثبت: استرجع ${price} ريال` : 'ثبت البلاغ') : t.category === 'unpaid' ? 'ثبت: أوقف طلبات العميل حتى يسدد' : 'ثبت البلاغ', { outcome: 'upheld', amount: cust ? price : 0 }, 'ثبت البلاغ', cust && price > 0 ? `يُسترجع ${price} ريال ويُقسَّم 50/30/20. متأكد؟` : null);
      const okFree = cust && price > 0 ? res('ثبت بلا مبلغ (إصلاح فقط)', { outcome: 'upheld', amount: 0 }, 'ثبت البلاغ') : null;
      const no = res('لا يثبت، أغلقه', { outcome: 'rejected' }, 'أُغلق البلاغ');
      const follow = pr && pr.action === 'reject' ? res('وافق: لا يثبت', { outcome: 'rejected', note: pr.note || '' }, 'أُغلق البلاغ')
        : pr && pr.action === 'refund' ? res(`وافق: عوّضه ${pr.amount || 0} ريال`, { outcome: 'upheld', amount: pr.amount || 0 }, 'ثبت البلاغ وسُجّل التعويض', `تعويض ${pr.amount || 0} ريال للعميل؟`)
          : pr && ['confirm', 'redo_same', 'replacement'].includes(pr.action) ? res(`وافق: ${pr.label}`, { outcome: 'upheld', amount: 0 }, 'ثبت البلاغ') : null;
      btns = [follow, okPaid, okFree, no].filter(Boolean);
      if (t.category === 'damage' && t.workerReply && /^حدث/.test(t.workerReply.text) && w.id) btns.push({ label: `افتح ملف ${w.name}`, op: 'open', go: `person:worker:${w.id}:${w.name}` });
    } else btns = cust
      ? [t.noSame ? null : pro('اقترح: الفني نفسه يصلح مجاناً', { action: 'redo_same' }), pro('اقترح: فني بديل', { action: 'replacement' }), price > 0 ? pro(`اقترح: استرجاع كامل ${price} ريال`, { action: 'refund', amount: price }) : null, pro('اقترح: لا يثبت', { action: 'reject' })].filter(Boolean)
      : [pro(t.category === 'unpaid' ? 'تأكدت: لم يدفع' : 'تأكدت: البلاغ صحيح', { action: 'confirm' }), pro('اقترح: لا يثبت', { action: 'reject' })];
    const [fix, ...rest] = btns;
    const said = [t.workerReply ? `ردّ الفني: «${t.workerReply.text}»` : null, t.customerAnswer ? `العميل: «${t.customerAnswer.text}»` : null, t.photos ? `${t.photos} صورة` : null];
    return {
      id: `tk:${t.id}`, icon: 'flag', sev: owner ? 'warn' : 'critical',
      what: `بلاغ من ${cust ? (u.name || 'العميل') : (w.name || 'الفني')}: ${(TCAT()[t.reporter] || {})[t.category] || 'بلاغ'}`,
      why: [t.text ? `«${String(t.text).slice(0, 120)}»` : null, ...said, ago(t.createdAt)].filter(Boolean).join(' · '),
      todo: pr ? `اقترح ${pr.by}: ${pr.label}` : owner ? 'احسمه بضغطة' : 'اقترح الحل بضغطة؛ يحسمه المالك',
      fix, alts: [...rest, call(u.phone, 'اتصل بالعميل'), call(w.phone, 'اتصل بالفني')].filter(Boolean),
    };
  });
}

// رسائل الواتساب اليدوية للمحلات: كل رسالة مهمة، تُرسل بضغطة ويُسجَّل إرسالها
function manualTasks() {
  const agent = require('./agent'); const out = [];
  for (const o of d().outbox || []) {
    const r = d().requests[o.requestId]; const shop = (d().shops || {})[o.shopId];
    if (!o.manual || o.manualSent || !r || r.test || !['searching', 'open'].includes(r.status) || !shop || !shop.phone) continue;
    const ref = Object.values(d().referrals || {}).find((f) => f.requestId === r.id && f.shopId === shop.id);
    const link = ref ? `${cfg.baseUrl}/r/${ref.token}` : '';
    const text = `${agent.openingForShop(shop, r, link)}\nأو افتحوا للإيقاف: ${link}/stop`;
    out.push({
      id: `out:${o.id}`, icon: 'chat', sev: 'critical',
      what: `أرسل طلب ${craftName(r.craft)} إلى ${shop.name}`, why: `العميل ينتظر ${ago(r.createdAt)}`,
      todo: 'الرسالة جاهزة: اضغط وأرسلها من واتساب',
      fix: { label: 'أرسلها بالواتساب', op: 'wa', url: `https://wa.me/${shop.phone}?text=${encodeURIComponent(text)}`, mark: { path: `/api/admin/outbox/${o.id}/mark`, body: { sent: true } }, done: 'سُجّل الإرسال' },
      alts: [],
    });
  }
  return out;
}

function convoTasks() {
  return Object.entries(d().convos || {}).filter(([, c]) => c.needsHuman).map(([k, c]) => {
    const last = (c.msgs || []).filter((m) => m.r !== 'bot').slice(-1)[0];
    return {
      id: `cv:${k}`, icon: 'support_agent', sev: 'warn',
      what: `${c.name || c.phone || 'محادثة'} يحتاج ردّك`, why: [c.handoffReason, last && last.t ? `«${String(last.t).slice(0, 120)}»` : null].filter(Boolean).join(' · '),
      todo: 'الوكيل الآلي توقّف وطلبك: اكتب الرد',
      fix: { label: 'أرسل الرد', op: 'reply', path: `/api/admin/convos/${k}/reply`, hint: 'اكتب ردّك', quick: ['وعليكم السلام، تفضل', 'تم، شكراً لك'], done: 'أُرسل ردّك' },
      alts: [{ label: 'انتهت، أغلقها', op: 'post', path: `/api/admin/convos/${k}/resolve`, done: 'أُغلقت المحادثة' }],
    };
  });
}

// ترشيح فني: من مجموعات غرفة التوسع، أفضل محل لم يُراسَل خلال يومين برسالة جاهزة
function recruitTasks(ctx) {
  if (!ctx.expansionInvite) return [];
  const ex = require('./expansion'); const out = [];
  for (const g of ex.groups().filter((g) => !require('./ladder').supOfDistrict(g.districtId) || Date.now() - g.oldest > DAY).slice(0, 5)) {   // السلّم: مشرف الحي يرشّح أولاً
    const pick = ex.ranked(g, 8).find((x) => !x.stub && x.s.phone && !(x.s.expansionContactedAt && Date.now() - x.s.expansionContactedAt < 2 * DAY));
    if (!pick) continue;
    const inv = ctx.expansionInvite(pick.s, g, pick.rating);
    out.push({
      id: `rec:${g.key}`, icon: 'person_add_alt_1', sev: 'warn',
      what: `${g.requests.length === 1 ? 'عميل ينتظر' : `${g.requests.length} عملاء ينتظرون`} ${craftName(g.craft)}${g.area ? ` في ${g.area}` : ''} ولا فني`,
      why: `أفضل محل مرشح: ${pick.s.name}${pick.rating ? ` ★${pick.rating}` : ''} على ${pick.km} كم`,
      todo: `ادعُ ${pick.s.name} برسالة جاهزة؛ إن قبل صار مسؤول الحي ووصلته الطلبات`,
      fix: { label: `راسل ${pick.s.name} بالواتساب`, op: 'wa', url: inv.wa, mark: { path: '/api/admin/expansion/contact', body: { shopId: pick.s.id } }, done: 'سُجّل التواصل؛ نقترح غيره بعد يومين إن لم يرد' },
      alts: [{ label: 'افتح غرفة التوسع', op: 'open', go: 'expansion' }],
    });
  }
  return out;
}

// مشرف المنطقة: محل ينتظر قبوله، ودعواته المتوقفة
function supWaitTasks(admin) {
  const sid = (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
  if (!sid) return [];
  return require('./supervise').waitingFor(sid).map((p) => ({
    id: `supw:${p.id}`, icon: 'storefront', sev: 'warn',
    what: `محل «${p.name}» ينتظر قبولك مشرفاً له`, why: (d().shops[p.shopId] || {}).address || '',
    todo: 'اقبله ليصير من محلاتك، فتتابعه وتأخذ نصيبك من طلباته',
    fix: { label: 'اقبله', op: 'post', path: `/api/admin/supervise/${p.id}`, body: { accept: true }, done: 'صار من محلاتك' },
    alts: [{ label: 'اعتذر عنه', op: 'post', path: `/api/admin/supervise/${p.id}`, body: { accept: false }, confirm: 'الاعتذار عن هذا المحل؟', done: 'اعتذرت؛ يُرشَّح لغيرك' }, call(p.phone, 'اتصل بالمحل')].filter(Boolean),
  }));
}
function myInviteTasks(admin) {
  const network = require('./network');
  return Object.values(network.invites()).filter((x) => x.type === 'shop' && x.by && x.by.type === 'supervisor' && x.by.name === admin.name && !x.doneAt && (x.openedAt || x.sentAt) && Date.now() - (x.openedAt || x.sentAt) > 2 * DAY && !snoozed(x)).map((inv) => ({
    id: `inv:${inv.id}`, icon: 'hourglass_bottom', sev: 'warn',
    what: `محل «${inv.name}» لم يرتبط بعد`, why: `${inv.openedAt ? 'فتح الرابط ولم يسجّل' : 'لم يفتح الرابط'} · ${ago(inv.openedAt || inv.sentAt)}`,
    todo: 'ذكّره برسالة فيها رابطه نفسه',
    fix: { label: 'ذكّره بالواتساب', op: 'wa', url: network.view(inv).wa, mark: markPath(inv.id, 'wa'), done: 'سُجّل التذكير؛ يعود بعد يومين إن لم يرتبط' },
    alts: [{ ...call(inv.phone, 'اتصل به'), mark: markPath(inv.id, 'call') }].filter((y) => y.phone),
  }));
}

function nomineeTasks() {
  const journeys = require('./journeys');
  return Object.values(journeys.contacts()).filter((c) => c.nominated && !c.nominated.approvedAt).map((c) => ({
    id: `nom:${c.id}`, icon: 'how_to_reg', sev: 'warn',
    what: `${c.name} مرشَّح لاستلام منطقة`, why: `رشّحه ${c.nominated.by || 'المسوّق'} ${ago(c.nominated.at)}`,
    todo: 'إن كان المحل معروفاً وموثوقاً فاعتمده مشرفاً للحي',
    fix: { label: 'اعتمده', op: 'post', path: `/api/admin/journeys/${c.id}/approve`, done: 'اعتُمد واستلم المنطقة' },
    alts: [call(c.phone, 'اتصل به أولاً')].filter(Boolean),
  }));
}


// ───── كل طلب يُغلق والعميل راضٍ (طلب المالك 2026-12-10): متابعة بعد الإلغاء بسببنا، وعدم الرضا، والطلب الذي لم يُغلق
const followPath = (r, kind) => ({ path: '/api/admin/tasks/followed', body: { request: r.id, kind } });
const STUCK_AR = { arrived: 'وصل الفني ولم يبدأ', inspecting: 'في الفحص', quoted: 'ينتظر موافقة العميل على السعر', working: 'العمل جارٍ', awaiting_payment: 'ينتظر الدفع' };
// السلّم: المحل أولاً، ثم المشرف بعد مهلته، ثم المالك أخيراً (ladder.js). shop: سكرتير المحل يرى ما هو مسؤول عنه من أول لحظة
function closureTasks(admin, scope, shop = null) {
  const L = require('./ladder'); const now = Date.now(); const out = [];
  const LB = require('./lab5'); const labV = shop ? LB.isLabShop(shop) : !!(admin && admin.lab);   // كل عالم يرى طلباته فقط
  const followPath = (r, kind) => ({ path: shop ? `/api/partner/${shop.token}/followed` : '/api/admin/tasks/followed', body: { request: r.id, kind } });
  for (const r of Object.values(d().requests)) {
    if (r.followed || (labV ? !LB.isLabReq(r) : r.test)) continue;
    if (r.internal && !(admin && admin.role === 'owner')) continue;   // طلبات الفريق الداخلية: للمالك وحده
    // بداية المهمة: لحظة الإلغاء أو التقييم، وبعد يوم من الانتهاء بلا تقييم، وبعد يوم من التعثر
    const t0 = r.status === 'cancelled' ? (r.cancelledAt || r.createdAt) : r.status === 'done' ? (r.review ? r.review.at : (r.doneAt || r.createdAt) + DAY) : (r[`${r.status}At`] || r.assignedAt || r.createdAt) + DAY;
    const st = L.stage(r, t0, STUCK_AR[r.status] ? 'stuck' : 'closure', now);
    if (shop ? !(st.pt && st.pt.id === shop.id) : !(L.visible(st, admin, L.sidOf) || (admin.role === 'area' && !['shop', 'none'].includes(st.at) && scope.inScope(admin, r) && !st.supId))) continue;
    const here = shop ? '' : L.whyHere(st);
    const u = d().users[r.customerId] || {}; const w = d().workers[r.assignedWorkerId] || {};
    const who = u.name || 'عميل'; const tag = r.internal ? ' (طلب داخلي)' : '';
    const mark = followPath(r, 'x');
    const n0 = out.length;
    const done = (kind, label = 'تابعته، أغلقها') => ({ label, op: 'post', ...followPath(r, kind), done: 'سُجّلت المتابعة' });
    const callC = (kind) => u.phone ? { label: 'اتصل بالعميل', op: 'call', phone: String(u.phone), mark: followPath(r, kind), done: 'سُجّلت المتابعة' } : done(kind);
    if (r.satisfaction && !r.satisfaction.ok && now - r.satisfaction.at < 30 * DAY) {   // قال «غير راضٍ» بعد إغلاق طلبه (sat.js): أحمر عند المالك
      out.push({ id: `sad:${r.id}`, icon: 'sentiment_dissatisfied', sev: 'critical', what: `${who} غير راضٍ عن إنهاء طلب ${craftName(r.craft)}${tag}`, why: [r.closedBy ? `أغلقه ${r.closedBy.name} (${r.closedBy.role})` : null, r.satisfaction.note ? `«${String(r.satisfaction.note).slice(0, 80)}»` : null, ago(r.satisfaction.at)].filter(Boolean).join(' · '),
        todo: ['cancelled', 'expired'].includes(r.status) ? 'أعد طلبه بأولوية الآن، ثم اتصل واعتذر' : 'افتح الطلب لترى ما حدث، ثم اتصل',
        fix: ['cancelled', 'expired'].includes(r.status) ? { label: 'أعد طلبه بأولوية', op: 'post', path: shop ? `/api/partner/${shop.token}/requests/${r.id}/revive` : `/api/admin/requests/${r.id}/revive`, done: 'عاد طلبه للبحث بأولوية، وأُبلغ' } : { label: 'افتح الطلب وإجراءاته', op: 'open', go: `case:${r.id}` },
        alts: [callC('unhappy'), ['cancelled', 'expired'].includes(r.status) ? { label: 'افتح الطلب وإجراءاته', op: 'open', go: `case:${r.id}` } : null, done('unhappy', 'حُلّت مشكلته، أغلقها')].filter(Boolean) });
    } else if (false) {   // «خسرناه»: العميل يُسأل «هل أنت راضٍ؟» آلياً (sat.js)، والبطاقة تظهر فقط إن قال «غير راضٍ» (نقد 2026-12-10)
    } else if (r.status === 'done' && r.review && (Number(r.review.workerRating) <= 2 || (r.review.shopRating != null && Number(r.review.shopRating) <= 2)) && now - r.review.at < 30 * DAY) {
      const st = Math.min(Number(r.review.workerRating) || 5, r.review.shopRating != null ? Number(r.review.shopRating) : 5);
      out.push({ id: `sad:${r.id}`, icon: 'sentiment_dissatisfied', sev: 'critical', what: `${who} غير راضٍ: ★${st} على ${craftName(r.craft)}${tag}`, why: [w.name ? `الفني ${w.name}` : null, r.review.comment ? `«${String(r.review.comment).slice(0, 100)}»` : null, ago(r.review.at)].filter(Boolean).join(' · '),
        todo: 'اتصل واسمع المشكلة. إن ثبت الضرر: إصلاح مجاني من الفني، أو فني بديل، أو تعويض من حصة الفريق من ملف الإجراء', fix: callC('unhappy'),
        alts: [{ label: 'افتح ملف الإجراء للتعويض', op: 'open', go: `request:${r.id}` }, done('unhappy', 'حُلّت مشكلته، أغلقها')] });
    } else if (STUCK_AR[r.status]) {
      const since = r[`${r.status}At`] || r.assignedAt || r.createdAt;
      if (now - since < 2 * DAY) continue;   // يومه الأول للفني نفسه من سكرتيره (wr)
      out.push({ id: `open:${r.id}`, icon: 'assignment_late', sev: 'warn', what: `طلب ${who} لم يُغلق: ${STUCK_AR[r.status]}${tag}`, why: `${w.name ? `الفني ${w.name} · ` : ''}${ago(since)}`,
        todo: 'اسأل الفني: هل انتهى العمل؟ إن انتهى يغلقه من تطبيقه، وإن تعثّر فافتح ملف الإجراء',
        fix: w.phone ? { label: 'اتصل بالفني', op: 'call', phone: String(w.phone) } : { label: 'افتح الطلب', op: 'open', go: `request:${r.id}` },
        alts: [u.phone ? { label: 'اتصل بالعميل', op: 'call', phone: String(u.phone) } : null, { label: 'افتح الطلب', op: 'open', go: `request:${r.id}` }].filter(Boolean) });
    }
    void mark;
    if (out.length > n0 && here) out[out.length - 1].why = [out[out.length - 1].why, here].filter(Boolean).join(' · ');
    if (out.length > n0 && shop && st.next) out[out.length - 1].why = [out[out.length - 1].why, `إن لم تُحل تنتقل إلى ${L.LVL_AR[st.next]} بعد ${Math.ceil(st.nextInH)} ساعة`].filter(Boolean).join(' · ');
  }
  return out;
}
function followed(body, admin) {
  const r = d().requests[String(body.request || '')]; if (!r) return { error: 'الطلب غير موجود' };
  r.followed = { kind: String(body.kind || '').slice(0, 20), at: Date.now(), by: (admin && admin.name) || null };
  require('./engine').event(r, 'followed', 'تابعت الإدارة رضاك عن الطلب');
  store.save(); return { ok: true };
}

// ───── البدائل حين يعجز صاحب الدور: المحل لا يقبل فنيه، المشرف لا يقبل محلاً
function shopIgnoredTasks(admin) {
  const owner = admin.role === 'owner'; const now = Date.now();
  const sid = owner ? null : (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
  return Object.values(d().workers).filter((w) => !w.test && w.claimed && !w.verified && !w.suspendedAt && !w.partnerRemoved && w.partnerId && now - (w.partnerSince || w.createdAt || now) > DAY).map((w) => {
    const pt0 = (d().partners || {})[w.partnerId]; const sh0 = pt0 && (d().shops || {})[pt0.shopId];
    if (owner && sh0 && sh0.supervisorId && now - (w.partnerSince || w.createdAt || now) < 2 * DAY) return null;   // السلّم: المشرف يوماً قبل المالك
    const pt = (d().partners || {})[w.partnerId]; if (!pt || pt.status !== 'active') return null;
    const sh = (d().shops || {})[pt.shopId];
    if (!owner && !(sh && sh.supervisorId === sid)) return null;
    const best = owner ? suggest(w).filter((s) => s.consent && s.account && s.partnerId !== pt.id && s.km != null && s.km <= 40)[0] : null;
    return {
      id: `shopig:${w.id}`, icon: 'engineering', sev: 'warn',
      what: `محل «${pt.name}» لم يقبل فنيه ${w.name}`, why: `ينتظر ${ago(w.partnerSince || w.createdAt)}`,
      todo: owner ? (best ? `المحل لا يرد: انقل الفني إلى ${best.name} ليبدأ العمل` : 'المحل لا يرد: اتصل به، وإلا ابحث للفني عن محل') : 'ذكّر صاحب المحل أن يقبله من لوحته',
      fix: best ? { label: `انقله إلى ${best.name}`, op: 'post', path: `/api/admin/control/worker/${w.id}`, body: { action: 'transfer', kind: 'shop', to: best.partnerId }, confirm: `نقل ${w.name} من ${pt.name} إلى ${best.name}؟`, done: `أُرسل طلب القبول إلى ${best.name}` } : call(pt.phone, 'اتصل بالمحل') || call(w.phone, 'اتصل بالفني'),
      alts: [call(pt.phone, 'اتصل بالمحل'), call(w.phone, 'اتصل بالفني')].filter((a) => a && (!best || true)),
    };
  }).filter((t) => t && t.fix);
}
function supIgnoredTasks() {
  const sv = require('./supervise'); const now = Date.now();
  return Object.values(d().partners || {}).filter((p) => !p.test && p.status === 'active').map((p) => {
    const sh = (d().shops || {})[p.shopId]; if (!sh || !sh.supPending || now - sh.supPending.at < 2 * DAY) return null;
    const cur = sv.supName ? sv.supName(sh.supPending.id) : null;
    const next = sv.near(sh).filter((x) => x.id !== sh.supPending.id)[0];
    return {
      id: `supig:${p.id}`, icon: 'supervisor_account', sev: 'warn',
      what: `المشرف ${cur || ''} لم يقبل محل «${p.name}»`.replace('  ', ' '), why: `ينتظر ${ago(sh.supPending.at)}`,
      todo: next ? `أسنده لمشرف آخر: ${next.name} على ${next.km} كم` : 'لا مشرف آخر قريب: ادعُ محلاً معروفاً في حيّه ليكون مشرفه',
      fix: next ? { label: `أسنده إلى ${next.name}`, op: 'post', path: `/api/admin/supervise/${p.id}`, body: { staffId: next.id }, done: `أُرسل إلى ${next.name}` } : { label: 'اختر مشرفاً للمنطقة', op: 'open', go: 'areas' },
      alts: [call(p.phone, 'اتصل بالمحل')].filter(Boolean),
    };
  }).filter(Boolean);
}

// ───── الترشيح كلٌّ بمستواه: المالك يرشّح المشرفين، والمشرف المحلات، والمحل الفنيين

// ───── ملاحق التوظيف (أمر المالك 2026-12-12): التطبيق هو من يلاحق، لا المالك يدوياً.
// فجوات التغطية تصعد بسلّم الصلاحيات حتى تُسدّ: محل بلا فنيين ← يتابعه مشرفه ← ثم المالك؛ دعوة عالقة ← داعيها ← ثم من فوقه.
const GAP_H = [24, 72];   // ساعات حتى يراها المشرف، ثم المالك
function recruitChaseTasks(admin) {
  const owner = admin.role === 'owner'; const now = Date.now(); const H = 3600e3; const out = [];
  const sid = owner ? null : (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
  const network = require('./network');
  const see = (hoursOld, hasSup, mine) => (owner ? hoursOld >= GAP_H[1] || (!hasSup && hoursOld >= GAP_H[0]) : mine && hoursOld >= GAP_H[0]);
  // 1) محل بلا فنيين
  for (const pt of Object.values(d().partners || {}).filter((x) => !x.test && x.status === 'active')) {
    const sh = (d().shops || {})[pt.shopId]; if (!sh) continue;
    if (Object.values(d().workers).some((w) => w.partnerId === pt.id && !w.partnerRemoved && !w.suspendedAt)) continue;
    if (Object.values(network.invites()).some((i) => i.type === 'worker' && !i.doneAt && ((i.by || {}).id === pt.id || i.shopPartnerId === pt.id) && now - (i.sentAt || i.createdAt) < 48 * H)) continue;   // دعا فعلاً وينتظر
    const t0 = pt.createdAt || pt.at || sh.createdAt || sh.at; if (!t0) continue;
    const age = (now - t0) / H; if (!see(age, !!sh.supervisorId, sh.supervisorId === sid)) continue;
    const txt = `السلام عليكم، محل ${pt.name} على معلم بلا فنيين بعد، والعملاء حولك ينتظرون. أضف فنياً من تطبيقك (أضف فنيين) ليصله الطلب.`;
    out.push({ id: `gap:shop:${pt.id}`, icon: 'storefront', sev: age >= GAP_H[1] ? 'critical' : 'warn', what: `محل «${pt.name}» بلا فنيين`, why: `${ago(t0)} على انضمامه ولم يضف فنياً${sh.supervisorId && owner ? ' · لم يتابعه مشرفه' : ''}`,
      todo: 'ذكّره أن يضيف فنياً من محله: العميل يطلب فلا يجد من يخدمه', fix: sh.phone ? { ...call(sh.phone, 'اتصل بالمحل'), why: txt } : { label: 'افتح المحلات', op: 'open', go: 'shops' },
      alts: sh.phone ? [{ label: 'انسخ رسالة التذكير', op: 'wa', url: `https://wa.me/${String(sh.phone).replace(/\D/g, '')}?text=${encodeURIComponent(txt)}`, done: 'افتح الواتساب وأرسلها بيدك' }] : [] });
  }
  // 2) دعوة فني عالقة من محل: يتابعها مشرف المحل بعد 48 ساعة، والمالك بعد 96
  for (const inv of Object.values(network.invites()).filter((i) => i.type === 'worker' && i.by && i.by.type === 'shop' && !i.doneAt && !/\(تجربة\)/.test(i.name) && !snoozed(i))) {
    const t0 = inv.boundAt || inv.openedAt || inv.sentAt; if (!t0) continue; const age = (now - t0) / H;
    const pt = (d().partners || {})[inv.by.id]; const sh = pt && (d().shops || {})[pt.shopId];
    if (!(owner ? age >= 96 || (sh && !sh.supervisorId && age >= 48) : sh && sh.supervisorId === sid && age >= 48)) continue;
    const v = network.view(inv);
    out.push({ id: `gapw:${inv.id}`, icon: 'hourglass_bottom', sev: 'warn', what: `فني «${inv.name}» دعاه محل «${(inv.by || {}).name}» ولم ينضم`, why: `${inv.boundAt ? 'سجّل ولم يكمل' : inv.openedAt ? 'فتح الرابط ولم يسجّل' : 'لم يفتح الرابط'} · ${ago(t0)}`,
      todo: v.stg && v.stg.next ? `المرحلة التالية: أرسل ${v.stg.next.label}` : `${(v.stg || {}).wait || 'ذكّره'}: ذكّره أو اتصل بالمحل ليتابعه`, fix: stageFix(inv, v),
      alts: [call(inv.phone, 'اتصل بالفني') && { ...call(inv.phone, 'اتصل بالفني'), mark: markPath(inv.id, 'call') }, sh && sh.phone && call(sh.phone, 'اتصل بالمحل')].filter(Boolean) });
  }
  // 3) المالك فقط: مشرف بلا محلات، ودعوة محل عالقة عند مشرفه
  if (owner) {
    for (const [h, st] of Object.entries(d().staff || {}).filter(([, x]) => x.role === 'area' && !x.test && !x.suspended && x.at && now - x.at >= GAP_H[1] * H)) {
      const id = h.slice(0, 10);
      if (Object.values(d().shops || {}).some((x) => x.supervisorId === id) || Object.values(network.invites()).some((i) => i.type === 'shop' && i.by && i.by.id === id && !i.doneAt)) continue;
      out.push({ id: `gap:sup:${id}`, icon: 'supervisor_account', sev: 'warn', what: `المشرف ${st.name} لم يرشّح أي محل`, why: `${ago(st.at)} على انضمامه ولا محل تحته ولا دعوة`, todo: 'اتصل به وذكّره: عمله الأول أن يضيف محلات حيّه', fix: st.phone ? call(st.phone, 'اتصل بالمشرف') : { label: 'افتح المشرفين', op: 'open', go: 'areas' }, alts: [] });
    }
    for (const inv of Object.values(network.invites()).filter((i) => i.type === 'shop' && i.by && i.by.type === 'supervisor' && !i.doneAt && !/\(تجربة\)/.test(i.name) && !snoozed(i))) {
      const t0 = inv.boundAt || inv.openedAt || inv.sentAt; if (!t0 || (now - t0) / H < 96) continue;
      out.push({ id: `gaps:${inv.id}`, icon: 'hourglass_bottom', sev: 'warn', what: `محل «${inv.name}» دعاه المشرف ${inv.by.name} ولم يرتبط`, why: `${inv.openedAt ? 'فتح الرابط ولم يسجّل' : 'لم يفتح الرابط'} · ${ago(t0)} · لم يتابعه المشرف`, todo: 'ذكّر المشرف أن يتابع محله، أو ذكّر المحل مباشرة',
        fix: stageFix(inv, network.view(inv)), alts: [call(inv.phone, 'اتصل بالمحل')].filter(Boolean) });
    }
  }
  return out;
}

function supRecruitTasks(admin, scope) {
  const now = Date.now();
  // المنتظر الآن له مهمته المستقلة، فلا يُعدّ هنا مرتين (نقد 2026-12-11): هنا من فاتهم الفني فقط
  const need = Object.values(d().requests).filter((r) => !r.test && !r.internal && scope.inScope(admin, r) && now - r.createdAt < 7 * DAY && r.status === 'cancelled' && r.cancelReason === 'too_slow');
  if (!need.length) return [];
  const crafts = [...new Set(need.map((r) => craftName(r.craft)))];
  return [{ id: `suprec:${crafts.join(',')}`, icon: 'storefront', sev: 'warn', what: `${need.length} ${need.length === 1 ? 'عميل ألغى' : 'عملاء ألغوا'} هذا الأسبوع لأنه لم يجد فنياً`, why: `${crafts.join('، ')} · المشرف يرشّح المحلات، والمحل يرشّح الفنيين`,
    todo: `رشّح محل ${crafts[0]} له فنيون من حيّك؛ يصله الطلب القادم`, fix: { label: 'أضف محلاً', op: 'open', go: 'addshop' }, alts: [] }];
}

// ───── سكرتير المحل: فنيه المنتظر، بلاغاته، رسائل عملائه، وترشيح فنيين
/** بعد المبرر: من جمّد يقرّر بضغطة */
function holdDecision(w, base, kind) {
  const r = d().requests[w.hold.request]; const waiting = r && ['open', 'searching', 'waiting'].includes(r.status) && !r.assignedWorkerId && Number(r.price) > 0;
  const path = kind === 'shop' ? `${base}/workers/${w.id}` : `/api/admin/workers/${w.id}`;
  return { id: `hold:${w.id}`, icon: 'gavel', sev: 'warn', what: `${w.name} برّر تأخره`, why: `«${w.hold.justified.text}» · جمّده ${(w.hold.by || {}).name || ''}`,
    todo: 'قرّر: أعده للعمل، أو أبقه مجمّداً',
    fix: waiting ? { label: `أعده وأرسله للطلب`, op: 'post', path: `${path}/resend`, done: `عاد ${w.name} وأُرسل للطلب` } : { label: 'أعده للعمل', op: 'post', path: `${path}/release`, done: `عاد ${w.name} للعمل` },
    alts: [waiting ? { label: 'أعده للعمل فقط', op: 'post', path: `${path}/release`, done: `عاد ${w.name} للعمل` } : null, { label: 'أبقه مجمّداً', op: 'post', path: `${path}/keep`, confirm: `يبقى ${w.name} بلا طلبات. متأكد؟`, done: 'بقي مجمّداً' }].filter(Boolean) };
}

const TCAT = () => require('./tickets').CATS;
/** بلاغ عند المحل: القرار زر، والاتصال آخراً (قرار المالك 2026-12-10) */
function shopTicket(t, w, pt, base, team) {
  const r = d().requests[t.requestId] || {}; const u = d().users[r.customerId] || {}; const price = Number(r.price) || 0;
  const act = (a, label, extra = {}) => ({ label, op: 'post', path: `${base}/tickets/${t.id}/act`, body: { a, ...(extra.body || {}) }, ...(extra.confirm ? { confirm: extra.confirm } : {}), done: extra.done || 'تم' });
  const due = t.dueAt ? `المهلة ${t.dueAt > Date.now() ? 'بعد ' + ago(2 * Date.now() - t.dueAt).replace('منذ ', '') : 'انتهت'}` : null;
  if (t.reporter !== 'customer') {
    const said = t.customerAnswer ? t.customerAnswer.text : null; const paidSaid = said && /^دفعت/.test(said);
    const yes = act('confirm', t.category === 'unpaid' ? 'تأكدت: لم يدفع' : 'تأكدت: البلاغ صحيح', { done: 'رُفع بإثباتك' });
    const no = act('dismiss', t.category === 'unpaid' ? 'دفع فعلاً، أغلقه' : 'لا يثبت، أغلقه', { confirm: 'يُغلق بلاغ فنيك. متأكد؟', done: 'أُغلق البلاغ' });
    return { id: `stk:${t.id}`, icon: 'flag', sev: 'critical', what: `بلاغ من فنيك ${w.name || ''}: ${TCAT().worker[t.category] || 'بلاغ'}`,
      why: [t.text ? `«${String(t.text).slice(0, 100)}»` : null, said ? `العميل: «${said}»` : 'العميل لم يجب بعد', due].filter(Boolean).join(' · '),
      todo: paidSaid ? 'العميل يقول إنه دفع: تحقق من فنيك ثم قرّر' : 'تحقق من فنيك ثم قرّر بضغطة', fix: paidSaid ? no : yes, alts: [paidSaid ? yes : no, call(w.phone, `اتصل بـ${w.name || 'الفني'}`)].filter(Boolean) };
  }
  const alt = team.find((x) => x.id !== t.workerId && x.verified && x.claimed && !x.paused && !x.suspendedAt && !x.hold && x.craft === r.craft);
  const rep = t.workerReply ? t.workerReply.text : null; const admits = rep && /^حدث وأتحمله/.test(rep); const denies = rep && /^لم يحدث/.test(rep);
  const redo = !t.noSame ? act('redo_same', t.category === 'damage' ? `${w.name || 'الفني'} يصلح الضرر مجاناً` : `${w.name || 'الفني'} يصلح مجاناً`, { done: 'وصل الفني طلب الإصلاح' }) : null;
  const rv = (k, lb) => !t.noSame ? act('redo_same', `حدّد زيارة أخرى: ${lb}`, { body: { slot: k }, done: `حُدّد موعد الزيارة: ${lb}` }) : null;
  const rvAm = rv('tm_am', 'غداً صباحاً ٩'), rvPm = rv('tm_pm', 'غداً مساءً ٥');
  const sub = alt ? act('replacement', `فني جديد يكمل العمل: ${alt.name} (يُوقف الفني الأول)`, { body: { workerId: alt.id }, done: `أُرسل ${alt.name}` }) : null;
  const full = price > 0 ? act('refund_full', `استرجع للعميل كامل المبلغ ${price} ريال`, { confirm: `يُسترجع ${price} ريال للعميل، ويُقسَّم: 50% الفني، 30% المحل، 20% المشرف${price > Math.min(Number(process.env.CLAIM_CAP || 200), price) ? '. فوق السقف: يقرّه المالك' : ''}. متأكد؟`, done: 'سُجّل الاسترجاع' }) : null;
  const half = price > 1 ? act('refund_half', `عوّضه نصف المبلغ ${Math.round(price / 2)} ريال`, { confirm: 'يُقسَّم التعويض: 50% الفني، 30% المحل، 20% المشرف. متأكد؟', done: 'سُجّل التعويض' }) : null;
  const deny = act('deny', 'لا يثبت، ارفعه للمشرف', { confirm: 'يصعد البلاغ للتحقق ولا يُغلق. متأكد؟', done: 'رُفع للتحقق' });
  const askPh = !t.photoAsk && !t.photoSent ? act('ask_photos', 'اطلب من العميل صوراً للمشكلة', { done: 'طُلبت الصور من العميل' }) : null;
  const order0 = t.category === 'no_show' ? [sub, full, redo, rvAm, rvPm, half, deny] : denies ? [redo, rvAm, rvPm, sub, deny, half, full] : [redo, rvAm, rvPm, sub, full, half, deny];
  const order = (askPh ? [askPh] : []).concat(order0);
  const [fix, ...rest] = order.filter(Boolean);
  return { id: `stk:${t.id}`, icon: 'flag', sev: 'critical', what: `${u.name || 'عميل'} يشكو فنيك ${w.name || ''}: ${TCAT().customer[t.category] || 'بلاغ'}`,
    why: [t.text ? `«${String(t.text).slice(0, 100)}»` : null, t.photos ? `${t.photos} صورة في ملف الطلب` : null, rep ? `ردّ الفني: «${rep}»` : 'الفني لم يرد بعد', due].filter(Boolean).join(' · '),
    todo: admits ? 'الفني أقرّ بالخطأ: أصلحه مجاناً أو عوّض' : t.noSame ? 'العميل لا يريد الفني نفسه: أرسل بديلاً أو عوّض' : 'قرّر قبل المهلة بضغطة',
    fix, alts: [...rest, call(u.phone, 'اتصل بالعميل')].filter(Boolean) };
}

/** المال عند المحل بضغطة (2026-12-10) */
function shopMoney(pt, base, team) {
  const col = require('./collection'); const inv = require('./invoices'); const out = [];
  for (const w of team) {
    const s = col.stageOf(w); if (!s || s.covered || s.stage === 'worker') continue;
    const left = Math.round((s.amount - s.pending) * 100) / 100;
    out.push({ id: `scol:${w.id}`, icon: 'payments', sev: 'critical', what: `فنيّك ${w.name} لم يسدد فاتورته: ${left} ريال`, why: `مضى موعدها ${plural(s.days + 1, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')} · استقباله للطلبات متوقف حتى يسدد`,
      todo: 'إن سلّمك المبلغ فسجّله بضغطة وحوّله للإدارة؛ وإلا ذكّره',
      fix: { label: `استلمت ${left} ريال منه نقداً`, op: 'post', path: `${base}/workers/${w.id}/cash`, confirm: `تسجيل أنك استلمت ${left} ريال من ${w.name}؟ حوّلها لحساب الإدارة، ويعود استقباله فوراً`, done: 'سُجّل، ويعود استقباله' },
      alts: [w.phone ? { label: 'ذكّره برسالة', op: 'wa', url: `https://wa.me/${w.phone}?text=${encodeURIComponent(col.message(w, left))}` } : null, call(w.phone, `اتصل بـ${w.name}`)].filter(Boolean) });
  }
  for (const c of (d().commissions || []).filter((x) => inv.disputed(x) && team.some((w) => w.id === x.workerId) && inv.disputeStage(x) === 'shop')) {
    const w = team.find((x) => x.id === c.workerId); const r = d().requests[c.requestId] || {}; const u = d().users[r.customerId] || {};
    out.push({ id: `sdsp:${c.id}`, icon: 'gavel', sev: 'warn', what: `${w.name} يعترض على عمولة ${c.amount} ريال`, why: `طلب ${u.name || 'عميل'} · ${craftName(r.craft)} ${r.price || 0} ريال · «${c.dispute.label}${c.dispute.text ? ': ' + c.dispute.text : ''}»`,
      todo: 'إن كان محقاً احذفها، وإلا فهي ثابتة. بعد يومين تصعد للمشرف',
      fix: { label: 'صحيح، احذف العمولة', op: 'post', path: `${base}/commissions/${c.id}/void`, confirm: 'تُحذف عمولة هذا الطلب وحصتك وحصة المشرف عنه. متأكد؟', done: 'حُذفت العمولة' },
      alts: [{ label: 'العمولة ثابتة', op: 'post', path: `${base}/commissions/${c.id}/keep`, done: 'رُدّ الاعتراض' }, { label: 'اطّلع على الطلب', op: 'open', go: `case:${c.requestId}` }] });
  }
  const paid = (d().ledger || []).filter((e) => e.partnerId === pt.id && e.status === 'paid' && !e.ack);
  if (paid.length) {
    const sum = Math.round(paid.reduce((a, e) => a + e.share, 0) * 100) / 100;
    out.push({ id: `sack:${pt.id}`, icon: 'savings', sev: 'warn', what: `صُرفت لك حصة ${sum} ريال`, why: `عن ${paid.length} ${paid.length === 1 ? 'طلب' : 'طلبات'}`, todo: 'هل وصلت لحسابك؟',
      fix: { label: 'وصلتني', op: 'post', path: `${base}/payout/got`, done: 'شكراً' }, alts: [{ label: 'لم تصلني', op: 'post', path: `${base}/payout/missing`, confirm: 'يصل المالك أنها لم تصلك. متأكد؟', done: 'أُبلغ المالك' }] });
  }
  return out;
}

function forShop(pt) {
  const base = `/api/partner/${pt.token}`; const now = Date.now(); const out = [];
  const LB = require('./lab5'); const labP = LB.isLabShop(pt); const inW = (r) => (labP ? LB.isLabReq(r) : !r.test);
  const team = Object.values(d().workers).filter((w) => w.partnerId === pt.id && (!w.test || labP) && !w.partnerRemoved);
  for (const w of team.filter((w) => w.claimed && !w.verified && !w.suspendedAt)) out.push({
    id: `sw:${w.id}`, icon: 'engineering', sev: 'critical', what: `${w.name} يريد الانضمام لفريقك`, why: `${craftName(w.craft)} · ${ago(w.partnerSince || w.createdAt)}`,
    todo: 'إن كان يعمل معك فاقبله ليبدأ استقبال الطلبات باسم محلك',
    fix: { label: 'اقبله', op: 'post', path: `${base}/workers/${w.id}/approve`, done: `صار ${w.name} من فريقك` },
    alts: [{ label: 'لا أعرفه، ارفضه', op: 'post', path: `${base}/workers/${w.id}/reject`, confirm: `رفض ${w.name}؟`, done: 'رُفض' }, call(w.phone, 'اتصل به')].filter(Boolean) });
  for (const t of Object.values(require('./tickets').all()).filter((t) => t.partnerId === pt.id && t.status === 'open_supervisor')) {
    const w = d().workers[t.workerId] || {};
    out.push(shopTicket(t, w, pt, base, team)); continue;
    out.push({ id: `stk:${t.id}`, icon: 'flag', sev: 'critical', what: `بلاغ على فنيك ${w.name || ''}`, why: [t.text ? `«${String(t.text).slice(0, 100)}»` : null, t.dueAt ? `المهلة تنتهي ${t.dueAt > now ? 'بعد ' + ago(2 * now - t.dueAt).replace('منذ ', '') : 'الآن'}` : null].filter(Boolean).join(' · '),
      todo: 'قرّر قبل المهلة: إصلاح مجاني من الفني نفسه، أو فني بديل من فريقك، أو تعويض', fix: { label: 'افتح البلاغ وقرّر', op: 'open', go: 'tickets' }, alts: [call(w.phone, 'اتصل بالفني')].filter(Boolean) });
  }
  for (const th of Object.values(d().support || {}).filter((t) => t.partnerId === pt.id && t.unread > 0)) {
    const last = (th.messages || []).filter((m) => m.from !== 'admin').slice(-1)[0];
    out.push({ id: `ssup:${th.userId}`, icon: 'forum', sev: 'warn', what: `${th.name || 'عميل'} كتب لك`, why: last && last.text ? `«${String(last.text).slice(0, 100)}»` : '',
      todo: 'ردّ عليه الآن', fix: { label: 'أرسل الرد', op: 'reply', path: `${base}/support/${th.userId}`, quick: ['وعليكم السلام، تفضل', 'نتابع طلبك الآن'], done: 'أُرسل ردّك' }, alts: [] });
  }
  {
    const L = require('./ladder');
    const wait = Object.values(d().requests).filter((r) => inW(r) && ['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId);
    for (const r of wait) {
      const p = L.people(r); if (!p.pt || p.pt.id !== pt.id) continue;
      const mine = freeTeam(pt, r);
      const top = mine[0];
      const dropped = (r.dropped || []).length && (r.dropped[r.dropped.length - 1] || {}).workerId;
      const wasMine = dropped && team.some((w) => w.id === dropped);
      const hb = wasMine ? holdBtn(r, base) : null;
      out.push({ id: `swait:${r.id}`, icon: 'assignment_late', sev: 'critical',
        what: `عميل ينتظر ${craftName(r.craft)}${p.district ? ` في حي ${p.district.name}` : ''}`,
        why: [wasMine ? 'سُحب الطلب من فنيك: أرسل بديلاً' : null, p.ptActing ? `أنت المسؤول بالنيابة${p.ptKm != null ? ` (على ${p.ptKm} كم)` : ''} حتى يُعيَّن محل للحي` : 'أنت المحل المسؤول', ago(r.createdAt)].filter(Boolean).join(' · '),
        todo: top ? `أرسل ${top.name}؛ يُبلَّغ العميل بالاعتذار تلقائياً` : `لا فني متاح في فريقك لهذه الحرفة: رشّح فنياً${hb ? '، وجمّد المتأخر حتى يبرر' : ''}`,
        fix: top ? sendBtn(r, top, base) : hb && Date.now() - ((r.dropped || []).slice(-1)[0] || {}).at > 6 * 3600e3 ? hb : { label: 'رشّح فنياً لفريقك', op: 'open', go: 'addworker' },
        alts: [...mine.slice(1, 3).map((w) => sendBtn(r, w, base)), hb, !top && hb ? { label: 'رشّح فنياً لفريقك', op: 'open', go: 'addworker' } : null, ...(top ? [call(top.phone, `اتصل بـ${top.name}`)] : [])].filter((x, i, a) => x && a.findIndex((y) => y && y.label === x.label) === i) });
      { const t = out[out.length - 1]; t.alts = t.alts.filter((a) => a.label !== t.fix.label); }
    }
  }
  for (const w of team.filter((x) => x.hold && x.hold.justified && !x.hold.kept)) out.push(holdDecision(w, base, 'shop'));
  shopMoney(pt, base, team).forEach((t) => out.push(t));
  closureTasks(null, null, pt).forEach((t) => out.push(t));   // رضا عملاء فنييه: المحل أول من يتصل
  const live = team.filter((w) => w.verified && !w.suspendedAt);
  const sh = (d().shops || {})[pt.shopId];
  const missed = sh && sh.lat != null ? Object.values(d().requests).filter((r) => inW(r) && now - r.createdAt < 7 * DAY && r.craft === sh.craft && require('./geo').km(r, sh) <= 15 && ((r.status === 'cancelled' && r.cancelReason === 'too_slow') || (['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId))).length : 0;
  if (!out.some((x) => x.id.startsWith('swait:')) && (!live.length || (missed && live.length < 3))) out.push({ id: `srec:${pt.id}`, icon: 'person_add_alt_1', sev: live.length ? 'info' : 'warn',
    what: live.length ? (missed === 1 ? 'عميل قرب محلك لم يجد فنياً هذا الأسبوع' : `${missed} عملاء قرب محلك لم يجدوا فنياً هذا الأسبوع`) : 'محلك بلا فني يستقبل الطلبات',
    why: `فريقك الآن: ${live.length} ${live.length === 1 ? 'فني' : 'فنيين'}`, todo: 'أضف فنياً يعمل معك: نرسل له رابطاً، ويصير من فريقك حين يقبل', fix: { label: 'أضف فنياً', op: 'open', go: 'addworker' }, alts: [] });
  // ملاحقة التوظيف (2026-12-12): محل بلا فنيين يُلاحَق من أول يوم، وفنيّ دعاه ولم ينضم يُذكَّر بعد يوم
  if (!labP && !team.length && !out.some((x) => x.id === `srec:${pt.id}`)) out.push({ id: `sgap:${pt.id}`, icon: 'person_add_alt_1', sev: 'critical', what: 'لا فنيين في محلك بعد', why: 'العميل يطلب قربك فلا يجد من يخدمه', todo: 'أضف أول فني: اسمه وجواله، ويصله رابطه', fix: { label: 'أضف فنياً', op: 'open', go: 'addworker' }, alts: [] });
  if (!labP) for (const inv of Object.values(require('./network').invites()).filter((i) => i.type === 'worker' && !i.doneAt && ((i.by || {}).id === pt.id || i.shopPartnerId === pt.id) && !snoozed(i) && now - (i.boundAt || i.openedAt || i.sentAt || now) > DAY)) {
    out.push({ id: `sinv:${inv.id}`, icon: 'hourglass_bottom', sev: 'warn', what: `فني «${inv.name}» لم ينضم بعد`, why: `${inv.boundAt ? 'سجّل ولم يكمل' : inv.openedAt ? 'فتح الرابط ولم يسجّل' : 'لم يفتح الرابط'} · ${ago(inv.boundAt || inv.openedAt || inv.sentAt)}`, todo: 'أرسل له الرسالة التالية بحسب مرحلته',
      fix: (() => { const v = require('./network').view(inv); const nx = (v.stg || {}).next; const f = stageFix(inv, v); return { ...f, mark: { path: `${base}/invites/${inv.id}/sent`, body: nx ? { kind: nx.kind } : {} } }; })(), alts: [call(inv.phone, 'اتصل به')].filter(Boolean) });
  }
  return out;
}

// ───── سكرتير الفني: طلبه الجاري، الاستقبال، محله، هويته، عمولته
const NEXT_AR = { assigned: 'تحرّك للعميل واضغط «في الطريق»', enroute: 'عند الوصول أدخل رمز العميل', arrived: 'ابدأ الفحص', inspecting: 'أرسل السعر للعميل', quoted: 'انتظر موافقة العميل أو اتصل به', working: 'أنهِ العمل واطلب الدفع', awaiting_payment: 'استلم المبلغ وأكّد الدفع' };
function forWorker(w) {
  const out = []; const now = Date.now();
  for (const t of Object.values(require('./tickets').all()).filter((x) => x.workerId === w.id && x.reporter === 'customer' && !x.workerReply && require('./tickets').OPEN.includes(x.status))) {
    const r = d().requests[t.requestId] || {}; const u = d().users[r.customerId] || {};
    out.push({ id: `wtk:${t.id}`, icon: 'flag', sev: 'critical', what: `${u.name || 'العميل'} أبلغ عن عملك: ${TCAT().customer[t.category] || 'بلاغ'}`,
      why: [t.text ? `«${String(t.text).slice(0, 100)}»` : null, 'ردّك يصل محلك قبل قراره'].filter(Boolean).join(' · '), todo: 'اختر ردّك، أو اكتبه في «أخرى»',
      fix: { label: 'أرسل ردّي', op: 'reply', path: `/api/worker/requests/${t.requestId}/treply`, quick: ['لم يحدث', 'حدث وأتحمله، أصلحه مجاناً', 'حدث بغير تقصير مني'], hint: 'أخرى: اكتب ردّك', done: 'وصل ردّك لمحلك' }, alts: [] });
  }
  { // سُحب منه طلب أو جُمّد: يكتب سببه بضغطة (اختيار جاهز) أو يكتبه
    const owe = Object.values(d().requests).filter((r) => ((r.dropped || []).some((x) => x.workerId === w.id && now - x.at < 3 * DAY) || (w.hold && w.hold.request === r.id)) && !((r.justify || {})[w.id]));
    for (const r of owe) {
      const u = d().users[r.customerId] || {};
      out.push({ id: `wjust:${r.id}`, icon: 'help_outline', sev: 'critical',
        what: w.hold && w.hold.request === r.id ? 'استقبالك موقوف: اكتب سبب تأخرك' : `سُحب منك طلب ${u.name || 'العميل'} لتأخرك`,
        why: `${craftName(r.craft)} · ما السبب؟ يصل محلك ومشرفك`, todo: w.hold && w.hold.request === r.id ? 'اختر السبب، أو اكتبه في «أخرى»؛ يعود استقبالك بقرار من جمّدك' : 'اختر السبب، أو اكتبه في «أخرى»؛ إن لم تكتبه خلال 6 ساعات قد يتوقف استقبالك',
        fix: { label: 'أرسل السبب', op: 'reply', path: `/api/worker/requests/${r.id}/justify`, quick: ['تعطلت سيارتي', 'ظرف عائلي طارئ', 'لم يصلني تنبيه', 'قبلت بالخطأ ولم أستطع', 'العميل طلب التأجيل'], hint: 'أخرى: اكتب السبب', done: 'وصل سببك' }, alts: [] });
    }
  }
  const act = Object.values(d().requests).filter((r) => r.assignedWorkerId === w.id && NEXT_AR[r.status]).sort((a, b) => a.createdAt - b.createdAt);
  for (const r of act) { const u = d().users[r.customerId] || {}; out.push({ id: `wr:${r.id}`, icon: 'assignment_late', sev: 'critical', what: `طلب ${u.name || 'العميل'}: ${craftName(r.craft)}`, why: ago(r.assignedAt || r.createdAt), todo: NEXT_AR[r.status], fix: { label: 'افتح الطلب', op: 'open', go: `request:${r.id}` }, alts: [call(u.phone, 'اتصل بالعميل')].filter(Boolean) }); }
  const pt = w.partnerId && (d().partners || {})[w.partnerId];
  if (!w.verified && w.claimed && pt && !w.partnerRemoved) out.push({ id: `wshop:${w.id}`, icon: 'storefront', sev: 'warn', what: `محل «${pt.name}» لم يقبلك بعد`, why: ago(w.partnerSince || w.createdAt), todo: 'اطلب من صاحب المحل قبولك من لوحته', fix: call(pt.phone, 'اتصل بالمحل') || { label: 'انتظر', op: 'skip' }, alts: [] });
  if (w.verified && !w.online && !act.length && !w.paused && !w.suspendedAt) out.push({ id: `won:${w.id}`, icon: 'power_settings_new', sev: 'info', what: 'استقبال الطلبات متوقف', why: w.hold ? 'أُوقف لتأخرك حتى تبرر' : 'أنت أطفأته؛ لا تصلك طلبات حتى تشغّله', todo: 'شغّله لتصلك طلبات حيّك', fix: { label: 'شغّل الاستقبال', op: 'open', go: 'online' }, alts: [] });
  const staffW = (() => { const u = d().users[w.userId] || {}; return !!u.email && [...String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()), ...(d().ownerEmails || [])].includes(String(u.email).toLowerCase()); })();   // حساب المالك كفني: لا يُطلب منه توثيق (نقد 2026-12-11)
  if (!staffW && w.verified && (!w.idStatus || w.idStatus === 'rejected')) out.push({ id: `wid:${w.id}`, icon: 'badge', sev: 'info', what: w.idStatus === 'rejected' ? 'صورة هويتك تحتاج إعادة رفع' : 'وثّق هويتك', why: w.idNote || '', todo: 'صوّر هويتك بوضوح؛ العملاء يثقون بالفني الموثّق', fix: { label: 'ارفع الهوية', op: 'open', go: 'identity' }, alts: [] });
  const s = require('./collection').stageOf(w, now);
  for (const f of require('./invoices').forWorker(w, now).filter((x) => x.closed && x.due > 0)) {
    const late = f.status === 'overdue';
    out.push({ id: `winv:${f.period}`, icon: 'receipt_long', sev: late ? 'critical' : 'warn', what: `فاتورة ${f.label}: ${f.due} ريال`,
      why: `${f.no} · ${f.orders} ${f.orders === 1 ? 'طلب' : 'طلبات'}${f.disputed ? ` · ${f.disputed} ريال قيد الاعتراض` : ''}${late ? ' · مضى موعدها فتوقف استقبالك' : ` · آخر موعد نهاية يوم ${require('./invoices').DUE_DAY}`}`,
      todo: s && s.covered ? 'رفعت إيصالاً يغطيها، ننتظر تأكيد الإدارة' : 'حوّل المبلغ وارفع الإيصال، أو اعترض على طلب فيها',
      fix: { label: 'حوّلت، أرفق الإيصال', op: 'open', go: 'collect' },
      alts: [...(d().commissions || []).filter((c) => c.workerId === w.id && c.status === 'due' && !c.dispute && require('./invoices').periodOf(c.at || 0) === f.period).slice(0, 3).map((c) => { const r = d().requests[c.requestId] || {}; const u = d().users[r.customerId] || {};
        return { label: `لم أستلم مبلغ طلب ${u.name || 'العميل'} (${r.price || 0} ريال)`, op: 'post', path: `/api/worker/commissions/${c.id}/dispute`, body: { reason: 'not_paid' }, confirm: `اعتراض على عمولة ${c.amount} ريال لأنك لم تستلم المبلغ؟ يحسمه محلك`, done: 'وصل اعتراضك لمحلك' }; }),
        { label: 'اطّلع على الفاتورة أو اعترض بسبب آخر', op: 'open', go: 'collect' }] });
  }
  void s;   // التحصيل صار بالفاتورة الشهرية (winv)
  return out;
}

// بند بلا تفكيك خاص: مهمة واحدة تفتح شاشته
const TODO = { field: 'المرشح التالي ينتظر خطوتك: افتحه وأكمل خطوته', post: 'انشر منشور اليوم من خطة المحتوى', postlate: 'المسوّق لم ينشر: ذكّره أو انشر بنفسك', weekvideos: 'ولّد فيديوهات الأسبوع القادم', stale: 'تابع المرشح بدل المسوّق', progress: 'المرشح تقدّم: أكمل خطوته التالية', journey: 'أكمل رحلتك: أرسل دعوة المحل التالي', sup_shops: 'ذكّر المشرف بإضافة محلاته', payments: 'راجع الحوالة وأكّدها أو ارفضها', comp: 'اصرف التعويض للعميل', identities: 'راجع صورة الهوية ووثّق أو ارفض', services: 'اعتمد الخدمة أو ارفضها', newworker: 'راجع الفني الجديد ووثّقه', workers: 'وثّق الفنيين أو ارفضهم', noshop: 'اربط الفني بمحل', orphans: 'ألحق الفني بمحل', collect: 'تابع العمولة المتأخرة', tickets: 'اقرأ البلاغ واحسمه', manual: 'أرسل رسائل الواتساب بضغطة لكل محل', convos: 'افتح المحادثة وتدخّل', need_tech: 'رشّح فنياً قريباً من الحي', sup_shops: 'ذكّر المشرف بإضافة محلاته', vehicles: 'راجع صورة السيارة', linkerr: 'راجع خطأ الربط', system: 'تنبيه نظام: أخبر الدعم الفني' };
const LABEL = { field: 'افتح المرشحين', post: 'افتح المنشورات', postlate: 'افتح المنشورات', weekvideos: 'افتح المنشورات', stale: 'افتح المرشحين', progress: 'افتح المرشحين', journey: 'أكمل رحلتك', sup_shops: 'افتح المشرفين', payments: 'راجع الحوالات', comp: 'افتح التعويضات', identities: 'راجع الهويات', services: 'راجع الخدمات', newworker: 'راجع الفني', workers: 'راجع الفنيين', noshop: 'افتح الفنيين', orphans: 'افتح الفنيين', collect: 'افتح العمولات', tickets: 'افتح البلاغات', manual: 'افتح الواتساب', convos: 'افتح المحادثات', need_tech: 'افتح التوسع', sup_shops: 'افتح المشرفين', vehicles: 'افتح السيارات', linkerr: 'افتح التنبيهات', system: 'افتح التنبيهات' };
const generic = (c) => ({ id: `card:${c.key}`, icon: c.icon, sev: c.sev, what: c.count > 1 ? `${c.title} (${c.count})` : c.title, why: (c.tops || []).join(' · '), todo: TODO[c.key] || 'افتح الشاشة ونفّذ ما فيها', fix: { label: LABEL[c.key] || 'افتح', op: 'open', go: c.go }, alts: [] });

// ctx.can(method, path): صلاحية الدور على المسار (بلا /api/admin)؛ لا يُعرض لأحد زر يرفضه الخادم
// ctx.expansionInvite: رسالة دعوة غرفة التوسع (من server.js)
// «اطّلع» (طلب المالك 2026-12-10): قبل القرار يفتح الطلب كاملاً وملف كل من فيه، ثم يعود للبطاقة
function lookOf(t, owner) {
  const all = [t.fix, ...(t.alts || [])].filter(Boolean);
  const ids = [String(t.id || '').split(':').slice(1).join(':'), t.requestId, ...all.map((a) => { const m = /^(?:request|case):(.+)$/.exec(String(a.go || '')); return m && m[1]; })].filter(Boolean);
  const reqs = d().requests || {};
  const r = ids.map((x) => reqs[x]).find(Boolean);
  if (!r) return [];
  const out = [{ label: 'الطلب كاملاً', icon: 'receipt', go: `case:${r.id}` }];
  const drop = (r.dropped || [])[(r.dropped || []).length - 1];
  const wid = r.assignedWorkerId || (drop && drop.workerId);
  const w = wid && (d().workers || {})[wid];
  if (w) out.push({ label: `ملف الفني: ${w.name || 'الفني'}`, icon: 'engineering', go: `person:worker:${w.id}:${w.name || 'الفني'}` });
  const u = (d().users || {})[r.customerId];
  if (u && owner) out.push({ label: `ملف العميل: ${u.name || 'العميل'}`, icon: 'person', go: `person:customer:${u.id}:${u.name || 'العميل'}` });
  const pt = w && w.partnerId && (d().partners || {})[w.partnerId];
  if (pt) out.push({ label: `ملف المحل: ${pt.name || 'المحل'}`, icon: 'storefront', go: `person:shop:${pt.id || w.partnerId}:${pt.name || 'المحل'}` });
  const sid = pt && require('./compsplit').supervisorOf({ partnerId: w.partnerId });
  const sup = sid && Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid));
  if (sup && owner) out.push({ label: `ملف المشرف: ${sup[1].name || 'المشرف'}`, icon: 'badge', go: `person:supervisor:${sid}:${sup[1].name || 'المشرف'}` });
  return out;
}

function list(admin, scope, ctx = {}) {
  const owner = admin.role === 'owner';
  if (!['owner', 'area'].includes(admin.role)) return { items: [], total: 0 };   // المالية والمسوّق أُلغيا (قرار المالك)
  const can = ctx.can || (() => true);
  // مالك ومشرف الجوالات الخمسة (lab5.js): سلّم طلبات عالمهم التجريبي وحده، بلا أي مهمة حقيقية
  const lab = !!admin.lab; const LB = require('./lab5'); const inW = (r) => (lab ? LB.isLabReq(r) : !r.test);
  const { cards } = lab ? { cards: [{ key: 'waiting', count: 1 }] } : actions.compute(admin, scope, true);
  const al = lab ? [] : (owner || admin.role === 'area') ? alerts.compute({ ignoreSnooze: true }).filter((a) => owner || (a.requestId && scope.inScope(admin, d().requests[a.requestId]))) : [];
  const items = []; const seenReq = new Set();
  const push = (t) => { if (t && !items.some((x) => x.id === t.id)) items.push(t); };
  if (!lab) require('./cover').hireTasks(admin).forEach(push);
  try { launchTasks(admin, owner).forEach(push); } catch (e) { /* لا شيء */ }
  try { nextMsgTasks(admin, owner).forEach(push); } catch (e) { /* لا شيء */ }
  moneyTasks(admin, scope).forEach(push);   // الاعتراضات والصرف الشهري (2026-12-10)
  for (const w of Object.values(d().workers).filter((x) => x.hold && x.hold.justified && !x.hold.kept && x.hold.by && ['m', 'a'].includes(x.hold.by.side) && (!!x.test === lab))) {
    const r0 = d().requests[w.hold.request]; if (!owner && !(r0 && scope.inScope(admin, r0))) continue;
    push(holdDecision(w, '/api/admin', 'admin'));
  }   // لا خانة فارغة: من يملؤها بالنيابة ومهمة توظيف أصيلها
  const shopok = require('./shoprule');
  const pendW = () => Object.values(d().workers).filter((w) => !w.verified && (w.source === 'join' || w.claimed) && !w.test && !w.internal && !w.partnerRemoved && !w.suspendedAt);
  for (const c of cards) {
    if (c.count <= 0) continue;   // «أضف محلاً» دعوة لا مهمة
    const k = c.key;
    if (k === 'waiting') {
      const L = require('./ladder');
      const wait = Object.values(d().requests).filter((r) => inW(r) && ['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId && (owner || scope.inScope(admin, r))).sort((a, b) => a.createdAt - b.createdAt);
      for (const r of wait) {
        seenReq.add(r.id);   // السلّم: المحلات تُعرض عليها آلياً، ثم المشرف يرشّح، ثم المالك
        const st = L.stage(r, r.createdAt, 'waiting', Date.now(), true);
        if (!(L.visible(st, admin, L.sidOf) || (!owner && !st.supId && st.at !== 'none'))) continue;
        const t = roleWait(waitingTask(r), r, st, admin, owner); const h = L.whyHere(st); if (h) t.why = `${t.why} · ${h}`;
        if (!owner && st.at === 'owner') t.why = `${t.why} · صعدت إلى المالك أيضاً: من يحلّها أولاً تختفي عند الجميع`;
        push(t);
      }
    } else if (k === 'vehicles' && owner) vehicleTasks().forEach(push);
    else if (['stuck', 'dispute', 'linkerr', 'system'].includes(k)) {
      const kinds = { stuck: ['stuck', 'recruit', 'noaccept', 'idle', 'late', 'lost'], dispute: ['dispute'], linkerr: ['link'], system: ['system'] }[k];
      const L = require('./ladder');
      for (const a of al.filter((x) => kinds.includes(x.kind))) {
        if (a.requestId && seenReq.has(a.requestId) && a.kind !== 'dispute') continue;
        const r = a.requestId && d().requests[a.requestId];
        if (r && a.kind !== 'dispute') {   // السلّم: تأخر الفني تلاحقه chase.js بدرجاتها؛ والطلب بلا ترشيح بمهلة العميل المنتظر
          const cs = require('./chase').status(r);
          const lvl = ['late', 'lost', 'idle'].includes(a.kind) ? (cs ? cs.level : L.stage(r, r.assignedAt || r.createdAt, 'stuck').at) : L.stage(r, r.createdAt, 'waiting', Date.now(), true).at;
          if (owner ? lvl !== 'owner' : !['supervisor', 'owner'].includes(lvl)) continue;
        }
        push(alertTask(a));
      }
    } else if (owner && k === 'est_wait') estTasks(admin).forEach(push);
    else if (owner && k === 'sup_stalled') supInviteTasks().forEach(push);
    else if (k === 'nosup' || k === 'shops_nosup') continue;   // أقرب مشرف يغطي بالنيابة تلقائياً، والشاغر بطاقة توظيف واحدة (cover.hireTasks)
    else if (k === 'support') supportTasks(owner).forEach(push);
    else if (k === 'payments') payTasks(lab).forEach(push);
    else if (k === 'comp') compTasks().forEach(push);
    else if (owner && k === 'identities') identityTasks().forEach(push);
    else if (owner && k === 'services') serviceTasks().forEach(push);
    else if (owner && k === 'newworker') verifyTasks(pendW().filter((w) => Date.now() - (w.createdAt || 0) < 2 * DAY && shopok.shopOk(w)), true).forEach(push);
    else if (owner && k === 'workers') verifyTasks(pendW().filter((w) => Date.now() - (w.createdAt || 0) >= 2 * DAY && shopok.shopOk(w)), false).forEach(push);
    else if (owner && (k === 'noshop' || k === 'orphans')) noShopTasks(k === 'noshop' ? pendW().filter((w) => !shopok.shopOk(w)) : Object.values(d().workers).filter((w) => !w.test && !w.internal && !w.suspendedAt && (w.claimed || w.userId) && (!w.partnerId || w.partnerRemoved) && !w.estId && !pendW().includes(w))).forEach(push);
    else if (k === 'collect') collectTasks(admin).forEach(push);
    else if (k === 'tickets') ticketTasks(admin, scope).forEach(push);
    else if (owner && k === 'manual') manualTasks().forEach(push);
    else if (owner && k === 'convos') convoTasks().forEach(push);
    else if (owner && k === 'need_tech') { const r = recruitTasks(ctx); (r.length ? r : [generic(c)]).forEach(push); }
    else if (owner && k === 'nominees') nomineeTasks().forEach(push);
    else if (k === 'sup_wait') supWaitTasks(admin).forEach(push);
    else if (k === 'inv_stalled') myInviteTasks(admin).forEach(push);
    else push(generic(c));
  }
  // بعد بنود «اليوم»: البدائل حين يعجز صاحب الدور، ثم رضا العميل وإغلاق كل طلب، ثم الترشيح بمستوى الدور
  if (!lab) shopIgnoredTasks(admin).forEach(push);
  if (owner && !lab) supIgnoredTasks().forEach(push);
  const cl = closureTasks(admin, scope);
  const rank = { critical: 0, warn: 1, info: 2 };
  cl.sort((a, b) => rank[a.sev] - rank[b.sev]).forEach((t) => (t.sev === 'critical' ? items.splice(items.findIndex((x) => x.sev !== 'critical') < 0 ? items.length : items.findIndex((x) => x.sev !== 'critical'), 0, t) : push(t)));
  if (!owner && !lab) supRecruitTasks(admin, scope).forEach(push);
  if (lab && owner) payTasks(true).forEach(push);   // عالم التجربة بلا بطاقات من الواقع، لكن حوالات فنيّه تُؤكَّد من مالكه
  if (!lab) { try { recruitChaseTasks(admin).forEach(push); } catch (e) { require('./store').logErr && require('./store').logErr(e); } }   // ملاحق التوظيف
  for (const r of Object.values(d().requests).filter((x) => inW(x) && (owner || scope.inScope(admin, x)))) {   // فني سُحب منه طلب ولم يبرر 6 ساعات ولم يُجمَّد: المشرف (نقد 2026-12-11)
    const last = (r.dropped || [])[(r.dropped || []).length - 1]; if (!last || Date.now() - last.at < 6 * 3600e3 || Date.now() - last.at > 3 * DAY) continue;
    const w = d().workers[last.workerId]; const hb = w && holdBtn(r, '/api/admin'); if (!hb || (w.test && !lab)) continue;
    if (owner) { const pp = require('./ladder').people(r); if (pp.supId && !pp.supActing) continue; }   // السلّم: المشرف يجمّد، لا المالك
    const pt = w.partnerId && (d().partners || {})[w.partnerId];
    push({ id: `nojust:${r.id}`, icon: 'help_outline', sev: 'warn', what: `${w.name} لم يبرر تأخره ${ago(last.at)}`, why: `سُحب منه طلب ${craftName(r.craft)}${pt ? ` · محله ${pt.name} لم يجمّده` : ''}`,
      todo: 'جمّده حتى يكتب سببه وتقرّر؛ يعود استقباله بقرارك', fix: hb, alts: [call(w.phone, 'اتصل بالفني'), pt && call(pt.phone, `اتصل بـ${pt.name}`)].filter(Boolean) });
  }
  // حلّ «رشّح فنياً» المؤجل في التنبيهات: رسالة الترشيح الجاهزة نفسها إن وُجدت
  if (owner && items.some((t) => /^al:/.test(t.id) && t.fix.go === 'expansion')) recruitTasks(ctx).forEach(push);
  // الصلاحية: زر يرفضه الخادم لهذا الدور لا يُعرض؛ إن سقط الحل الأفضل صعد أول بديل مسموح
  const ok = (a) => {
    if (!a) return false;
    if (a.mark && !can('POST', a.mark.path.replace('/api/admin', ''))) return false;
    if (['post', 'reply'].includes(a.op)) return can('POST', a.path.replace('/api/admin', ''));
    return true;
  };
  const out = [];
  for (const t of items) {
    t.look = lookOf(t, owner);
    const alts = (t.alts || []).filter(ok);
    if (!ok(t.fix)) { if (!alts.length) continue; t.fix = alts.shift(); }
    t.alts = alts; out.push(t);
  }
  return { items: out, total: out.length };
}

// تسجيل تذكير/اتصال المالك على الدعوة: لا تعود المهمة قبل يومين، وتعود إن لم يرتبط صاحبها
function mark(body, admin = { role: 'owner' }) {
  const inv = (d().invites || {})[String(body.invite || '')]; if (!inv) return { error: 'الدعوة غير موجودة' };
  if (admin.role !== 'owner' && !(inv.by && inv.by.name === admin.name)) return { error: 'الدعوة غير موجودة' };
  if (inv.doneAt) return { ok: true };
  const f = (inv.follow = inv.follow || { log: [] });
  f.log = [...(f.log || []), { at: Date.now(), text: body.how === 'call' ? 'اتصال' : body.kind === 'video' ? 'أُرسل الفيديو التعريفي' : body.kind === 'tasks' ? 'أُرسل فيديو المهام' : 'تذكير بالواتساب' }].slice(-30);
  if (body.kind === 'video' || body.kind === 'tasks') inv.msgs = { ...(inv.msgs || {}), [body.kind]: Date.now() };
  f.next = Date.now() + 2 * DAY;
  if (!inv.sentAt && !inv.openedAt) inv.sentAt = Date.now();
  store.save(); return { ok: true };
}

// ───── سكرتير العميل (نقد 2026-12-11): ما ينتظر ضغطته هو فقط — موافقة السعر، «هل دفعت؟»، التقييم
function forCustomer(u) {
  const out = []; const now = Date.now(); const T = require('./tickets');
  const mine = Object.values(d().requests).filter((r) => r.customerId === u.id && !r.test);
  for (const r of mine.filter((x) => x.status === 'quoted')) out.push({ id: `cq:${r.id}`, icon: 'receipt_long', sev: 'critical', what: `الفني أرسل سعر ${craftName(r.craft)}`, why: r.price ? `${r.price} ريال` : '', todo: 'وافق ليبدأ العمل، أو ارفض', fix: { label: 'راجع السعر', op: 'open', go: `request:${r.id}` }, alts: [] });
  for (const r of mine) {
    const ask = Object.values(T.all()).some((t) => t.requestId === r.id && t.reporter === 'worker' && t.category === 'unpaid' && T.OPEN.includes(t.status) && !t.customerAnswer);
    if (ask) out.push({ id: `cu:${r.id}`, icon: 'payments', sev: 'warn', what: 'الفني يقول إنه لم يستلم المبلغ', why: craftName(r.craft), todo: 'أخبرنا: هل دفعت نقداً أو تحويلاً؟', fix: { label: 'أجب بضغطة', op: 'open', go: `request:${r.id}` }, alts: [] });
  }
  for (const r of mine.filter((x) => x.status === 'done' && x.doneAt && now - x.doneAt < 7 * DAY && !x.review && !x.rating)) out.push({ id: `cr:${r.id}`, icon: 'star', sev: 'info', what: `كيف كان فني ${craftName(r.craft)}؟`, why: ago(r.doneAt), todo: 'قيّمه بضغطة؛ يساعد غيرك يختار', fix: { label: 'قيّم الفني', op: 'open', go: `request:${r.id}` }, alts: [] });
  return out;
}

/** مهام التوظيف وحدها لكل داعٍ: يلاحقه السكرتير بإشعار عنها مهما كانت مهامه الأخرى (أمر المالك 2026-12-12: يُلاحَق الجميع حتى يوظّفوا) */
const recruitRank = { critical: 0, warn: 1, info: 2 };
function recruitFor(admin) {
  const owner = admin.role === 'owner'; const out = [];
  try { out.push(...recruitChaseTasks(admin)); } catch (e) { /* لا شيء */ }
  try { if (owner) out.push(...supInviteTasks()); else out.push(...myInviteTasks(admin)); } catch (e) { /* لا شيء */ }
  return out.sort((x, y) => (recruitRank[x.sev] ?? 3) - (recruitRank[y.sev] ?? 3));
}
function recruitShop(pt) { return forShop(pt).filter((t) => /^(sgap|sinv|srec):/.test(t.id)); }

const noCall = require('./nocall');
const listRaw = list; const recruitRaw = recruitFor;
module.exports = { lookOf, list: (...a) => { const r = listRaw(...a); return r && Array.isArray(r.items) ? { ...r, items: noCall.list(r.items) } : r; }, mark, followed, forShop, forWorker, forCustomer, recruitFor: (...a) => noCall.list(recruitRaw(...a)), recruitShop };
