// تبديل دور شخص (للمالك فقط): يُجمَّد دوره القديم بلا حذف سجلاته، وتُنشأ له دعوة جديدة من الصفر بالدور الجديد.
const store = require('./store');
const network = require('./network');
const partners = require('./partners');

const d = () => store.data();
const now = () => Date.now();
const OWNER = { type: 'owner', id: 'owner', name: 'إدارة معلم' };
const ROLES = ['supervisor', 'shop', 'worker', 'est'];

/** يقرأ هوية الشخص من دوره الحالي: الاسم والرقم والسجل */
function find(role, id) {
  const inv = network.invites()[id];   // البطاقة قد تحمل معرّف دعوته لا معرّف سجله
  if (inv && inv.type === role) id = (role === 'supervisor' ? inv.staffId : role === 'shop' ? inv.partnerId : role === 'worker' ? inv.workerId : inv.estId) || id;
  if (role === 'supervisor') {
    const h = Object.keys(d().staff || {}).find((x) => x.startsWith(String(id)) && d().staff[x].role === 'area'); if (!h) return null;
    const s = d().staff[h]; const inv = Object.values(network.invites()).find((x) => x.type === 'supervisor' && x.staffId === h.slice(0, 10));
    return { key: h, sid: h.slice(0, 10), name: s.name, phone: s.phone || (inv && inv.phone) || null, email: s.email || null };
  }
  if (role === 'shop') { const p = (d().partners || {})[id]; return p ? { p, name: p.name, phone: p.phone } : null; }
  if (role === 'worker') { const w = (d().workers || {})[id]; return w ? { w, name: w.name, phone: w.phone } : null; }
  if (role === 'est') { const e = network.ests()[id]; return e ? { e, name: e.name, phone: e.phone } : null; }
  return null;
}

/** ما سيحدث، بلا تنفيذ: لتأكيد المالك */
function plan(role, id) {
  const x = find(role, id); if (!x) return null;
  const out = { name: x.name, phone: x.phone, from: role, shops: 0, workers: 0, due: 0 };
  if (role === 'supervisor') {
    out.shops = Object.values(d().shops || {}).filter((s) => s.supervisorId === x.sid).length;
    out.due = (d().ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === x.sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0);
  }
  if (role === 'shop') out.workers = Object.values(d().workers || {}).filter((w) => w.partnerId === x.p.id && !w.partnerRemoved).length;
  if (role === 'est') out.workers = network.workersOfEst(x.e).length;
  return out;
}

/** حساب صاحب الدور الحالي (إن كان قد دخل): ينتقل معه إلى الدور الجديد */
function accountOf(role, x) {
  const us = d().users || {};
  const fromInv = (f) => (Object.values(network.invites()).find((i) => i.userId && us[i.userId] && f(i)) || {}).userId;
  if (role === 'shop') return us[x.p.userId] || us[fromInv((i) => i.partnerId === x.p.id)] || null;
  if (role === 'worker') return us[x.w.userId] || null;
  if (role === 'est') return us[x.e.userId] || null;
  return us[fromInv((i) => i.staffId === x.sid)] || Object.values(us).find((u) => x.email && u.emailVerified && String(u.email || '').toLowerCase() === x.email) || null;
}

/** يعطي الحساب دعوته الجديدة فوراً: بلا رابط ولا إرسال. ما ينقص (موقع المحل أو الحرفة) يسأله التطبيق */
function assign(inviteId, userId, identityFor) {
  const inv = network.invites()[inviteId]; const user = (d().users || {})[userId];
  if (!inv || !user) return { error: 'الدعوة أو الحساب غير موجود' };
  const r = network.bind(inv.token, user, { email: user.email, email_verified: user.emailVerified }, { identityFor, ua: 'owner-convert' });
  if (r.error) return r;
  inv.linkedBy = { at: now(), userId: user.id, how: 'owner' }; store.save();
  return { ok: true, done: !!r.inv.doneAt };
}

