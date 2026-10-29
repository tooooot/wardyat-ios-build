// شاشة المسوّق: المناطق والمرشحون ومرحلتهم؛ والمسوّق لا يعيّن ولا يرى غير شاشته.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-field-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t'; process.env.EXPANSION = '0';
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });
const call = async (m, p, body, key = 'k') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('الميدان: مناطق وتسلسل المسوّق، وحي بحرفاته، والدور مسوّق محدود', async () => {
  const f = await call('GET', '/api/admin/field');
  assert.equal(f.s, 200); assert.ok(f.j.steps.length >= 3); assert.ok(Array.isArray(f.j.districts)); assert.match(f.j.course, /learn\/marketer/);
  const d0 = f.j.districts[0];
  if (d0) { const g = await call('GET', '/api/admin/field?district=' + d0.id); assert.equal(g.s, 200); assert.ok(g.j.district.crafts.length > 0); }
  assert.equal((await call('GET', '/api/admin/field?district=nope')).s, 404);
  const st = await call('POST', '/api/admin/staff', { name: 'مسوق', role: 'area', districts: [(f.j.districts[0] || {}).id].filter(Boolean) });
  assert.equal(st.s, 200, JSON.stringify(st.j)); const key = st.j.key;
  assert.equal((await call('GET', '/api/admin/field', null, key)).s, 200);
  assert.equal((await call('GET', '/api/admin/finance', null, key)).s, 403);
  assert.notEqual((await call('POST', '/api/admin/districts/x/appoint', { shopId: 'y' }, key)).s, 200);
  const fi = await call('POST', '/api/admin/staff', { name: 'مالية', role: 'finance' }); assert.equal(fi.s, 200); const fk = fi.j.key;
  const m = await call('GET', '/api/admin/finance', null, fk); assert.equal(m.s, 200); assert.ok('dueFromWorkers' in m.j);
  assert.equal((await call('GET', '/api/admin/commissions', null, fk)).s, 200);
  assert.notEqual((await call('GET', '/api/admin/requests', null, fk)).s, 200);
  assert.notEqual((await call('GET', '/api/admin/field', null, fk)).s, 200);
  assert.notEqual((await call('POST', '/api/admin/staff', { name: 'x', role: 'ops' }, fk)).s, 200);
});
