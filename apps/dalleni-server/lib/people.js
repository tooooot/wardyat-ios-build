// «الأشخاص»: لكل دور (مشرف، محل، فني، مؤسسة) قائمة واحدة، ولكل اسم خطوة تالية واحدة:
// أرسل الدعوة ← ذكّره ← أرسل المهام ← تم. الإرسال بيد صاحبه دائماً؛ هنا نجهّز النص ونحفظ ما أُرسل.
const store = require('./store');
const cfg = require('./config');
const network = require('./network');

const d = () => store.data();
const ROLES = { supervisor: 'مشرف', shop: 'محل', worker: 'فني', est: 'مؤسسة' };
const GUIDE = { supervisor: 'guide-sup', shop: 'guide-shop', worker: 'guide-tech', est: 'guide-est' };
const INTRO_TASKS = { supervisor: 'مهامك مشرفاً', shop: 'مهام المحل', worker: 'مهامك فنياً', est: 'مهام المؤسسة' };
const ORDER = { signup: -1, linked: 0, panel: 0.5, new: 1, opened: 2, setup: 3, sent: 4, tasked: 5 };

const tasksText = (role, name, lang) => {
  const M = require('./msgs'); const l = M.LANGS.includes(lang) ? lang : 'ar';
  const v = M.videoFor(GUIDE[role], l, require('path').join(__dirname, '..', 'public'));
  return `${M.W.hello[l](name)}\n${M.W.linked[l](M.ROLE[role][l])}\n\n${M.W.video[l]}:\n${cfg.baseUrl}/v/${v}.mp4\n\n${M.W.start[l]}`;
};
/** لغة صاحب الرقم: ما اختارها في حسابه، وإلا قرينة رمز دولة جواله */
const langOf = (phone) => { const u = Object.values(d().users || {}).find((x) => x.phone && x.phone === phone); return (u && u.lang) || require('./msgs').inferLang(phone); };
const waOf = (phone, text) => (phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null);
const tasked = () => (d().tasked = d().tasked || {});
const fmtInv = (x) => ({ createdAt: x.createdAt, sentAt: x.sentAt, openedAt: x.openedAt, boundAt: x.boundAt, doneAt: x.doneAt, by: x.by && x.by.name });
const keyOf = (role, phone, id) => `${role}:${phone || id}`;
const decisions = () => (d().decisions = d().decisions || {});
const DKIND = { hide: 'أُخفي', restore: 'أُعيد للقائمة', resend: 'أُعيدت الدعوة' };

// المرتبطون فعلاً من سجلات الدور، ولو لم يأتوا من دعوة
function members(role, scope, partnerId, estId) {
  if (role === 'supervisor') return scope ? [] : Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test).map(([h, s]) => ({ id: h.slice(0, 10), name: s.name, phone: s.phone }));
  const mine = (p) => { const s = (d().shops || {})[p.shopId] || {}; return !scope || s.supervisorId === scope || (role === 'shop' && s.supPending && s.supPending.id === scope); };
  const partners = Object.values(d().partners || {}).filter((p) => !p.test && mine(p));
  if (role === 'shop') return partners.filter((p) => ['active', 'suspended', 'unapproved'].includes(p.status)).map((p) => ({ id: p.id, name: p.name, phone: p.phone, shopId: p.shopId, userId: p.userId || null, entered: !!p.userId, at: p.createdAt || p.approvedAt }));
  const ids = new Set(partners.map((p) => p.id));
  const workers = Object.values(d().workers || {}).filter((w) => !w.test && !w.internal && (!w.partnerRemoved || w.unapprovedAt || (w.userId && !partnerId && !estId && !scope)) && (estId ? w.estId === estId : partnerId ? w.partnerId === partnerId : (!scope || ids.has(w.partnerId))));
  if (role === 'worker') return workers.filter((w) => w.claimed || w.userId || w.suspendedAt || w.unapprovedAt || (!w.verified && w.source === 'join')).map((w) => { const pt = (d().partners || {})[w.partnerId]; return { id: w.id, name: w.name, phone: w.phone, at: w.createdAt, workerId: w.id, userId: w.userId || null, suggestedShop: !!(pt && !require('./shoprule').shopOk(w)), verified: !!w.verified, jobs: w.jobs || 0, rating: w.ratingCount ? Math.round(w.rating * 10) / 10 : null, shopName: pt ? (require('./shoprule').shopOk(w) ? pt.name : `${pt.name} (لم يقبله بعد)`) : null, noShop: !require('./shoprule').shopOk(w), craftName: ((cfg.crafts || []).find((x) => x.id === w.craft) || {}).name || null }; });
  const estIds = new Set(workers.map((w) => w.estId));
  return Object.values(network.ests()).filter((e) => (e.confirmedAt || e.unapprovedAt) && (!scope || estIds.has(e.id))).map((e) => ({ id: e.id, name: e.name, phone: e.phone, userId: e.userId || null }));
}

