// «تحكّم»: إيقاف/إلغاء/حظر/نقل/حذف لكل دور، وبدلاء جاهزون، وسجل يبقى بعد الحذف (قرار المالك 2026-12-07)
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-ctl-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, h = { 'x-admin-key': 'k' }) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const view = async (role, id) => (await call('GET', `/api/admin/control/${role}/${id}`)).j;
const act = (role, id, body) => call('POST', `/api/admin/control/${role}/${id}`, body);
const list = async (role) => (await call('GET', `/api/admin/people/${role}`)).j.items;

test.before(() => {
  const d = store.data(); d.partners = d.partners || {}; const t = Date.now();
  d.shops.s1 = { id: 's1', name: 'محل أ', lat: 21.54, lng: 39.17, crafts: ['ac'], source: 'signup', status: 'registered' };
  d.shops.s2 = { id: 's2', name: 'محل ب', lat: 21.55, lng: 39.18, crafts: ['ac'], source: 'signup', status: 'registered' };
  d.partners.p1 = { id: 'p1', name: 'محل أ', phone: '966500001001', type: 'shop', status: 'active', shopId: 's1', token: 'a1', code: 'AAA001', consent: true, createdAt: t };
  d.partners.p2 = { id: 'p2', name: 'محل ب', phone: '966500001002', type: 'shop', status: 'active', shopId: 's2', token: 'a2', code: 'AAA002', consent: true, createdAt: t };
  d.users.u2 = { id: 'u2', name: 'صاحب ب', role: 'customer' }; d.partners.p2.userId = 'u2';   // البديل محل سجّل فيستطيع القبول
  const w = (id, phone) => ({ id, name: 'فني ' + id, phone, craft: 'ac', claimed: true, verified: true, online: true, partnerId: 'p1', lat: 21.541, lng: 39.171, createdAt: t, rating: 0, ratingCount: 0 });
  d.workers.w1 = w('w1', '966500002001'); d.workers.w2 = w('w2', '966500002002');
  d.requests.q1 = { id: 'q1', customerId: 'u1', craft: 'ac', lat: 21.54, lng: 39.17, status: 'enroute', assignedWorkerId: 'w1', price: 100, events: [], createdAt: t };
});

test('العهدة تُعرض مع البدلاء، والحذف ممنوع قبل التسليم', async () => {
  const v = await view('worker', 'w1');
  assert.ok(v.holds.some((h) => h.key === 'jobs' && h.blocking)); assert.strictEqual(v.canDelete, false);
  const job = v.replacements.find((r) => r.kind === 'job'); assert.strictEqual(job.items[0].id, 'w2');
  assert.strictEqual((await act('worker', 'w1', { action: 'delete', reason: 'x' })).s, 409);
  assert.strictEqual((await act('worker', 'w1', { action: 'suspend' })).s, 400, 'الإيقاف يطلب سبباً');
});

test('نقل الطلب الجاري إلى البديل', async () => {
  assert.strictEqual((await act('worker', 'w1', { action: 'reassign', jobId: 'q1', to: 'w2' })).s, 200);
  const r = store.data().requests.q1; assert.strictEqual(r.assignedWorkerId, 'w2'); assert.strictEqual(r.status, 'assigned'); assert.strictEqual(r.price, undefined);
});

test('الإيقاف يبقي الشخص ظاهراً بحالته، والإعادة ترجعه', async () => {
  await act('worker', 'w1', { action: 'suspend', reason: 'تأخر متكرر' });
  let it = (await list('worker')).find((x) => x.id === 'w1'); assert.ok(it, 'الموقوف اختفى'); assert.strictEqual(it.control, 'suspended'); assert.strictEqual(it.controlReason, 'تأخر متكرر');
  await act('worker', 'w1', { action: 'resume' });
  it = (await list('worker')).find((x) => x.id === 'w1'); assert.strictEqual(it.control, null); assert.strictEqual(store.data().workers.w1.verified, true);
});

