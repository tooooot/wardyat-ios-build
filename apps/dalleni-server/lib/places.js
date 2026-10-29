// اكتشاف المحلات عند الطلب عبر Google Places (New) — لا سحب جماعي.
// التكلفة محكومة: تخزين مؤقت بالخلية (حرفة + ~2كم) لمدة 30 يوماً، وسقف شهري، وبلا مفتاح لا يفعل شيئاً.
// شروط Google: بيانات المكان (غير المعرّف) لا تُحفظ أكثر من 30 يوماً، فالمحل المكتشف غير المسجّل يُحذف بعدها ويبقى placeId.
const cfg = require('./config');
const store = require('./store');
const { normPhone } = require('./geo');

// أكثر من استعلام للحرفة: خدمة + محلات المواد والأدوات (لبّ المشروع) + الورش؛ والذكاء الاصطناعي يفرز ما يعود
// صيغة «سباكة» تُرجع في خرائط جوجل أضعاف ما تُرجعه «سباك»، فنسحب بالصيغتين مع محلات المواد والورش
const QUERIES = { ac: ['مكيفات', 'صيانة مكيفات', 'ورشة تبريد وتكييف', 'قطع غيار مكيفات'], plumbing: ['سباكة', 'سباك', 'أدوات صحية وسباكة'], electric: ['كهرباء', 'كهربائي منازل', 'أدوات ومواد كهربائية'],
  paint: ['دهانات', 'محل بويات ودهانات'], carpentry: ['نجارة', 'نجار', 'ورشة نجارة', 'أخشاب ومواد نجارة'] };
const NOT_HOME = new Set(['car_repair', 'car_dealer', 'car_wash', 'car_rental', 'auto_parts_store', 'gas_station', 'tire_shop', 'restaurant', 'cafe', 'food', 'clothing_store', 'jewelry_store', 'beauty_salon', 'hair_care', 'school', 'hospital', 'doctor', 'pharmacy', 'bank', 'mosque']);
const DAY = 24 * 3600 * 1000;
let fetchImpl = (...a) => fetch(...a);
const setFetchForTest = (f) => { fetchImpl = f; };

const monthKey = () => new Date().toISOString().slice(0, 7);
const cap = () => Number(process.env.PLACES_MONTHLY_CAP || 300);
const usage = () => { const d = store.data(); d.placesUsage = d.placesUsage || {}; return d.placesUsage; };
const dayCap = () => Number(process.env.PLACES_DAILY_CAP || 25);
const dayKey = () => 'day:' + new Date().toISOString().slice(0, 10);
// يخصم استدعاءً واحداً إن سمح السقفان الشهري واليومي (اليومي يمنع أن يستهلك يوم واحد حصة الشهر)
function spend() {
  const u = usage(); const m = monthKey(); const dk = dayKey();
  if ((u[m] || 0) >= cap()) return 'monthly cap';
  if ((u[dk] || 0) >= dayCap()) return 'daily cap';
  u[m] = (u[m] || 0) + 1; u[dk] = (u[dk] || 0) + 1;
  for (const k of Object.keys(u)) if (k.startsWith('day:') && k < 'day:' + new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10)) delete u[k];
  return null;
}
const configured = () => !!process.env.PLACES_API_KEY;

async function discover(req, city = 'jeddah') {
  const key = process.env.PLACES_API_KEY;
  if (!key) return { skipped: 'no key' };
  const qs = (QUERIES[req.craft] || []).slice(0, Number(process.env.PLACES_QUERIES) || 9);
  if (!qs.length) return { skipped: 'craft' };
  const out = { added: 0, withPhone: 0, seen: 0 }; const fresh = []; let skip = null;
  for (let qi = 0; qi < qs.length; qi++) {
    const r = await discoverOne(req, city, qs[qi], qi, key, fresh);
    if (r.skipped) { skip = skip || r.skipped; if (/cap/.test(r.skipped)) break; continue; }
    out.added += r.added; out.withPhone += r.withPhone; out.seen += r.seen;
  }
  if (fresh.length && process.env.DEEPSEEK_SORT_KEY) { try { await require('./aisort').run(fresh); } catch (_) {} }   // فرز ذكي فوري لما سُحب
  if (!out.seen && skip) return { skipped: skip };
  return out;
}

