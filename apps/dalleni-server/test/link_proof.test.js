// أدلة الجهاز على الدعوات (2026-12-06): نفس الجهاز / جهاز آخر / نفس الشبكة فقط، واسم المالك يظهر في قائمة المسجلين
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-proof-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const net = require('../lib/network'); const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

test('الحكم على الدليل', () => {
  const a = { evidence: [] }; net.evid(a, 'app_open', { did: 'D1', ip: '1.1.1.1' }); net.evid(a, 'bind', { did: 'D1', ip: '9.9.9.9' });
  assert.strictEqual(net.proof(a).code, 'same');
  const b = { evidence: [] }; net.evid(b, 'app_open', { did: 'A' }); net.evid(b, 'bind', { did: 'B' });
  assert.strictEqual(net.proof(b).code, 'diff');
  const c = { evidence: [] }; net.evid(c, 'web_open', { ip: '2.2.2.2' }); net.evid(c, 'bind', { did: 'D9', ip: '2.2.2.2' });
  assert.strictEqual(net.proof(c).code, 'net');
  const e = { evidence: [] }; net.evid(e, 'bind', { did: 'X' });
  assert.strictEqual(net.proof(e).code, 'direct');
  assert.strictEqual(net.proof({}), null);
});

test('اسم المالك المؤكد يظهر في /users', async () => {
  const d = store.data();
  d.users.u1 = { id: 'u1', name: 'Maher A', email: 'm@x.com', emailVerified: true, role: 'customer', createdAt: Date.now() };
  d.invites = d.invites || {};
  d.invites.i1 = { id: 'i1', type: 'worker', name: 'ماهر ولدي', phone: '966500000001', boundAt: Date.now(), userId: 'u1', evidence: [], by: { type: 'owner', id: 'o' }, token: 't'.repeat(32), expiresAt: Date.now() + 1e6, createdAt: Date.now() };
  net.evid(d.invites.i1, 'app_open', { did: 'Z' }); net.evid(d.invites.i1, 'bind', { did: 'Z' });
  const r = await fetch(base + '/api/admin/users', { headers: { 'x-admin-key': 'k' } }); const j = await r.json();
  const u = j.items.find((x) => x.id === 'u1');
  assert.ok(u.name.startsWith('ماهر ولدي ✔'), u.name); assert.strictEqual(u.proofCode, 'same');
});
