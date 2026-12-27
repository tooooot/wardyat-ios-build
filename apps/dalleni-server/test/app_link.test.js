// رحلة الربط كاملة من داخل التطبيق: دعوة واتساب ← يفتح التطبيق ← دخول ← POST /api/link/bind ← إكمال البيانات
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-applink-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0', REQUIRE_SHOP: '1', DEV_OTP: '1' });
delete process.env.REQUIRE_EST;
const { server } = require('../server');
const store = require('../lib/store'); const partners = require('../lib/partners'); const shoprule = require('../lib/shoprule');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, { token, key } = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };
let n = 0;
// مستخدم دخل التطبيق بـ Google: جلسة + بريد موثّق
async function appUser(email) {
  const phone = `05550900${String(++n).padStart(2, '0')}`;
  const o = await call('POST', '/api/auth/otp', { phone });
  const token = (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token;
  const u = store.data().users[store.data().sessions[token]];
  Object.assign(u, { email, emailVerified: true, phone: null }); store.save();
  return { token, u };
}
const invite = async (type, name, phone, auth) => (await call('POST', '/api/admin/invites', { type, items: [{ name, phone }] }, auth)).j.added[0];
const pathOf = (inv) => inv.link.replace('http://t', '');
const AT = { lat: 21.54, lng: 39.17 };
let sup; let supAuth; let shop; let shopInv; let panel;

test('المدير يدعو مشرفاً، والتطبيق يربطه بحسابه', async () => {
  const inv = await invite('supervisor', 'سعد', '0555100001', { key: 'k' });
  sup = await appUser('saad@example.com');
  const r = await call('POST', '/api/link/bind', { path: pathOf(inv) }, { token: sup.token });
  assert.equal(r.s, 200); assert.equal(r.j.type, 'supervisor'); assert.equal(r.j.message, 'صرت مشرف منطقة');
  const me = (await call('GET', '/api/me', null, { token: sup.token })).j; assert.equal(me.user.staff.role, 'area');
  const net = (await call('GET', '/api/me/network', null, { token: sup.token })).j; assert.ok(net.supervisor && !net.shop);
  supAuth = { token: sup.token };
  // الرابط نفسه بحساب آخر مرفوض ومسجَّل
  const other = await appUser('x@example.com');
  assert.equal((await call('POST', '/api/link/bind', { path: pathOf(inv) }, { token: other.token })).s, 409);
  // إعادة فتحه بالحساب نفسه لا تفشل
  assert.equal((await call('POST', '/api/link/bind', { path: pathOf(inv) }, { token: sup.token })).s, 200);
});

test('المشرف يدعو محلاً: إعداد داخل التطبيق ثم لوحته بتوكنه', async () => {
  shopInv = await invite('shop', 'محل الأمانة', '0555200001', supAuth);
  shop = await appUser('shop@example.com');
  const r = await call('POST', '/api/link/bind', { path: pathOf(shopInv) }, { token: shop.token });
  assert.equal(r.s, 200); assert.equal(r.j.setup.type, 'shop');
  const s = await call('POST', `/api/link/setup/${r.j.setup.token}`, { key: r.j.setup.key, crafts: ['ac', 'plumbing'], ...AT });
  assert.equal(s.s, 200);
  const net = (await call('GET', '/api/me/network', null, { token: shop.token })).j;
  assert.equal(net.shop.name, 'محل الأمانة'); panel = net.shop.token;
  assert.equal((await call('GET', `/api/partner/${panel}/state`)).s, 200);
});

test('المحل يدعو فنياً: يعمل فور إكمال بياناته دون مؤسسة', async () => {
  const added = (await call('POST', `/api/partner/${panel}/invites`, { items: [{ name: 'سالم', phone: '0555300001' }] })).j.added[0];
  const w = await appUser('w@example.com');
  const r = await call('POST', '/api/link/bind', { path: pathOf(added) }, { token: w.token });
  assert.equal(r.j.setup.type, 'worker');
  const s = await call('POST', `/api/link/setup/${r.j.setup.token}`, { key: r.j.setup.key, craft: 'ac', ...AT });
  assert.equal(s.s, 200); assert.equal(s.j.waiting, null);
  const me = (await call('GET', '/api/me', null, { token: w.token })).j;
  assert.equal(me.worker.verified, true); assert.equal(me.user.role, 'worker');
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...AT }, { token: w.token })).s, 200);
});

