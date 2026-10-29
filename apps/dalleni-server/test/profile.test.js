// ملف الفني العام: تقييمات بردود، ومعرض، وتفاصيل الإدارة. يمرّ عبر الخادم الفعلي كي يكشف أي عطل في المسارات.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-prof-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t'; process.env.EXPANSION = '0';
const { server } = require('../server');
const store = require('../lib/store');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });
const call = async (m, p, body, tok, extra = {}) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => ({})) };
};
const login = async (phone, role) => { const o = await call('POST', '/api/auth/otp', { phone }); const v = await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role }); return v.j.token; };

test('ملف الفني: تقييم العميل يظهر، والفني يردّ، والإدارة ترى التفاصيل', async () => {
  const d = store.data();
  const w = { id: 'wp1', phone: '966500000555', name: 'فني الملف', craft: 'plumbing', slug: 'fni', claimed: true, verified: true, online: true, jobs: 1, rating: 5, ratingCount: 1, gallery: ['/photos/a.jpg'], createdAt: Date.now() };
  d.workers.wp1 = w;
  const ct = await login('0500000777', 'customer'); const wt = await login('0500000555', 'worker');
  d.requests.qp1 = { id: 'qp1', customerId: Object.values(d.users).find((u) => u.phone === '966500000777').id, craft: 'plumbing', lat: 21.5, lng: 39.1, status: 'done', assignedWorkerId: 'wp1', createdAt: Date.now(), events: [],
    bill: { items: [{ name: 'تسريب' }] }, review: { workerRating: 5, comment: 'ممتاز', at: Date.now() } };
  let p = await call('GET', '/api/workers/wp1/profile', null, ct);
  assert.equal(p.s, 200); assert.equal(p.j.reviews.length, 1); assert.equal(p.j.reviews[0].comment, 'ممتاز'); assert.equal(p.j.reviews[0].reply, null);
  assert.deepEqual(p.j.gallery, ['/photos/a.jpg']); assert.ok(!('phone' in p.j));
  const bad = await call('POST', '/api/worker/reviews/qp1/reply', { text: 'شكراً' }, ct);   // العميل لا يردّ باسم الفني
  assert.notEqual(bad.s, 200);
  const ok = await call('POST', '/api/worker/reviews/qp1/reply', { text: 'شكراً لثقتك' }, wt);
  assert.equal(ok.s, 200);
  p = await call('GET', '/api/workers/wp1/profile', null, ct);
  assert.equal(p.j.reviews[0].reply.text, 'شكراً لثقتك');
  const a = await call('GET', '/api/admin/workers/wp1', null, null, { 'x-admin-key': 'k' });
  assert.equal(a.s, 200); assert.equal(a.j.phone, '966500000555'); assert.equal(a.j.jobsList.length, 1); assert.equal(a.j.reviews[0].reply.text, 'شكراً لثقتك');
  assert.equal((await call('GET', '/api/workers/nope/profile', null, ct)).s, 404);
});
