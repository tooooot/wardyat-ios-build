'use strict';
// قروب المشكلة (قانون صارم ٩، 2026-12-23): كل مشكلة تُنشئ قروباً مع المسؤولين بأسلوب واتساب.
// المشاكل الموجودة (بلاغات العميل/الفني، اعتراضات العمولة) تُعرض كقروبات تلقائياً؛ والمشاكل اليدوية (فني/محل) تُخزَّن هنا.
const store = require('./store');
const cfg = require('./config');
const d = () => store.data();
const now = () => Date.now();
const all = () => { const x = d(); x.pgroups = x.pgroups || {}; return x.pgroups; };
const craftName = (id) => ((cfg.crafts || []).find((c) => c.id === id) || {}).name || '';
const fmtDate = (t) => { try { return new Date(t).toLocaleString('ar-SA', { timeZone: 'Asia/Riyadh', dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
const ar = (n) => String(n).replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[x]);

const TYPES = {
  worker: { amount: 'اعتراض على مبلغ أو عمولة', shop: 'مشكلة مع المحل', request: 'طلب أو استفسار عن طلب', idea: 'اقتراح تطوير', other: 'أخرى' },
  shop: { share: 'اعتراض على حصتي', worker: 'مشكلة مع فني', request: 'طلب أو استفسار', idea: 'اقتراح تطوير', other: 'أخرى' },
};
const ST = { open: 'بانتظار عروض', searching: 'نبحث عن فني', waiting: 'مسجّل', assigned: 'تم قبول الفني', enroute: 'الفني في الطريق', arrived: 'وصل الفني', inspecting: 'الكشف', quoted: 'بانتظار موافقة العميل', approved: 'وافق العميل على الفاتورة', working: 'العمل', done: 'منتهٍ', cancelled: 'ملغى', expired: 'انتهى بلا فني' };
const stAr = (x) => ST[x] || x;
const LV = { shop: 'المحل', area: 'مشرف الحي', owner: 'المالك' };
const TSTAT = { open_supervisor: 'shop', open_area: 'area', open_admin: 'owner' };

const partnerOf = (id) => (d().partners || {})[id] || null;
const hasArea = (p) => { try { return !!p && require('./shopnotify').supervisorsOf(p).some((u) => u.id !== p.userId); } catch (e) { return false; } };

// ───── الملخص التلقائي: كل ما يلزم للحكم دون أن يسأل أحد (قاعدة ٢)
function reqLines(r) {
  if (!r) return [];
  const u = d().users[r.customerId] || {}; const w = d().workers[r.assignedWorkerId] || {}; const p = partnerOf(w.partnerId) || {};
  const L = [`الطلب: ${craftName(r.craft) || 'صيانة'} · ${fmtDate(r.createdAt)}`, `الأطراف: الفني ${w.name || '—'} · المحل ${p.name || '—'} · العميل ${u.name || '—'}`];
  const bill = r.bill && Array.isArray(r.bill.items) ? r.bill.items : null;
  if (bill && bill.length) L.push('الفاتورة: ' + bill.map((i) => `${i.name || i.label || 'بند'} ${i.price != null ? ar(i.price) : ''}`.trim()).join(' + ') + ` = ${ar(r.price || (r.bill && r.bill.total) || 0)} ريال`);
  else if (r.price) L.push(`المبلغ: ${ar(r.price)} ريال`);
  const c = (d().commissions || []).find((x) => x.requestId === r.id);
  if (c) L.push(`العمولة: ${ar(c.amount)} ريال (المنصة ${ar(c.platform != null ? c.platform : c.amount)}${c.sponsor ? ' · الراعي ' + ar(c.sponsor) : ''}) · الحالة: ${({ due: 'مستحقة', paid: 'مسدّدة', void: 'ملغاة' })[c.status] || c.status}${c.dispute ? ' · عليها اعتراض' : ''}`);
  if (r.review) L.push(`التقييم: ★${r.review.workerRating || 5}${r.review.text ? ' «' + String(r.review.text).slice(0, 80) + '»' : ''}`);
  L.push(`حالة الطلب: ${stAr(r.status)}`);
  return L;
}
function recentLines(rec) {
  const rs = Object.values(d().requests || {}).filter((r) => (rec.workerId && r.assignedWorkerId === rec.workerId) || (rec.partnerId && (d().workers[r.assignedWorkerId] || {}).partnerId === rec.partnerId)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  if (!rs.length) return [];
  return ['آخر طلباته:'].concat(rs.map((r) => `· ${craftName(r.craft) || 'طلب'} · ${fmtDate(r.createdAt)} · ${ar(r.price || 0)} ريال · ${stAr(r.status)}`));
}
function shareLines(rec) {
  if (rec.reporter !== 'shop' || !rec.partnerId) return [];
  const l = (d().ledger || []).filter((e) => e.partnerId === rec.partnerId);
  const s = (st) => Math.round(l.filter((e) => e.status === st).reduce((a, e) => a + (e.share || 0), 0) * 100) / 100;
  return [`حصة المحل: مستحقة ${ar(s('accrued'))} · معلّقة ${ar(s('held'))} · مصروفة ${ar(s('paid'))} ريال (${ar(l.length)} قيد)`];
}
function disputeHistory(rec) {
  if (!rec.workerId) return [];
  const n = (d().commissions || []).filter((c) => c.workerId === rec.workerId && c.dispute).length;
  return n ? [`اعتراضاته على العمولات: ${ar(n)}`] : [];
}
function summary(rec) {
  const r = rec.requestId ? d().requests[rec.requestId] : null;
  const L = r ? reqLines(r) : recentLines(rec);
  return ['📋 ملخص المشكلة (تلقائي)'].concat(L, shareLines(rec), disputeHistory(rec)).join('\n');
}

// ───── الإنشاء
function create({ reporter, reporterId, partnerId, workerId, requestId, type, text }) {
  const types = TYPES[reporter]; if (!types) return { ok: false, error: 'نوع غير صحيح' };
  const ty = types[type] ? type : 'other';
  if (requestId) { const r = d().requests[requestId]; if (!r) return { ok: false, error: 'الطلب غير موجود' }; }
  const p = partnerOf(partnerId);
  const level = reporter === 'shop' ? (hasArea(p) ? 'area' : 'owner') : (ty === 'shop' && hasArea(p) ? 'area' : ty === 'shop' ? 'owner' : (p && p.userId ? 'shop' : hasArea(p) ? 'area' : 'owner'));
  const rec = { id: store.id('pg'), kind: 'manual', reporter, reporterId, partnerId: partnerId || null, workerId: workerId || null, requestId: requestId || null, type: ty, text: String(text || '').slice(0, 600), level, status: 'open', createdAt: now(), msgs: [] };
  rec.msgs.push({ at: now(), sys: true, text: summary(rec) });
  rec.msgs.push({ at: now() + 1, by: { role: reporter, id: reporterId }, text: `السبب: ${types[ty]}${rec.text ? '\n' + rec.text : ''}`, said: true });
  all()[rec.id] = rec; store.save(); return { ok: true, group: rec };
}

// ───── المشاكل الموجودة تظهر قروباً تلقائياً
function ensureLinked() {
  const A = all(); const have = new Set(Object.values(A).filter((g) => g.ref).map((g) => g.kind + ':' + g.ref));
  let n = 0;
  for (const t of Object.values(d().tickets || {})) {
    if (have.has('ticket:' + t.id)) continue;
    const r = d().requests[t.requestId] || {}; const w = d().workers[t.workerId] || {};
    A['pgt_' + t.id] = { id: 'pgt_' + t.id, kind: 'ticket', ref: t.id, reporter: t.reporter, partnerId: t.partnerId || w.partnerId || null, workerId: t.workerId || null, requestId: t.requestId || null, customerId: r.customerId || null, createdAt: t.createdAt || now(), msgs: [] }; n++;
  }
  for (const c of d().commissions || []) {
    if (!c.dispute || have.has('comm:' + c.id)) continue;
    const w = d().workers[c.workerId] || {};
    A['pgc_' + c.id] = { id: 'pgc_' + c.id, kind: 'comm', ref: c.id, reporter: 'worker', partnerId: w.partnerId || null, workerId: c.workerId, requestId: c.requestId || null, createdAt: (c.dispute && c.dispute.at) || now(), msgs: [] }; n++;
  }
  if (n) store.save();
}

const ticketOf = (g) => (d().tickets || {})[g.ref];
const commOf = (g) => (d().commissions || []).find((c) => c.id === g.ref);
function levelOf(g) {
  if (g.kind === 'manual') return g.status === 'closed' ? 'closed' : g.level;
  if (g.kind === 'ticket') { const t = ticketOf(g); return t ? (TSTAT[t.status] || 'closed') : 'closed'; }
  const c = commOf(g); if (!c || !c.dispute || c.dispute.status !== 'open') return 'closed';
  const st = require('./invoices').disputeStage(c); return st === 'supervisor' ? 'area' : st;
}
function titleOf(g) {
  const r = g.requestId ? d().requests[g.requestId] : null; const cr = r ? craftName(r.craft) : ''; const w = d().workers[g.workerId] || {};
  if (g.kind === 'manual') return `${(TYPES[g.reporter] || {})[g.type] || 'مشكلة'}${cr ? ' · ' + cr : ''}${w.name && g.reporter === 'worker' ? ' · ' + w.name : ''}`;
  if (g.kind === 'comm') { const c = commOf(g); return `اعتراض عمولة${c && c.dispute ? ': ' + (c.dispute.label || '') : ''}${cr ? ' · ' + cr : ''}${w.name ? ' · ' + w.name : ''}`; }
  const t = ticketOf(g) || {}; const T = require('./tickets').CATS; return `${t.reporter === 'worker' ? 'بلاغ فني' : 'شكوى عميل'}: ${((T[t.reporter] || {})[t.category]) || 'بلاغ'}${cr ? ' · ' + cr : ''}${w.name ? ' · ' + w.name : ''}`;
}
function membersOf(g, lvl) {
  const p = partnerOf(g.partnerId) || {}; const w = d().workers[g.workerId] || {}; const u = d().users[g.customerId] || {};
  const m = [];
  const rep = g.reporter;
  if (rep === 'customer') m.push({ role: 'customer', name: u.name || 'العميل' });
  if (rep === 'worker' || rep === 'customer') m.push({ role: 'worker', name: w.name || 'الفني' });
  if (rep !== 'area') m.push({ role: 'shop', name: p.name || 'المحل' });
  if (rep === 'shop' || rep === 'area' || hasArea(p) || lvl === 'area' || lvl === 'owner') m.push({ role: 'area', name: 'مشرف الحي' });
  if (rep === 'shop' || rep === 'area' || lvl === 'owner' || lvl === 'closed' || rep === 'customer') m.push({ role: 'owner', name: 'المالك' });
  return m;
}

// ───── الرؤية: من ينتمي للقروب
function areaScope(g, v, p) {
  const sh = p && p.shopId ? (d().shops || {})[p.shopId] : null; const r = g.requestId ? d().requests[g.requestId] : null; const w = g.workerId ? d().workers[g.workerId] : null;
  return [p, sh, r, w].filter(Boolean).some((x) => { try { return v.inScope(v.admin, x); } catch (e) { return false; } });
}
function canSee(g, v) {
  const lvl = levelOf(g);
  if (v.role === 'worker') return g.workerId === v.workerId;
  if (v.role === 'customer') return !!g.customerId && g.customerId === v.customerId && g.reporter === 'customer';
  if (v.role === 'shop') return !!g.partnerId && g.partnerId === v.partnerId;
  const p = partnerOf(g.partnerId);
  if (v.role === 'area') return (lvl === 'area' || lvl === 'owner' || g.reporter === 'shop' || g.reporter === 'area' || lvl === 'closed') && (v.inScope ? areaScope(g, v, p) : true) && !(g.reporter === 'area');
  if (v.role === 'owner') return lvl === 'owner' || g.reporter === 'shop' || g.reporter === 'area' || g.reporter === 'customer';
  return false;
}

function rowOf(g, v) {
  const lvl = levelOf(g); const msgs = fullMsgs(g);
  const last = msgs[msgs.length - 1] || {};
  return { id: g.id, title: titleOf(g), last: String(last.text || '').replace(/\n/g, ' ').slice(0, 70), at: last.at || g.createdAt, level: lvl, turn: lvl === 'closed' ? 'closed' : (v.role === 'customer' ? 'فريق معلم' : LV[lvl]), mine: lvl === v.role || (lvl === 'shop' && v.role === 'shop') || (lvl === 'area' && v.role === 'area') || (lvl === 'owner' && v.role === 'owner'), closed: lvl === 'closed', kind: g.kind, reporter: g.reporter };
}
function list(v) {
  ensureLinked();
  return Object.values(all()).filter((g) => canSee(g, v) && !(v.role === 'worker' && g.kind === 'ticket') && v.role !== 'customer').map((g) => rowOf(g, v)).sort((a, b) => (a.closed - b.closed) || (b.at - a.at)).slice(0, 80);
}

// ───── الرسائل: الملخص + السجل + ما كتبه الأعضاء
function fullMsgs(g) {
  const out = [];
  if (g.kind === 'manual') return (g.msgs || []).slice();
  const A = (g.msgs || []).slice();
  if (g.kind === 'ticket') {
    const t = ticketOf(g) || {}; const T = require('./tickets').CATS;
    out.push({ at: g.createdAt, sys: true, text: summary(g) });
    out.push({ at: g.createdAt + 1, by: { role: t.reporter === 'worker' ? 'worker' : 'customer' }, said: true, text: `السبب: ${((T[t.reporter] || {})[t.category]) || 'بلاغ'}${t.text ? '\n' + t.text : ''}` });
    for (const x of t.log || []) out.push({ at: x.at, sys: true, text: x.text });
    for (const m of (((d().requests[g.requestId] || {}).chat) || [])) if (m.from === 'customer' && m.at >= (t.createdAt || 0) && m.text && m.text !== 'صورة المشكلة') out.push({ at: m.at, by: { role: 'customer' }, said: true, text: m.text });
    if (t.photoAsk) out.push({ at: t.photoAsk.at, by: { role: 'shop' }, said: true, text: '📷 اطلب منك المحل صوراً توضّح المشكلة: صوّرها وأرسلها من الزر أسفل' });
    for (const x of t.photoSent || []) out.push({ at: x.at, by: { role: 'customer' }, said: true, photo: true, text: '📷 صورة المشكلة' });
    if (t.workerReply) out.push({ at: t.workerReply.at || g.createdAt + 2, by: { role: 'worker' }, said: true, text: t.workerReply.text });
    if (t.customerAnswer) out.push({ at: t.customerAnswer.at || g.createdAt + 3, by: { role: 'customer' }, said: true, text: t.customerAnswer.text });
  } else {
    const c = commOf(g) || {}; const dp = c.dispute || {};
    out.push({ at: g.createdAt, sys: true, text: summary(g) });
    out.push({ at: g.createdAt + 1, by: { role: 'worker' }, said: true, text: `السبب: ${dp.label || 'اعتراض'}${dp.text ? '\n' + dp.text : ''}` });
    if (dp.status && dp.status !== 'open') out.push({ at: dp.resolvedAt || now(), sys: true, text: dp.status === 'void' || dp.status === 'accepted' ? 'قُبل الاعتراض وحُذفت العمولة' : 'رُدّ الاعتراض: العمولة ثابتة' });
  }
  return out.concat(A).sort((a, b) => a.at - b.at);
}
const nameOf = (g, role) => { const m = membersOf(g, levelOf(g)).find((x) => x.role === role); return m ? m.name : ''; };

// ───── صندوق القرار
function box(g, v, cards) {
  const lvl = levelOf(g); const acts = [];
  if (lvl === 'closed') return acts;
  if (g.kind !== 'manual') { return (cards || []).filter((c) => String(c.id).endsWith(':' + g.ref)).flatMap((c) => [c.fix].concat(c.alts || [])).filter((a) => a && (a.op === 'post')).map((a) => ({ label: a.label, path: a.path, body: a.body || {}, confirm: a.confirm || null, done: a.done || null })); }
  if (v.role === lvl) { acts.push({ act: 'resolve', label: 'سجّل قراري (اكتبه في الخانة)', needsText: true }); if (lvl !== 'owner') acts.push({ act: 'escalate', label: 'صعّد لمن فوقي', confirm: 'يدخل من فوقك القروب ويصير القرار عنده. متأكد؟' }); }
  if (v.role === g.reporter && v.role !== lvl) acts.push({ act: 'withdraw', label: 'سحب المشكلة', confirm: 'تُغلق المشكلة. متأكد؟' });
  return acts;
}

function viewCustomer(g, v) {
  const lvl = levelOf(g); const A = ['worker', 'shop', 'area', 'owner'];
  const raw = fullMsgs(g).filter((m) => !m.sys && m.by);
  const msgs = [{ at: g.createdAt, sys: true, text: lvl === 'closed' ? 'أُغلق بلاغك. شكراً لصبرك' : 'بلاغك عند فريق معلم ويتابعه المسؤولون. يمكنك الكتابة هنا وسيصلهم' }]
    .concat(raw.map((m) => ({ at: m.at, sys: false, mine: m.by.role === 'customer', who: m.by.role === 'customer' ? '' : 'فريق معلم', text: m.text, photo: !!m.photo })));
  return { id: g.id, title: titleOf(g), sub: 'فريق معلم', banner: lvl === 'closed' ? 'أُغلق البلاغ' : 'قيد المتابعة', msgs, box: ((tk) => (g.kind === 'ticket' && tk && tk.photoAsk && !(tk.photoSent || []).length && lvl !== 'closed') ? [{ label: '📷 صوّر المشكلة وأرسل', photo: true, path: `/api/me/pgroups/${g.id}/photo`, done: 'وصلت صورتك إلى المحل' }] : [])(ticketOf(g)), members: [], level: lvl, readOnly: lvl === 'closed', kind: g.kind, mine: false };
}
function view(g, v, cards) {
  if (v.role === 'customer') return viewCustomer(g, v);
  const lvl = levelOf(g);
  const msgs = fullMsgs(g).map((m) => ({ at: m.at, sys: !!m.sys, mine: !!(m.by && m.by.role === v.role && (m.by.id == null || m.by.id === v.id)), who: m.by ? nameOf(g, m.by.role) || ({ owner: 'المالك', area: 'مشرف الحي', shop: 'المحل', worker: 'الفني', customer: 'العميل' })[m.by.role] : '', text: m.text, photo: !!m.photo }));
  const mem = membersOf(g, lvl);
  return { id: g.id, title: titleOf(g), sub: mem.map((x) => x.name).join(' · '), banner: lvl === 'closed' ? 'أُغلقت المشكلة' : `الدور الآن: ${LV[lvl]}`, msgs, box: box(g, v, cards), members: mem, level: lvl, readOnly: lvl === 'closed', kind: g.kind, mine: lvl === v.role };
}

function post(g, v, text) {
  const t = String(text || '').trim().slice(0, 600); if (!t) return { ok: false, error: 'اكتب رسالة' };
  if (levelOf(g) === 'closed') return { ok: false, error: 'المشكلة مغلقة' };
  g.msgs = g.msgs || []; g.msgs.push({ at: now(), by: { role: v.role, id: v.id }, text: t, said: true }); store.save(); return { ok: true };
}

function act(g, v, action, text) {
  if (g.kind !== 'manual') return { ok: false, error: 'القرار من الأزرار المعروضة' };
  const lvl = levelOf(g); if (lvl === 'closed') return { ok: false, error: 'المشكلة مغلقة' };
  const t = String(text || '').trim().slice(0, 600);
  if (action === 'withdraw') { if (v.role !== g.reporter) return { ok: false, error: 'ليس لك' }; g.status = 'closed'; g.msgs.push({ at: now(), sys: true, text: 'سحب صاحب المشكلة مشكلته وأُغلقت' }); store.save(); return { ok: true }; }
  if (v.role !== lvl) return { ok: false, error: 'الدور الآن عند ' + LV[lvl] };
  if (action === 'resolve') {
    if (!t) return { ok: false, error: 'اكتب قرارك في الخانة أولاً' };
    g.status = 'closed'; g.msgs.push({ at: now(), by: { role: v.role, id: v.id }, text: 'القرار: ' + t, said: true }); g.msgs.push({ at: now() + 1, sys: true, text: `✅ قرّر ${LV[lvl]} وأُغلقت المشكلة` });
    g.decision = { by: lvl, text: t, at: now() }; store.save(); return { ok: true };
  }
  if (action === 'escalate') {
    if (lvl === 'owner') return { ok: false, error: 'أنت أعلى مستوى' };
    const p = partnerOf(g.partnerId); const next = lvl === 'shop' && hasArea(p) ? 'area' : 'owner';
    g.level = next; g.msgs.push({ at: now(), sys: true, text: `⬆️ صعّد ${LV[lvl]} المشكلة إلى ${LV[next]}${t ? ': ' + t : ''}` }); store.save(); return { ok: true, next };
  }
  return { ok: false, error: 'إجراء غير معروف' };
}

// من يُنبَّه: مستخدمو المحل والمشرف (المالك يُنبَّه من الخادم)
function notifyUsers(g, level) {
  const p = partnerOf(g.partnerId); if (!p) return { users: [], owner: level === 'owner' };
  const ids = [];
  if (level === 'shop' && p.userId) ids.push(p.userId);
  if (level === 'area') { try { for (const u of require('./shopnotify').supervisorsOf(p)) if (u.id !== p.userId) ids.push(u.id); } catch (e) { /* لا شيء */ } }
  return { users: ids, owner: level === 'owner' };
}

module.exports = { TYPES, create, list, view, post, act, all, levelOf, canSee, titleOf, notifyUsers, ensureLinked, summary };
