'use strict';
// تحكم المدير بفريقه: إيقاف/تشغيل، تذكير بالتحصيل، نقل عمال محل إلى محل، ومراسلة خاصة (خارج الطلبات).
// النطاق: المالك الكل، المشرف محلات حيّه وعمالها، المحل عماله. كل فعل يُسجَّل باسم من فعله ويصل صاحبه تنبيهاً.
const store = require('./store');
const d = () => store.data();
const now = () => Date.now();
const partners = () => require('./partners');
const collection = () => require('./collection');
const sup = (p) => {
  try {
    let l = require('./shopnotify').supervisorsOf(p).filter((u) => u.id !== p.userId);
    if (!l.length && p.test) {   // محلات التجربة: مشرف التجربة (سجله test) يُحسب مشرفاً لها
      const sh = p.shopId && (d().shops || {})[p.shopId]; const e = sh && sh.supervisorId && Object.entries(d().staff || {}).find(([h, x]) => h.startsWith(sh.supervisorId));
      if (e && e[1].email) l = Object.values(d().users).filter((u) => u.emailVerified && String(u.email || '').toLowerCase() === e[1].email.toLowerCase());
    }
    return l;
  } catch (e) { return []; }
};
const partnerOfUser = (u) => Object.values(d().partners || {}).find((x) => x.userId === u.id && x.status === 'active') || null;
const workerOfUser = (u) => Object.values(d().workers || {}).find((x) => x.userId === u.id) || null;
const isOwner = (who) => !!who && who.role === 'owner';

// هل يدير هذا المستخدم هذا المحل؟ ('manager' | 'supervisor' | null)
const scopeShop = (user, who, p) => (isOwner(who) ? 'manager' : (who && who.role === 'area' && sup(p).some((u) => u.id === user.id)) ? 'supervisor' : null);
const scopeWorker = (user, who, w) => {   // w: العامل أو معرّفه
  if (typeof w === 'string') w = d().workers[w]; if (!w) return null;
  const p = w.partnerId && (d().partners || {})[w.partnerId];
  if (isOwner(who)) return { w, as: 'manager' };
  const mine = partnerOfUser(user); if (mine && w.partnerId === mine.id) return { w, as: 'shop' };
  if (p && who && who.role === 'area' && sup(p).some((u) => u.id === user.id)) return { w, as: 'supervisor' };
  return null;
};
const showTest = (user) => !!(user.test || user.lab);

function push(to, title, body, tag) { try { if (to) require('./push').send(to, { title, body, data: { type: 'team' }, tag: tag || 'team' }).catch(() => {}); } catch (e) { /* التنبيه لا يوقف الفعل */ } }
const log = (kind, by, target, extra) => { const L = (d().teamLog = d().teamLog || []); L.push({ at: now(), kind, by: by.name || '', target, ...(extra || {}) }); if (L.length > 500) L.splice(0, L.length - 500); };

function dueOf(w) { try { const s = require('./collection').stageOf(w); return s ? s.amount : 0; } catch (e) { return 0; } }

function roster(user, who) {
  const t = showTest(user); const out = { shops: [], workers: [] };
  const ps = Object.values(d().partners || {}).filter((p) => p.type === 'shop' && (t || !p.test));
  for (const p of ps) {
    const as = scopeShop(user, who, p); const mine = partnerOfUser(user);
    if (!as && !(mine && mine.id === p.id)) continue;
    const ws = partners().workersOf(p).filter((w) => (t || !w.test) && w.claimed && w.userId);   // المنضمّون فعلاً فقط، لا المدعوّون
    if (as) out.shops.push({ id: p.id, name: p.name, status: p.status, workers: ws.length, userId: p.userId || null, phone: p.phone || null, photo: ((d().users[p.userId] || {}).photo) || null });
    for (const w of ws) out.workers.push({ id: w.id, name: w.name, shop: p.name, shopId: p.id, paused: !!w.paused, online: !!w.online, due: dueOf(w), userId: w.userId || null, phone: w.phone || null, photo: w.photo || ((d().users[w.userId] || {}).photo) || null, rating: w.ratingCount > 0 ? Math.round(w.rating * 10) / 10 : null, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0 });
  }
  out.workers = out.workers.slice(0, 80);
  return out;
}