async function discoverOne(req, city, q, qi, key, fresh) {
  const d = store.data();
  d.placesCache = d.placesCache || {};
  const cell = `${req.craft}#${q}|${Math.round(req.lat * 50) / 50}|${Math.round(req.lng * 50) / 50}`;
  if (d.placesCache[cell] && Date.now() - d.placesCache[cell] < 30 * DAY) return { skipped: 'cached' };
  const why = spend(); if (why) return { skipped: why };
  d.placesCache[cell] = Date.now();
  store.save();
  const places = []; let token = null;
  for (let page = 0; page < (Number(process.env.PLACES_PAGES) || 2); page++) {   // حتى 20 نتيجة للصفحة (الصفحة الثانية تُحتسب من السقف)
    if (page > 0 && spend()) break;
    const r = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key,
        'x-goog-fieldmask': 'nextPageToken,places.id,places.displayName,places.nationalPhoneNumber,places.internationalPhoneNumber,places.location,places.businessStatus,places.rating,places.userRatingCount,places.types' },
      body: JSON.stringify({ textQuery: q, languageCode: 'ar', regionCode: 'SA', maxResultCount: 20, ...(token ? { pageToken: token } : {}),
        locationBias: { circle: { center: { latitude: req.lat, longitude: req.lng }, radius: 15000 } } }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (page === 0) { delete d.placesCache[cell]; throw new Error((j.error && j.error.message) || `places ${r.status}`); } break; }
    places.push(...(j.places || [])); token = j.nextPageToken; if (!token) break;
  }
  const j = { places };
  let added = 0; let withPhone = 0;
  for (const p of j.places || []) {
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue;
    if ((p.types || []).some((t) => NOT_HOME.has(t))) continue;   // نوع المكان في جوجل: سيارات/مطاعم/متاجر لا تخدم الصيانة المنزلية
    if (!process.env.DEEPSEEK_SORT_KEY && require('./relevance').unfit(p.displayName && p.displayName.text)) continue;   // سيارات/بطاريات لا تخدم الصيانة المنزلية
    const sk = `place:${p.id}:${req.craft}`;
    const old = Object.values(d.shops).find((s) => s.osmKey === sk);
    const phone = normPhone(p.internationalPhoneNumber) || normPhone(p.nationalPhoneNumber);
    if (old && old.stub && p.location) { Object.assign(old, { name: String((p.displayName && p.displayName.text) || old.name).slice(0, 80), phone, lat: p.location.latitude, lng: p.location.longitude, rating: p.rating || 0, ratingCount: p.userRatingCount || 0, stub: false, expiresAt: Date.now() + 30 * DAY }); delete old.archivedAt; continue; }
    if (old) continue;
    const s = { id: store.id('s'), name: String((p.displayName && p.displayName.text) || '').slice(0, 80), phone, lat: p.location && p.location.latitude, lng: p.location && p.location.longitude,
      craft: req.craft, city, status: 'unreached', osmKey: sk, placeId: p.id, source: 'places', createdAt: Date.now(), expiresAt: Date.now() + 30 * DAY, rating: p.rating || 0, ratingCount: p.userRatingCount || 0 };
    if (!s.name || s.lat == null) continue;
    d.shops[s.id] = s; fresh.push(s); added++; if (phone) withPhone++;
  }
  store.save();
  return { added, withPhone, seen: (j.places || []).length };
}

// يحذف تفاصيل المحلات المكتشفة غير المسجّلة بعد 30 يوماً (يبقى placeId في السجل لإعادة الجلب)
function purgeExpired() {
  const d = store.data(); let n = 0; const expansion = require('./expansion');
  for (const [id, s] of Object.entries(d.shops)) {
    if (s.source === 'places' && !s.stub && s.expiresAt && s.expiresAt < Date.now() && !['registered', 'responsible'].includes(s.status)) {
      // نحذف بيانات Google (الاسم والجوال والموقع والتقييم)، ونُبقي هيكلاً مؤرشفاً: المعرّف placeId ودرجة الترشيح والحي، ليبقى المحل مرشحاً ويمكن جلب بياناته من جديد
      let score = 0; try { score = expansion.score(s, null).score; } catch (_) {}
      let gk = null; try { gk = expansion.groupKey(s); } catch (_) {}
      d.shops[id] = { id, name: 'محل مرشح (مؤرشف)', phone: null, craft: s.craft, city: s.city, status: s.status, source: 'places', osmKey: s.osmKey, placeId: s.placeId, createdAt: s.createdAt, stub: true, lastScore: score, groupKey: gk, optedOut: !!s.optedOut, expansionContactedAt: s.expansionContactedAt || null, archivedAt: Date.now() };
      n++;
    }
  }
  if (n) store.save();
  return n;
}

