// المحل يسجّل بنفسه ← بانتظار الاعتماد ← المدير يعتمده ← يضيف فنييه من لوحته. والتسجيل يُغلق ويُفتح
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-shopsign-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, admin) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(admin ? { 'x-admin-key': 'k' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };
const SHOP = { name: 'محل السلام', contact: 'أبو علي', phone: '0555000111', crafts: ['ac', 'electric'], lat: 21.54, lng: 39.17, owner: true };
const shopCards = async () => (await call('GET', '/api/admin/actions', null, true)).j.cards.find((c) => c.key === 'shops');

test('التسجيل والاعتماد وإضافة الفني', async () => {
  const gone = await fetch(`${base}/shop`, { redirect: 'manual' }); assert.equal(gone.status, 302); assert.equal(gone.headers.get('location'), '/');

  for (const bad of [{ phone: '12' }, { crafts: [] }, { lat: null }, { owner: false }, { name: '' }]) assert.equal((await call('POST', '/api/shop-signup', { ...SHOP, ...bad })).s, 400);
  assert.equal((await call('POST', '/api/shop-signup', SHOP)).s, 200);
  assert.equal((await call('POST', '/api/shop-signup', SHOP)).s, 200);          // إعادة الإرسال لا تكرّر السجل
  assert.equal((await call('POST', '/api/shop-signup', { ...SHOP, name: 'محل ثان', phone: '0555000222', crafts: ['plumbing'] })).s, 200);
  const list = (await call('GET', '/api/admin/shops', null, true)).j.items;
  assert.equal(list.filter((x) => x.status === 'pending').length, 2);
  assert.equal((await shopCards()).count, 2);
  const sh = list.find((x) => x.name.endsWith('محل السلام'));   // الاسم في القائمة موسوم بمصدره
  const a = await call('POST', '/api/admin/partners', { name: sh.name, phone: sh.phone, shopId: sh.id }, true); assert.equal(a.s, 200);
  assert.equal((await shopCards()).count, 1);
  assert.equal((await call('GET', '/api/admin/partners', null, true)).j.items.find((x) => x.shopId === sh.id || x.phone === sh.phone).name, 'محل السلام');   // لا يدخل الوسم في اسم الشريك
  const token = a.j.panel.split('/p/')[1];
  for (const [craft, phone] of [['ac', '0555111000'], ['electric', '0555111001']]) assert.equal((await call('POST', `/api/partner/${token}/workers`, { name: 'فني', phone, craft })).s, 200);
  assert.equal((await call('GET', `/api/partner/${token}/state`)).j.stats.workers, 2);
  assert.equal((await call('POST', '/api/shop-signup', SHOP)).s, 409);
});

test('إغلاق التسجيل وفتحه للمدير', async () => {
  assert.equal((await call('POST', '/api/admin/shop-signup', { open: false })).s, 401);
  assert.equal((await call('POST', '/api/admin/shop-signup', { open: false }, true)).j.open, false);
  assert.equal((await call('POST', '/api/shop-signup', { ...SHOP, phone: '0555000333' })).s, 403);

  assert.equal((await call('POST', '/api/admin/shop-signup', { open: true }, true)).j.open, true);
});
