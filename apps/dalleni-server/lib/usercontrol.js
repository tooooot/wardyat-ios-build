// «تحكّم» في بطاقة كل شخص: ما في عهدته، وما يمكنك فعله، والبدلاء الجاهزون، وسجله. كل إجراء بسبب ويُسجَّل
const store = require('./store');
const persons = require('./persons');
const d = () => store.data();
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
const ACTIVE = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];
const MOVABLE = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted'];   // بعد بدء العمل لا يُنقل الطلب
const ACTION_AR = { hold: 'جُمّد حتى يبرر', release: 'أُعيد من التجميد', suspend: 'أُوقف مؤقتاً', resume: 'أُعيد للعمل', unapprove: 'أُلغي اعتماده', approve: 'أُعيد اعتماده', transfer: 'نُقلت عهدته', reassign: 'نُقل طلبه الجاري', ban: 'حُظر', unban: 'رُفع الحظر', delete: 'حُذف', ask_suspend: 'طلب المشرف إيقافه', dismiss_ask: 'رُفض طلب الإيقاف', self_delete: 'حذف حسابه بنفسه', register: 'سجّل في التطبيق', rejoin: 'عاد وسجّل من جديد', sup_request: 'طُلب إشرافه', sup_accept: 'قُبل الإشراف', sup_decline: 'اعتذر المشرف عن الإشراف' };
const km = (a, b) => { if (!a || !b || a.lat == null || b.lat == null) return null; const R = Math.PI / 180; const x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2; return Math.round(12742 * Math.asin(Math.sqrt(x)) * 10) / 10; };

/** من هو صاحب البطاقة فعلاً في سجلات دوره */
function resolve(role, id, by) {
  const people = require('./people');
  let item = null;
  if (role !== 'customer') item = people.list(role, by).items.find((x) => x.id === id) || people.list(role, by, { hidden: true }).items.find((x) => x.id === id);
  if (!item && by.type !== 'owner') return null;
  const phone0 = item && item.phone;
  const out = { role, id, item, phone: phone0 || null, name: item ? item.name : null };
  if (role === 'worker') out.w = d().workers[(item && item.workerId) || id] || (phone0 && Object.values(d().workers).find((x) => x.phone === phone0)) || null;
  if (role === 'shop') {
    out.p = (d().partners || {})[id] || (phone0 && Object.values(d().partners || {}).find((x) => x.phone === phone0)) || null;
    out.sh = (d().shops || {})[(out.p && out.p.shopId) || (item && item.shopId) || id] || null;
  }
  if (role === 'est') { const es = require('./network').ests(); out.e = es[id] || (phone0 && Object.values(es).find((x) => x.phone === phone0)) || null; }
  if (role === 'supervisor') { const sid = (item && item.staffId) || id; const hit = Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid)); if (hit) { out.s = hit[1]; out.sid = hit[0].slice(0, 10); out.hash = hit[0]; } }
  if (role === 'customer') { const u = (d().users || {})[id]; if (!u) return null; out.u = u; out.phone = u.phone || null; out.name = u.name || 'عميل'; }
  const rec = out.w || out.p || out.e || out.s || out.sh;
  if (!out.phone && rec) out.phone = rec.phone || null;
  if (!out.name && rec) out.name = rec.name;
  // كل معرّفاته: رقمه، وبريد وحساب دخول المرتبط ببطاقته
  const uid = (rec && rec.userId) || (item && item.userId);
  const u = out.u || (uid && (d().users || {})[uid]) || null;
  out.viewUserId = u ? u.id : null;
  out.who = { phone: out.phone, email: (u && u.email) || (out.s && out.s.email) || null, identities: (u && u.identities) || [] };
  return out.name || rec || item ? out : null;
}

const teamOf = (p) => Object.values(d().workers).filter((w) => w.partnerId === p.id && !w.partnerRemoved && !w.test);
const activeJobs = (w) => Object.values(d().requests).filter((r) => r.assignedWorkerId === w.id && ACTIVE.includes(r.status));