function pause(user, who, wid, on) {
  const w = d().workers[wid]; if (!w) return { ok: false, error: 'العامل غير موجود' };
  const a = scopeWorker(user, who, w); if (!a) return { ok: false, error: 'ليس ضمن فريقك' };
  w.paused = !!on; if (w.paused) w.online = false; w.pausedBy = on ? { name: user.name || '', at: now() } : null;
  log(on ? 'pause' : 'resume', user, w.name); store.save();
  push(d().users[w.userId], on ? 'أُوقف حسابك مؤقتاً' : 'أُعيد تشغيل حسابك', on ? `أوقفك ${user.name || 'مديرك'} عن استقبال الطلبات. تواصل معه.` : 'يمكنك الآن استقبال الطلبات.', 'team-pause');
  return { ok: true, paused: w.paused };
}

function remind(user, who, wid) {
  const w = d().workers[wid]; if (!w) return { ok: false, error: 'العامل غير موجود' };
  const a = scopeWorker(user, who, w); if (!a) return { ok: false, error: 'ليس ضمن فريقك' };
  const amt = dueOf(w); if (!(amt > 0)) return { ok: false, error: 'لا مستحقات عليه' };
  collection().contact(w, `${collection().AS_AR[a.as]} ${user.name || ''}`.trim(), 'app');
  const text = `تذكير من ${user.name || 'مديرك'}: عليك ${amt} ريال مستحقة لمعلم. سدّد ما عليك قبل موعد التحصيل وارفع الإيصال من «المالية».`;
  push(d().users[w.userId], 'تذكير بموعد التحصيل', text, 'team-remind');
  tdmPost('worker', w.id, user, text, true);
  log('remind', user, w.name, { amount: amt }); store.save();
  return { ok: true, amount: amt };
}

// نقل كل عمال محل متوقف إلى محل آخر: الوجهة ضمن نطاق من ينقل ونشطة
function move(user, who, fromId, toId) {
  const f = (d().partners || {})[fromId], t = (d().partners || {})[toId];
  if (!f || !t || f.id === t.id) return { ok: false, error: 'اختر محلاً آخر' };
  if (!scopeShop(user, who, f) || !scopeShop(user, who, t)) return { ok: false, error: 'المحلان ليسا ضمن نطاقك' };
  if (t.status !== 'active') return { ok: false, error: 'المحل الوجهة غير نشط' };
  const ws = partners().workersOf(f); if (!ws.length) return { ok: false, error: 'لا عمال في هذا المحل' };
  for (const w of ws) { w.movedFrom = { id: f.id, name: f.name, at: now() }; w.partnerId = t.id; w.partnerSince = now(); w.partnerRemoved = null; delete w.heldForShop;
    push(d().users[w.userId], 'انتقلت إلى فريق جديد', `نقلك ${user.name || 'المشرف'} إلى «${t.name}» لأن «${f.name}» توقف. عملك مستمر.`, 'team-move'); }
  log('move', user, f.name, { to: t.name, n: ws.length }); store.save();
  push(d().users[t.userId], 'عمال جدد في فريقك', `انضم إليك ${ws.length} عمال من «${f.name}».`, 'team-move');
  return { ok: true, moved: ws.length, to: t.name };
}

function shopPause(user, who, pid, on) {
  const p = (d().partners || {})[pid]; if (!p) return { ok: false, error: 'المحل غير موجود' };
  if (!scopeShop(user, who, p)) return { ok: false, error: 'ليس ضمن نطاقك' };
  if (on) partners().suspend(p, `أوقفه ${user.name || 'المشرف'}`); else { p.status = 'active'; delete p.suspendedAt; delete p.suspendReason; }
  log(on ? 'shop-pause' : 'shop-resume', user, p.name); store.save();
  push(d().users[p.userId], on ? 'أُوقف محلك مؤقتاً' : 'أُعيد تشغيل محلك', on ? `أوقف ${user.name || 'مشرفك'} محلك. تواصل معه.` : 'محلك نشط من جديد.', 'team-shop');
  return { ok: true, status: p.status };
}