/** by: صاحب الطلب (المدير أو المشرف). المدير يرى كل الدعوات، والمشرف دعواته ومن تحت محلاته */
function list(role, by, opts = {}) {
  const scope = by.type === 'owner' ? null : by.id;
  const rows = new Map();
  // مؤسسة سجّلها عمالها ولم تفتح لوحتها بعد: تُجهَّز دعوتها لتظهر في القائمة
  if (role === 'est') {
    const mine = new Set(Object.values(d().partners || {}).filter((p) => !scope || ((d().shops || {})[p.shopId] || {}).supervisorId === scope).map((p) => p.id));
    for (const e of Object.values(network.ests())) if (!e.confirmedAt && (!scope || network.workersOfEst(e).some((w) => mine.has(w.partnerId)))) network.estInvite(e, by);
  }
  for (const x of Object.values(network.invites())) {
    if (x.type !== role || (scope && !(x.by.type === by.type && x.by.id === by.id))) continue;
    const v = network.view(x);
    rows.set(x.phone || x.id, { origin: 'invite', ...fmtInv(x), id: x.id, name: x.name, phone: x.phone, state: v.status, inviteId: x.doneAt ? null : x.id, wa: v.wa, ...(role === 'supervisor' && !scope && x.staffId && Object.keys(d().staff || {}).some((h) => h.startsWith(x.staffId)) ? { staffId: x.staffId } : {}) });
  }
  for (const m of members(role, scope, opts.partnerId, opts.estId)) {
    let k = m.phone || m.id; let old = rows.get(k); if (old && old.origin !== 'invite') { k = 'm:' + m.id; old = null; }
    const sh0 = m.shopId && (d().shops || {})[m.shopId]; rows.set(k, { ...(old ? { origin: 'invite', createdAt: old.createdAt, sentAt: old.sentAt, openedAt: old.openedAt, boundAt: old.boundAt, doneAt: old.doneAt, by: old.by } : sh0 && sh0.source === 'signup' ? { origin: 'signup', createdAt: sh0.createdAt, approvedAt: m.at } : m.verified === false ? { origin: 'signup', createdAt: m.at } : { origin: 'direct', createdAt: m.at }), id: old ? old.id : m.id, name: m.name || (old && old.name) || '', phone: m.phone || null, userId: m.userId || null, ...(m.suggestedShop ? { suggestedShop: true } : {}), state: m.verified === false && !scope ? 'signup' : role === 'shop' && m.entered === false && (!old || !old.boundAt) ? 'panel' : 'linked', ...(m.workerId ? { workerId: m.workerId, verified: m.verified, jobs: m.jobs, rating: m.rating, shopName: m.shopName, noShop: m.noShop, craftName: m.craftName } : {}), inviteId: null, ...(role === 'supervisor' && !scope ? { staffId: m.id } : {}) });
  }
  // محلات سجّلت بنفسها وتنتظر اعتماد المالك: لا دعوة ولا شريك بعد، فكانت لا تظهر في «محل» (ملاحظة المالك 2026-12-06)
  if (role === 'shop' && !scope) for (const sh of Object.values(d().shops || {})) {
    if (sh.source !== 'signup' || sh.status !== 'pending' || sh.test) continue;
    rows.set('signup:' + sh.id, { origin: 'signup', createdAt: sh.createdAt, id: sh.id, shopId: sh.id, name: sh.name, phone: sh.phone || null, state: 'signup', inviteId: null, wa: null });
  }
  const guideAsset = (r, lang) => `v/${require('./msgs').videoFor(GUIDE[role], require('./msgs').LANGS.includes(lang) ? lang : 'ar', require('path').join(__dirname, '..', 'public'))}.mp4`;
  let items = [...rows.values()].map((r) => {
    if (r.state !== 'linked') return r;
    const at = tasked()[keyOf(role, r.phone, r.id)];
    return { ...r, state: at ? 'tasked' : 'linked', tasksAt: at || null, wa: waOf(r.phone, tasksText(role, r.name, langOf(r.phone))), guideVideo: guideAsset(r, langOf(r.phone)) };
  });
  for (const r of items) if (!r.guideVideo) r.guideVideo = guideAsset(r, r.lang || require('./msgs').inferLang(r.phone));
  { const SUF = { same: ' · ✔ نفس الجهاز', diff: ' · ⚠ جهاز آخر', net: ' · ◐ نفس الشبكة' };
    for (const r of items) { const iv = Object.values(network.invites()).find((x) => x.type === role && x.boundAt && (x.id === r.id || x.id === r.inviteId || (r.phone && x.phone === r.phone))); const pf = iv ? network.proof(iv) : null; if (pf) { r.proof = pf.text; r.proofCode = pf.code; if (SUF[pf.code]) r.name = String(r.name || '') + SUF[pf.code]; } } }
  // أصل كل شخص: دعوة منك أم سجّل بنفسه أم أُضيف مباشرة، وسجلّه الزمني لشاشة التفاصيل
  for (const r of items) {
    const sh = r.shopId && (d().shops || {})[r.shopId];
    r.originText = r.origin === 'signup' ? 'سجّل بنفسه من التطبيق' : r.origin === 'invite' ? `جاء من دعوة${r.by ? ' أرسلها ' + r.by : ''}` : 'أُضيف مباشرة';
    const ev = [];
    const add = (t, text) => { if (t) ev.push({ t, text }); };
    if (r.origin === 'signup') { add(r.createdAt, role === 'shop' ? 'سجّل المحل بنفسه' : 'سجّل بنفسه'); add(r.approvedAt, role === 'shop' ? 'اعتُمد وأُنشئت لوحته' : 'اعتُمد'); }
    else if (r.origin === 'invite') { add(r.createdAt, 'أُضيفت الدعوة'); add(r.sentAt, 'أُرسل الرابط'); add(r.openedAt, 'فتح الرابط'); add(r.boundAt, 'دخل بحسابه'); add(r.doneAt, 'اكتمل ربطه'); }
    else add(r.createdAt, 'أُضيف');
    const tk = tasked()[keyOf(role, r.phone, r.id)]; add(tk, 'أُرسلت له المهام');
    const dc = decisions()[keyOf(role, r.phone, r.id)];
    if (dc) { for (const e of dc.log || []) add(e.t, `${DKIND[e.kind] || e.kind}${e.reason ? ' — ' + e.reason : ''}${e.by ? ' (' + e.by + ')' : ''}`); r.hidden = !!dc.hidden; r.hiddenReason = dc.reason || null; r.lastResend = ((dc.log || []).filter((e) => e.kind === 'resend').pop() || {}).reason || null; }
    // الملف الدائم: حالته (موقوف/ملغى/محظور)، وطلب المشرف، وأنه عائد له سجل
    const persons = require('./persons'); const u9 = r.userId && (d().users || {})[r.userId]; const rec = persons.get({ phone: r.phone, email: u9 && u9.email, identities: u9 && u9.identities });
    const w0 = r.workerId && d().workers[r.workerId]; const p0 = role === 'shop' && (d().partners || {})[r.id]; const e0 = role === 'est' && network.ests()[r.id];
    const s0 = role === 'supervisor' && Object.entries(d().staff || {}).find(([h]) => h.startsWith(r.staffId || r.id));
    r.control = rec && rec.banned ? 'banned' : (w0 && w0.unapprovedAt) || (p0 && p0.status === 'unapproved') || (e0 && e0.unapprovedAt) ? 'unapproved' : (w0 && w0.suspendedAt) || (p0 && p0.status === 'suspended') || (e0 && e0.status === 'suspended') || (s0 && s0[1].suspended) ? 'suspended' : null;
    if (rec) {
      r.controlReason = rec.banned ? rec.banned.reason : ((rec.log || []).filter((e) => ['suspend', 'unapprove'].includes(e.action)).pop() || {}).reason || null;
      r.ask = rec.ask || null;
      r.returned = (rec.log || []).some((e) => ['delete', 'self_delete'].includes(e.action));
      for (const e of rec.log || []) add(e.t, `${require('./usercontrol').ACTION_AR[e.action] || e.action}${e.reason ? ' — ' + e.reason : ''}`);
    }
    r.events = ev.sort((a, b) => a.t - b.t);
    const info = [];
    if (sh) { if (sh.city) info.push(['المدينة', sh.city]); if ((sh.crafts || []).length) info.push(['الحِرَف', sh.crafts.map((c) => ((cfg.crafts || []).find((x) => x.id === c) || {}).name || c).join('، ')]); if (sh.lat) info.push(['الموقع', `${Number(sh.lat).toFixed(4)}, ${Number(sh.lng).toFixed(4)}`]); }
    if (r.proof) info.push(['هل هو نفس الجوال؟', r.proof]);
    if (r.craftName) info.push(['الحرفة', r.craftName]);
    if (r.noShop) info.push(['تنبيه', 'لا يوجد محل يقبله بعد، فلن يُوثَّق قبل ذلك']);
    r.info = info;
  }
  // آخر تفاعل لكل شخص (دخول التطبيق، أو فتح الرابط/الربط): المالك يرى الأنشط أولاً ويبحث بالاسم
  for (const r of items) {
    const u = r.userId && (d().users || {})[r.userId]; const w = r.workerId && (d().workers || {})[r.workerId];
    r.activeAt = Math.max((u && u.seenAt) || 0, (w && w.lastSeen) || 0, r.boundAt || 0, r.openedAt || 0) || null;
  }
  const hiddenCount = items.filter((x) => x.hidden).length;
  items = items.filter((x) => !!x.hidden === !!opts.hidden);
  items.sort((a, b) => (ORDER[a.state] - ORDER[b.state]) || ((b.approvedAt || b.createdAt || 0) - (a.approvedAt || a.createdAt || 0)));
  // كل ما تحتاجه البطاقة في الرد نفسه: مرحلة الدعوة وموعد المتابعة والمرشحون، وللمشرف المرتبط محلاته ومستحقاته
  const fl = {}; for (const f of network.followList(by).items) fl[f.id] = f;
  const sups = role === 'supervisor' && !scope ? Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test).map(([h, s]) => ({ id: h.slice(0, 10), name: s.name })) : [];
  const partners = require('./partners');
  const sv = require('./supervise');
  // الفني المعلّق: اسم المحل الذي عليه أن يقبل
  if (role === 'worker') for (const r of items) { const w = d().workers[r.workerId]; const pt = w && w.autoPlaced && !w.verified && (d().partners || {})[w.partnerId]; if (pt) r.waitingShop = require('./partners').hasAccount(pt) ? { name: pt.name } : { name: pt.name, unregistered: true }; }
  // من جاء بدعوة معرّف بطاقته معرّف الدعوة: يُعرف محله برقمه
  if (role === 'shop') for (const r of items) { const P = d().partners || {}; const pt = P[r.id] || (r.phone && Object.values(P).find((x) => x.type === 'shop' && x.phone === r.phone)); const c = pt && sv.card(pt); if (c) { r.sup = c; r.partnerId = pt.id; r.mySupRequest = !!scope && c.state === 'pending' && c.id === scope; } }
  for (const r of items) {
    const f = fl[r.id];
    if (f && r.inviteId) Object.assign(r, { stage: f.stage, since: f.since, reason: f.reason, next: f.next, candidates: f.candidates, log: f.log, lang: f.lang });
    if (r.staffId) {
      const sid = r.staffId; const entry = Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid));
      const shops = Object.values(d().shops || {}).filter((x) => x.supervisorId === sid);
      const tot = partners.supervisorTotals(sid);
      r.waitingCount = sv.waitingFor(sid).length;
      r.shopsCount = shops.length; r.shopNames = shops.slice(0, 8).map((x) => x.name || 'محل');
      r.due = (d().ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0);
      r.paid = tot.paid; r.orders = tot.orders;
      r.districtNames = entry ? (entry[1].districts || []).map((i) => ((d().districts || {})[i] || {}).name).filter(Boolean) : [];
      r.others = sups.filter((x) => x.id !== sid);
    }
  }
  return { role, roleName: ROLES[role], items, hiddenCount, showingHidden: !!opts.hidden, reasons: network.REASONS, hideReasons: HIDE_REASONS, resendReasons: RESEND_REASONS };
}

