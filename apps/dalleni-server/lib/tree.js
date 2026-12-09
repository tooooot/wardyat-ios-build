// شجرة الشخص للمالك: من فوقه ومن تحته. مشرف ← محلاته ← فنيّو كل محل (ومؤسساتهم)؛ وللمحل والفني والمؤسسة ما يناسبهم.
const store = require('./store');
const network = require('./network');
const convert = require('./convert');
const d = () => store.data();

const nSup = (sid) => { const e = Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid)); return e ? { role: 'supervisor', id: sid, name: e[1].name, sub: (e[1].districts || []).map((i) => ((d().districts || {})[i] || {}).name).filter(Boolean).join('، ') || 'مشرف منطقة' } : null; };
const wState = (w) => (w.suspendedAt ? 'مجمَّد' : !w.claimed ? 'لم يسجّل' : w.partnerRemoved || !w.partnerId ? 'بلا محل' : w.verified ? (w.online ? 'متصل' : 'موثّق') : 'بانتظار التوثيق');
const nWorker = (w, withEst) => ({ role: 'worker', id: w.id, name: w.name, phone: w.phone, sub: wState(w), children: [], ...(withEst && w.estId && network.ests()[w.estId] ? { est: network.ests()[w.estId].name } : {}) });
const shopOf = (p) => (p.shopId && (d().shops || {})[p.shopId]) || null;
const nShop = (p, deep) => {
  const ws = Object.values(d().workers || {}).filter((w) => w.partnerId === p.id && !w.partnerRemoved && !w.test);
  const sh = shopOf(p); const viaInv = Object.values(d().invites || {}).some((x) => x.type === 'shop' && x.boundAt && ((x.userId && p.userId && x.userId === p.userId) || (x.phone && x.phone === p.phone)));
  const how = !sh ? '' : sh.test || p.test ? '🧪 تجربة' : sh.source === 'signup' ? (viaInv ? '🟢 سجّل بدعوة وبنفسه' : '🟢 سجّل بنفسه') : viaInv || sh.userId ? '🟢 سجّل بدعوة' : '🟠 عيّنتَه ولم يسجّل بنفسه';   // من أين جاء (طلب المالك 2026-12-06)
  return { role: 'shop', id: p.id, name: p.name, phone: p.phone, sub: `${how ? how + ' · ' : ''}${p.status === 'active' ? `${ws.length} فنيين` : 'مجمَّد'}`, children: deep ? ws.map((w) => nWorker(w, true)) : [] };
};
const nEst = (e, deep) => ({ role: 'est', id: e.id, name: e.name, phone: e.phone, sub: e.status === 'suspended' ? 'مجمَّدة' : e.confirmedAt ? 'مفعّلة' : 'تنتظر', children: deep ? network.workersOfEst(e).map((w) => nWorker(w)) : [] });

function build(role, id) {
  const x = convert.find(role, id); if (!x) return null;
  if (role === 'supervisor') {
    const shops = Object.values(d().shops || {}).filter((s) => s.supervisorId === x.sid);
    const parts = Object.values(d().partners || {}).filter((p) => !p.test && shops.some((s) => s.id === p.shopId));
    const root = { ...nSup(x.sid), phone: x.phone, children: parts.map((p) => nShop(p, true)) };
    root.sub = `${root.sub} · ${parts.length} محلات`; root.extra = shops.length > parts.length ? `${shops.length - parts.length} محلات من الخريطة بلا حساب بعد` : null;
    return { up: [], root };
  }
  if (role === 'shop') {
    const sh = shopOf(x.p); const sup = sh && sh.supervisorId ? nSup(sh.supervisorId) : null;
    return { up: sup ? [sup] : [], root: nShop(x.p, true) };
  }
  if (role === 'worker') {
    const w = x.w; const p = w.partnerId && !w.partnerRemoved ? (d().partners || {})[w.partnerId] : null; const sh = p && shopOf(p);
    const sup = sh && sh.supervisorId ? nSup(sh.supervisorId) : null; const e = w.estId && network.ests()[w.estId];
    const up = [sup, p && nShop(p, false)].filter(Boolean); if (e) up.push(nEst(e, false));
    return { up, root: nWorker(w, false) };
  }
  return { up: [], root: nEst(x.e, true) };
}

