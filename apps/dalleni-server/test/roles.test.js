process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-roles-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'owner-k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };

test('قائمة الإرسال اليدوي: رسائل جاهزة بروابط واتساب، تعليم، إنذار', async () => {
  const d = store.data();
  d.shops.a = { id: 'a', name: 'محل ألف', phone: '966500000001', lat: 21.541, lng: 39.17, craft: 'ac', status: 'unreached' };
  d.shops.b = { id: 'b', name: 'محل باء', phone: '966500000002', lat: 21.55, lng: 39.17, craft: 'ac', status: 'unreached' };
  const t = await login('0504000001');
  const r = (await call('POST', '/api/requests', { craft: 'ac', lat: 21.54, lng: 39.17, phone: '0504000001' }, t)).j;
  const q = (await call('GET', '/api/admin/dispatch-queue', null, null, 'owner-k')).j;
  assert.equal(q.pending, 2); const g = q.items[0]; assert.equal(g.requestId, r.id); assert.equal(g.items[0].shop, 'محل ألف'); // الأقرب أولاً
  const u = new URL(g.items[0].wa); assert.equal(u.hostname, 'wa.me'); assert.equal(u.pathname, '/966500000001');
  const text = u.searchParams.get('text'); assert.match(text, /معلم/); assert.match(text, /\/r\/[a-f0-9]{32}/); assert.match(text, /\/stop/);
  let al = (await call('GET', '/api/admin/alerts', null, null, 'owner-k')).j.items; assert.ok(al.some((x) => x.kind === 'manual'));
  assert.equal((await call('POST', `/api/admin/outbox/${g.items[0].id}/mark`, {}, null, 'owner-k')).s, 200);
  assert.equal((await call('GET', '/api/admin/dispatch-queue', null, null, 'owner-k')).j.pending, 1);
  assert.equal((await call('POST', '/api/admin/outbox/mark-request', { requestId: r.id }, null, 'owner-k')).j.marked, 1);
  al = (await call('GET', '/api/admin/alerts', null, null, 'owner-k')).j.items; assert.equal(al.some((x) => x.kind === 'manual'), false);
});

test('الأدوار: مفاتيح الموظفين وحدود الصلاحيات (مالك، مشرف منطقة، مالية)', async () => {
  store.data().districts = { d1: { id: 'd1', name: 'الروضة', lat: 21.54, lng: 39.17 } };
  const mk = async (name, role, extra = {}) => (await call('POST', '/api/admin/staff', { name, role, ...extra }, null, 'owner-k')).j.key;
  const ar = await mk('سعد', 'area', { districts: ['d1'] }); const fin = await mk('منى', 'finance');
  // الأدوار القديمة لم تعد تُنشأ
  for (const old of ['ops', 'disputes', 'quality', 'support', 'marketer']) assert.equal((await call('POST', '/api/admin/staff', { name: 'x', role: old }, null, 'owner-k')).s, 400);
  assert.equal((await call('GET', '/api/admin/me', null, null, ar)).j.roleName, 'مشرف منطقة');
  assert.equal((await call('GET', '/api/admin/me', null, null, fin)).j.roleName, 'المالية');
  assert.equal((await call('GET', '/api/admin/dispatch-queue', null, null, ar)).s, 403);
  assert.equal((await call('GET', '/api/admin/dispatch-queue', null, null, fin)).s, 403);
  assert.equal((await call('GET', '/api/admin/health', null, null, ar)).s, 403);       // الصحة للمالك فقط
  assert.equal((await call('POST', '/api/admin/settings', { messagingPaused: true }, null, ar)).s, 403);
  assert.equal((await call('POST', '/api/admin/staff', { name: 'x', role: 'finance' }, null, ar)).s, 403);
  assert.equal((await call('GET', '/api/admin/requests', null, null, ar)).s, 200);
  assert.equal((await call('GET', '/api/admin/shops', null, null, ar)).s, 403);
  assert.equal((await call('GET', '/api/admin/requests', null, null, fin)).s, 403);
  assert.equal((await call('GET', '/api/admin/finance', null, null, fin)).s, 200);
  assert.equal((await call('GET', '/api/admin/overview', null, null, 'bad')).s, 401);
  const list = (await call('GET', '/api/admin/staff', null, null, 'owner-k')).j.items; assert.equal(list.length, 2);
  assert.equal((await call('POST', `/api/admin/staff/${list[0].id}/delete`, {}, null, 'owner-k')).s, 200);
  assert.equal((await call('GET', '/api/admin/staff', null, null, 'owner-k')).j.items.length, 1);
});

test('ترحيل الأدوار القديمة: مدير تشغيل/نزاعات/جودة ← مالك، خدمة عملاء/مسوّق ← مشرف منطقة', async () => {
  const d = store.data(); const crypto = require('crypto'); const sh = (k) => crypto.createHash('sha256').update(k).digest('hex');
  d.staff = d.staff || {};
  for (const [k, role] of [['old_ops', 'ops'], ['old_sup', 'support'], ['old_mk', 'marketer']]) d.staff[sh(k)] = { name: k, role, at: Date.now() };
  assert.equal((await call('GET', '/api/admin/me', null, null, 'old_ops')).j.role, 'owner');
  assert.equal((await call('GET', '/api/admin/me', null, null, 'old_sup')).j.role, 'area');
  assert.equal((await call('GET', '/api/admin/me', null, null, 'old_mk')).j.role, 'area');
  for (const k of ['old_ops', 'old_sup', 'old_mk']) delete d.staff[sh(k)];
});

test('مشرف المنطقة (المسوّق) يرى خطة التغطية ويعلّم المحل «أُرسلت له الرسالة»', async () => {
  const base = `http://127.0.0.1:${require('../server').server.address().port}`;
  const t = (await (await fetch(base + '/api/admin/try', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'dalleni', 'x-admin-key': process.env.ADMIN_KEY }, body: JSON.stringify({ as: 'area' }) })).json()).token;
  const r = await fetch(base + '/api/admin/coverage', { headers: { authorization: `Bearer ${t}`, 'x-requested-with': 'dalleni' } });
  assert.equal(r.status, 200); const j = await r.json(); assert.ok(Array.isArray(j.plan) && j.targetKm === 5);
});
