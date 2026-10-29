process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
const engine = require('../lib/engine');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });

const call = async (m, p, body, tok, extra = {}) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => ({})) };
};
const login = async (phone, role) => { const o = await call('POST', '/api/auth/otp', { phone }); const v = await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role }); return v.j.token; };
const J = { lat: 21.54, lng: 39.17 };

test('بلا فنيين ولا محلات: انتظار صادق', async () => {
  const t = await login('0500000001');
  const r = await call('POST', '/api/requests', { craft: 'plumbing', ...J, desc: 'تسريب' }, t);
  assert.equal(r.j.status, 'waiting'); assert.equal(r.j.path, 'waiting');
});

test('محل مسحوب: يرسل (تجريبي) ثم يرشّح ثم العميل يقبل ثم يكتمل ويُقيَّم', async () => {
  const d = store.data();
  d.shops.s1 = { id: 's1', name: 'محل الأمل', phone: '966500000099', lat: 21.55, lng: 39.18, craft: 'ac', city: 'jeddah', status: 'unreached' };
  const t = await login('0500000002');
  const r = await call('POST', '/api/requests', { craft: 'ac', ...J, desc: 'مكيف لا يبرد' }, t);
  assert.equal(r.j.path, 'whatsapp'); assert.equal(r.j.status, 'searching');
  assert.equal(d.outbox.at(-1).live, false);
  const ref = Object.values(d.referrals).find((f) => f.requestId === r.j.id);
  const form = await fetch(`${base}/r/${ref.token}/nominate`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=أحمد&phone=0555555555&eta=30' });
  assert.equal(form.status, 200);
  const g = await call('GET', `/api/requests/${r.j.id}`, null, t);
  assert.equal(g.j.nominated.length, 1); assert.equal(g.j.nominated[0].shopName, 'محل الأمل');
  const acc = await call('POST', `/api/requests/${r.j.id}/accept`, { referralId: g.j.nominated[0].referralId }, t);
  assert.equal(acc.j.status, 'assigned'); assert.equal(acc.j.worker.phone, '966555555555');
  // العامل المرشَّح يسجّل برقمه فيرتبط حسابه
  const wt = await login('0555555555', 'worker');
  const me = await call('GET', '/api/me', null, wt);
  assert.ok(me.j.worker && me.j.worker.claimed);
  const rq0 = store.data().requests[r.j.id];
  for (const st of ['enroute', 'arrived', 'inspecting']) { const x = await call('POST', `/api/worker/requests/${r.j.id}/status`, { status: st, lat: rq0.lat, lng: rq0.lng }, wt); assert.equal(x.s, 200, st); }
  assert.equal((await call('POST', `/api/worker/requests/${r.j.id}/status`, { status: 'done', cashReceived: true }, wt)).s, 400);   // لا إنهاء قبل الفاتورة والموافقة
  await require('./job_helper').finishJob(call, r.j.id, wt);
  const rv = await call('POST', `/api/requests/${r.j.id}/review`, { workerRating: 5, shopRating: 5 }, t);
  assert.equal(rv.s, 200);
  const me2 = await call('GET', '/api/me', null, wt);
  assert.equal(me2.j.worker.verified, true); assert.equal(me2.j.worker.jobs, 1);
});

test('فني مثبّت متصل: مسار مباشر + عرض + قبول', async () => {
  const wt = await login('0566666666', 'worker');
  await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'سالم', craft: 'electric', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966566666666');
  await call('POST', '/api/admin/workers/' + w.id + '/verify', {}, null, { 'x-admin-key': 'k' });
  await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const t = await login('0500000003');
  const cov = await call('GET', `/api/coverage?lat=${J.lat}&lng=${J.lng}&craft=electric`, null);
  assert.equal(cov.j.covered, true);
  const r = await call('POST', '/api/requests', { craft: 'electric', ...J }, t);
  assert.equal(r.j.path, 'direct');
  const list = await call('GET', '/api/worker/requests', null, wt); assert.equal(list.j.open.length, 1);
  assert.equal((await call('POST', `/api/worker/requests/${r.j.id}/offer`, { price: 80, etaMin: 15 }, wt)).s, 200);
  const g = await call('GET', `/api/requests/${r.j.id}`, null, t);
  const acc = await call('POST', `/api/requests/${r.j.id}/accept`, { offerId: g.j.offers[0].id }, t);
  assert.equal(acc.j.status, 'assigned'); assert.equal(acc.j.price, 80);
});

test('التصعيد بعد المهلة ثم الانتظار', async () => {
  const d = store.data();
  d.shops.s2 = { id: 's2', name: 'محل ب', phone: '966500000088', lat: 21.56, lng: 39.19, craft: 'paint', city: 'jeddah', status: 'unreached' };
  const t = await login('0500000004');
  const r = await call('POST', '/api/requests', { craft: 'paint', ...J }, t);
  assert.equal(r.j.status, 'searching');
  Object.values(d.referrals).filter((f) => f.requestId === r.j.id).forEach((f) => { f.deadlineAt = Date.now() - 1; });
  await engine.sweep();
  assert.equal(d.requests[r.j.id].status, 'waiting');
});

test('رفض رقم غير صالح وحماية الأدمن', async () => {
  assert.equal((await call('POST', '/api/auth/otp', { phone: '123' })).s, 400);
  assert.equal((await call('GET', '/api/admin/overview')).s, 401);
  assert.equal((await call('GET', '/api/admin/overview', null, null, { 'x-admin-key': 'k' })).s, 200);
});