/** يجمّد الدور القديم. المال والسجلات تبقى */
function retire(role, x, opts) {
  const T = now();
  if (role === 'supervisor') {
    const others = Object.entries(d().staff).filter(([k, s]) => k !== x.key && s.role === 'area' && !s.test);
    const to = opts.transferTo && others.find(([k]) => k.startsWith(opts.transferTo));
    const mine = Object.values(d().shops || {}).filter((s) => s.supervisorId === x.sid);
    if (mine.length && !to) throw Object.assign(new Error('عنده محلات: اختر مشرفاً تنقل إليه محلاته'), { status: 400, needTransfer: true });
    if (to) {
      for (const s of mine) s.supervisorId = to[0].slice(0, 10);
      for (const i of Object.values(network.invites())) if (i.by && i.by.type === 'supervisor' && i.by.id === x.sid) i.by = { ...i.by, id: to[0].slice(0, 10), name: to[1].name };
    }
    d().formerStaff = d().formerStaff || {};
    d().formerStaff[x.sid] = { name: x.name, email: x.email, phone: x.phone, role: 'area', at: T };
    delete d().staff[x.key];
    const old = (i) => i.staffId === x.sid || (x.email && String(i.email || '').toLowerCase() === x.email);
    const olds = Object.values(network.invites()).filter(old).map((i) => i.id);
    network.release(old);
    for (const id of olds) network.invites()[id].expiresAt = 0;   // الرابط القديم يموت: لا يعيد صاحبه إلى دوره السابق
    return { shopsMoved: to ? mine.length : 0 };
  }
  if (role === 'shop') {
    let n = 0;
    for (const w of Object.values(d().workers || {})) if (w.partnerId === x.p.id && !w.partnerRemoved) { partners.removeWorker(x.p, w); n++; }
    partners.suspend(x.p, 'تبديل الدور بقرار المالك');
    const olds = Object.values(network.invites()).filter((i) => i.partnerId === x.p.id).map((i) => i.id);
    network.release((i) => i.partnerId === x.p.id);
    for (const id of olds) network.invites()[id].expiresAt = 0;
    delete x.p.userId;
    return { workersFreed: n };
  }
  if (role === 'worker') {
    const w = x.w;
    w.verified = false; w.online = false; w.paused = true; w.suspendedAt = T; w.convertedAt = T;
    const u = w.userId && d().users[w.userId]; if (u && u.role === 'worker') u.role = 'customer';
    network.release((i) => i.type === 'worker' && (i.workerId === w.id || (w.userId && i.userId === w.userId)));
    return {};
  }
  const e = x.e;
  e.status = 'suspended'; e.suspendedAt = T; e.convertedAt = T; delete e.userId;
  network.release((i) => i.type === 'est' && i.estId === e.id);
  return { workersFreed: network.workersOfEst(e).length };
}

/** دعوة جديدة من الصفر بالدور الجديد (رابط جديد، حالة «لم تُرسل») */
function freshInvite(to, name, phone, opts, normPhone) {
  const ph = normPhone(phone); if (!ph) throw Object.assign(new Error('لا رقم جوال لهذا الشخص: أضفه أولاً'), { status: 400 });
  let inv;
  if (to === 'est') {
    let e = Object.values(network.ests()).find((x) => x.phone === ph);
    if (!e) e = network.findOrCreateEst(name, ph);
    if (e.status === 'suspended' || e.convertedAt) { e.status = 'pending'; delete e.confirmedAt; delete e.userId; delete e.suspendedAt; delete e.convertedAt; }
    inv = network.estInvite(e, OWNER);
    if (inv.doneAt || inv.boundAt) network.release((i) => i.id === inv.id);
  } else {
    if (to === 'shop') {   // محل قديم مجمَّد برقمه: لا يلتقطه الربط بدل رحلة جديدة
      for (const p of Object.values(d().partners || {})) if (p.phone === ph && p.status === 'suspended' && p.suspendReason === 'تبديل الدور بقرار المالك') { p.phoneWas = p.phone; p.phone = null; }
    }
    let extra = null;
    if (to === 'supervisor' && opts.district) {
      const dd = require('./districts').list().find((z) => z.id === opts.district);
      if (!dd) throw Object.assign(new Error('الحي غير معروف'), { status: 400 });
      extra = { district: dd.id, districtName: dd.name };
    }
    if (to === 'worker' && opts.shopPartnerId) extra = { shopPartnerId: opts.shopPartnerId };
    const old = Object.values(network.invites()).find((i) => i.type === to && i.phone === ph && i.by.type === 'owner');
    if (old && (old.boundAt || old.doneAt)) network.release((i) => i.id === old.id);
    const r = network.add(to, [{ name, phone: ph }], OWNER, extra, (v) => v);
    if (r.failed.length) throw Object.assign(new Error(r.failed[0].error), { status: 400 });
    inv = network.invites()[r.added[0].id];
    const r2 = network.renew(inv.id); if (r2.error) throw Object.assign(new Error(r2.error), { status: 400 });
  }
  delete inv.sentAt; delete inv.openedAt; inv.convertedFrom = true; inv.createdAt = now();
  store.save();
  return network.view(inv);
}

