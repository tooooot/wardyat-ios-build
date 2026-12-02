const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tr-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const mkInv = (id) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '9665500' + id.length + '000', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), expiresAt: Date.now() + 1e9 });
const ident = () => null;

test('نقل محلات مشرف إلى آخر، ومستحقات السابق لا تضيع', async () => {
  const d = store.data(); d.users = {}; d.invites = { t1: mkInv('t1'), t2: mkInv('t2') }; d.staff = {}; d.shops = {}; d.ledger = [];
  d.users.u1 = { id: 'u1', role: 'customer', name: 'أ', email: 'a1@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  d.users.u2 = { id: 'u2', role: 'customer', name: 'ب', email: 'b1@x.com', emailVerified: true, createdAt: Date.now() + 2 };
  assert.ok(network.linkUser('t1', 'u1', ident).ok); assert.ok(network.linkUser('t2', 'u2', ident).ok);
  const [kA, kB] = Object.keys(d.staff); const a = kA.slice(0, 10); const b = kB.slice(0, 10);
  d.shops.s1 = { id: 's1', supervisorId: a }; d.shops.s2 = { id: 's2', supervisorId: a }; d.shops.s3 = { id: 's3', supervisorId: b };
  d.ledger.push({ id: 'l1', kind: 'supervisor', staffId: a, status: 'accrued', share: 2 });
  const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const list = (await call('GET', '/api/admin/staff')).j.items.find((x) => x.id === a); assert.equal(list.shops, 2); assert.equal(list.due, 2);
  assert.equal((await call('POST', `/api/admin/staff/${a}/transfer`, { toId: a })).s, 400);
  assert.equal((await call('POST', `/api/admin/staff/${a}/transfer`, { toId: 'f'.repeat(10) })).s, 400);
  const r = (await call('POST', `/api/admin/staff/${a}/transfer`, { toId: b })).j; assert.equal(r.shops, 2);
  assert.ok(Object.values(d.shops).every((x) => x.supervisorId === b));
  assert.equal(d.ledger[0].staffId, a);                                                          // المكتسب يبقى لمن اكتسبه
  await call('POST', `/api/admin/staff/${a}/delete`);                                            // سحب صلاحيته
  const money = (await call('GET', '/api/admin/supervisors/money')).j.items.find((x) => x.id === a);
  assert.ok(money && money.former && money.due === 2 && money.name === 'مشرف t1');            // لا تضيع مستحقاته
});