// ---------- الشجرة الكاملة (2026-12-09): كل الأدوار والدعوات بألوان التفاعل ----------
const DAY = 864e5;
/** مستوى التفاعل: idle رمادي · sent أصفر · opened برتقالي · setup أزرق · linked ربط بلا بيانات نشاط · hot أخضر غامق · warm أخضر · cold أحمر · frozen داكن */
const LEVELS = { idle: 'دعوة لم تُرسل', sent: 'أُرسلت ولم تُفتح', opened: 'فتح الرابط ولم يدخل', setup: 'دخل ولم يكمل', linked: 'مرتبط (لا بيانات نشاط بعد)', hot: 'نشط اليوم', warm: 'نشط هذا الأسبوع', cold: 'ارتبط ثم غاب أكثر من أسبوع', frozen: 'مجمَّد' };
const invLevel = (i) => (i.boundAt ? 'setup' : i.openedAt ? 'opened' : i.sentAt ? 'sent' : 'idle');
const actLevel = (at, frozen) => (frozen ? 'frozen' : !at ? 'linked' : Date.now() - at < DAY ? 'hot' : Date.now() - at < 7 * DAY ? 'warm' : 'cold');
const seenOf = (userId) => { const u = userId && (d().users || {})[userId]; return u ? u.seenAt || null : null; };
const myInv = (role, id) => Object.values(d().invites || {}).filter((i) => i.by && i.by.type === role && i.by.id === id && i.expiresAt !== 0);
const invStat = (list) => ({ total: list.length, sent: list.filter((i) => i.sentAt).length, opened: list.filter((i) => i.openedAt).length, done: list.filter((i) => i.doneAt).length });