// المراسلة الخاصة: خيط واحد لكل عامل/محل يجمعه بمن يديره، خارج أي طلب
const T = () => (d().tdm = d().tdm || {});
function tdmTarget(user, who, kind, id) {
  if (kind === 'worker') { const w = d().workers[id]; if (!w || !w.claimed || !w.userId) return null; const own = w.userId === user.id; const a = own ? null : scopeWorker(user, who, w); return own || a ? { kind, id, name: w.name, self: own, targetUser: d().users[w.userId], managers: () => managersOfWorker(w) } : null; }
  if (kind === 'sup') { const e = staffOf(String(id)); if (!e) return null; const u = userByEmail(e[1].email); const own = !!u && u.id === user.id; if (!own && !isOwner(who)) return null; return { kind, id, name: e[1].name, self: own, targetUser: u, managers: () => [] }; }
  if (kind === 'shop') { const p = (d().partners || {})[id]; if (!p || !p.userId) return null; const own = p.userId === user.id; const a = own ? null : scopeShop(user, who, p); return own || a ? { kind, id, name: p.name, self: own, targetUser: d().users[p.userId], managers: () => sup(p) } : null; }
  return null;
}
function managersOfWorker(w) { const p = w.partnerId && (d().partners || {})[w.partnerId]; const l = []; if (p && d().users[p.userId]) l.push(d().users[p.userId]); if (p) l.push(...sup(p)); return l; }
function tdmGet(user, who, kind, id) {
  if (kind === 'self') { const w = workerOfUser(user); const p = partnerOfUser(user); if (w) { kind = 'worker'; id = w.id; } else if (p) { kind = 'shop'; id = p.id; } else if (who && who.role === 'area') { const e = Object.entries(d().staff || {}).find(([, x]) => x.email && String(x.email).toLowerCase() === String(user.email || '').toLowerCase()); if (!e) return { ok: false, error: 'لا فريق لك' }; kind = 'sup'; id = e[0].slice(0, 10); } else return { ok: false, error: 'لا فريق لك' }; }
  const t = tdmTarget(user, who, kind, id); if (!t) return { ok: false, error: 'ليس ضمن فريقك' };
  const msgs = (T()[`${kind}:${id}`] || []).slice(-60).map((m) => ({ text: m.text, at: m.at, by: m.name, mine: m.uid === user.id, sys: !!m.sys }));
  return { ok: true, kind, id, name: t.name, msgs, self: t.self };
}
function tdmPost(kind, id, user, text, sys) {   // الرسالة تدخل المحادثة الموحّدة بين المرسل وصاحب العقدة
  const tu = kind === 'worker' ? (d().workers[id] || {}).userId : kind === 'shop' ? ((d().partners || {})[id] || {}).userId : null; if (!tu || tu === user.id) return;
  require('./chatx').add(user.id, tu, { from: user.id, text: String(text).slice(0, 1000), ...(sys ? { sys: 1 } : {}) });
}
function tdmSend(user, who, kind, id, text) {
  text = String(text || '').trim(); if (!text) return { ok: false, error: 'اكتب الرسالة' };
  if (kind === 'self') { const w = workerOfUser(user); const p = partnerOfUser(user); if (w) { kind = 'worker'; id = w.id; } else if (p) { kind = 'shop'; id = p.id; } else if (who && who.role === 'area') { const e = Object.entries(d().staff || {}).find(([, x]) => x.email && String(x.email).toLowerCase() === String(user.email || '').toLowerCase()); if (!e) return { ok: false, error: 'لا فريق لك' }; kind = 'sup'; id = e[0].slice(0, 10); } else return { ok: false, error: 'لا فريق لك' }; }
  const t = tdmTarget(user, who, kind, id); if (!t) return { ok: false, error: 'ليس ضمن فريقك' };
  tdmPost(kind, id, user, text);
  if (t.self) for (const m of t.managers()) push(m, `رسالة من ${user.name || t.name}`, text.slice(0, 100), 'tdm'); else push(t.targetUser, `رسالة من ${user.name || 'مديرك'}`, text.slice(0, 100), 'tdm');
  return { ok: true };
}