function statusOf(x) {
  if (persons.banned(x.who)) return 'banned';
  if (x.role === 'worker' && x.w) return x.w.unapprovedAt ? 'unapproved' : x.w.suspendedAt ? 'suspended' : x.w.hold ? 'frozen' : x.w.verified ? 'active' : 'pending';
  if (x.role === 'shop' && x.p) return x.p.status === 'active' ? 'active' : x.p.status;
  if (x.role === 'est' && x.e) return x.e.unapprovedAt ? 'unapproved' : x.e.status === 'suspended' ? 'suspended' : x.e.confirmedAt ? 'active' : 'pending';
  if (x.role === 'supervisor' && x.s) return x.s.suspended ? 'suspended' : 'active';
  if (x.role === 'customer') return x.u.suspended ? 'suspended' : 'active';
  return 'pending';
}

/** ما في عهدته: يُعرض قبل أي إجراء، وما فيه blocking يمنع الحذف حتى يُسلَّم */
function holds(x) {
  const out = [];
  const add = (key, label, n, blocking = true) => { if (n > 0) out.push({ key, label, n, blocking }); };
  const owned = x.u && Object.values(d().partners || {}).filter((p) => p.userId === x.u.id);
  for (const p of owned || []) add('ownshop', `محل «${p.name}» يبقى بلا من يديره إن حذفته`, 1, false);
  if (x.w) {
    add('jobs', 'طلبات جارية', activeJobs(x.w).length);
    add('due', 'ريال مستحقة عليه', (d().commissions || []).filter((c) => c.workerId === x.w.id && c.status === 'due' && !require('./invoices').disputed(c)).reduce((a, c) => a + c.amount, 0));
  }
  if (x.role === 'shop' && x.p) {
    add('team', 'فنيون في فريقه', teamOf(x.p).length);
    add('money', 'ريال مستحقة له', (d().ledger || []).filter((e) => e.partnerId === x.p.id && e.status === 'accrued').reduce((a, e) => a + (e.share || 0), 0));
  }
  if (x.role === 'est' && x.e) add('team', 'عمال على إقامتها', Object.values(d().workers).filter((w) => w.estId === x.e.id).length, false);
  if (x.sid) {
    add('shops', 'محلات تحت إشرافه', Object.values(d().shops || {}).filter((s) => s.supervisorId === x.sid).length);
    add('money', 'ريال مستحقة له', (d().ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === x.sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0));
  }
  if (x.u) add('jobs', 'طلبات مفتوحة', Object.values(d().requests).filter((r) => r.customerId === x.u.id && !['done', 'cancelled', 'expired'].includes(r.status)).length);
  return out;
}

// البديل القريب فقط (40 كم): البعيد ومجهول الموقع لا يُعرضان بديلاً، ويُذكر السبب
const nearShops = (from, skipId) => require('./partners').suggestFor(from).filter((s) => s.partnerId !== skipId && s.consent && s.account);
const shopRows = (from, skipId) => nearShops(from, skipId).filter((s) => s.km != null && s.km <= 40).slice(0, 3)
  .map((s) => ({ id: s.partnerId, name: s.name, why: [s.km + ' كم', s.serves ? 'يخدم الحرفة' : null, 'سجّل في التطبيق'].filter(Boolean).join(' · ') }));
/** أقرب محل بديل لفنيي محل يُحذف: الأقرب مسافة (له حساب أولاً)، ولو بعُد، وتُذكر مسافته */
const nearestShop = (x) => {
  const rows = require('./partners').suggestFor(x.sh || {}).filter((s) => s.partnerId !== x.p.id);
  const pick = rows.find((s) => s.km != null && s.account) || rows.find((s) => s.km != null) || rows[0];
  return pick ? { id: pick.partnerId, name: pick.name, km: pick.km } : null;
};
const shopGroup = (kind, title, from, skipId) => {
  const items = shopRows(from, skipId); if (items.length) return { kind, title, items };
  const far = nearShops(from, skipId).filter((s) => s.km != null).sort((a, b) => a.km - b.km)[0];
  return { kind, title, items, note: far ? `لا محل آخر قريباً سجّل في التطبيق: أقربها يبعد ${far.km} كم` : 'لا محل آخر سجّل في التطبيق' };
};

