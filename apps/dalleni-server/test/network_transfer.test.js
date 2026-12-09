const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tr-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const mkInv = (id) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '9665500' + id.length + '000', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), expiresAt: Date.now() + 1e9 });
const ident = () => null;

test('نقل محلات مشرف إلى آخر، ومستحقات السابق لا تضيع', async () => {
  const d = store.data(); d.users = {}; d.invites = { t1: mkInv('t1'), t2: mkInv('t2') }; d.staff = {}; d.shops = {}; d.ledger = [];
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'a1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  d.users.u2 = { id: 'u2', role: 'customer', name: 'ب', email: 'b1@x.com', emailVerified: true, createdAt: Date.now() + 2 };
  assert.ok(network.linkUser('t1', 'u1', ident).ok); assert.ok(network.linkUser('t2', 'u2', ident).ok);
  const [kA, kB] = Object.keys(d.staff); const a = kA.slice(0, 10); const b = kB.slice(0, 10);
  d.shops.s1 = { id: 's1', supervisorId: a }; d.shops.s2 = { id: 's2', supervisorId: a }; d.shops.s3 = { id: 's3', supervisorId: b };
  d.ledger.push({ id: 'l1', kind: 'supervisor', staffId: a, status: 'accrued', share: 2 });
  const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const list = (await call('GET', '/api/admin/staff')).j.items.find((x) => x.id === a); assert.equal(list.shops, 2); assert.equal(list.due, 2);
  assert.equal((await call('POST', `/api/admin/staff/${a}/transfer`, { toId: a })).s, 400);
  assert.equal((await call('POST', `/api/admin/staff/${a}/transfer`, { toId: 'f'.repeat(10) })).s, 400);
  const r = (await call('POST', `/api/admin/staff/${a}/transfer`, { toId: b })).j; assert.equal(r.shops, 2);
  assert.ok(Object.values(d.shops).every((x) => x.supervisorId === b));
  assert.equal(d.ledger[0].staffId, a);                                                          // المكتسب يبقى لمن اكتسبه
  await call('POST', `/api/admin/staff/${a}/delete`);                                            // سحب صلاحيته
  const money = (await call('GET', '/api/admin/supervisors/money')).j.items.find((x) => x.id === a);
  assert.ok(money && money.former && money.due === 2 && money.name === 'مشرف t1');            // لا تضيع مستحقاته
});

