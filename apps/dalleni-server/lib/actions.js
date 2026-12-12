// شاشة «اليوم»: ما ينتظر إجراءً من صاحب الدور الآن. كل عدّاد يُحسب من حالة البيانات لا من الفتح،
// فلا يزول إلا حين يُنفَّذ الإجراء نفسه (لا «تجاهل» ولا «قرأت»)، حتى تأجيل التنبيهات لا يخفيه.
const store = require('./store');
const alerts = require('./alerts');
const finance = require('./finance');
const tickets = require('./tickets');
const journeys = require('./journeys');
const marketing = require('./marketing');
const cfg = require('./config');
const shoprule = require('./shoprule');

const REQ_KINDS = ['stuck', 'recruit', 'noaccept', 'idle', 'late', 'lost'];

// full: التطبيق الجديد يعرف صفحتي المتابعة والمناطق. نسخة المتجر السابقة لا تفتحهما فلا تُعرض لها بطاقاتهما
function compute(admin, { inScope, userInScope }, full = true) {
  const d = store.data(); const role = admin.role; const owner = role === 'owner';
  const cards = [];
  if (admin.lab) return { cards, stats: [], total: 0 };   // عالم التجربة: لا بطاقات من بيانات حقيقية (مهام السلّم من tasks.js)
  const sv = require('./supervise'); sv.clean();
  const card = (key, icon, title, n, go, sev, tops = []) => { if (n > 0) cards.push({ key, icon, title, count: n, go, sev, tops: tops.slice(0, 3) }); };
  const reqOk = (a) => owner || (a.requestId && inScope(admin, d.requests[a.requestId]));
  const hasMarketer = Object.values(d.staff || {}).some((x) => x.role === 'marketer' && !x.test);   // بلا مسوّق لا يُلام أحد على منشور

  if (owner || role === 'area') {   // العميل المنتظر بلا فني أهم من أي إجراء آخر: بطاقة باسمه ودقائقه وزرّ الحل
    const crafts = Object.fromEntries((cfg.crafts || []).map((c) => [c.id, c.name]));
    const wait = Object.values(d.requests).filter((r) => !r.test && ['searching', 'open', 'waiting'].includes(r.status) && !r.assignedWorkerId && (owner || inScope(admin, r))).sort((a, b) => a.createdAt - b.createdAt);
    if (wait.length) {
      const r = wait[0]; const u = d.users[r.customerId] || {}; const dd = require('./districts').nearest(r);
      const mins = Math.max(0, Math.round((Date.now() - r.createdAt) / 60000));
      cards.push({ key: 'waiting', icon: 'assignment_late', title: `${u.name || 'عميل'} ينتظر ${crafts[r.craft] || 'فنياً'}`, count: wait.length, go: 'expansion', sev: 'critical', tops: [dd ? `حي ${dd.name}` : null, (mins >= 2880 ? `منذ ${Math.floor(mins / 1440)} يوماً` : mins >= 120 ? `منذ ${Math.floor(mins / 60)} ساعة` : `منذ ${mins} د`)].filter(Boolean), req: { id: r.id, phone: u.phone || null, minutes: mins } });
    }
  }
  if (owner || role === 'area') {
    const al = alerts.compute({ ignoreSnooze: true }).filter((a) => (a.requestId || owner) && (!a.requestId || reqOk(a)));
    const stuck = al.filter((a) => REQ_KINDS.includes(a.kind));
    card('stuck', 'assignment_late', 'طلبات تحتاج تدخلك', stuck.length, owner ? 'alerts' : 'requests', stuck.some((a) => a.sev === 'critical') ? 'critical' : 'warn', stuck.map((a) => a.title));
    const disp = al.filter((a) => a.kind === 'dispute');
    card('dispute', 'gavel', 'نزاعات مفتوحة', disp.length, owner ? 'alerts' : 'requests', 'critical', disp.map((a) => a.detail || a.title));
    const sup = Object.values(d.support || {}).filter((t) => t.unread > 0 && (owner ? (!t.partnerId || Date.now() - t.at > 2 * 3600e3) : userInScope(admin, t.userId)));
    card('support', 'forum', 'رسائل عملاء تنتظر ردّك', sup.length, 'support', 'warn', sup.map((t) => t.name));
    // المدير يقرر فيما وصله، ومشرف الحي يتابع كل شكوى مفتوحة في حيّه
    const tk = Object.values(tickets.all()).filter((t) => (owner ? t.status === 'open_admin' : t.reporter === 'customer' && ['open_admin', 'open_area', 'open_supervisor'].includes(t.status)) && (owner || inScope(admin, d.requests[t.requestId])));
    card('tickets', 'flag', owner ? 'بلاغات تنتظر قرارك' : 'شكاوى في حيّك', tk.length, 'tickets', owner ? 'warn' : 'critical', tk.map((t) => t.text || 'بلاغ'));
  }
  if ((owner && hasMarketer) || role === 'marketer') {   // تقدّم المرشَّحين تلقائياً (دخل بالرابط، أتمّ الدورة): يزول حين يتصرف صاحب الترشيح
    const mine = Object.values(journeys.contacts()).filter((c) => c.news && (owner || role === 'marketer' || (c.by && c.by.role === role && c.by.name === (admin.name || ''))));
    card('progress', 'trending_up', 'مرشحون تقدّموا ويحتاجون خطوتك', mine.length, 'journeys', 'warn', mine.map((c) => `${c.name}: ${c.news.text}`));
  }
  if (owner || role === 'area') {   // العمولات التي وصلت مرحلتك
    const col = require('./collection');
    const mine = Object.values(d.workers).filter((w) => { if (w.test) return false; const s = col.stageOf(w); if (!s || s.covered) return false; if (owner) return s.stage === 'manager'; if (s.stage !== 'supervisor') return false; const p0 = (d.partners || {})[w.partnerId]; return !!p0 && require('./shopnotify').supervisorsOf(p0).some((u) => Object.values(d.staff || {}).some((x) => x.email === String(u.email || '').toLowerCase() && x.name === admin.name)); });
    card('collect', 'payments', 'عمولات متأخرة تحتاج متابعتك', mine.length, 'collect', 'critical', mine.map((w) => w.name));
  }
  if (owner) { const un = sv.unsupervised(); card('shops_nosup', 'supervisor_account', 'محلات بلا مشرف', un.length, 'shops', 'warn', un.map((p) => p.name)); }
  if (role === 'area') {   // دعواتي المتوقفة منذ يومين، ثم محل جديد
    const network = require('./network');
    const sid = (Object.entries(store.data().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);
    const jr = sid ? require('./journey').supervisor(sid) : null;
    const wait9 = sid ? sv.waitingFor(sid) : [];
    if (wait9.length) cards.push({ key: 'sup_wait', icon: 'storefront', title: 'محل ينتظر قبولك', count: wait9.length, go: 'shops', sev: 'warn', tops: wait9.slice(0, 3).map((p) => p.name) });
    if (jr && !jr.done && Number(admin.cap) >= 2) cards.push({ key: 'journey', icon: 'flag', title: 'أكمل رحلتك: أضف محلاتك', count: jr.goal - jr.sent, go: 'journey', sev: 'warn', tops: [`${jr.sent} من ${jr.goal} محلات أُرسلت دعوتها`] });
    const stalled = Object.values(network.invites()).filter((x) => x.type === 'shop' && x.by && x.by.type === 'supervisor' && x.by.name === admin.name && !x.doneAt && (x.openedAt || x.sentAt) && Date.now() - (x.openedAt || x.sentAt) > 2 * 86400e3 && !(x.follow && x.follow.next > Date.now()));
    card('inv_stalled', 'hourglass_bottom', 'دعوات لم ترتبط', stalled.length, 'follow', 'warn', stalled.map((x) => x.name));
    if (Number(admin.cap) >= 2) cards.push({ key: 'newshop', icon: 'storefront', title: 'أضف محلاً', count: 0, go: 'addshop', sev: 'info', tops: ['باسمه وجواله، ثم دعوة بالواتساب'] });
    else cards.push({ key: 'newshop', icon: 'storefront', title: 'أضف محلاً جديداً', count: 0, go: 'areas', sev: 'info', tops: ['من محلات حيّك المرشحة'] });   // نسخة أقدم: الشاشة التي تعرفها
  }
  if (owner) {
    const network = require('./network');
    const late = network.supervisorSteps().filter((x) => x.late && !(x.inv.follow && x.inv.follow.next > Date.now()));
    // بطاقة واحدة لكل المشرفين الذين لم يرتبطوا: المتأخرون أولاً، ثم من هم في الطريق بمرحلتهم
    const lateIds = new Set(late.map((x) => x.inv.id));
    const going = network.supervisorSteps().filter((x) => !x.linked && (x.inv.sentAt || x.inv.openedAt || x.inv.boundAt) && !lateIds.has(x.inv.id) && !(x.inv.follow && x.inv.follow.next > Date.now()));   // من له موعد متابعة لا يظهر قبله
    const stg = (v) => (v.boundAt ? 'سجّل ويكمل مهامه' : v.openedAt ? 'فتح الرابط' : 'أُرسلت له الدعوة');
    card('sup_stalled', 'hourglass_bottom', 'مشرفون لم يرتبطوا', late.length + going.length, 'follow', late.length ? 'warn' : 'info', Object.entries([...late, ...going].reduce((o, x) => { (o[stg(x.inv)] = o[stg(x.inv)] || []).push(x.inv.name); return o; }, {})).map(([k, names]) => `${k}: ${names.join('، ')}`));
    // مشرفون ارتبطوا ولم يُرسلوا دعوات ثلاثة محلات بعد يوم: تذكّرهم بنفسك (لا إرسال آلي)
    const journey = require('./journey');
    const slow = Object.entries(store.data().staff || {}).filter(([, x]) => x.role === 'area' && !x.test && Date.now() - (x.at || 0) > 864e5)
      .map(([h, x]) => ({ name: x.name, j: journey.supervisor(h.slice(0, 10)) })).filter((x) => !x.j.done);
    card('sup_shops', 'storefront', 'مشرفون لم يضيفوا محلاتهم', slow.length, 'follow', 'info', slow.map((x) => `${x.name} · ${x.j.sent} من ${x.j.goal}`));
    // أحياء فيها محلات مرتبطة ولا مشرف لها: المنطقة المقترحة التالية، بأفضل مرشّح لها فعلياً (طلب المالك 2026-12-05: بطاقة بارزة لا مدفونة)
    const areasLib = require('./areas');
    const bare = areasLib.bareDistricts();
    if (bare.length) {
      const top = areasLib.candidates(bare[0].id, { type: 'owner' }).items[0];
      const topLine = top ? `${bare[0].name}: ${top.name}${top.rating ? ' ★' + top.rating : ''}` : `${bare[0].name}: لا مرشح محفوظ بعد`;
      card('nosup', 'how_to_reg', 'المنطقة المقترحة التالية', bare.length, 'areas', 'info', [topLine, ...bare.slice(1).map((x) => x.name)]);
    }
    const al = alerts.compute({ ignoreSnooze: true });
    const pay = (finance.report().pendingPayments || []);
    card('payments', 'payments', 'حوالات تنتظر تأكيدك', pay.length, 'finance', 'critical', pay.map((p) => `${p.amount || ''} ريال`));
    const owed = Object.values(tickets.all()).filter((t) => t.compensation && t.compensation.status === 'owed');
    card('comp', 'volunteer_activism', 'تعويضات تنتظر الصرف', owed.length, 'finance', 'warn', owed.map((t) => `${t.compensation.amount} ريال`));
    const ids = Object.values(d.workers).filter((x) => x.idStatus === 'pending');
    card('identities', 'badge', 'هويات تنتظر مراجعتك', ids.length, 'identities', 'warn', ids.map((x) => x.name));
    const svc = Object.values(d.catalogExtra || {}).flat().filter((x) => x.status === 'pending');   // خدمات اقترحها محل أو فني
    card('services', 'storefront', 'خدمات مقترحة تنتظر اعتمادك', svc.length, 'services', 'warn', svc.map((x) => `${x.name}${x.by && x.by.name ? ' · ' + x.by.name : ''}`));
    // كل فني ينتظر التوثيق: من صفحة التسجيل أو من داخل التطبيق (تحويل عميل إلى فني). لا يُعدّ الموقوف ولا من أزاله محله ولا حسابات الاختبار
    const pend = Object.values(d.workers).filter((w) => !w.verified && (w.source === 'join' || w.claimed) && !w.test && !w.internal && !w.partnerRemoved && !w.suspendedAt);
    const ready = pend.filter((w) => shoprule.shopOk(w)); const noShop = pend.filter((w) => !shoprule.shopOk(w));
    const fresh = pend.filter((w) => Date.now() - (w.createdAt || 0) < 2 * 86400e3);   // الجديد (يومان) أعلى القائمة
    card('newworker', 'engineering', 'فني جديد ينتظرك', fresh.length, 'workers', 'warn', fresh.map((w) => w.name));
    for (const list of [ready, noShop]) for (let i = list.length - 1; i >= 0; i--) if (fresh.includes(list[i])) list.splice(i, 1);
    card('workers', 'engineering', 'فنيون ينتظرون التوثيق', ready.length, 'workers', 'warn', ready.map((w) => w.name));
    card('noshop', 'storefront', 'فنيون ينتظرون محلاً أو مؤسسة', noShop.length, 'workers', 'info', noShop.map((w) => w.name));
    // كل مسجّل خارج الشجرة له مهمة عند دوره: الفني بلا محل (وثّقناه أو أزاله محله) يظهر هنا حتى لا يضيع (قرار المالك 2026-12-09)
    const counted = new Set(noShop);
    const orphans = Object.values(d.workers).filter((w) => !w.test && !w.internal && !w.suspendedAt && (w.claimed || w.userId) && (!w.partnerId || w.partnerRemoved) && !counted.has(w) && !w.estId);
    const estWait = Object.values(d.establishments || {}).filter((e) => !e.test && !e.confirmedAt && !e.suspendedAt);
    card('est_wait', 'apartment', 'مؤسسات تنتظر اعتمادك', estWait.length, 'workers', 'warn', estWait.map((e) => e.name));
    card('orphans', 'person_off', 'فنيون بلا محل: ألحقهم بمحل أو ابحث لهم عن محل', orphans.length, 'workers', 'warn', orphans.map((w) => w.name));
    const veh = al.filter((a) => a.kind === 'vehicle');
    card('vehicles', 'directions_car', 'سيارات تنتظر الاعتماد', veh.length, 'vehicles', 'info', veh.map((a) => a.title));
    const link = al.filter((a) => a.kind === 'link');
    card('linkerr', 'link_off', 'أخطاء في ربط الحسابات', link.length, 'alerts', 'warn', link.map((a) => a.title));
    const shops = al.filter((a) => a.kind === 'shopreg');
    card('shops', 'storefront', 'محل سجّل وينتظر اعتمادك', shops.length, 'shops', 'critical', shops.map((a) => a.title));   // طلب المالك 2026-12-06: ما ينتظر إجراءً منه يكون الأعلى
    const q = d.outbox.filter((o) => o.manual && !o.manualSent && d.requests[o.requestId] && !d.requests[o.requestId].test && ['searching', 'open'].includes(d.requests[o.requestId].status));
    card('manual', 'chat', 'رسائل واتساب تنتظر إرسالك', q.length, 'dispatch', 'critical', []);
    const cv = Object.values(d.convos || {}).filter((c) => c.needsHuman);
    card('convos', 'support_agent', 'محادثات تحتاج تدخلاً', cv.length, 'convos', 'warn', cv.map((c) => c.name || c.phone));
    const stale = Object.values(journeys.contacts()).map((c) => journeys.view(c)).filter((c) => !c.done && c.current && c.current.kind !== 'confirm' && !(c.current.kind === 'nominate' && c.nominated) && Date.now() - Math.max(c.createdAt || 0, ((c.history || []).slice(-1)[0] || {}).at || 0) > 2 * 86400e3);
    if (hasMarketer) card('stale', 'hourglass_bottom', 'مرشحون تأخرت متابعتهم (تصرّف بدل المسوّق)', stale.length, 'journeys', 'warn', stale.map((c) => c.name));
    const nom = Object.values(journeys.contacts()).filter((c) => c.nominated && !c.nominated.approvedAt);
    if (hasMarketer) card('nominees', 'how_to_reg', 'مرشحون ينتظرون اعتمادك', nom.length, 'journeys', 'warn', nom.map((c) => c.name));
    const mk = marketing.view({ adsDir: process.env.ADS_DIR || '/ads-in', baseUrl: cfg.baseUrl });
    if (!hasMarketer) { /* لا مسوّق: لا بطاقات نشر */ } else if (!mk.started) { if (mk.items.some((i) => i.ready)) card('post', 'campaign', 'خطة المحتوى جاهزة: ابدأها', 1, 'posts', 'info', ['اليوم الأول: تجنيد الفنيين']); }
    else card('post', 'campaign', 'منشورات تنتظر نشرك', mk.pending, 'posts', 'warn', mk.tops);
    if (hasMarketer && mk.started && mk.ahead <= 2) card('weekvideos', 'movie', 'ولّد فيديوهات الأسبوع القادم', 1, 'posts', 'warn', [mk.ahead ? `مواد الخطة تنتهي بعد ${mk.ahead} يوم` : 'مواد الخطة انتهت']);
    if (hasMarketer && mk.started) card('postlate', 'alarm', 'المسوّق لم ينشر', mk.late, 'posts', 'critical', mk.lateTops);
    const sys = al.filter((a) => a.kind === 'system');
    card('system', 'dns', 'تنبيه نظام', sys.length, 'alerts', 'critical', sys.map((a) => a.title));
  }
  if (role === 'marketer') {   // المسوّق: المنشورات وكل المرشحين (آلياً ومن الميدان)
    const mk = marketing.view({ adsDir: process.env.ADS_DIR || '/ads-in', baseUrl: cfg.baseUrl });
    if (mk.started) card('post', 'campaign', 'منشورات تنتظر نشرك اليوم', mk.pending, 'posts', mk.late ? 'critical' : 'warn', mk.tops);
    const act = Object.values(journeys.contacts()).map((c) => journeys.view(c)).filter((c) => !c.done && c.current && c.current.kind !== 'confirm' && !(c.current.kind === 'nominate' && c.nominated));
    card('field', 'phone_in_talk', 'مرشحون ينتظرون خطوتك', act.length, 'journeys', 'warn', act.map((c) => c.name));
  }
  if (role === 'finance') {
    const f = finance.report();
    const pay = f.pendingPayments || [];
    card('payments', 'payments', 'حوالات تنتظر تأكيدك', pay.length, 'finance', 'critical', pay.map((p) => `${p.amount || ''} ريال`));
    const owed = Object.values(tickets.all()).filter((t) => t.compensation && t.compensation.status === 'owed');
    card('comp', 'volunteer_activism', 'تعويضات تنتظر الصرف', owed.length, 'finance', 'warn', owed.map((t) => `${t.compensation.amount} ريال`));
  }
  if (owner) {   // حي له مشرف ولا فني موثّق قريب منه: الطلب هناك لن يجد أحداً
    const geo = require('./geo'); const ds = require('./districts').list();
    const ws = Object.values(d.workers || {}).filter((w) => !w.test && w.verified && w.lat != null);
    const bare = new Set(); for (const st of Object.values(d.staff || {})) if (st.role === 'area' && !st.test && !st.suspended) for (const id of st.districts || []) { const dd = ds.find((z) => z.id === id); if (dd && !ws.some((w) => geo.km(dd, w) <= 10)) bare.add(dd.name); }
    card('need_tech', 'engineering', 'أحياء بلا فني موثّق قريب', bare.size, 'expansion', 'warn', [...bare]);
  }
  if (!full) for (let i = cards.length - 1; i >= 0; i--) if (['follow', 'areas'].includes(cards[i].go)) cards.splice(i, 1);
  const rank = { critical: 0, warn: 1, info: 2 };
  // الترتيب المعتمد: المدير: المال ثم الشكوى ثم المشرف المتوقف ثم الحي بلا مشرف. المشرف: شكوى ثم إيصال ثم دعوة، و«محل جديد» بعد كل ما هو عاجل أو منتظر
  const FIRST = owner ? ['waiting', 'need_tech', 'newworker', 'orphans', 'est_wait', 'shops', 'payments', 'comp', 'collect', 'tickets', 'sup_stalled', 'nosup'] : role === 'area' ? ['sup_wait', 'journey', 'waiting', 'tickets', 'collect', 'support', 'inv_stalled'] : [];
  const pos = (c) => { const i = FIRST.indexOf(c.key); return i >= 0 ? i : c.key === 'newshop' ? (role === 'area' ? FIRST.length + rank.warn + 1.5 : 1000) : FIRST.length + rank[c.sev] + (role === 'area' ? 1 : 0); };
  cards.sort((a, b) => pos(a) - pos(b) || rank[a.sev] - rank[b.sev] || b.count - a.count);
  const stats = [];
  if (role === 'finance') { const due = (d.commissions || []).filter((c) => c.status === 'due').reduce((a, c) => a + c.amount, 0); const share = (d.ledger || []).filter((e) => e.status === 'accrued').reduce((a, e) => a + (e.share || 0), 0); stats.push({ label: 'عمولات لنا لم تُحصَّل', value: `${Math.round(due * 100) / 100} ريال` }, { label: 'حصص علينا لم تُحوَّل', value: `${Math.round(share * 100) / 100} ريال` }); }
  if (role === 'marketer') { const all = Object.values(journeys.contacts()).map((c) => journeys.view(c)); stats.push({ label: 'مرشحون في المسار', value: String(all.filter((c) => !c.done).length) }, { label: 'اكتملوا', value: String(all.filter((c) => c.done).length) }); }
  return { cards, stats, total: cards.reduce((n, c) => n + c.count, 0) };
}

module.exports = { compute };
