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
module.exports = { build };