test('ريالان للمشرف من حصة التطبيق عن طلب محل يتبعه', async () => {
  const w = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  const req = { id: 'q_sup', assignedWorkerId: w.id, customerId: 'c1', price: 100, craft: 'ac', ...AT };
  store.data().requests[req.id] = req;
  const e = partners.accrue(req);
  assert.equal(e.share, 5); assert.equal(e.commission, 5); assert.equal(e.platformNet, 3);
  const net = (await call('GET', '/api/me/network', null, { token: sup.token })).j;
  assert.equal(net.supervisor.income.total, 2); assert.equal(net.supervisor.income.orders, 1);
  assert.equal(partners.accrue(req), null);   // لا يتكرر
});

test('المشرف لا يملك محلاً (قرار 2026-12-09 يلغي صفحة الدورين): دعوة محل لمشرف تُرفض', async () => {
  const inv = await invite('shop', 'محل سعد', '0555200002', { key: 'k' });
  const r = await call('POST', '/api/link/bind', { path: pathOf(inv) }, { token: sup.token });
  assert.ok(r.j.error, JSON.stringify(r.j)); assert.match(String(r.j.error), /مشرف/);
  const net = (await call('GET', '/api/me/network', null, { token: sup.token })).j;
  assert.ok(!net.shop);
});

test('تعريف الدعوة قبل الدخول: من دعاك وبأي دور فقط، بلا اسم المدعو ولا رقمه', async () => {
  const inv = await invite('shop', 'محل سري الاسم', '0555200077', { key: 'k' });
  const tok = pathOf(inv).split('/').pop();
  const r = await call('GET', `/api/link/peek/${tok}`);
  assert.equal(r.s, 200); assert.equal(r.j.typeName, 'محل'); assert.ok(r.j.by);
  assert.ok(!JSON.stringify(r.j).includes('سري') && !JSON.stringify(r.j).includes('0555200077') && !JSON.stringify(r.j).includes('966555200077'), 'لا تسريب لاسم المدعو أو رقمه');
  assert.equal((await call('GET', `/api/link/peek/${'a'.repeat(32)}`)).s, 404);
});

test('صفحة الرابط لمن ليس عنده التطبيق: زر واحد، والربط من الصفحة (قرار المالك)', async () => {
  const inv = await invite('shop', 'محل جديد', '0555200003', { key: 'k' });
  const t = await (await fetch(base + pathOf(inv))).text();
  assert.doesNotMatch(t, /\/go\/(apple|google)/); assert.match(t, /apps\.apple\.com/); assert.ok(t.includes('id="open"') && !t.includes('class="btn"'), 'زر «افتح معلم» واحد فقط'); assert.match(t, /play\.google\.com/);
  for (const m of t.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]));
  const aasa = (await call('GET', '/.well-known/apple-app-site-association')).j; assert.ok(aasa.applinks.details[0].components.some((c) => c['/'] === '/l/*'));
});