test('إزالة مشرف بخطوة واحدة: معاينة، نقل تلقائي لمشرف الحي، سحب الصلاحية، وحذف الحساب بطلب', async () => {
  const districts = require('../lib/districts'); const dd = districts.list()[0];
  const d = store.data(); d.users = {}; d.invites = { x1: mkInv('x1'), x2: mkInv('x2') }; d.staff = {}; d.shops = {}; d.ledger = []; d.partners = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'x1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  d.users.u2 = { id: 'u2', role: 'customer', name: 'ب', email: 'x2@x.com', emailVerified: true, createdAt: Date.now() + 2 };
  assert.ok(network.linkUser('x1', 'u1', ident).ok); assert.ok(network.linkUser('x2', 'u2', ident).ok);
  const [kA, kB] = Object.keys(d.staff); d.staff[kB].districts = [dd.id]; d.staff[kA].districts = [dd.id];
  const a = kA.slice(0, 10); const b = kB.slice(0, 10);
  d.shops.s1 = { id: 's1', supervisorId: a, lat: dd.lat, lng: dd.lng }; d.shops.s2 = { id: 's2', supervisorId: a };   // الثاني بلا موقع: لا يُنقل
  d.ledger.push({ id: 'l1', kind: 'supervisor', staffId: a, status: 'accrued', share: 2 });
  const call = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify(body || {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const dry = (await call(`/api/admin/staff/${a}/remove`, { dryRun: true })).j;
  assert.equal(dry.shops, 2); assert.equal(dry.movable, 1); assert.equal(dry.due, 2); assert.ok(d.staff[kA], 'المعاينة لا تغيّر شيئاً');
  const r = (await call(`/api/admin/staff/${a}/remove`, { deleteAccount: false })).j;
  assert.ok(r.ok && r.left === 1 && !r.deleted);
  assert.equal(d.shops.s1.supervisorId, b); assert.equal(d.shops.s2.supervisorId, a);      // نُقل ما يُعرف حيّه فقط
  assert.ok(!d.staff[kA] && d.users.u1);                                                    // سُحبت الصلاحية وبقي الحساب
  assert.ok(!d.invites.x1);                                                                  // وتختفي دعوته من القائمة فلا تبقى بطاقته
  assert.ok(d.formerStaff[a]);                                                              // ومستحقاته تبقى ظاهرة
  const r2 = (await call(`/api/admin/staff/${b}/remove`, { deleteAccount: true })).j;
  assert.ok(r2.ok && r2.deleted && !d.users.u2);
});

test('شاشة المشرف: التفاصيل، والإزالة بنقل لمشرف يختاره المدير أو بلا نقل', async () => {
  const d = store.data(); d.users = {}; d.invites = { y1: mkInv('y1'), y2: mkInv('y2') }; d.staff = {}; d.shops = {}; d.ledger = []; d.partners = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'y1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  d.users.u2 = { id: 'u2', role: 'customer', name: 'ب', email: 'y2@x.com', emailVerified: true, createdAt: Date.now() + 2 };
  assert.ok(network.linkUser('y1', 'u1', ident).ok); assert.ok(network.linkUser('y2', 'u2', ident).ok);
  const [kA, kB] = Object.keys(d.staff); const a = kA.slice(0, 10); const b = kB.slice(0, 10);
  d.shops.s1 = { id: 's1', name: 'محل 1', supervisorId: a }; d.shops.s2 = { id: 's2', name: 'محل 2', supervisorId: a };
  const get = async (p) => { const r = await fetch(base + p, { headers: { 'x-admin-key': 'k' } }); return { s: r.status, j: await r.json() }; };
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const det = (await get(`/api/admin/staff/${a}/detail`)).j;
  assert.equal(det.shopsCount, 2); assert.deepEqual(det.shops.map((x) => x.name), ['محل 1', 'محل 2']); assert.deepEqual(det.others.map((x) => x.id), [b]);
  assert.equal((await get('/api/admin/staff/' + 'f'.repeat(10) + '/detail')).s, 404);
  assert.equal((await post(`/api/admin/staff/${a}/remove`, { transferTo: 'f'.repeat(10) })).s, 400);       // وجهة غير موجودة: لا يُمسّ شيء
  assert.ok(d.staff[kA]);
  const r = (await post(`/api/admin/staff/${a}/remove`, { transferTo: b })).j;
  assert.ok(r.ok && r.movable === 2 && r.left === 0); assert.ok(Object.values(d.shops).every((x) => x.supervisorId === b));
  const r2 = (await post(`/api/admin/staff/${b}/remove`, { transferTo: 'none' })).j;
  assert.ok(r2.ok && r2.movable === 0 && r2.left === 2);
  assert.ok(Object.values(d.shops).every((x) => x.supervisorId === b));                                      // بلا نقل: تبقى معلّقة بمعرّفه
});

test('إزالة مشرف مع حذف محلاته نهائياً وحذف حسابه', async () => {
  const d = store.data(); d.users = {}; d.invites = { w1: mkInv('w1') }; d.staff = {}; d.shops = {}; d.ledger = []; d.partners = {}; d.referrals = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'w1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  assert.ok(network.linkUser('w1', 'u1', ident).ok);
  const kA = Object.keys(d.staff)[0]; const a = kA.slice(0, 10);
  d.shops.s1 = { id: 's1', supervisorId: a }; d.shops.s2 = { id: 's2', supervisorId: a }; d.shops.s9 = { id: 's9', supervisorId: 'z'.repeat(10) };
  d.referrals.f1 = { id: 'f1', shopId: 's1', status: 'sent' };
  d.ledger.push({ id: 'l1', kind: 'supervisor', staffId: a, status: 'accrued', share: 3 });
  const r = await (await fetch(base + `/api/admin/staff/${a}/remove`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify({ transferTo: 'delete', deleteAccount: true }) })).json();
  assert.ok(r.ok && r.shopsDeleted === 2 && r.left === 0 && r.deleted);
  assert.deepEqual(Object.keys(d.shops), ['s9']);                  // محلات غيره لا تُمسّ
  assert.equal(d.referrals.f1.status, 'declined');
  assert.ok(!d.users.u1 && !d.staff[kA]);
  assert.ok(!d.invites.w1, 'عند حذف حسابه تُحذف دعوته فلا يعود في القائمة «أُرسلت»');
  assert.equal(d.ledger[0].status, 'accrued');                      // عمولته المكتسبة تبقى
});

test('حذف دعوة غير مرتبطة، ورفض حذف المرتبطة؛ وصف المشرف المرتبط يحمل staffId', async () => {
  const people = require('../lib/people');
  const d = store.data(); d.users = {}; d.staff = {}; d.shops = {}; d.partners = {}; d.invites = { q1: mkInv('q1'), q2: mkInv('q2') };
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'q1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  assert.ok(network.linkUser('q1', 'u1', ident).ok);
  const post = async (p) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: '{}' }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  assert.equal((await post('/api/admin/invites/q1/delete')).s, 400);           // مرتبطة: تُسحب من شاشة المشرف
  assert.ok(d.invites.q1);
  assert.equal((await post('/api/admin/invites/q2/delete')).s, 200);
  assert.ok(!d.invites.q2);
  const rows = people.list('supervisor', { type: 'owner' }).items;
  assert.ok(rows.every((r) => r.staffId), 'كل مشرف مرتبط له staffId');
});

test('قائمة الأشخاص تحمل كل ما تحتاجه البطاقة: المحلات والمستحقات للمرتبط، والمرحلة للمعلّق', () => {
  const people = require('../lib/people');
  const d = store.data(); d.users = {}; d.staff = {}; d.shops = {}; d.partners = {}; d.ledger = [];
  d.invites = { p1: mkInv('p1'), p2: { ...mkInv('p2'), phone: '966511111111', sentAt: Date.now() - 1000 } };
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'p1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  assert.ok(network.linkUser('p1', 'u1', ident).ok);
  const a = Object.keys(d.staff)[0].slice(0, 10);
  d.shops.s1 = { id: 's1', name: 'محل 1', supervisorId: a };
  d.ledger.push({ id: 'l1', kind: 'supervisor', staffId: a, status: 'accrued', share: 2 });
  const l = people.list('supervisor', { type: 'owner', id: 'owner' });
  const linked = l.items.find((x) => x.staffId === a); const pending = l.items.find((x) => x.id === 'p2');
  assert.equal(linked.shopsCount, 1); assert.deepEqual(linked.shopNames, ['محل 1']); assert.equal(linked.due, 2); assert.ok(Array.isArray(linked.others));
  assert.equal(pending.stage, 'sent'); assert.ok(Array.isArray(pending.candidates));
  assert.ok(l.reasons.length > 3);
});
