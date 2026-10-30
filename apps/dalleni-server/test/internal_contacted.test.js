process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-int-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
process.env.INTERNAL_PHONES = '966500000777';
const { server } = require('../server');
const store = require('../lib/store');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });

const call = async (m, p, body, tok, extra = {}) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => ({})) };
};
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); const v = await call('POST', '/api/auth/verify', { phone, code: o.j.devCode }); return v.j.token; };
const ADMIN = { 'x-admin-key': 'k' };
const J = { lat: 21.54, lng: 39.17 };

test('طلب من رقم داخلي: يُعلَّم internal دون أن يصير test، ويُستثنى من أرقام اللوحة', async () => {
  const d = store.data();
  d.shops.si = { id: 'si', name: 'محل داخلي', phone: '966500000098', lat: 21.55, lng: 39.18, craft: 'ac', city: 'jeddah', status: 'unreached' };
  const before = (await call('GET', '/api/admin/overview', null, null, ADMIN)).j.requests;
  const internal = await call('POST', '/api/requests', { craft: 'ac', ...J, desc: 'اختبار داخلي' }, await login('0500000777'));
  const real = await call('POST', '/api/requests', { craft: 'ac', ...J, desc: 'عميل حقيقي' }, await login('0500000778'));
  const ri = d.requests[internal.j.id]; const rr = d.requests[real.j.id];
  assert.equal(ri.internal, true);
  assert.ok(!ri.test, 'internal لا يغيّر مسار المعالجة إلى مسار الاختبار');
  assert.equal(internal.j.path, 'whatsapp');            // يمرّ في المسار الحقيقي نفسه
  assert.ok(!rr.internal && !rr.test);
  const ov = (await call('GET', '/api/admin/overview', null, null, ADMIN)).j;
  assert.equal(ov.requests, before + 1, 'يُحسب الطلب الحقيقي وحده');
});

test('حالة المحل contacted لا تتغير بترشيح تجريبي، وتتغير بتعليم الإرسال اليدوي', async () => {
  const d = store.data();
  d.shops.sc = { id: 'sc', name: 'محل الاتصال', phone: '966500000097', lat: 21.56, lng: 39.19, craft: 'plumbing', city: 'jeddah', status: 'unreached' };
  const r = await call('POST', '/api/requests', { craft: 'plumbing', ...J, desc: 'تسريب' }, await login('0500000779'));
  const o = d.outbox.filter((x) => x.requestId === r.j.id && x.shopId === 'sc').at(-1);
  assert.ok(o && o.live === false, 'الإرسال تجريبي');
  assert.equal(d.shops.sc.status, 'unreached', 'ترشيح تجريبي لا يعني اتصالاً');
  assert.ok(d.shops.sc.lastContacted, 'تهدئة التوجيه تعتمد على lastContacted لا الحالة');
  const mk = await call('POST', `/api/admin/outbox/${o.id}/mark`, { sent: true }, null, ADMIN);
  assert.equal(mk.s, 200);
  assert.equal(d.shops.sc.status, 'contacted');
});