// شجرة الفريق: المالك ← المشرفون ← محلاتهم ← فنيوها. اللون: متصل/غير متصل/موقوف. كل عقدة صفحتها وتحكمها منها.
const staffOf = (hash10) => Object.entries(d().staff || {}).find(([h]) => h.startsWith(hash10));
const userByEmail = (em) => em && Object.values(d().users).find((u) => u.emailVerified && String(u.email || '').toLowerCase() === String(em).toLowerCase());
function tree(user, who) {
  const t = showTest(user); const mine = partnerOfUser(user);
  const mkW = (w) => ({ kind: 'worker', uid: w.userId, id: w.id, name: w.name, phone: w.phone || null, photo: w.photo || ((d().users[w.userId] || {}).photo) || null, state: w.paused ? 'paused' : w.online ? 'on' : 'off', due: dueOf(w), rating: w.ratingCount > 0 ? Math.round(w.rating * 10) / 10 : null, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0, children: [] });
  const mkS = (p) => { const ws = partners().workersOf(p).filter((w) => (t || !w.test) && w.claimed && w.userId).map(mkW);
    return { kind: 'shop', uid: p.userId, id: p.id, name: p.name, phone: p.phone || null, photo: ((d().users[p.userId] || {}).photo) || null, state: p.status !== 'active' ? 'paused' : ws.some((w) => w.state === 'on') ? 'on' : 'off', children: ws }; };
  const shops = Object.values(d().partners || {}).filter((p) => p.type === 'shop' && p.userId && (t || !p.test));
  const inScope = shops.filter((p) => scopeShop(user, who, p) || (mine && mine.id === p.id));
  if (!isOwner(who) && !(who && who.role === 'area')) return { roots: inScope.filter((p) => mine && mine.id === p.id).map(mkS) };
  const bySup = {}; const loose = [];
  for (const p of inScope) { const sh = p.shopId && (d().shops || {})[p.shopId]; const key = sh && sh.supervisorId ? sh.supervisorId : null; const node = mkS(p); if (key) (bySup[key] = bySup[key] || []).push(node); else loose.push(node); }
  const roots = [];
  for (const [h, e] of Object.entries(d().staff || {})) {
    if (e.role !== 'area' || (!t && e.test)) continue; const id = h.slice(0, 10); const u = userByEmail(e.email);
    if (!isOwner(who) && !(u && u.id === user.id)) continue;
    const kids = Object.keys(bySup).filter((k) => h.startsWith(k)).flatMap((k) => bySup[k]);
    roots.push({ kind: 'sup', uid: u ? u.id : null, id, name: e.name || (u && u.name) || 'مشرف', phone: e.phone || (u && u.phone) || null, photo: (u && u.photo) || null, state: u ? 'on' : 'off', children: kids });
  }
  if (isOwner(who) && loose.length) roots.push({ kind: 'group', id: 'loose', name: 'محلات بلا مشرف', state: 'off', children: loose });
  return { roots };
}

// من يديرني (للعامل والمحل): تظهر دوائرهم في «فريقي» ويفتح ملفهم للمراسلة
function managers(user) {
  const w = workerOfUser(user); const p = partnerOfUser(user); const out = [];
  const add = (u, role) => { if (u && !out.some((x) => x.userId === u.id)) out.push({ userId: u.id, name: u.name || role, role, phone: u.phone || null, photo: u.photo || null }); };
  if (w) { const sp = w.partnerId && (d().partners || {})[w.partnerId]; if (sp) { add(d().users[sp.userId], 'المحل'); sup(sp).forEach((u) => add(u, 'مشرف الحي')); } }
  else if (p) sup(p).forEach((u) => add(u, 'مشرف الحي'));
  return { items: out, kind: w ? 'worker' : 'shop' };
}

