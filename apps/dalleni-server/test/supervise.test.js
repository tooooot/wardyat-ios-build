// ربط المحل بالمشرف: الأقرب أولاً، يقبل أو يعتذر، لا ربط بمحذوف
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sup-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
const sv = require('../lib/supervise');
const partners = require('../lib/partners');

test('الترشيح بالمسافة، والقبول والاعتذار، والتنظيف', () => {
  const d = store.data();
  d.districts = { a: { id: 'a', name: 'قريب', lat: 21.54, lng: 39.17 }, b: { id: 'b', name: 'أبعد', lat: 21.65, lng: 39.2 }, c: { id: 'c', name: 'بعيد', lat: 24.7, lng: 46.7 } };
  d.staff = { aaaaaaaaaaaa: { name: 'الأول', role: 'area', districts: ['a'] }, bbbbbbbbbbbb: { name: 'الثاني', role: 'area', districts: ['b'] }, cccccccccccc: { name: 'البعيد', role: 'area', districts: ['c'] } };
  d.shops.s1 = { id: 's1', name: 'محل', phone: '966500000001', lat: 21.541, lng: 39.171 };
  const p = partners.create({ name: 'محل', phone: '966500000001', type: 'shop', shopId: 's1' });
  const sh = d.shops.s1;
  assert.deepStrictEqual(sv.near(sh).map((x) => x.name), ['الأول', 'الثاني']);
  assert.strictEqual(sh.supPending.id, 'aaaaaaaaaa'); assert.ok(!sh.supervisorId, 'لا ربط قبل القبول');
  assert.ok(sv.respond(sh, 'bbbbbbbbbb', true).error);
  assert.ok(sv.respond(sh, 'aaaaaaaaaa', false).ok);
  assert.deepStrictEqual(sv.near(sh).map((x) => x.name), ['الثاني']);
  assert.ok(sv.request(sh, 'bbbbbbbbbb', 'المالك').ok);
  assert.strictEqual(sv.card(p).state, 'pending');
  assert.ok(sv.respond(sh, 'bbbbbbbbbb', true).ok);
  assert.strictEqual(sv.card(p).state, 'linked');
  delete d.staff.bbbbbbbbbbbb;
  assert.strictEqual(sv.clean(), 1); assert.strictEqual(sv.card(p).state, 'none');
});

test('المشرف يقبل عبر الخادم بحسابه، ولا يقدر على الترشيح', async (t) => {
  await new Promise((r) => server.listen(0, r)); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const d = store.data();
  d.staff = { dddddddddddd: { name: 'سعد', role: 'area', email: 'sup@x.test', districts: ['a'] } };
  d.users.usup = { id: 'usup', name: 'سعد', email: 'sup@x.test', emailVerified: true, createdAt: 1 };
  d.sessions = { ...(d.sessions || {}), tsup: 'usup' };
  d.shops.s2 = { id: 's2', name: 'محل ٢', phone: '966500000002', lat: 21.541, lng: 39.171 };
  const p = partners.create({ name: 'محل ٢', phone: '966500000002', type: 'shop', shopId: 's2' });
  assert.strictEqual(d.shops.s2.supPending.id, 'dddddddddd');
  const call = (m, body) => fetch(`${base}/api/admin/supervise/${p.id}`, { method: m, headers: { 'content-type': 'application/json', authorization: 'Bearer tsup' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  assert.strictEqual((await call('GET')).status, 403);
  assert.strictEqual((await call('POST', { staffId: 'dddddddddd' })).status, 403);
  assert.strictEqual((await call('POST', { accept: true })).status, 200);
  assert.strictEqual(d.shops.s2.supervisorId, 'dddddddddd');
});

test('محل جاء بدعوة (معرّف بطاقته معرّف الدعوة) يظهر له سطر المشرف', () => {
  const d = store.data();
  d.shops.s3 = { id: 's3', name: 'محل ٣', phone: '966500000003', lat: 21.541, lng: 39.171 };
  const p = partners.create({ name: 'محل ٣', phone: '966500000003', type: 'shop', shopId: 's3' }); p.userId = 'u3';
  d.invites = { i3: { id: 'i3', type: 'shop', name: 'محل ٣', phone: '966500000003', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), doneAt: Date.now(), userId: 'u3' } };
  const row = require('../lib/people').list('shop', { type: 'owner', id: 'owner', name: 'إدارة معلم' }).items.find((x) => x.phone === '966500000003');
  assert.ok(row && row.sup, 'لا سطر مشرف'); assert.strictEqual(row.partnerId, p.id);
});