test('محل له فنيون لا يُلغى اعتماده حتى يُنقلوا إلى بديل', async () => {
  assert.strictEqual((await act('shop', 'p1', { action: 'unapprove', reason: 'x' })).s, 409);
  const v = await view('shop', 'p1'); assert.strictEqual(v.replacements.find((r) => r.kind === 'team').items[0].id, 'p2');
  assert.strictEqual((await act('shop', 'p1', { action: 'transfer', kind: 'team', to: 'p2' })).s, 200);
  assert.strictEqual(store.data().workers.w1.partnerId, 'p2'); assert.strictEqual(store.data().workers.w1.autoPlaced, 'suggested');
  assert.strictEqual((await act('shop', 'p1', { action: 'unapprove', reason: 'لا يلتزم' })).s, 200);
  assert.strictEqual((await list('shop')).find((x) => x.id === 'p1').control, 'unapproved');
});

test('الحظر يمنع العودة، والسجل يبقى بعد الحذف بلا اسم ولا رقم', async () => {
  await act('shop', 'p1', { action: 'ban', reason: 'احتيال' });
  assert.strictEqual((await act('shop', 'p1', { action: 'delete', reason: 'احتيال' })).s, 200);
  assert.ok(!store.data().partners.p1 && !store.data().shops.s1);
  const r = await call('POST', '/api/shop-signup', { name: 'محل جديد', contact: 'x', phone: '0500001001', crafts: ['ac'], lat: 21.5, lng: 39.1, owner: true }, {});
  assert.strictEqual(r.s, 403);
  const inv = await call('POST', '/api/admin/invites', { type: 'shop', items: [{ name: 'محل', phone: '0500001001' }] }); assert.strictEqual(inv.j.added.length, 0);
  const rec = JSON.stringify(store.data().persons); assert.ok(!rec.includes('966500001001') && !rec.includes('محل أ"'));
});

test('المحل لا يقبل فنياً محظوراً، والبصمة بمفتاح سرّي', () => {
  const persons = require('../lib/persons'); const partners = require('../lib/partners');
  persons.ban('966500009999', 'احتيال', 'المالك');
  const r = partners.approve({ id: 'pz', status: 'active', maxUnrated: 5 }, { id: 'wz', partnerId: 'pz', phone: '966500009999' });
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error, persons.BANNED_MSG);
  assert.notStrictEqual(persons.keyOf('966500009999'), require('crypto').createHash('sha256').update('person:966500009999').digest('hex'));
});

test('حذف محل بفريقه: خيار نقل الفنيين لأقرب محل يُعرض ويُنفَّذ', async () => {
  const d = store.data(); const t = Date.now();
  d.shops.s9 = { id: 's9', name: 'محل ج', lat: 21.80, lng: 39.40, crafts: ['ac'], source: 'signup', status: 'registered' };
  d.partners.p9 = { id: 'p9', name: 'محل ج', phone: '966500001009', type: 'shop', status: 'active', shopId: 's9', token: 'a9', code: 'AAA009', consent: true, createdAt: t };
  for (const id of ['w91', 'w92']) d.workers[id] = { id, name: 'فني ' + id, phone: '9665000030' + id.slice(1), craft: 'ac', claimed: true, verified: true, online: true, partnerId: 'p9', lat: 21.80, lng: 39.40, createdAt: t, rating: 0, ratingCount: 0 };
  d.partners.p2.status = 'active'; d.partners.p2.userId = 'u2';
  const v = await view('shop', 'p9');
  assert.ok(v.nearest, JSON.stringify(Object.keys(v))); assert.equal(v.nearest.id, 'p2'); assert.ok(v.canForce);
  const r = (await act('shop', 'p9', { action: 'delete', reason: 'اختبار', force: true, moveTeam: true })).j;
  assert.ok(r.ok && r.moved, JSON.stringify(r)); assert.equal(r.moved.n, 2); assert.equal(r.moved.to, 'محل ب');
  assert.equal(d.workers.w91.partnerId, 'p2'); assert.equal(d.workers.w92.partnerId, 'p2'); assert.ok(!d.partners.p9);
});
