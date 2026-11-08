const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-promote-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
const engine = require('../lib/engine');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };
const RABIGH = { lat: 22.7185, lng: 39.0168 };

test('فني يتوثق ويتصل بعد إنشاء الطلب: يتحول الطلب المنتظر إلى توجيه مباشر إليه', async () => {
  const d = store.data();
  const t = await login('0504000001');
  const r = (await call('POST', '/api/requests', { craft: 'ac', ...RABIGH, phone: '0504000001' }, t)).j;
  assert.notEqual(d.requests[r.id].path, 'direct');                     // لا فني وقت الإنشاء
  assert.deepEqual(await engine.promote(), []);                          // ولا فني بعد: لا تغيير
  d.workers.w1 = { id: 'w1', name: 'فني', craft: 'ac', ...RABIGH, claimed: true, verified: true, online: true, userId: null };
  const out = await engine.promote();
  assert.equal(out.length, 1);
  const q = d.requests[r.id];
  assert.equal(q.path, 'direct'); assert.equal(q.status, 'open'); assert.deepEqual(q.notified, ['w1']);
  assert.ok(q.events.some((e) => e.type === 'direct'));
  assert.deepEqual(await engine.promote(), []);                          // مرة واحدة فقط
});

test('طلب قُبل أو رُشّح له فني من محل لا يُحوَّل', async () => {
  const d = store.data();
  const t = await login('0504000002');
  const r = (await call('POST', '/api/requests', { craft: 'plumbing', ...RABIGH, phone: '0504000002' }, t)).j;
  const q = d.requests[r.id]; q.status = 'searching'; q.path = 'shop';
  d.referrals.ref1 = { id: 'ref1', requestId: q.id, status: 'nominated' }; q.referrals = ['ref1'];
  d.workers.w2 = { id: 'w2', name: 'سباك', craft: 'plumbing', ...RABIGH, claimed: true, verified: true, online: true, userId: null };
  assert.deepEqual(await engine.promote(), []);
  assert.equal(q.path, 'shop');
});