// ===== ملف الشخص للإدارة: الهوية والسيارة وطلباته، واعتمادها. للمالك ولمن يُدير الشخص فقط =====
const fs = require('fs'); const path = require('path');
const dataSub = (sub) => path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), sub);
function downUids(user, who) {   // أتباعي فقط (لا مدرائي)
  const set = new Set(); const walk = (n) => { if (n.uid) set.add(n.uid); (n.children || []).forEach(walk); };
  try { (tree(user, who).roots || []).forEach(walk); } catch (e) { /* لا شجرة */ }
  set.delete(user.id); return set;
}
const mayManage = (user, who, uid) => !!uid && uid !== user.id && (isOwner(who) || downUids(user, who).has(uid));
function ordersOfUid(uid) {
  const u = d().users[uid]; if (!u) return [];
  const wids = new Set(); const w = workerOfUser(u); if (w) wids.add(w.id);
  const p = Object.values(d().partners || {}).find((x) => x.userId === uid && x.type === 'shop'); if (p) partners().workersOf(p).forEach((x) => wids.add(x.id));
  const seen = new Set(); const out = [];
  for (const r of Object.values(d().requests || {})) {
    if (!(r.customerId === uid || wids.has(r.assignedWorkerId))) continue;
    let root = r; try { root = require('./casefile').rootOf(r); } catch (e) { /* الطلب نفسه */ }
    if (seen.has(root.id) || (root.test && !u.test && !u.lab)) continue; seen.add(root.id);
    const cu = d().users[root.customerId] || {}; let craft = ''; try { craft = require('./engine').craftName(root.craft); } catch (e) { /* بلا اسم */ }
    out.push({ id: root.id, craft, status: root.status, at: root.createdAt || 0, price: root.price || null, customer: String(cu.name || '').trim().split(/\s+/)[0] || 'عميل', rating: root.review ? root.review.workerRating || null : null });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, 100);
}
function person(user, who, uid) {
  if (!mayManage(user, who, uid)) return { ok: false, error: 'ليس ضمن فريقك' };
  const u = d().users[uid]; if (!u) return { ok: false, error: 'غير موجود' }; const w = workerOfUser(u);
  const V = (w && w.vehicle) || u.vehicle || null; const idStatus = (w && w.idStatus && w.idStatus !== 'none' ? w.idStatus : null) || u.idStatus || null;
  const hasId = !!((w && w.idFile) || u.idFile);
  const shopP = Object.values(d().partners || {}).find((x) => x.userId === uid && x.type === 'shop');
  const ctl = w ? { kind: 'worker', id: w.id, state: w.paused ? 'paused' : w.online ? 'on' : 'off', due: dueOf(w) } : shopP ? { kind: 'shop', id: shopP.id, state: shopP.status !== 'active' ? 'paused' : 'on' } : null;
  return { ok: true, ctl, uid, name: u.name || '', bio: u.bio || '', idStatus, hasId, vehicle: V ? { type: V.type, color: V.color, plate: V.plate, status: V.status, hasImage: !!V.image } : null, canDecide: isOwner(who), orders: ordersOfUid(uid) };
}
function personFile(user, who, uid, which) {
  if (!mayManage(user, who, uid)) return null; const u = d().users[uid]; if (!u) return null; const w = workerOfUser(u);
  const name = which === 'id' ? ((w && w.idFile) || u.idFile) : which === 'car' ? (((w && w.vehicle) || u.vehicle || {}).image) : null; if (!name) return null;
  const f = path.join(dataSub(which === 'id' ? 'ids' : 'private'), path.basename(name)); if (!fs.existsSync(f)) return null;
  return { path: f, type: f.endsWith('.png') ? 'image/png' : 'image/jpeg' };
}
function decide(user, who, uid, what, ok, note) {   // اعتماد/رفض الهوية أو السيارة: للمالك وحده
  if (!isOwner(who)) return { ok: false, error: 'القرار للمالك' }; const u = d().users[uid]; if (!u) return { ok: false, error: 'غير موجود' }; const w = workerOfUser(u);
  const n = String(note || '').slice(0, 200);
  if (what === 'id') { if (w && w.idFile) { w.idStatus = ok ? 'approved' : 'rejected'; w.idNote = ok ? null : (n || 'الصورة غير واضحة، أعد رفعها'); w.idReviewedAt = now(); if (ok) w.verified = true; } else if (u.idFile) { u.idStatus = ok ? 'approved' : 'rejected'; u.idNote = ok ? null : (n || 'الصورة غير واضحة، أعد رفعها'); } else return { ok: false, error: 'لا هوية مرفوعة' }; }
  else if (what === 'car') { const V = (w && w.vehicle) || u.vehicle; if (!V) return { ok: false, error: 'لا سيارة' }; V.status = ok ? 'verified' : 'rejected'; V.note = ok ? null : (n || 'الصورة غير واضحة'); }
  else return { ok: false, error: 'غير معروف' };
  log('decide-' + what, user, u.name || uid, { ok }); store.save();
  push(u, ok ? (what === 'id' ? 'تم توثيق هويتك' : 'اعتُمدت سيارتك') : (what === 'id' ? 'هويتك تحتاج إعادة رفع' : 'سيارتك تحتاج إعادة رفع'), ok ? 'شكراً لإكمال ملفك' : (n || 'أعد رفع صورة أوضح'), 'team-decide');
  return { ok: true };
}
module.exports = { person, personFile, decide, ordersOfUid, downUids, tree, managers, roster, pause, remind, move, shopPause, tdmGet, tdmSend };
