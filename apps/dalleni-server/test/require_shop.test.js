// «لا فني بلا محل»: يسجّل، لكنه لا يظهر ولا يعمل حتى يقبله محل؛ ويُربط آلياً بمحل سجّل بنفسه فقط
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-reqshop-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', REQUIRE_SHOP: '1', DEV_OTP: '1' });
const { server } = require('../server');
const store = require('../lib/store'); const partners = require('../lib/partners'); const shoprule = require('../lib/shoprule');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, { admin, token } = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(admin ? { 'x-admin-key': 'k' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };
const AT = { lat: 21.54, lng: 39.17 };
// المحل سجّل من التطبيق بحساب: لا يُربط فني إلا بمن يستطيع القبول (قرار المالك 2026-12-08)
const owns = (sh) => { const id = 'u_' + sh.id; store.data().users[id] = { id, name: sh.name, role: 'customer' }; sh.userId = id; };

test('بلا محل لا ظهور؛ ثم ربط بأقرب محل مسجّل؛ ثم قبول المحل', async () => {
  const o = await call('POST', '/api/auth/otp', { phone: '0555222000' });
  const token = (await call('POST', '/api/auth/verify', { phone: '0555222000', code: o.j.devCode, role: 'worker' })).j.token;
  // سجل قديم أنشأناه دون موافقة صاحبه: لا يُربط به أحد
  const d = store.data();
  d.shops.old = { id: 'old', name: 'سجل قديم', craft: 'ac', phone: '966555000900', status: 'responsible', source: 'places', ...AT };
  partners.create({ name: 'سجل قديم', phone: '966555000900', type: 'shop', shopId: 'old' }); store.save();
  assert.equal((await call('POST', '/api/worker/profile', { name: 'سالم', craft: 'ac', ...AT }, { token })).s, 200);
  const w = () => Object.values(store.data().workers).find((x) => x.name === 'سالم');
  assert.equal(w().partnerId, undefined);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...AT }, { token })).s, 403);
  assert.equal((await call('POST', `/api/admin/workers/${w().id}/verify`, {}, { admin: true })).s, 400);
  const keys = async () => (await call('GET', '/api/admin/actions', null, { admin: true })).j.cards.map((c) => c.key);
  assert.ok((await keys()).includes('newworker')); assert.ok(!(await keys()).includes('workers'));   // الجديد له بطاقته
  // محل يسجّل بنفسه ويُعتمد: يُعرض عليه المنتظر
  assert.equal((await call('POST', '/api/shop-signup', { name: 'محل النور', contact: 'أبو سعد', phone: '0555000901', crafts: ['ac'], ...AT, owner: true })).s, 200);
  const sh = Object.values(store.data().shops).find((s) => s.name === 'محل النور'); owns(sh);
  const a = await call('POST', '/api/admin/partners', { name: sh.name, phone: sh.phone, shopId: sh.id }, { admin: true }); assert.equal(a.s, 200);
  assert.ok(w().autoPlaced); assert.equal(store.data().partners[w().partnerId].name, 'محل النور'); assert.equal(shoprule.shopOk(w()), false);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...AT }, { token })).s, 403);
  const tk = a.j.panel.split('/p/')[1];
  assert.equal((await call('POST', `/api/partner/${tk}/workers/${w().id}/approve`, {})).s, 200);
  assert.equal(w().verified, true); assert.equal(shoprule.shopOk(w()), true);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...AT }, { token })).s, 200);
});

test('موثّق بلا محل يُعلَّق، وحساب الاختبار مستثنى', () => {
  const d = store.data();
  d.workers.x = { id: 'x', name: 'قديم', claimed: true, verified: true, online: true };
  d.workers.t = { id: 't', name: 'مراجع المتجر', claimed: true, verified: true, online: true, test: true };
  assert.equal(shoprule.enforce(), 1);
  assert.equal(d.workers.x.verified, false); assert.equal(d.workers.t.verified, true);
});

test('محل بعيد مؤقتاً، ثم محل أقرب: المنتظر يتحوّل، والمقبول يُشعَر ولا يُنقل إلا بإضافة المحل الأقرب له', async () => {
  const d = store.data();
  const approveShop = async (name, phone, lat) => {
    assert.equal((await call('POST', '/api/shop-signup', { name, contact: 'م', phone, crafts: ['paint'], lat, lng: 39.17, owner: true })).s, 200);
    const sh = Object.values(store.data().shops).find((s) => s.name === name); owns(sh);
    return (await call('POST', '/api/admin/partners', { name, phone: sh.phone, shopId: sh.id }, { admin: true })).j.panel.split('/p/')[1];
  };
  const mk = (id, phone) => { d.workers[id] = { id, name: id, phone, craft: 'paint', claimed: true, verified: false, lat: 22.30, lng: 39.17 }; return d.workers[id]; };
  const farTk = await approveShop('محل بعيد', '0555000911', 21.80);             // يبعد نحو 55 كم
  const a = mk('accepted', '966555333001'); const b = mk('waiting', '966555333002');
  partners.autoPlace(a); partners.autoPlace(b);
  assert.equal(a.autoPlaced, 'far');
  assert.equal((await call('POST', `/api/partner/${farTk}/workers/accepted/approve`, {})).s, 200);
  const farId = a.partnerId;
  const nearTk = await approveShop('محل قريب', '0555000912', 22.31);
  const nearId = Object.values(d.partners).find((p) => p.name === 'محل قريب').id;
  assert.equal(b.partnerId, nearId); assert.ok(b.autoPlaced);                    // المنتظر تحوّل للأقرب
  assert.equal(a.partnerId, farId); assert.equal(a.nearer.partnerId, nearId);     // المقبول أُشعر فقط
  assert.match(partners.shopCard(a).name, /يوجد محل أقرب لك: محل قريب/);
  assert.equal((await call('POST', `/api/partner/${nearTk}/workers`, { name: 'accepted', phone: '0555333001', craft: 'paint' })).s, 200);
  assert.equal(a.partnerId, nearId); assert.equal(a.nearer, undefined); assert.equal(a.verified, true);
});