function run(from, id, to, opts, normPhone, who) {
  if (!ROLES.includes(from) || !ROLES.includes(to)) throw Object.assign(new Error('دور غير صحيح'), { status: 400 });
  if (from === to) throw Object.assign(new Error('هذا دوره الحالي'), { status: 400 });
  const x = find(from, id); if (!x) throw Object.assign(new Error('غير موجود'), { status: 404 });
  if (!normPhone(x.phone)) throw Object.assign(new Error('لا رقم جوال محفوظ له: لا أستطيع إنشاء دعوة جديدة'), { status: 400 });
  const user = accountOf(from, x);
  const r = retire(from, x, opts);
  let invite = freshInvite(to, x.name, x.phone, opts, normPhone);
  let moved = null;
  if (user) {
    const a0 = assign(invite.id, user.id, opts.identityFor || (() => null));
    moved = a0.ok ? { done: a0.done } : { error: a0.error };
    invite = network.view(network.invites()[invite.id]);
  }
  const a = (d().audit = d().audit || []); a.push({ at: now(), what: 'convertRole', name: x.name, from, to, by: who || 'owner' }); if (a.length > 1000) a.splice(0, a.length - 1000); store.save();
  return { ok: true, name: x.name, from, to, ...r, invite, moved };
}

const dg = (v) => String(v || '').replace(/\D/g, '');
/** هل صاحب هذا الجوال/البريد مشرف منطقة؟ */
function isSupervisor({ phone, email }) {
  const em = String(email || '').toLowerCase();
  return Object.values(d().staff || {}).some((s) => s.role === 'area' && !s.test && ((phone && s.phone && dg(s.phone) === dg(phone)) || (em && String(s.email || '').toLowerCase() === em)));
}
/** المشرف بلا محل (قرار المالك 2026-12-09، يلغي «الخيار أ»): محله المسجّل يُجمَّد بلا حذف ويُفك عن حسابه ودعواته */
function noShopFor({ phone, email, userId }) {
  let n = 0;
  for (const p of Object.values(d().partners || {})) {
    if (p.test || p.status !== 'active') continue;
    const mine = (phone && p.phone && dg(p.phone) === dg(phone)) || (userId && p.userId === userId);
    if (!mine) continue;
    partners.suspend(p, 'صار مشرفاً: المشرف لا يملك محلاً');
    p.phoneWas = p.phone; delete p.userId;
    for (const i of Object.values(network.invites())) if (i.type === 'shop' && i.partnerId === p.id) { i.expiresAt = 0; }
    n++;
  }
  if (n) store.save(); return n;
}
/** بعد اعتماد دور شخص (مشرف أو محل أو مؤسسة أو فني مرتبط بحسابه) تُسحب كل دعواته المعلّقة من أي نوع (قرار المالك 2026-12-09: دور واحد، رحلة واحدة).
 *  ومن لم يرتبط دوره بعد: تبقى أحدث دعوة من كل نوع لرقمه فقط، فلا تتراكم الدعوات. تعيد عدد ما سُحب */