function full() {
  const shops = d().shops || {}; const staff = d().staff || {};
  const lvlCount = {}; const bump = (l) => { lvlCount[l] = (lvlCount[l] || 0) + 1; };
  const mk = (n, level, last) => { n.level = level; n.last = last || null; if (!n.invite) bump(level); return n; };
  const pendingFor = (role, id) => myInv(role, id).filter((i) => !i.doneAt).map((i) => mk({ role: i.type, id: i.id, name: i.name, phone: i.phone, invite: true, sub: `دعوة ${LEVELS[invLevel(i)] ? '· ' + LEVELS[invLevel(i)] : ''}`, since: i.sentAt || i.createdAt, children: [] }, invLevel(i), null));
  const workerNode = (w) => mk({ role: 'worker', id: w.id, name: w.name, phone: w.phone, sub: `${wState(w)}${w.jobs ? ` · ${w.jobs} مهمة` : ''}`, children: [] }, actLevel(Math.max(seenOf(w.userId) || 0, w.lastSeen || 0) || null, !!w.suspendedAt), Math.max(seenOf(w.userId) || 0, w.lastSeen || 0) || null);
  const shopNode = (pt) => {
    const ws = Object.values(d().workers || {}).filter((w) => w.partnerId === pt.id && !w.partnerRemoved && !w.test && (w.claimed || w.userId));
    const inv = invStat(myInv('shop', pt.id));
    const n = { role: 'shop', id: pt.id, name: pt.name, phone: pt.phone, sub: `${ws.length} فنيين`, inv, children: [...ws.map(workerNode), ...pendingFor('shop', pt.id)] };
    return mk(n, actLevel(seenOf(pt.userId), pt.status !== 'active'), seenOf(pt.userId));
  };
  const supNode = ([h, st]) => {
    const sid = h.slice(0, 10); const mine = Object.values(shops).filter((x) => x.supervisorId === sid);
    const parts = Object.values(d().partners || {}).filter((p) => !p.test && mine.some((x) => x.id === p.shopId));
    const us = Object.values(d().users || {}).find((u) => u.emailVerified && st.email && String(u.email || '').toLowerCase() === String(st.email).toLowerCase());
    const dist = (st.districts || []).map((i) => ((d().districts || {})[i] || {}).name).filter(Boolean).join('، ');
    const n = { role: 'supervisor', id: sid, name: st.name, phone: st.phone, sub: `${dist || 'بلا حي'} · ${parts.length} محلات`, inv: invStat(myInv('supervisor', sid)), children: [...parts.map(shopNode), ...pendingFor('supervisor', sid)] };
    return mk(n, actLevel(us && seenOf(us.id), !!st.suspended), us && seenOf(us.id));
  };
  const sups = Object.entries(staff).filter(([, st]) => st.role === 'area' && !st.test).map(supNode);
  const supervised = new Set(Object.values(shops).filter((x) => x.supervisorId).map((x) => x.id));
  const loose = Object.values(d().partners || {}).filter((p) => !p.test && !supervised.has(p.shopId)).map(shopNode);
  const ests = Object.values(d().establishments || {}).filter((e) => !e.test);
  const estIds = new Set(ests.map((e) => e.id));
  const estNode = (e) => {
    const ws = Object.values(d().workers || {}).filter((w) => w.estId === e.id && !w.test && (w.claimed || w.userId));
    const n = { role: 'est', id: e.id, name: e.name, phone: e.phone, sub: `${e.confirmedAt ? 'معتمدة' : 'تنتظر اعتمادك'} · ${ws.length} فنيين`, children: ws.map(workerNode) };
    return mk(n, actLevel(seenOf(e.userId), !!e.suspendedAt), seenOf(e.userId));
  };
  const estNodes = ests.map(estNode);
  const free = Object.values(d().workers || {}).filter((w) => !w.test && (w.claimed || w.userId) && (!w.partnerId || w.partnerRemoved) && !(w.estId && estIds.has(w.estId))).map(workerNode);
  const ownerInv = myInv('owner', 'owner').filter((i) => !i.doneAt);
  const root = { role: 'owner', id: 'owner', name: 'معلم', sub: `${sups.length} مشرفين · ${loose.length + sups.reduce((a, x) => a + x.children.filter((c) => !c.invite).length, 0)} محلات`, children: [
    ...sups,
    ...(loose.length ? [{ role: 'group', id: 'loose', name: 'محلات بلا مشرف', sub: `${loose.length}`, children: loose, level: null }] : []),
    ...(estNodes.length ? [{ role: 'group', id: 'ests', name: 'مؤسسات', sub: `${estNodes.length}`, children: estNodes, level: null }] : []),
    ...(free.length ? [{ role: 'group', id: 'free', name: 'فنيون بلا محل', sub: `${free.length}`, children: free, level: null }] : []),
    ...(ownerInv.length ? [{ role: 'group', id: 'ownerinv', name: 'دعوات المالك المعلّقة', sub: `${ownerInv.length}`, children: ownerInv.map((i) => mk({ role: i.type, id: i.id, name: i.name, phone: i.phone, invite: true, sub: `دعوة · ${LEVELS[invLevel(i)]}`, children: [] }, invLevel(i), null)), level: null }] : []),
  ] };
  const all = Object.values(d().invites || {}).filter((i) => i.expiresAt !== 0);
  const byType = {}; for (const i of all) { const b = (byType[i.type] = byType[i.type] || { total: 0, sent: 0, done: 0 }); b.total++; if (i.sentAt) b.sent++; if (i.doneAt) b.done++; }
  return { root, levels: LEVELS, counts: lvlCount, invites: { ...invStat(all), byType, unsent: all.filter((i) => !i.sentAt && !i.doneAt).length }, trackingSince: Math.min(...Object.values(d().users || {}).map((u) => u.seenAt || Infinity)) };
}
module.exports = { build, full };
