// ما كان في لوحة المحل على الويب وصار في التطبيق: الباركود، والطلبات المحوَّلة والترشيح لها
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-shopapp-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', DEV_OTP: '1' });
const { server } = require('../server');
const store = require('../lib/store'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('الباركود مصفوفة مربعة، والترشيح لطلب المحل وحده', async () => {
  const d = store.data(); const at = { lat: 21.54, lng: 39.17 };
  d.shops.s1 = { id: 's1', name: 'محل البحر', craft: 'ac', phone: '966555010101', status: 'registered', ...at };
  const made = partners.create({ name: 'محل البحر', phone: '966555010101', type: 'shop', shopId: 's1' });
  const pt = made.partner || partners.byShop('s1'); assert.ok(pt);
  const q = await call('GET', `/api/partner/${pt.token}/qr`);
  assert.equal(q.s, 200); assert.equal(q.j.code, pt.code); assert.ok(q.j.rows.length > 20); assert.equal(q.j.rows[0].length, q.j.rows.length);

  const ref = 'ab'.repeat(16);
  d.requests.r1 = { id: 'r1', craft: 'ac', status: 'searching', customerId: 'u0', desc: 'لا يبرد', deadline: Date.now() + 60000, createdAt: Date.now(), events: [], offers: [], notified: [], ...at };
  d.referrals.f1 = { id: 'f1', token: ref, shopId: 's1', requestId: 'r1', status: 'sent', deadlineAt: Date.now() + 600000 };
  const st = (await call('GET', `/api/partner/${pt.token}/state`)).j;
  assert.equal(st.openRequests.length, 1); assert.equal(st.openRequests[0].ref, ref); assert.equal(st.openRequests[0].desc, 'لا يبرد');

  assert.equal((await call('POST', `/api/partner/${pt.token}/referrals/${'0'.repeat(32)}`, { name: 'فهد', phone: '0555020202' })).s, 404);
  assert.equal((await call('POST', `/api/partner/${pt.token}/referrals/${ref}`, { name: '', phone: '12' })).s, 400);
  const ok = await call('POST', `/api/partner/${pt.token}/referrals/${ref}`, { name: 'فهد', phone: '0555020202', eta: 20 });
  assert.equal(ok.s, 200); assert.equal(d.referrals.f1.status, 'nominated'); assert.equal(d.referrals.f1.etaMin, 20);
  assert.equal((await call('POST', `/api/partner/${pt.token}/referrals/${ref}`, { name: 'فهد', phone: '0555020202' })).s, 409);
});

test('المؤسسة تُضاف لاحقاً من رئيسية الفني مرة واحدة', async () => {
  const o = await call('POST', '/api/auth/otp', { phone: '0555030303' });
  const v = await call('POST', '/api/auth/verify', { phone: '0555030303', code: o.j.devCode, role: 'worker' });
  const auth = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${v.j.token}` }, body: JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
  assert.equal((await auth('/api/worker/profile', { name: 'سالم', craft: 'ac', lat: 21.54, lng: 39.17 })).s, 200);
  assert.equal((await auth('/api/worker/est', { name: 'مؤسسة النخيل', phone: '0555030303' })).s, 400);
  const r = await auth('/api/worker/est', { name: 'مؤسسة النخيل', phone: '0555040404' });
  assert.equal(r.s, 200); assert.equal(r.j.worker.estName, 'مؤسسة النخيل');
  assert.equal((await auth('/api/worker/est', { name: 'أخرى', phone: '0555050505' })).s, 409);
});

test('باركود المحل رابط يربط العميل بلا رمز مكتوب، وصفحته وملصقه بلا رمز', async () => {
  const d = store.data(); const pt = partners.byShop('s1');
  const page = await (await fetch(`${base}/q/${pt.code}`)).text();
  assert.match(page, /امسح باركود المحل مرة أخرى/); assert.ok(page.includes(`dalleni://q/${pt.code}`)); assert.doesNotMatch(page, /رمز المحل/);
  assert.doesNotMatch(await (await fetch(`${base}/q/${pt.code}/poster`)).text(), /رمز المحل|class="c"/);
  const o = await call('POST', '/api/auth/otp', { phone: '0555060606' });
  const v = await call('POST', '/api/auth/verify', { phone: '0555060606', code: o.j.devCode });
  const bind = async (p) => { const r = await fetch(base + '/api/link/bind', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${v.j.token}` }, body: JSON.stringify({ path: p }) }); return { s: r.status, j: await r.json() }; };
  const ok = await bind(`/q/${pt.code}`);
  assert.equal(ok.s, 200); assert.match(ok.j.message, /محل البحر/);
  assert.equal(Object.values(d.users).find((u) => u.phone === '966555060606').refPartnerId, pt.id);
  assert.equal((await bind('/q/ZZZZZZ')).s, 409);
});

test('دخول Google: لا يُفعَّل الأصلي قبل إعداده', async () => {
  const p = (await call('GET', '/api/auth/providers')).j; assert.equal(p.googleNative, false);
});
