// ربط المحل بمشرفه (2026-12-07): الأقرب أولاً، والمشرف يقبل أو يعتذر. المحل لا يتوقف بلا مشرف، ولا يُرسل له شيء.
const store = require('./store');
const persons = require('./persons');
const d = () => store.data();
const MAX_KM = () => Number(process.env.SUP_KM || 40);
const km = (a, b) => { const R = Math.PI / 180; const x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2; return Math.round(12742 * Math.asin(Math.sqrt(x)) * 10) / 10; };
const entry = (sid) => (sid ? Object.entries(d().staff || {}).find(([h, s]) => h.startsWith(sid) && s.role === 'area' && !s.test) : null);
const supName = (sid) => ((entry(sid) || [])[1] || {}).name || null;
const shopOf = (p) => (p && p.shopId && (d().shops || {})[p.shopId]) || null;

/** كل مشرفي المناطق مرتّبين بالأقرب إلى المحل: المسافة إلى أقرب حيّ من أحيائه */
const digits = (v) => String(v || '').replace(/\D/g, '');
const ownShop = (s, shop) => !!(shop && shop.phone && s.phone && digits(s.phone) === digits(shop.phone));   // قرار 2026-12-09 (أ)
function suggestFor(shop) {
  return Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test && !s.suspended && !ownShop(s, shop)).map(([h, s]) => {
    const ds = (s.districts || []).map((i) => (d().districts || {})[i]).filter(Boolean);
    const ks = shop && shop.lat != null ? ds.filter((x) => x.lat != null).map((x) => km(shop, x)) : [];
    const id = h.slice(0, 10);
    return { id, name: s.name, km: ks.length ? Math.min(...ks) : null, districts: ds.map((x) => x.name).join('، ') || 'بلا حي', shops: Object.values(d().shops || {}).filter((x) => x.supervisorId === id).length, declined: ((shop && shop.supDeclined) || []).includes(id) };
  }).sort((a, b) => (a.km == null) - (b.km == null) || a.km - b.km);
}
const near = (shop) => suggestFor(shop).filter((s) => s.km != null && s.km <= MAX_KM() && !s.declined);
/** لماذا لا يُرشَّح أحد */
function whyNone(shop) {
  if (!shop || shop.lat == null) return 'موقع المحل غير معروف';
  const all = suggestFor(shop);
  if (!all.length) return 'لا مشرف منطقة بعد';
  const far = all.find((s) => s.km != null && !s.declined);
  return far ? `لا مشرف قريباً: أقرب مشرف يبعد ${far.km} كم` : 'لا مشرف قريباً (أو اعتذروا)';
}

const noteBoth = (shop, sid, action, by) => {
  const e = entry(sid); const n = e ? e[1].name : '';
  persons.note(shop.phone, 'shop', action, n ? `المشرف ${n}` : null, by);
  if (e) persons.note({ phone: e[1].phone, email: e[1].email }, 'supervisor', action, shop.name, by);
};
function pushTo(sid, msg) {
  const e = entry(sid); const em = e && String(e[1].email || '').toLowerCase(); if (!em) return;
  for (const u of Object.values(d().users)) if (u.emailVerified && String(u.email || '').toLowerCase() === em) Promise.resolve(require('./push').send(u, msg)).catch(() => {});
}
const tell = (title, name) => { try { require('./directory').announce(title, name); } catch (e) {} };

function request(shop, sid, by) {
  if (!shop) return { error: 'لا سجلّ لموقع هذا المحل' };
  if (!entry(sid) || entry(sid)[1].suspended) return { error: 'اختر مشرف مناطق قائماً' };
  if (shop.supervisorId === sid) return { error: 'هو مشرفه الآن' };
  shop.supPending = { id: sid, at: Date.now(), by: by || null };
  shop.supDeclined = (shop.supDeclined || []).filter((x) => x !== sid);
  noteBoth(shop, sid, 'sup_request', by);
  pushTo(sid, { title: 'محل ينتظر قبولك', body: `${shop.name}: افتح معلم لتقبل الإشراف أو تعتذر`, data: { type: 'sup_request' } });
  store.save(); return { ok: true };
}
function respond(shop, sid, accept) {
  if (!shop || !shop.supPending || shop.supPending.id !== sid || !entry(sid)) return { error: 'لا طلب إشراف ينتظرك على هذا المحل' };
  delete shop.supPending;
  if (accept) shop.supervisorId = sid;
  else shop.supDeclined = [...new Set([...(shop.supDeclined || []), sid])];
  noteBoth(shop, sid, accept ? 'sup_accept' : 'sup_decline', supName(sid));
  tell(accept ? `قبل ${supName(sid)} الإشراف` : `اعتذر ${supName(sid)} عن الإشراف`, shop.name);
  store.save(); return { ok: true };
}
/** محل جديد بلا مشرف: يُرشَّح له الأقرب وينتظر قبوله */
function auto(p) {
  const shop = shopOf(p);
  if (!shop || p.test || p.type !== 'shop' || shop.supervisorId || shop.supPending) return null;
  const best = near(shop)[0]; if (!best) return null;
  request(shop, best.id, null); return best;
}
/** لا ربط بمشرف محذوف */
function clean() {
  let n = 0;
  for (const s of Object.values(d().shops || {})) {
    if (s.supervisorId && !entry(s.supervisorId)) { s.supervisorId = null; n++; }
    if (s.supPending && !entry(s.supPending.id)) { delete s.supPending; n++; }
  }
  if (n) store.save();
  return n;
}
/** ما تعرضه بطاقة المحل */
function card(p) {
  const shop = shopOf(p); if (!shop) return null;
  if (shop.supervisorId && entry(shop.supervisorId)) return { state: 'linked', id: shop.supervisorId, name: supName(shop.supervisorId) };
  if (shop.supPending && entry(shop.supPending.id)) return { state: 'pending', id: shop.supPending.id, name: supName(shop.supPending.id) };
  return { state: 'none', why: near(shop).length ? null : whyNone(shop) };
}
const unsupervised = () => Object.values(d().partners || {}).filter((p) => !p.test && p.type === 'shop' && p.status === 'active' && shopOf(p) && !shopOf(p).supervisorId && !shopOf(p).supPending);
const waitingFor = (sid) => Object.values(d().partners || {}).filter((p) => !p.test && (shopOf(p) || {}).supPending && shopOf(p).supPending.id === sid);

module.exports = { suggestFor, near, whyNone, request, respond, auto, clean, card, unsupervised, waitingFor, supName };
