process.env.REVIEW_PHONES = '966500009911,966500009912'; process.env.REVIEW_CODE = '482913';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-rv-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t' });   // DEV_OTP غير مضبوط: وضع الإنتاج
const { server } = require('../server'); const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch (_) { j = t; } return { s: r.status, j }; };

test('الدخول بالرمز مغلق للجميع إلا جوالي المراجعة', async () => {
  assert.equal((await call('POST', '/api/auth/otp', { phone: '0501234567' })).s, 404);
  assert.equal((await call('POST', '/api/auth/verify', { phone: '0501234567', code: '482913' })).s, 404);
  assert.equal((await call('GET', '/api/auth/providers')).j.review, true);
});

test('المراجِع: عميل وفني باختبار معزول، والرمز الخاطئ يُرفض ولا يظهر الرمز في الرد', async () => {
  const o = await call('POST', '/api/auth/otp', { phone: '966500009911' }); assert.equal(o.s, 200); assert.equal(o.j.devCode, undefined);
  assert.equal((await call('POST', '/api/auth/verify', { phone: '966500009911', code: '0000' })).s, 400);
  const v = await call('POST', '/api/auth/verify', { phone: '966500009911', code: '482913', role: 'customer' }); assert.equal(v.s, 200); assert.ok(v.j.token);
  const me = (await call('GET', '/api/me', null, v.j.token)).j; assert.equal(me.user.role, 'customer');
  const u = Object.values(store.data().users).find((x) => x.phone === '966500009911'); assert.ok(u.test && u.reviewer);
  const r = await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.5433, lng: 39.1728, desc: 'x', services: ['pl_check'] }, v.j.token); assert.equal(r.s, 200);
  assert.equal(store.data().requests[r.j.id].test, true, 'طلب المراجِع يجب أن يكون اختبارياً');
  await call('POST', '/api/auth/otp', { phone: '966500009912' });
  const w = await call('POST', '/api/auth/verify', { phone: '966500009912', code: '482913', role: 'worker' }); assert.equal(w.s, 200);
  const wm = (await call('GET', '/api/me', null, w.j.token)).j; assert.ok(wm.worker && wm.worker.verified);
});
