// مسار حقيقي: طلب منفّذ في حيّ فيه مستثمر ← تُحمَّل عمولته على الفني وتتراكم له؛ وبلا مستثمر لا تُضاف.
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-inv-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const { server } = require('../server'); const store = require('../lib/store'); const districts = require('../lib/districts'); const investors = require('../lib/investors');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
const d = store.data();

async function job(wt, cphone) {
  const ct = await login(cphone);
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: cphone, services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  for (const s of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: s, ...J }, wt);
  await require('./job_helper').finishJob(call, rq.id, wt);
  return rq.id;
}
test('عمولة المستثمر 5 ريال تُحمَّل عند الإنجاز في حيّه فقط', async () => {
  const wt = await login('0500000321', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني', craft: 'plumbing', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966500000321'); w.verified = true; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const r1 = await job(wt, '0500000411');
  const c1 = d.commissions.find((c) => c.requestId === r1);
  assert.ok(c1); assert.equal(c1.investor, 0); assert.equal(c1.amount, c1.platform + c1.sponsor);       // لا مستثمر في الحي
  const dz = districts.nearest(J);
  const iv = investors.create({ name: 'م', districtId: dz.id, budget: 100 }).investor;
  const r2 = await job(wt, '0500000412');
  const c2 = d.commissions.find((c) => c.requestId === r2);
  assert.equal(c2.investor, 5); assert.equal(c2.investorId, iv.id); assert.equal(c2.amount, c2.platform + c2.sponsor + 5);
  assert.equal(investors.view(iv).earnings.balance, 5);
});