function workersFor(r, skipId) {
  return Object.values(d().workers).filter((w) => w.id !== skipId && w.verified && !w.test && !w.suspendedAt && w.craft === r.craft && !activeJobs(w).length && !persons.banned(w.phone))
    .map((w) => ({ w, k: km(w, r) })).sort((a, b) => (b.w.online ? 1 : 0) - (a.w.online ? 1 : 0) || (a.k ?? 1e9) - (b.k ?? 1e9) || (b.w.rating || 0) - (a.w.rating || 0)).slice(0, 3)
    .map(({ w, k }) => ({ id: w.id, name: w.name, why: [w.online ? 'متصل الآن' : 'غير متصل', k != null ? k + ' كم' : null, w.ratingCount ? 'تقييمه ' + Math.round(w.rating * 10) / 10 : 'بلا تقييم'].filter(Boolean).join(' · ') }));
}

const supervisors = (skipSid) => Object.entries(d().staff || {}).filter(([h, s]) => s.role === 'area' && !s.test && !s.suspended && h.slice(0, 10) !== skipSid)
  .map(([h, s]) => ({ id: h.slice(0, 10), name: s.name, why: (s.districts || []).map((i) => ((d().districts || {})[i] || {}).name).filter(Boolean).join('، ') || 'بلا حي' })).slice(0, 3);

/** البدلاء الجاهزون لكل نوع عهدة */
function replacements(x) {
  const out = [];
  if (x.w) {
    out.push(shopGroup('shop', require('./shoprule').shopOk(x.w) ? 'انقله إلى محل آخر (يقبله المحل)' : 'اربطه بمحل (يقبله المحل)', x.w, x.w.partnerId));
    for (const r of activeJobs(x.w)) out.push({ kind: 'job', jobId: r.id, title: `طلب جارٍ: ${require('./engine').craftName(r.craft)}`, items: MOVABLE.includes(r.status) ? workersFor(r, x.w.id) : [], note: MOVABLE.includes(r.status) ? null : 'بدأ العمل أو بقي الدفع: لا يُنقل' });
  }
  if (x.role === 'shop' && x.p) {
    if (teamOf(x.p).length) out.push(shopGroup('team', 'انقل فنييه إلى', x.sh || {}, x.p.id));
    if (x.sh) {
      const sv = require('./supervise'); const items = sv.near(x.sh).filter((s) => s.id !== x.sh.supervisorId).slice(0, 3).map((s) => ({ id: s.id, name: s.name, why: `${s.km} كم · ${s.districts} · محلاته ${s.shops}` }));
      out.push({ kind: 'supervisor', title: x.sh.supervisorId ? 'غيّر مشرفه إلى (يقبله المشرف)' : 'اربطه بمشرف (يقبله المشرف)', items, note: items.length ? null : sv.whyNone(x.sh) });
    }
  }
  if (x.sid && Object.values(d().shops || {}).some((s) => s.supervisorId === x.sid)) out.push({ kind: 'supervisor', title: 'انقل محلاته ودعواته إلى', items: supervisors(x.sid) });
  return out;
}

function history(x) {
  const p = persons.get(x.who);
  const dec = ((p && p.log) || []).map((e) => ({ t: e.t, text: `${ACTION_AR[e.action] || e.action}${e.reason ? ' — ' + e.reason : ''}${e.by ? ' (' + e.by + ')' : ''}` }));
  // أحداث رحلته من قائمة «الأشخاص» (بلا قرارات الملف الدائم حتى لا تتكرر)
  const ev = ((x.item && x.item.events) || []).filter((e) => !dec.some((y) => y.t === e.t));
  // ما حدث قبل بدء السجل ويثبته الحساب نفسه: تاريخ تسجيله، وإيقافه القائم
  if (x.u) {
    const has = (...a) => ((p && p.log) || []).some((e) => a.includes(e.action) && e.t >= (x.u.createdAt || 0) - 60000);
    if (x.u.createdAt && !has('register', 'rejoin')) dec.push({ t: x.u.createdAt, text: ACTION_AR.register });
    if (x.u.suspended && !has('suspend', 'ban')) dec.push({ t: x.u.suspended.at, text: `${ACTION_AR.suspend}${x.u.suspended.reason ? ' — ' + x.u.suspended.reason : ''}` });
  }
  return [...dec, ...ev].sort((a, b) => b.t - a.t);
}

