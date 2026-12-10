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
  if (a.kind === 'system') return { id: `al:${a.key}`, icon: 'dns', sev: a.sev, what: a.title, why: a.detail || '', todo: 'هذا عمل تقني لا تحلّه أنت: انسخ العنوان وأرسله لـClaude في جلسة', fix: { label: 'فهمت، التالية', op: 'skip' }, alts: [] };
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

function payTasks() {
  return (require('./finance').report().pendingPayments || []).map((p) => ({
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
    const best = require('./partners').suggestFor(w).filter((s) => s.consent && s.account && s.partnerId !== w.partnerId && s.km != null && s.km <= 40)[0];
    return {
      id: `noshop:${w.id}`, icon: 'storefront', sev: 'warn',
      what: `${w.name} بلا محل`, why: best ? `أقرب محل في التطبيق: ${best.name} على ${best.km} كم` : 'لا محل قريب سجّل في التطبيق',
      todo: best ? `اربطه بـ${best.name}؛ يصل المحلَ طلبُ قبوله` : 'اتصل به واسأله عن محل يعمل معه',
      fix: best ? { label: `اربطه بـ${best.name}`, op: 'post', path: `/api/admin/control/worker/${w.id}`, body: { action: 'transfer', kind: 'shop', to: best.partnerId }, done: `أُرسل طلب القبول إلى ${best.name}` } : call(w.phone, 'اتصل به') || { label: 'افتح الفنيين', op: 'open', go: 'workers' },
      alts: best ? [call(w.phone, 'اتصل به')].filter(Boolean) : [],
    };
  });
}

function collectTasks(admin) {
  const col = require('./collection'); const owner = admin.role === 'owner';
  const mineSup = (w) => { const p0 = (d().partners || {})[w.partnerId]; return !!p0 && require('./shopnotify').supervisorsOf(p0).some((u) => Object.values(d().staff || {}).some((x) => x.email === String(u.email || '').toLowerCase() && x.name === admin.name)); };
  return Object.values(d().workers).filter((w) => { if (w.test) return false; const s = col.stageOf(w); return s && !s.covered && (owner ? s.stage === 'manager' : s.stage === 'supervisor' && mineSup(w)); }).map((w) => {
    const s = col.stageOf(w);
    return {
      id: `col:${w.id}`, icon: 'payments', sev: 'critical',
      what: `${w.name} عليه ${s.amount} ريال عمولة`, why: `${s.orders} ${s.orders === 1 ? 'طلب' : 'طلبات'} · متأخرة ${plural(s.days, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}`,
      todo: 'اتصل به واطلب التحويل؛ وإن سلّمك المبلغ فسجّله',
      fix: call(w.phone, 'اتصل به') || { label: 'افتح العمولات', op: 'open', go: 'collect' },
      alts: [{ label: `استلمت ${s.amount} ريال منه`, op: 'post', path: `/api/admin/commissions/${w.id}/settle`, confirm: `تسجيل استلام ${s.amount} ريال من ${w.name}؟`, done: 'سُجّل الاستلام' }],
    };
  });
}

function ticketTasks(admin, scope) {
  const owner = admin.role === 'owner';
  return Object.values(require('./tickets').all()).filter((t) => (owner ? t.status === 'open_admin' : t.reporter === 'customer' && ['open_admin', 'open_area', 'open_supervisor'].includes(t.status)) && (owner || scope.inScope(admin, d().requests[t.requestId]))).map((t) => {
    const r = d().requests[t.requestId]; const w = d().workers[t.workerId] || {}; const u = (r && d().users[r.customerId]) || {};
    const pr = t.proposal; const res = (body, done) => ({ op: 'post', path: `/api/admin/tickets/${t.id}/resolve`, body, done });
    const fix = owner && pr && pr.action === 'reject' ? { label: 'وافق: الشكوى لا تثبت', ...res({ outcome: 'rejected', note: pr.note || '' }, 'أُغلق البلاغ') }
      : owner && pr && pr.action === 'refund' ? { label: `وافق: عوّضه ${pr.amount || 0} ريال`, ...res({ outcome: 'upheld', amount: pr.amount || 0, note: pr.note || '' }, 'ثبت البلاغ وسُجّل التعويض'), confirm: `تعويض ${pr.amount || 0} ريال للعميل؟` }
      : { label: 'افتح ملف البلاغ', op: 'open', go: r ? `request:${r.id}` : 'tickets' };
    return {
      id: `tk:${t.id}`, icon: 'flag', sev: owner ? 'warn' : 'critical',
      what: `بلاغ من ${t.reporter === 'customer' ? (u.name || 'العميل') : (w.name || 'الفني')}${r ? ` على ${craftName(r.craft)}` : ''}`,
      why: [t.text ? `«${String(t.text).slice(0, 120)}»` : null, ago(t.createdAt)].filter(Boolean).join(' · '),
      todo: pr ? `اقترح ${pr.by}: ${pr.label}` : 'اسمع الطرفين ثم قرّر من ملف البلاغ',
      fix, alts: [call(u.phone, 'اتصل بالعميل'), call(w.phone, 'اتصل بالفني'), ...(owner && fix.op === 'post' ? [{ label: 'افتح ملف البلاغ', op: 'open', go: r ? `request:${r.id}` : 'tickets' }] : [])].filter(Boolean),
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

// تجنيد فني: من مجموعات غرفة التوسع، أفضل محل لم يُراسَل خلال يومين برسالة جاهزة
function recruitTasks(ctx) {
  if (!ctx.expansionInvite) return [];
  const ex = require('./expansion'); const out = [];
  for (const g of ex.groups().slice(0, 5)) {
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

// بند بلا تفكيك خاص: مهمة واحدة تفتح شاشته
const TODO = { field: 'المرشح التالي ينتظر خطوتك: افتحه وأكمل خطوته', post: 'انشر منشور اليوم من خطة المحتوى', postlate: 'المسوّق لم ينشر: ذكّره أو انشر بنفسك', weekvideos: 'ولّد فيديوهات الأسبوع القادم', stale: 'تابع المرشح بدل المسوّق', progress: 'المرشح تقدّم: أكمل خطوته التالية', journey: 'أكمل رحلتك: أرسل دعوة المحل التالي', sup_shops: 'ذكّر المشرف بإضافة محلاته', payments: 'راجع الحوالة وأكّدها أو ارفضها', comp: 'اصرف التعويض للعميل', identities: 'راجع صورة الهوية ووثّق أو ارفض', services: 'اعتمد الخدمة أو ارفضها', newworker: 'راجع الفني الجديد ووثّقه', workers: 'وثّق الفنيين أو ارفضهم', noshop: 'اربط الفني بمحل', orphans: 'ألحق الفني بمحل', collect: 'تابع العمولة المتأخرة', tickets: 'اقرأ البلاغ واحسمه', manual: 'أرسل رسائل الواتساب بضغطة لكل محل', convos: 'افتح المحادثة وتدخّل', need_tech: 'جنّد فنياً قريباً من الحي', sup_shops: 'ذكّر المشرف بإضافة محلاته', vehicles: 'راجع صورة السيارة', linkerr: 'راجع خطأ الربط', system: 'تنبيه نظام: أخبر الدعم الفني' };
const LABEL = { field: 'افتح المرشحين', post: 'افتح المنشورات', postlate: 'افتح المنشورات', weekvideos: 'افتح المنشورات', stale: 'افتح المرشحين', progress: 'افتح المرشحين', journey: 'أكمل رحلتك', sup_shops: 'افتح المشرفين', payments: 'راجع الحوالات', comp: 'افتح التعويضات', identities: 'راجع الهويات', services: 'راجع الخدمات', newworker: 'راجع الفني', workers: 'راجع الفنيين', noshop: 'افتح الفنيين', orphans: 'افتح الفنيين', collect: 'افتح العمولات', tickets: 'افتح البلاغات', manual: 'افتح الواتساب', convos: 'افتح المحادثات', need_tech: 'افتح التوسع', sup_shops: 'افتح المشرفين', vehicles: 'افتح السيارات', linkerr: 'افتح التنبيهات', system: 'افتح التنبيهات' };
const generic = (c) => ({ id: `card:${c.key}`, icon: c.icon, sev: c.sev, what: c.count > 1 ? `${c.title} (${c.count})` : c.title, why: (c.tops || []).join(' · '), todo: TODO[c.key] || 'افتح الشاشة ونفّذ ما فيها', fix: { label: LABEL[c.key] || 'افتح', op: 'open', go: c.go }, alts: [] });

// ctx.can(method, path): صلاحية الدور على المسار (بلا /api/admin)؛ لا يُعرض لأحد زر يرفضه الخادم
// ctx.expansionInvite: رسالة دعوة غرفة التوسع (من server.js)
function list(admin, scope, ctx = {}) {
  const owner = admin.role === 'owner';
  const can = ctx.can || (() => true);
  const { cards } = actions.compute(admin, scope, true);
  const al = (owner || admin.role === 'area') ? alerts.compute({ ignoreSnooze: true }).filter((a) => owner || (a.requestId && scope.inScope(admin, d().requests[a.requestId]))) : [];
  const items = []; const seenReq = new Set();
  const push = (t) => { if (t && !items.some((x) => x.id === t.id)) items.push(t); };
  const shopok = require('./shoprule');
  const pendW = () => Object.values(d().workers).filter((w) => !w.verified && (w.source === 'join' || w.claimed) && !w.test && !w.internal && !w.partnerRemoved && !w.suspendedAt);
  for (const c of cards) {
    if (c.count <= 0) continue;   // «أضف محلاً» دعوة لا مهمة
    const k = c.key;
    if (k === 'waiting') {
      const wait = Object.values(d().requests).filter((r) => !r.test && ['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId && (owner || scope.inScope(admin, r))).sort((a, b) => a.createdAt - b.createdAt);
      for (const r of wait) { seenReq.add(r.id); push(waitingTask(r)); }
    } else if (k === 'vehicles' && owner) vehicleTasks().forEach(push);
    else if (['stuck', 'dispute', 'linkerr', 'system'].includes(k)) {
      const kinds = { stuck: ['stuck', 'recruit', 'noaccept', 'idle', 'late', 'lost'], dispute: ['dispute'], linkerr: ['link'], system: ['system'] }[k];
      for (const a of al.filter((x) => kinds.includes(x.kind))) { if (a.requestId && seenReq.has(a.requestId) && a.kind !== 'dispute') continue; push(alertTask(a)); }
    } else if (owner && k === 'est_wait') estTasks(admin).forEach(push);
    else if (owner && k === 'sup_stalled') supInviteTasks().forEach(push);
    else if (owner && k === 'nosup') bareAreaTasks(admin).forEach(push);
    else if (owner && k === 'shops_nosup') shopNoSupTasks().forEach(push);
    else if (k === 'support') supportTasks(owner).forEach(push);
    else if (k === 'payments') payTasks().forEach(push);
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
  // حلّ «جنّد فنياً» المؤجل في التنبيهات: رسالة التجنيد الجاهزة نفسها إن وُجدت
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
  f.log = [...(f.log || []), { at: Date.now(), text: body.how === 'call' ? 'اتصال' : 'تذكير بالواتساب' }].slice(-30);
  f.next = Date.now() + 2 * DAY;
  if (!inv.sentAt && !inv.openedAt) inv.sentAt = Date.now();
  store.save(); return { ok: true };
}

module.exports = { list, mark };
