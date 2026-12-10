// قرارات الأدوار: محل المشرف، حصته والتحويل، الحي المقفل، وإشعارات المدير
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-roles-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network'); const districts = require('../lib/districts'); const areas = require('../lib/areas'); const notices = require('../lib/notices');
let base; let dd;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; dd = districts.list()[0]; r(); })));
test.after(() => server.close());
const admin = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const user = (id, email, token) => { const d = store.data(); d.users[id] = { id, email, emailVerified: true, role: 'customer', name: id, identities: [], createdAt: Date.now() }; d.sessions[token] = id; return d.users[id]; };
const app = async (token, m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json() }; };

let inv; let staffId;
test('المشرف يرتبط مشرفاً بلا محل: لا نموذج محل، ومحله المسجّل يُجمَّد', async () => {
  const r = await admin('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'خالد', phone: '0555123000' }], district: dd.id });
  assert.equal(r.s, 200);
  inv = Object.values(network.invites()).find((x) => x.phone === '966555123000');
  user('sup1', 'sup@example.com', 'tok-sup');
  const b = await app('tok-sup', 'POST', '/api/link/bind', { path: `/l/${inv.token}` });
  assert.equal(b.s, 200); assert.ok(!b.j.setup, 'لا نموذج محل للمشرف');
  staffId = inv.staffId;
  const s = await app('tok-sup', 'POST', `/api/link/setup/${inv.token}`, { key: inv.setupKey, crafts: ['ac'], lat: dd.lat, lng: dd.lng });
  assert.ok(!inv.partnerId, 'لم يُنشأ محل للمشرف');
  const me = (await app('tok-sup', 'GET', '/api/me/network')).j;
  assert.ok(!me.shop); assert.ok(me.supervisor);
  assert.equal(Object.values(store.data().partners || {}).filter((x) => x.userId === 'sup1' && x.status === 'active').length, 0);
});

test('محل سُجّل برقم المشرف أو حسابه يُجمَّد عند الإعداد ويُفك عن الحساب', async () => {
  const d = store.data(); const partners = require('../lib/partners');
  d.shops.sx1 = { id: 'sx1', name: 'محل قديم', phone: '966555123444', craft: 'ac', status: 'responsible', userId: 'sup2' };
  const pt = partners.create({ name: 'محل قديم', phone: '966555123444', type: 'shop', shopId: 'sx1' }); pt.userId = 'sup2'; pt.status = 'active';
  const r = await admin('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'ناصر', phone: '0555123444' }], district: dd.id });
  assert.equal(r.s, 200);
  const iv = Object.values(network.invites()).find((x) => x.phone === '966555123444' && x.type === 'supervisor');
  user('sup2', 'sup2@example.com', 'tok-sup2');
  const b = await app('tok-sup2', 'POST', '/api/link/bind', { path: `/l/${iv.token}` });
  assert.equal(b.s, 200);
  assert.notEqual(pt.status, 'active'); assert.ok(!pt.userId);
});

test('حصة المشرف تظهر للمدير، و«حوّلتُ له» يسجّلها مدفوعة مرة واحدة', async () => {
  const d = store.data(); d.ledger = [{ id: 'l1', at: Date.now(), kind: 'supervisor', staffId, share: 2, status: 'accrued', requestId: 'x1' }, { id: 'l2', at: Date.now(), kind: 'supervisor', staffId, share: 2, status: 'held', requestId: 'x2' }];
  const row = (await admin('GET', '/api/admin/supervisors/money')).j.items.find((x) => x.id === staffId);
  assert.equal(row.due, 2); assert.equal(row.paid, 0);
  assert.equal((await admin('POST', `/api/admin/supervisors/${staffId}/settle`, {})).j.sum, 2);
  assert.equal(d.ledger[0].status, 'paid'); assert.equal(d.ledger[1].status, 'held');
  assert.equal((await admin('POST', `/api/admin/supervisors/${staffId}/settle`, {})).s, 404);
  assert.equal((await app('tok-sup', 'GET', '/api/me/network')).j.supervisor.income.paid, 2);
});

test('الحي لا يُقفل بمشرف وحده: يلزم محل بفني موثّق اتصل', async () => {
  const row = () => areas.overview({ type: 'owner', id: 'owner' }).items.find((x) => x.id === dd.id);
  assert.ok(row().supervisor); assert.equal(row().closed, false);
  const d = store.data(); d.shops.sx9 = { id: 'sx9', name: 'محل الحي', phone: '966555999111', craft: 'ac', status: 'responsible', lat: dd.lat, lng: dd.lng }; const shopP = require('../lib/partners').create({ name: 'محل الحي', phone: '966555999111', type: 'shop', shopId: 'sx9' }); shopP.status = 'active'; d.workers.w9 = { id: 'w9', phone: '966555999000', name: 'فني', craft: 'ac', verified: true, claimed: true, partnerId: shopP.id, lat: dd.lat, lng: dd.lng };
  assert.equal(row().closed, false);
  d.workers.w9.lastSeen = Date.now();
  assert.equal(row().closed, true); assert.equal(areas.overview({ type: 'owner', id: 'owner' }).closed, 1);
});

test('المدير يرى في الجرس من تأخر يومين ومن ارتبط، وغيره لا يرى', async () => {
  await admin('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'سعد', phone: '0555123111' }], district: dd.id });
  const x = Object.values(network.invites()).find((v) => v.phone === '966555123111');
  x.sentAt = Date.now() - 3 * 86400000;
  const boss = user('boss', 'boss@example.com', 'tok-boss');
  const items = (await app('tok-boss', 'GET', '/api/me/notices')).j.items;
  assert.ok(items.some((i) => i.kind === 'sup_late' && i.sub.includes('سعد')));
  assert.ok(items.some((i) => i.kind === 'sup_linked' && i.sub.includes('خالد')));
  assert.equal(notices.forUser({ id: 'other' }).items.length, 0);
  assert.ok(boss);
});

test('بلا مسوّق لا تظهر للمدير بطاقات النشر والمرشحين المتأخرين', async () => {
  const keys = async () => (await admin('GET', '/api/admin/actions')).j.cards.map((c) => c.key);
  for (const k of ['post', 'postlate', 'weekvideos', 'stale', 'nominees', 'progress']) assert.ok(!(await keys()).includes(k), k);
});

test('رابط المشرف يفتحه عضو في الفريق: رسالة تقول إنه لغيره، والفني المعلّق يظهر إيصاله', async () => {
  await admin('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'ماهر', phone: '0555123222' }], district: dd.id });
  const x = Object.values(network.invites()).find((v) => v.phone === '966555123222');
  user('boss2', 'boss@example.com', 'tok-boss2');
  const r = await app('tok-boss2', 'POST', '/api/link/bind', { path: `/l/${x.token}` });
  assert.equal(r.s, 409); assert.match(r.j.error, /لشخص آخر/);
  const finance = require('../lib/finance');
  assert.equal(finance.recordPayment({ id: 'w9' }, { amount: 10, ref: 'abc123' }).ok, true);
  assert.equal(finance.pendingOf('w9'), 10); assert.equal(finance.pendingOf('nobody'), 0);
});

test('المالك يحذف حساباً: لا يحذف عضواً في الفريق، ولا من عليه مستحقات، ويفك ربط محله', async () => {
  const d = store.data();
  const u = user('gone1', 'gone@example.com', 'tok-gone'); d.partners.pgone = { id: 'pgone', userId: 'gone1', status: 'active', shopId: null, token: 'z'.repeat(32) };
  assert.equal((await admin('POST', `/api/admin/users/${u.id}/delete`, {})).s, 400);
  assert.equal((await admin('POST', '/api/admin/users/boss/delete', { confirm: true })).s, 409);
  d.workers.wg = { id: 'wg', userId: 'gone1', name: 'x' }; d.commissions = (d.commissions || []).concat([{ id: 'cg', workerId: 'wg', amount: 10, status: 'due' }]);
  const blocked = await admin('POST', `/api/admin/users/${u.id}/delete`, { confirm: true });
  assert.equal(blocked.s, 409); assert.match(blocked.j.error, /عليه مستحقات/);
  d.commissions.find((c) => c.id === 'cg').status = 'paid';
  assert.equal((await admin('POST', `/api/admin/users/${u.id}/delete`, { confirm: true })).s, 200);
  assert.equal(d.users.gone1, undefined); assert.equal(d.workers.wg, undefined); assert.equal(d.partners.pgone.userId, undefined); assert.equal(d.sessions['tok-gone'], undefined);
});

test('آيبان استلام العمولة: يُرفض الخاطئ، ويظهر الصحيح للمالية', async () => {
  assert.equal((await admin('POST', '/api/admin/finance/payto', { name: 'معلم', iban: 'SA0000000000000000000000' })).s, 400);
  const ok = await admin('POST', '/api/admin/finance/payto', { name: 'معلم', bank: 'الراجحي', iban: 'SA03 8000 0000 6080 1016 7519' });
  assert.equal(ok.s, 200); assert.equal(ok.j.payTo.iban, 'SA0380000000608010167519');
  assert.equal((await admin('GET', '/api/admin/finance')).j.payTo.name, 'معلم');
});

test('خطأ الربط: عضو الفريق لا يُسجَّل خطأً، والخطأ يزول بعد 7 أيام أو بالارتباط', async () => {
  const before = network.openErrors().length;
  const x = Object.values(network.invites()).find((v) => v.phone === '966555123222');
  assert.equal((await app('tok-boss2', 'POST', '/api/link/bind', { path: `/l/${x.token}` })).s, 409);
  assert.equal(network.openErrors().length, before);
  const L = network.linklog(); L.push({ id: 'old1', at: Date.now() - 8 * 86400000, level: 'error', kind: 'setup', resolved: false, count: 1 });
  L.push({ id: 'new1', at: Date.now(), level: 'error', kind: 'setup', inviteId: x.id, resolved: false, count: 1 });
  assert.ok(!network.openErrors().some((e) => e.id === 'old1')); assert.ok(network.openErrors().some((e) => e.id === 'new1'));
  network.resolve('new1'); assert.ok(!network.openErrors().some((e) => e.id === 'new1'));
});