const HIDE_REASONS = ['يرفض العمل معنا', 'لم يرد', 'غير مناسب', 'مكرّر'];
const RESEND_REASONS = ['لم تصل فعلاً (كانت تجربة للزر)', 'لم يرد', 'طلب إعادتها', 'تغيّر الرابط'];
/** قرار المالك في شخص لا إجراء له: أخفِه بسبب، أعده للقائمة، أو أعد دعوته بسبب. كله يُسجَّل في سجله */
function decide(role, id, by, kind, reason) {
  if (!['hide', 'restore', 'resend'].includes(kind)) return false;
  if (kind !== 'restore' && !String(reason || '').trim()) return false;
  const it = list(role, by, { hidden: kind === 'restore' }).items.find((x) => x.id === id);
  if (!it) return false;
  const k = keyOf(role, it.phone, it.id); const dc = decisions()[k] = decisions()[k] || { log: [] };
  dc.log.push({ t: Date.now(), kind, reason: String(reason || '').trim().slice(0, 120) || null, by: by.name || null });
  if (kind === 'hide') { dc.hidden = true; dc.reason = String(reason).trim().slice(0, 120); }
  if (kind === 'restore') { dc.hidden = false; dc.reason = null; }
  store.save();
  if (kind !== 'resend') return true;
  // محل لوحته جاهزة بلا دعوة: يُنشأ له رابط دعوة شخصي برقمه، فإذا دخل به ارتبط بلوحته نفسها
  let inv = it.inviteId && network.invites()[it.inviteId];
  if (!inv && it.phone) { const r = network.add(role, [{ name: it.name, phone: it.phone }], by, {}, (x) => x); const a0 = (r.added || [])[0]; if (a0) inv = network.invites()[a0.id]; }
  return inv ? { id: inv.id, wa: network.view(inv).wa } : true;
}

function markTasked(role, id, by, opts = {}) {
  const it = list(role, by, opts).items.find((x) => x.id === id);
  if (!it || !['linked', 'tasked'].includes(it.state)) return false;
  tasked()[keyOf(role, it.phone, it.id)] = Date.now(); store.save(); return true;
}

/** تراجع عن «وصلته المهام» حين لم تُرسل فعلاً */
function unTasked(role, id, by, opts = {}) {
  const it = list(role, by, opts).items.find((x) => x.id === id);
  if (!it || it.state !== 'tasked') return false;
  delete tasked()[keyOf(role, it.phone, it.id)]; store.save(); return true;
}

module.exports = { ROLES, GUIDE, list, decide, markTasked, unTasked, tasksText };
