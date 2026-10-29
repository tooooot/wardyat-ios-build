// سحب المحلات من OpenStreetMap (Overpass). Google Places اختياري لاحقاً بمفتاح.
const cfg = require('./config');
const store = require('./store');
const { normPhone } = require('./geo');

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
   if (attempt) await sleep(8000 * attempt);
   for (const ep of ENDPOINTS) {
    try {
      const r = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'dalleni-shop-import/1.0 (https://moallem.wardyat.net)', accept: '*/*' }, signal: AbortSignal.timeout(70000) });
      if (r.ok) return await r.json();
      last = new Error(`overpass ${r.status}`);
    } catch (e) { last = e; }
   }
  }
  throw last || new Error('overpass failed');
}

async function importShops({ city = 'jeddah', craft } = {}) {
  const c = cfg.cities.find((x) => x.id === city);
  if (!c) throw new Error('مدينة غير معروفة');
  const crafts = cfg.crafts.filter((x) => x.osm.length && (!craft || x.id === craft));
  const db = store.data();
  let added = 0; let withPhone = 0; let seen = 0;
  for (const cr of crafts) {
    await sleep(2500);
    const parts = cr.osm.map((t) => { const [k, v] = t.split('='); return `node["${k}"="${v}"](around:${c.radiusKm * 1000},${c.lat},${c.lng});way["${k}"="${v}"](around:${c.radiusKm * 1000},${c.lat},${c.lng});`; }).join('');
    const json = await overpass(`[out:json][timeout:60];(${parts});out center tags;`);
    for (const el of json.elements || []) {
      const t = el.tags || {};
      const lat = el.lat ?? (el.center && el.center.lat); const lng = el.lon ?? (el.center && el.center.lon);
      if (lat == null) continue;
      seen++;
      const key = `osm:${el.type}:${el.id}:${cr.id}`;
      if (Object.values(db.shops).some((s) => s.osmKey === key)) continue;
      const raw = t.phone || t['contact:phone'] || t.mobile || t['contact:mobile'] || '';
      const phone = String(raw).split(/[;,]/).map((x) => normPhone(x.trim())).find(Boolean) || null;
      const name = t['name:ar'] || t.name || t['name:en'];
      if (!name || require('./relevance').unfit(name)) continue;
      const s = { id: store.id('s'), name: String(name).slice(0, 80), phone, lat, lng, craft: cr.id, city, status: 'unreached', osmKey: key, source: 'osm', createdAt: Date.now() };
      db.shops[s.id] = s; added++; if (phone) withPhone++;
    }
  }
  store.save();
  return { seen, added, withPhone };
}

module.exports = { importShops };