const ST_AR = { searching: 'يبحث', open: 'يبحث', waiting: 'ينتظر فنياً', assigned: 'فني في الطريق', enroute: 'فني في الطريق', arrived: 'الفني وصل', inspecting: 'معاينة', quoted: 'فاتورة', working: 'قيد العمل', done: 'انتهى', cancelled: 'أُلغي', expired: 'انتهت مهلته' };
const OPEN_ST = ['searching', 'open', 'waiting', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working'];
/** طلباته: الجارية أولاً ثم الأحدث، كل طلب يُفتح بضغطة (نقد 2026-12-10) */
function requestsOf(x) {
  const team = x.p ? new Set(teamOf(x.p).map((w) => w.id)) : null;
  const mine = (r) => (x.w && (r.assignedWorkerId === x.w.id || (r.dropped || []).some((y) => y.workerId === x.w.id))) || (x.u && x.role === 'customer' && r.customerId === x.u.id) || (team && (team.has(r.assignedWorkerId) || (r.cover && r.cover.pt === x.p.id)));
  return Object.values(d().requests).filter((r) => !r.test && mine(r)).sort((a, b) => (OPEN_ST.includes(b.status) ? 1 : 0) - (OPEN_ST.includes(a.status) ? 1 : 0) || b.createdAt - a.createdAt).slice(0, 12).map((r) => {
    const u = d().users[r.customerId] || {}; const w = d().workers[r.assignedWorkerId] || {}; const late = x.w && (r.dropped || []).some((y) => y.workerId === x.w.id);
    return { id: r.id, craft: require('./engine').craftName(r.craft), status: ST_AR[r.status] || r.status, open: OPEN_ST.includes(r.status), at: r.createdAt, who: x.role === 'customer' ? w.name || null : u.name || 'عميل', price: r.price || 0, late: !!late, sat: require('./sat').of(r).level };
  });
}
/** سجل أدائه قبل أي قرار: التأخر ومبرراته، البلاغات الثابتة، التقييم، رضا عملائه */
function recordOf(x) {
  if (!x.w) return null; const w = x.w; const all = Object.values(d().requests).filter((r) => !r.test);
  const drops = all.filter((r) => (r.dropped || []).some((y) => y.workerId === w.id));
  const tk = Object.values(d().tickets || {}).filter((t) => t.workerId === w.id && t.reporter === 'customer');
  const mine = all.filter((r) => r.assignedWorkerId === w.id && r.status === 'done');
  return { jobs: w.jobs || mine.length, rating: w.ratingCount ? Math.round(w.rating * 10) / 10 : null, ratingCount: w.ratingCount || 0, late: drops.length,
    justified: drops.filter((r) => (r.justify || {})[w.id]).map((r) => ({ id: r.id, text: r.justify[w.id].text || r.justify[w.id] })).slice(0, 5),
    tickets: tk.length, upheld: tk.filter((t) => ['upheld', 'resolved'].includes(t.status)).length, red: mine.filter((r) => require('./sat').of(r).level === 'red').length,
    hold: w.hold ? { by: (w.hold.by || {}).name || null, at: w.hold.at, justified: w.hold.justified ? w.hold.justified.text : null } : null };
}
/** ما يغطيه بالنيابة: محلات المشرف، وطلبات المحل */
function actingOf(x) {
  if (x.sid) { const n = Object.values(d().shops || {}).filter((sh) => { const c = require('./cover').supOfShop(sh); return c && c.acting && c.sid === x.sid; }).length; return n ? `يشرف بالنيابة على ${n} محل بلا مشرف` : null; }
  if (x.p) { const n = Object.values(d().requests).filter((r) => OPEN_ST.includes(r.status) && r.cover && r.cover.pt === x.p.id && (r.cover.ptKm || r.cover.forced)).length; return n ? `يغطي بالنيابة ${n} طلب خارج حيّه` : null; }
  return null;
}

function view(role, id, by) {
  const x = resolve(role, id, by); if (!x) return null;
  const status = statusOf(x); const h = holds(x); const owner = by.type === 'owner';
  const rec = persons.get(x.who) || {};
  const exists = !!(x.w || x.p || x.e || x.s || x.u);
  const a = [];
  const lastDrop = x.w && Object.values(d().requests).filter((r) => (r.dropped || []).some((y) => y.workerId === x.w.id && Date.now() - y.at < 3 * 864e5) && !((r.justify || {})[x.w.id])).sort((p, q) => q.createdAt - p.createdAt)[0];
  if (x.w && x.w.hold) a.push('release'); else if (lastDrop) a.push('hold');
  if (!owner) a.push('ask_suspend');
  else {
    if (exists) {
      if (status === 'suspended') a.push('resume'); else if (status === 'unapproved') a.push('approve'); else if (status === 'active' || (status === 'pending' && role === 'worker')) a.push('suspend');
      if (['active', 'suspended'].includes(status) && ['worker', 'shop', 'est'].includes(role)) a.push('unapprove');
    }
    if (x.role === 'worker' && x.w && status === 'pending' && require('./shoprule').shopOk(x.w)) a.push('approve');
    if (persons.keysOf(x.who).length) a.push(status === 'banned' ? 'unban' : 'ban');
    a.push('delete');
  }
  const owed = owner && x.w ? (d().commissions || []).filter((c) => c.workerId === x.w.id && c.status === 'due').reduce((s, c) => s + c.amount, 0) : 0;
  const dues = owed > 0 ? { workerId: x.w.id, amount: owed } : null;
  const linkWorker = owner && x.w && !require('./shoprule').shopOk(x.w) && status === 'pending' ? x.w.id : null;
  return { role, id, name: x.name, phone: x.phone, userId: owner ? x.viewUserId || null : null, linkWorker, dues, status, requests: requestsOf(x), record: recordOf(x), acting: actingOf(x), invoices: x.w ? require('./invoices').forWorker(x.w).filter((f) => f.closed).slice(0, 3) : [], banned: persons.banned(x.who), ask: rec.ask || null, holds: h, canDelete: !h.some((y) => y.blocking), nearest: owner && role === 'shop' && x.p && teamOf(x.p).length ? nearestShop(x) : null, canForce: owner && role === 'shop' && h.some((y) => y.blocking) && h.every((y) => !y.blocking || y.key === 'team'), actions: a, replacements: owner ? replacements(x) : [], history: history(x) };
}

function suspend(x, reason) {
  if (x.w) { x.w.verified = false; x.w.online = false; x.w.suspendedAt = Date.now(); }
  if (x.p) require('./partners').suspend(x.p, reason);
  if (x.e) x.e.status = 'suspended';
  if (x.s) x.s.suspended = { at: Date.now(), reason };
  if (x.u) x.u.suspended = { at: Date.now(), reason };
}
function resume(x) {
  if (x.w) { delete x.w.suspendedAt; delete x.w.unapprovedAt; x.w.partnerRemoved = null; x.w.verified = require('./shoprule').shopOk(x.w); }
  if (x.p) { x.p.status = 'active'; delete x.p.suspendedAt; delete x.p.suspendReason; }
  if (x.e) { delete x.e.status; if (x.e.unapprovedAt) { x.e.confirmedAt = x.e.confirmedAt || Date.now(); delete x.e.unapprovedAt; } }
  if (x.s) delete x.s.suspended;
  if (x.u) delete x.u.suspended;
}

function act(role, id, by, body) {
  const x = resolve(role, id, by); if (!x) throw err('غير موجود', 404);
  const action = String(body.action || ''); const reason = String(body.reason || '').trim().slice(0, 160); const to = String(body.to || '');
  const owner = by.type === 'owner'; let moved = null;
  const log = (a, why) => persons.note(x.who, role, a, why, by.name);
  if (!owner && !['ask_suspend', 'hold', 'release'].includes(action)) throw err('هذا الإجراء للمدير وحده. اطلب الإيقاف وهو يقرّر', 403);
  if (action === 'hold' || action === 'release') {   // «جمّد حتى يبرر» من الملف، ويعيده من جمّده أو من فوقه
    if (!x.w) throw err('للفني فقط');
    const by0 = { side: owner ? 'm' : 'a', name: by.name, role: owner ? 'المالك' : 'المشرف' };
    if (action === 'release') { if (!x.w.hold) throw err('ليس مجمّداً'); delete x.w.hold; log('release', reason); store.save(); return { ok: true }; }
    const r = Object.values(d().requests).filter((q) => (q.dropped || []).some((y) => y.workerId === x.w.id && Date.now() - y.at < 3 * 864e5)).sort((p, q) => q.createdAt - p.createdAt)[0];
    if (!r) throw err('لا طلب سُحب منه مؤخراً'); if (x.w.hold) throw err('مجمّد من قبل');
    x.w.hold = { request: r.id, by: by0, at: Date.now() }; x.w.online = false;
    require('./engine').event(r, 'frozen', `جمّد ${by0.name} استقبال ${x.w.name} حتى يبرر تأخره`, by0); log('hold', reason); store.save(); return { ok: true };
  }
  if (['suspend', 'unapprove', 'ban', 'delete', 'ask_suspend'].includes(action) && !reason) throw err('اذكر السبب');
  if (action === 'ask_suspend') {
    const p = persons.ensure(x.who); if (!p) throw err('لا رقم له');
    p.ask = { by: by.name, reason, at: Date.now() }; log(action, reason);
  } else if (action === 'dismiss_ask') {
    const p = persons.ensure(x.who); if (p) delete p.ask; log(action, reason);
  } else if (action === 'suspend') {
    suspend(x, reason); const p = persons.ensure(x.who); if (p) delete p.ask; log(action, reason);
  } else if (action === 'resume' || action === 'approve') {
    if (persons.banned(x.who)) throw err('محظور: ارفع الحظر أولاً');
    resume(x); log(action, reason);
  } else if (action === 'unapprove') {
    if (x.p && teamOf(x.p).length) throw err('له فنيون: انقلهم إلى بديل أولاً', 409);
    if (x.w && activeJobs(x.w).length) throw err('له طلب جارٍ: انقله أولاً', 409);
    if (x.w) Object.assign(x.w, { verified: false, online: false, unapprovedAt: Date.now(), partnerId: null, autoPlaced: undefined });
    if (x.p) x.p.status = 'unapproved';
    if (x.e) { x.e.unapprovedAt = Date.now(); delete x.e.confirmedAt; }
    log(action, reason);
  } else if (action === 'ban') {
    if (!persons.keysOf(x.who).length) throw err('لا رقم ولا حساب له');
    persons.ban(x.who, reason, by.name); suspend(x, reason); log(action, reason);
  } else if (action === 'unban') {
    persons.unban(x.who); log(action, reason);
  } else if (action === 'transfer') {
    const kind = String(body.kind || '');
    if (kind === 'shop' && x.w) {
      const pt = (d().partners || {})[to]; if (!pt || pt.status !== 'active') throw err('المحل غير متاح');
      if (!require('./partners').hasAccount(pt)) throw err('هذا المحل لم يسجّل في التطبيق بعد، فلا يستطيع القبول');
      Object.assign(x.w, { verified: false, online: false }); delete x.w.shopNotified;
      require('./partners').linkTo(x.w, pt, false, by.name);
    } else if (kind === 'team' && x.p) {
      const pt = (d().partners || {})[to]; if (!pt || pt.status !== 'active' || pt.id === x.p.id) throw err('المحل غير متاح');
      const team = teamOf(x.p);
      for (const w of team) { Object.assign(w, { partnerId: pt.id, autoPlaced: 'suggested', partnerSince: Date.now(), verified: false, online: false }); persons.note(w.phone, 'worker', 'transfer', `من ${x.p.name} إلى ${pt.name}`, by.name); }
      log(action, `${team.length} فنيين إلى ${pt.name}`);
    } else if (kind === 'supervisor') {
      const s = supervisors(null).find((y) => y.id === to) || Object.entries(d().staff || {}).filter(([h, y]) => h.startsWith(to) && y.role === 'area').map(([h, y]) => ({ id: h.slice(0, 10), name: y.name }))[0];
      if (!s || to.length !== 10) throw err('اختر مشرف مناطق قائماً');
      if (x.sh && role === 'shop') { const r = require('./supervise').request(x.sh, s.id, by.name); if (r.error) throw err(r.error); }
      else if (x.sid) {
        for (const sh of Object.values(d().shops || {})) if (sh.supervisorId === x.sid) sh.supervisorId = s.id;
        for (const i of Object.values(d().invites || {})) if (i.by && i.by.type === 'supervisor' && i.by.id === x.sid) i.by = { ...i.by, id: s.id, name: s.name };
      } else throw err('لا عهدة تُنقل');
      if (!(x.sh && role === 'shop')) log(action, `إلى المشرف ${s.name}`);
    } else throw err('نوع نقل غير معروف');
  } else if (action === 'reassign') {
    const r = d().requests[String(body.jobId || '')];
    if (!x.w || !r || r.assignedWorkerId !== x.w.id) throw err('الطلب ليس معه', 404);
    if (!MOVABLE.includes(r.status)) throw err('بدأ العمل أو بقي الدفع: لا يُنقل', 409);
    const w2 = d().workers[to]; if (!w2 || !workersFor(r, x.w.id).some((y) => y.id === to)) throw err('البديل لم يعد متاحاً');
    Object.assign(r, { assignedWorkerId: w2.id, status: 'assigned', assignedAt: Date.now(), arrivalCode: String(1000 + require('crypto').randomInt(9000)) });
    delete r.price; delete r.quote;
    require('./engine').event(r, 'reassigned', 'نُقل طلبك إلى فني آخر');
    log(action, `إلى ${w2.name}`); persons.note(w2.phone, 'worker', 'reassign', `استلم طلباً من ${x.name}`, by.name);
    const push = require('./push');
    for (const [uid, title] of [[r.customerId, 'تغيّر فني طلبك'], [w2.userId, 'طلب جديد نُقل إليك']]) { const u = uid && d().users[uid]; if (u) Promise.resolve(push.send(u, { title, body: 'افتح معلم للتفاصيل' })).catch(() => {}); }
  } else if (action === 'delete') {
    if (x.sid) throw err('احذف المشرف من «الصلاحيات والحذف» في بطاقته', 409);
    // المالك يحذف محلاً وفي فريقه فنيون: يُفك ربطهم ولا تُحذف حساباتهم. المال والطلبات الجارية لا تُتجاوز
    const force = body.force === true && by.type === 'owner' && role === 'shop' && !!x.p;
    if (force && body.moveTeam === true && teamOf(x.p).length) {   // فنيوه ينتقلون لأقرب محل بدل أن يبقوا بلا محل
      const t = nearestShop(x); const pt = t && (d().partners || {})[t.id];
      if (pt) { const team = teamOf(x.p); for (const w of team) { Object.assign(w, { partnerId: pt.id, autoPlaced: 'suggested', partnerSince: Date.now(), verified: false, online: false }); persons.note(w.phone, 'worker', 'transfer', `من ${x.p.name} (حُذف) إلى ${pt.name}`, by.name); } moved = { n: team.length, to: pt.name, km: t.km }; }
    }
    const blocking = holds(x).filter((y) => y.blocking && !(force && y.key === 'team'));
    if (blocking.length) throw err('سلّم عهدته أولاً: ' + blocking.map((y) => `${y.n} ${y.label}`).join('، '), 409);
    log(action, reason);
    { const a = (d().audit = d().audit || []); a.push({ at: Date.now(), what: 'deleteAccount', role, name: x.name || null, phone: x.phone || null, partnerId: x.p ? x.p.id : null, shopId: x.sh ? x.sh.id : null, reason: reason || null, by: by.name || by.type }); if (a.length > 1000) a.splice(0, a.length - 1000); }   // كل حذف يُسجَّل في سجل المراجعة
    const network = require('./network');
    if (x.u) { const uid = x.u.id; require('./account').remove(x.u, { logged: true }); network.release((y) => y.userId === uid); }
    if (x.w) delete d().workers[x.w.id];
    if (force) for (const w of teamOf(x.p)) { delete w.partnerId; delete w.shopNotified; Object.assign(w, { verified: false, online: false }); }
    if (x.p) delete d().partners[x.p.id];
    if (x.sh && role === 'shop') { for (const f of Object.values(d().referrals || {})) if (f.shopId === x.sh.id && ['pending', 'sent', 'new'].includes(f.status)) f.status = 'declined'; delete d().shops[x.sh.id]; }
    if (x.e) delete network.ests()[x.e.id];
    for (const [k, inv] of Object.entries(network.invites())) if (inv.type === role && (k === id || (x.phone && inv.phone === x.phone))) delete network.invites()[k];
  } else throw err('إجراء غير معروف');
  store.save();
  return { ok: true, gone: action === 'delete', ...(moved ? { moved } : {}) };
}

module.exports = { view, act, ACTION_AR };