// يعيد جلب بيانات محل مؤرشف (استدعاء واحد يُحتسب من السقفين اليومي والشهري)
async function refresh(shop) {
  const key = process.env.PLACES_API_KEY; if (!key || !shop.placeId) return { ok: false, error: 'لا مفتاح أو معرّف' };
  if (!shop.stub) return { ok: true, shop };
  const why = spend(); if (why) return { ok: false, error: why === 'daily cap' ? 'بلغنا سقف اليوم، حاول غداً' : 'بلغنا سقف الشهر' };
  const r = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(shop.placeId)}?languageCode=ar`, { headers: { 'x-goog-api-key': key, 'x-goog-fieldmask': 'displayName,nationalPhoneNumber,internationalPhoneNumber,location,businessStatus,rating,userRatingCount' }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: (j.error && j.error.message) || `places ${r.status}` };
  if (j.businessStatus && j.businessStatus !== 'OPERATIONAL') { delete store.data().shops[shop.id]; store.save(); return { ok: false, error: 'المحل مغلق' }; }
  const phone = normPhone(j.internationalPhoneNumber) || normPhone(j.nationalPhoneNumber);
  Object.assign(shop, { name: String((j.displayName && j.displayName.text) || shop.name).slice(0, 80), phone, lat: j.location && j.location.latitude, lng: j.location && j.location.longitude, rating: j.rating || 0, ratingCount: j.userRatingCount || 0, stub: false, expiresAt: Date.now() + 30 * DAY });
  delete shop.archivedAt; store.save(); return { ok: true, shop };
}

// تفاصيل مكان معتمد (العنوان، التقييم، الأرقام، الصورة): استدعاء واحد عند اعتماد المحل، ويُحتسب من السقف الشهري
async function details(shop) {
  const key = process.env.PLACES_API_KEY; if (!key || !shop.placeId) return null;
  const d = store.data();
  if (shop.details && Date.now() - shop.details.fetchedAt < 25 * DAY) return shop.details;
  if (spend()) return shop.details || null;
  store.save();
  const r = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(shop.placeId)}?languageCode=ar`, {
    headers: { 'x-goog-api-key': key, 'x-goog-fieldmask': 'formattedAddress,rating,userRatingCount,nationalPhoneNumber,internationalPhoneNumber,websiteUri,googleMapsUri,photos' },
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `places ${r.status}`);
  shop.details = { address: j.formattedAddress || null, rating: j.rating || null, ratingCount: j.userRatingCount || 0, phones: [j.nationalPhoneNumber, j.internationalPhoneNumber].filter(Boolean),
    website: j.websiteUri || null, mapsUrl: j.googleMapsUri || null, photoName: (j.photos && j.photos[0] && j.photos[0].name) || null, fetchedAt: Date.now() };
  d.shops[shop.id] = shop; store.save(); return shop.details;
}
// مراجعات المحل (آخر 5): تُحلَّل إلى درجة واحدة ولا تُحفظ نصوصها. تُحتسب من السقف الشهري ولا تُجلب إلا لأفضل المرشحين
async function reviews(shop) {
  const key = process.env.PLACES_API_KEY; if (!key || !shop.placeId) return null;
  if (shop.reviewsAt && Date.now() - shop.reviewsAt < 25 * DAY) return shop.reviewScore;
  if (spend()) return null;
  store.save();
  const r = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(shop.placeId)}?languageCode=ar`, { headers: { 'x-goog-api-key': key, 'x-goog-fieldmask': 'reviews' }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `places ${r.status}`);
  const v = require('./expansion').reviewScoreOf(j.reviews);
  shop.reviewsAt = Date.now(); shop.reviewScore = v ? v.score : null; shop.reviewNeg = v ? v.neg : 0; store.save();
  return shop.reviewScore;
}
// صورة المحل: تُجلب مرة وتُحفظ في الذاكرة حتى 24 ساعة (لا حفظ دائم لبيانات Google)
const photoCache = new Map();
async function photo(shop) {
  const key = process.env.PLACES_API_KEY; const name = shop.details && shop.details.photoName; if (!key || !name) return null;
  const hit = photoCache.get(shop.id); if (hit && Date.now() - hit.at < DAY) return hit;
  if (spend()) return null;
  store.save();
  const r = await fetchImpl(`https://places.googleapis.com/v1/${name}/media?maxHeightPx=500&maxWidthPx=900&key=${key}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer()); const v = { at: Date.now(), type: r.headers.get('content-type') || 'image/jpeg', buf };
  photoCache.set(shop.id, v); return v;
}

module.exports = { refresh, dayCap, details, photo, reviews, discover, purgeExpired, configured, setFetchForTest, usage, monthKey, cap };