function tidyInvites() {
  let n = 0; const all = Object.values(network.invites());
  const roles = (phone, email) => {
    const r = new Set(); const em = String(email || '').toLowerCase();
    for (const s of Object.values(d().staff || {})) if (s.role === 'area' && !s.test && ((phone && s.phone && dg(s.phone) === dg(phone)) || (em && String(s.email || '').toLowerCase() === em))) r.add('supervisor');
    for (const p of Object.values(d().partners || {})) if (!p.test && p.userId && p.status === 'active' && phone && p.phone && dg(p.phone) === dg(phone)) r.add('shop');
    for (const e of Object.values(d().establishments || {})) if (!e.test && e.userId && e.confirmedAt && phone && e.phone && dg(e.phone) === dg(phone)) r.add('est');
    for (const w of Object.values(d().workers || {})) if (!w.test && w.userId && w.claimed && w.partnerId && !w.partnerRemoved && phone && w.phone && dg(w.phone) === dg(phone)) r.add('worker');
    return r;
  };
  const open = all.filter((i) => i.expiresAt !== 0 && !i.doneAt && i.phone);
  for (const i of open) { if (roles(i.phone, i.email).size) { i.expiresAt = 0; n++; } }
  const left = open.filter((i) => i.expiresAt !== 0); const byKey = new Map();
  for (const i of left) { const k = `${dg(i.phone)}:${i.type}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(i); }
  for (const l of byKey.values()) { l.sort((a, b) => (b.openedAt || b.sentAt || b.createdAt || 0) - (a.openedAt || a.sentAt || a.createdAt || 0)); for (const i of l.slice(1)) { if (i.boundAt) continue; i.expiresAt = 0; n++; } }
  if (n) store.save(); return n;
}
/** عند الإقلاع: كل مشرف له محل نشط يُجمَّد محله */
function repairShops() {
  let n = 0;
  for (const [h, s] of Object.entries(d().staff || {})) {
    if (s.role !== 'area' || s.test) continue;
    const accounts = Object.values(d().users || {}).filter((u) => u.emailVerified && s.email && String(u.email || '').toLowerCase() === String(s.email).toLowerCase()).map((u) => u.id);
    n += noShopFor({ phone: s.phone, userId: null }) + accounts.reduce((a, id) => a + noShopFor({ phone: null, userId: id }), 0);
  }
  return n;
}

/** يصلح من بدّلهم المالك من مشرف إلى محل قبل أن يموت رابطهم القديم فعادوا مشرفين: يبقى دوره الجديد وحده */
function repair() {
  let n = 0;
  for (const a of d().audit || []) {
    if (a.what !== 'convertRole' || a.from !== 'supervisor' || a.to !== 'shop') continue;
    const h = Object.keys(d().staff || {}).find((k) => d().staff[k].role === 'area' && d().staff[k].name === a.name); if (!h) continue;
    const s = d().staff[h], sid = h.slice(0, 10);
    const p = Object.values(d().partners || {}).find((x) => x.status === 'active' && x.userId && s.phone && String(x.phone || '').replace(/\D/g, '') === String(s.phone).replace(/\D/g, '')) || Object.values(d().partners || {}).find((x) => x.status === 'active' && x.name === a.name && x.userId);
    if (!p || Object.values(d().shops || {}).some((x) => x.supervisorId === sid && String(x.phone || '').replace(/\D/g, '') !== String(s.phone || '').replace(/\D/g, ''))) continue;   // محلها هي لا يمنع
    for (const x of Object.values(d().shops || {})) if (x.supervisorId === sid) delete x.supervisorId;
    d().formerStaff = d().formerStaff || {}; d().formerStaff[sid] = { name: s.name, email: s.email, phone: s.phone, role: 'area', at: now() };
    delete d().staff[h];
    for (const i of Object.values(network.invites())) if (i.type === 'supervisor' && (i.staffId === sid || i.phone === s.phone)) { i.expiresAt = 0; }
    n++;
  }
  if (n) store.save(); return n;
}

module.exports = { tidyInvites, isSupervisor, noShopFor, repairShops, repair, plan, run, assign, find, OWNER };
