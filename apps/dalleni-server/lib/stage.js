// المرحلة: نُقفل حياً واحداً قبل الذي يليه. الحي «مقفول» حين تكتمل حرفه الخمس: محل منضم شريكاً + صورة باركود موضوع في المحل.
// المسار الثاني (الملاحقة): طلبات خارج الحي الحالي تبقى مجموعاتٍ مستقلة بمدينتها وحرفتها، ولا تختلط بمهام الحي.
const store = require('./store');
const cfg = require('./config');
const d = () => store.data();
const st = () => { const x = d(); return x.stage || (x.stage = { order: [], closed: {}, qr: {} }); };
const crafts = () => cfg.crafts.filter((c) => c.id !== 'other');

function order() {
  const dist = require('./districts'); const ids = dist.list().map((x) => x.id); const s = st();
  s.order = [...s.order.filter((i) => ids.includes(i)), ...ids.filter((i) => !s.order.includes(i))];
  return s.order;
}
const currentId = () => order().find((i) => !st().closed[i]) || null;

// حالة خانة (حي × حرفة): none | joined | placed
function slot(districtId, craft) {
  const x = d(); const sid = (x.responsibles[districtId] || {})[craft]; const shop = sid && x.shops[sid];
  if (!shop) return { state: 'none' };
  const pt = require('./partners').byShop(shop.id); if (!pt) return { state: 'none' };
  const q = st().qr[shop.id];
  return { state: q && q.file ? 'placed' : 'joined', shopId: shop.id, shop: shop.name, phone: shop.phone || null, qr: q && q.file ? { at: q.at, by: q.by || null } : null };
}

function view({ invite } = {}) {
  const dist = require('./districts'); const x = d(); const s = st(); const cur = currentId();
  const dd = cur && x.districts[cur];
  let slots = [];
  if (dd) {
    slots = crafts().map((c) => {
      const sl = slot(cur, c.id);
      const out = { craft: c.id, craftName: c.name, ...sl };
      if (sl.state === 'none') out.candidates = (dist.candidates(cur, c.id, 3) || []).map((k) => ({ ...k, contactedAt: (x.shops[k.id] || {}).expansionContactedAt || (x.coverageContacts || {})[k.id] || null, invite: invite ? invite(x.shops[k.id], dd, c.id) : null }));
      return out;
    });
  }
  const placed = slots.filter((z) => z.state === 'placed').length; const joined = slots.filter((z) => z.state !== 'none').length;
  const ord = order();
  const chase = [];
  const expansion = require('./expansion');
  for (const g of expansion.groups()) {
    if (g.districtId === cur) continue;
    const top = expansion.ranked(g, 2);
    chase.push({ key: g.key, area: g.area || 'خارج الأحياء', craft: g.craft, craftName: require('./engine').craftName(g.craft), count: g.requests.length, oldest: g.oldest,
      candidates: top.map((c) => ({ shopId: c.s.id, name: c.s.name, phone: c.s.phone, km: c.km, score: c.score, contactedAt: c.s.expansionContactedAt || null, mapUrl: require('./relevance').mapUrl(c.s), invite: invite && !c.stub ? invite(c.s, g, g.craft, c.rating) : null })) });
  }
  return {
    current: dd ? { id: dd.id, name: dd.name } : null, done: !dd, closedCount: Object.keys(s.closed).length, total: ord.length,
    slots, joined, placed, total5: slots.length, canClose: !!dd && placed === slots.length,
    queue: ord.filter((i) => i !== cur && !s.closed[i]).slice(0, 5).map((i) => ({ id: i, name: (x.districts[i] || {}).name })),
    closed: Object.entries(s.closed).map(([i, at]) => ({ id: i, name: (x.districts[i] || {}).name, at })).sort((a, b) => b.at - a.at),
    chase: chase.slice(0, 20), chaseTotal: chase.reduce((n, g) => n + g.count, 0),
  };
}

const MAX = 700 * 1024;
function savePhoto(shopId, image, by, dir) {
  const fs = require('fs'); const path = require('path');
  const mt = String(image || '').match(/^data:image\/(jpeg|png);base64,(.+)$/); if (!mt) return { ok: false, code: 400, error: 'صورة غير صالحة' };
  const buf = Buffer.from(mt[2], 'base64'); if (buf.length > MAX) return { ok: false, code: 413, error: 'الصورة كبيرة' };
  const cur = currentId(); const sl = cur && crafts().map((c) => slot(cur, c.id)).find((z) => z.shopId === shopId);
  if (!sl) return { ok: false, code: 400, error: 'هذا المحل ليس من محلات الحي الحالي' };
  const q = st().qr[shopId];
  const file = `qr-${shopId}-${Date.now().toString(36)}.${mt[1] === 'png' ? 'png' : 'jpg'}`;
  fs.writeFileSync(path.join(dir, file), buf);
  if (q && q.file) { try { fs.unlinkSync(path.join(dir, path.basename(q.file))); } catch (_) {} }
  st().qr[shopId] = { file, at: Date.now(), by: by ? String(by).slice(0, 40) : null }; store.save();
  return { ok: true };
}
function removePhoto(shopId, dir) {
  const fs = require('fs'); const path = require('path'); const q = st().qr[shopId]; if (!q) return false;
  try { fs.unlinkSync(path.join(dir, path.basename(q.file))); } catch (_) {}
  delete st().qr[shopId]; store.save(); return true;
}
const photoFile = (shopId) => { const q = st().qr[shopId]; return q ? q.file : null; };

function close(by) {
  const v = view(); if (!v.current) return { ok: false, error: 'لا حي مفتوح' };
  if (!v.canClose) return { ok: false, error: `لم يكتمل الحي: ${v.placed} من ${v.total5} حرف فيها محل وباركود` };
  st().closed[v.current.id] = Date.now(); store.save();
  return { ok: true, closed: v.current.name, next: (currentId() && d().districts[currentId()] || {}).name || null, by };
}
// المالك يختار الحي التالي بنفسه إن أراد غير الترتيب الافتراضي
function focus(districtId) {
  if (!d().districts[districtId]) return false; const s = st(); order(); delete s.closed[districtId];
  s.order = [districtId, ...s.order.filter((i) => i !== districtId)]; store.save(); return true;
}

module.exports = { view, close, focus, savePhoto, removePhoto, photoFile, currentId };