test('فني يدعو زميلاً: يُضاف لمحله، وطلبات الزميل تعطي الجالب 3 والمحل 2', async () => {
  const sal = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  const salTok = Object.entries(store.data().sessions).find(([, uid]) => uid === sal.userId)[0];
  const t0 = (await call('GET', '/api/worker/team', null, { token: salTok })).j;
  assert.equal(t0.ready, true); assert.equal(t0.perOrder, 3); assert.equal(t0.shopKeeps, 2);
  const added = (await call('POST', '/api/worker/team/invites', { items: [{ name: 'زميل سالم', phone: '0555300077' }] }, { token: salTok })).j.added[0];
  assert.equal(added.type, 'worker');
  assert.equal((await call('POST', `/api/worker/team/invites/${added.id}/sent`, {}, { token: salTok })).s, 200);
  const w2u = await appUser('colleague@example.com');
  const r = await call('POST', '/api/link/bind', { path: pathOf(added) }, { token: w2u.token });
  assert.equal(r.j.setup.type, 'worker');
  const s = await call('POST', `/api/link/setup/${r.j.setup.token}`, { key: r.j.setup.key, craft: 'ac', ...AT });
  assert.equal(s.s, 200);
  const w2 = Object.values(store.data().workers).find((x) => x.name === 'زميل سالم');
  assert.equal(w2.recruitedBy, sal.id); assert.equal(w2.partnerId, sal.partnerId);
  const req = { id: 'q_rec', assignedWorkerId: w2.id, customerId: 'c1', price: 100, craft: 'ac', ...AT };
  store.data().requests[req.id] = req;
  const e = partners.accrue(req);
  assert.equal(e.share, 2); assert.equal(e.recruitCut, 3);
  const rc = store.data().ledger.find((x) => x.kind === 'recruiter' && x.requestId === 'q_rec');
  assert.equal(rc.share, 3); assert.equal(rc.recruiterId, sal.id);
  const t1 = (await call('GET', '/api/worker/team', null, { token: salTok })).j;
  assert.equal(t1.stats.earned, 3); assert.equal(t1.stats.due, 3); assert.equal(t1.stats.registered, 1);
  const own = { id: 'q_own', assignedWorkerId: sal.id, customerId: 'c1', price: 100, craft: 'ac', ...AT };
  store.data().requests[own.id] = own;
  assert.equal(partners.accrue(own).share, 5);   // فني المحل نفسه: 5 كاملة بلا جالب
});

test('تسديد حصة الجالب: قائمة الإدارة ثم «حوّلت»', async () => {
  const sal = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  const m = (await call('GET', '/api/admin/recruiters/money', null, { key: 'k' })).j;
  assert.equal(m.items.find((x) => x.id === sal.id).due, 3);
  const r = await call('POST', `/api/admin/recruiters/${sal.id}/settle`, {}, { key: 'k' });
  assert.equal(r.s, 200); assert.equal(r.j.sum, 3);
  assert.equal((await call('GET', '/api/worker/team', null, { token: Object.entries(store.data().sessions).find(([, u]) => u === sal.userId)[0] })).j.stats.paid, 3);
});

test('معاينة حساب حقيقي: قراءة فقط ومسجَّلة، والتجربة تشمل محلاً وفريقاً', async () => {
  const sal = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  const v = await call('POST', '/api/admin/viewas', { userId: sal.userId }, { key: 'k' });
  assert.equal(v.s, 200); assert.equal(v.j.minutes, 30);
  assert.equal((await call('GET', '/api/me', null, { token: v.j.token })).s, 200);
  const w = await call('POST', '/api/worker/online', { online: false }, { token: v.j.token });
  assert.equal(w.s, 403); assert.match(w.j.error, /للقراءة فقط/);
  assert.ok((store.data().audit || []).some((a) => a.what === 'viewAs' && a.userId === sal.userId));
  assert.equal((await call('POST', '/api/admin/viewas', { userId: 'nope' }, { key: 'k' })).s, 404);
  store.data().viewTokens[v.j.token].exp = Date.now() - 1;
  assert.equal((await call('GET', '/api/me', null, { token: v.j.token })).s, 401);
  const tw = (await call('POST', '/api/admin/try', { as: 'worker' }, { key: 'k' })).j;
  const team = (await call('GET', '/api/worker/team', null, { token: tw.token })).j;
  assert.equal(team.ready, true); assert.equal(team.items.length, 4); assert.equal(team.stats.registered, 1);
  const ts = (await call('POST', '/api/admin/try', { as: 'shop' }, { key: 'k' })).j;
  assert.equal(ts.label, 'محل');
  const net = (await call('GET', '/api/me/network', null, { token: ts.token })).j;
  assert.ok(net.shop && net.shop.token);
  const inv = (await call('GET', `/api/partner/${net.shop.token}/invites`)).j;
  assert.equal(inv.items.filter((i) => i.type === 'worker').length, 4);
});

test('صفحة التحكم تعيد userId للمالك فقط (لزر المعاينة)', async () => {
  const sal = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  const v = await call('GET', `/api/admin/control/worker/${sal.id}`, null, { key: 'k' });
  assert.equal(v.s, 200); assert.equal(v.j.userId, sal.userId);
});
