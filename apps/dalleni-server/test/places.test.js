process.env.PLACES_PAGES = '1';
process.env.PLACES_QUERIES = '1';
process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-pl-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
process.env.PLACES_API_KEY = 'pk'; process.env.PLACES_MONTHLY_CAP = '2';
const { server } = require('../server');
const store = require('../lib/store'); const places = require('../lib/places');
let base; let calls = 0;
const mk = (n, phone) => ({ id: `P${n}`, displayName: { text: `محل ${n}` }, nationalPhoneNumber: phone, internationalPhoneNumber: phone, location: { latitude: 21.54 + n * 0.001, longitude: 39.17 }, businessStatus: 'OPERATIONAL' });
places.setFetchForTest(async (url, opt) => { calls++; const b = JSON.parse(opt.body); assert.equal(opt.headers['x-goog-api-key'], 'pk'); assert.match(b.textQuery, /سباك|مكيف|كهرب|دهان|نجار/);
  return { ok: true, status: 200, json: async () => ({ places: [mk(1, '+966 50 111 2233'), mk(2, '012 345 6789'), { ...mk(3, '0555000111'), businessStatus: 'CLOSED_PERMANENTLY' }, mk(4, '0555 222 333')] }) }; });
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, extra = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };
const J = { lat: 21.54, lng: 39.17 };

test('الطلب يكتشف المحلات عبر Places ثم يراسل ذوي الجوال فقط', async () => {
  const t = await login('0503000001');
  const r = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0503000001' }, t)).j;
  assert.equal(calls, 1);
  const shops = Object.values(store.data().shops);
  assert.equal(shops.length, 3); // المغلق نهائياً مستبعد
  assert.equal(shops.filter((s) => s.phone).length, 2); // الأرضي بلا واتساب
  assert.ok(shops.every((s) => s.expiresAt > Date.now() && s.placeId));
  assert.equal(r.path, 'whatsapp'); assert.equal(r.status, 'searching'); assert.equal(r.searchingShops, 2);
});
test('تخزين مؤقت بالخلية: لا استدعاء ثانٍ لنفس الحي والحرفة', async () => {
  const t = await login('0503000002'); await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.541, lng: 39.171, phone: '0503000002' }, t);
  assert.equal(calls, 1);
});
test('السقف الشهري يوقف الاستدعاء ويظهر في الصحة', async () => {
  const t = await login('0503000003');
  await call('POST', '/api/requests', { craft: 'electric', ...J, phone: '0503000003' }, t); // الاستدعاء 2 (آخر المسموح)
  await call('POST', '/api/requests', { craft: 'paint', ...J, phone: '0503000003' }, t);
  assert.equal(calls, 2);
  const h = (await call('GET', '/api/admin/health', null, null, { 'x-admin-key': 'k' })).j;
  assert.equal(h.places.configured, true); assert.equal(h.places.used, 2); assert.equal(h.places.cap, 2);
});
test('انتهاء 30 يوماً يمسح بيانات Google للمحل غير المسجّل ويُبقي هيكلاً مرشحاً، ولا يمس المسجّل', async () => {
  const d = store.data(); const first = Object.values(d.shops)[0]; first.expiresAt = Date.now() - 1;
  const second = Object.values(d.shops)[1]; second.expiresAt = Date.now() - 1; second.status = 'registered';
  assert.equal(places.purgeExpired(), 1); assert.equal(d.shops[second.id].stub, undefined);
  const st = d.shops[first.id]; assert.equal(st.stub, true); assert.equal(st.phone, null); assert.equal(st.lat, undefined); assert.ok(st.placeId);
});
