// الأحياء والمحلات المسؤولة: كل حي فيه محل مسؤول واحد لكل حرفة (عدد المحلات = عدد الحرف)، وهو أول من يُراسَل بطلب حيّه.
// إحداثيات أحياء جدة أدناه تقريبية (مراكز تقريبية) تُراجَع وتُعدَّل من الإدارة؛ التوجيه بأقرب مركز حي.
const store = require('./store');
const cfg = require('./config');
const { km } = require('./geo');

const SEED = [
  ['الروضة', 21.580, 39.142], ['الزهراء', 21.578, 39.135], ['الشاطئ', 21.582, 39.110], ['السلامة', 21.595, 39.145], ['الحمراء', 21.530, 39.155],
  ['النعيم', 21.590, 39.160], ['النزهة', 21.625, 39.145], ['المحمدية', 21.645, 39.120], ['الصفا', 21.595, 39.205], ['الفيصلية', 21.535, 39.175],
  ['البغدادية', 21.490, 39.175], ['العزيزية', 21.510, 39.220], ['الرحاب', 21.560, 39.200], ['الأندلس', 21.575, 39.180], ['أبحر الشمالية', 21.750, 39.110],
  ['أبحر الجنوبية', 21.700, 39.100], ['الربوة', 21.560, 39.170], ['الحمدانية', 21.520, 39.260], ['الصحيفة', 21.480, 39.190], ['الخالدية', 21.540, 39.150],
];

const d = () => store.data();
function ensure() {
  const x = d();
  if (!x.districts) { x.districts = {}; SEED.forEach(([name, lat, lng], i) => { const id = `d${i + 1}`; x.districts[id] = { id, name, lat, lng, approx: true }; }); store.save(); }
  if (!x.responsibles) x.responsibles = {};
  return x;
}
const list = () => Object.values(ensure().districts);
const nearest = (p, maxKm = 15) => { let best = null; for (const dd of list()) { const k = km(p, dd); if (k <= maxKm && (!best || k < best.k)) best = { d: dd, k }; } return best ? best.d : null; };
const responsibleShop = (districtId, craft) => { const id = (ensure().responsibles[districtId] || {})[craft]; const s = id && d().shops[id]; return s && s.phone && !s.optedOut && s.status !== 'suspended' ? s : null; };
const forRequest = (req) => { const dd = nearest(req); return dd ? { district: dd, shop: responsibleShop(dd.id, req.craft) } : null; };

function assign(districtId, craft, shopId) {
  const x = ensure(); const dd = x.districts[districtId];
  if (!dd) return { ok: false, error: 'الحي غير موجود' };
  if (!cfg.crafts.some((c) => c.id === craft)) return { ok: false, error: 'حرفة غير معروفة' };
  const slot = (x.responsibles[districtId] = x.responsibles[districtId] || {});
  if (!shopId) { delete slot[craft]; store.save(); return { ok: true }; }
  const shop = x.shops[shopId]; if (!shop) return { ok: false, error: 'المحل غير موجود' };
  if (shop.craft !== craft) return { ok: false, error: 'تخصص المحل لا يطابق الحرفة' };
  const pt = require('./partners').byShop(shopId); if (!pt) return { ok: false, error: 'اعتمد المحل شريكاً أولاً' };
  // المحل مسؤول عن حي واحد فقط: نقله يفكّ مسؤوليته السابقة
  for (const [did, s] of Object.entries(x.responsibles)) for (const [c, sid] of Object.entries(s)) if (sid === shopId) delete x.responsibles[did][c];
  slot[craft] = shopId; shop.status = 'responsible'; shop.district = districtId; store.save();
  return { ok: true };
}

function upsert({ id, name, lat, lng }) {
  const x = ensure(); const nm = String(name || '').trim().slice(0, 40); const la = Number(lat); const ln = Number(lng);
  if (!nm || !Number.isFinite(la) || !Number.isFinite(ln)) return { ok: false, error: 'الاسم والإحداثيات مطلوبة' };
  const dd = (id && x.districts[id]) || { id: store.id('d') };
  Object.assign(dd, { name: nm, lat: la, lng: ln, approx: false }); x.districts[dd.id] = dd; store.save();
  return { ok: true, id: dd.id };
}

function overview() {
  const x = ensure(); const crafts = cfg.crafts.filter((c) => c.id !== 'other');
  const rows = list().map((dd) => {
    const slots = {}; for (const c of crafts) { const sid = (x.responsibles[dd.id] || {})[c.id]; const s = sid && x.shops[sid]; slots[c.id] = s ? { shopId: s.id, shop: s.name, phone: s.phone || null } : null; }
    const filled = Object.values(slots).filter(Boolean).length;
    return { id: dd.id, name: dd.name, lat: dd.lat, lng: dd.lng, approx: !!dd.approx, slots, filled, total: crafts.length };
  });
  const total = rows.length * crafts.length; const filled = rows.reduce((a, r) => a + r.filled, 0);
  return { crafts: crafts.map((c) => ({ id: c.id, name: c.name })), districts: rows, totalSlots: total, filledSlots: filled };
}

// مرشّحو خانة (حي × حرفة): أقرب محلات الحرفة بجوال إلى مركز الحي، غير المسؤولة عن حي آخر
function candidates(districtId, craft, limit = 6) {
  const x = ensure(); const dd = x.districts[districtId]; if (!dd) return null;
  const taken = new Set(Object.values(x.responsibles).flatMap((sl) => Object.values(sl)));
  const pt = require('./partners');
  return Object.values(x.shops).filter((s) => s.craft === craft && !require('./relevance').unfit(s.name) && require('./relevance').craftFit(s.name, craft) >= 0 && s.phone && !s.optedOut && s.status !== 'suspended' && !taken.has(s.id))
    .map((s) => ({ s, k: Math.round(km(dd, s) * 10) / 10 })).sort((a, b) => a.k - b.k).slice(0, limit)
    .map(({ s, k }) => ({ id: s.id, name: s.name, phone: s.phone, km: k, mapUrl: require('./relevance').mapUrl(s), partner: !!pt.byShop(s.id) }));
}

module.exports = { ensure, list, nearest, forRequest, responsibleShop, assign, upsert, overview, candidates };
