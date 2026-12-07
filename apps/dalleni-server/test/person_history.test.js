// سجل الشخص (2026-12-07): من دخل بقوقل بلا رقم يُحفظ له كل شيء، ويبقى بعد الحذف وإعادة التسجيل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-hist-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
const persons = require('../lib/persons');
const account = require('../lib/account');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const signup = (id) => { const u = { id, phone: null, role: 'customer', name: 'عميل قوقل', email: 'x@y.test', emailVerified: true, identities: ['google:1'], createdAt: Date.now() }; store.data().users[id] = u; persons.joined(u, 'customer'); return u; };
const act = (id, action) => call('POST', `/api/admin/control/customer/${id}`, { action, reason: 'تجربة' });
const texts = async (id) => (await call('GET', `/api/admin/control/customer/${id}`)).j.history.map((h) => h.text).join(' | ');

test('كل القرارات تبقى عبر الحذف (منه ومنك) وإعادة التسجيل', async () => {
  let u = signup('u1');
  assert.equal((await act('u1', 'suspend')).s, 200);
  assert.ok((await call('GET', '/api/admin/customers')).j.items.some((c) => c.userId === 'u1' && c.state === 'موقوف مؤقتاً'));
  assert.equal((await act('u1', 'resume')).s, 200);
  assert.ok(!store.data().users.u1.suspended);
  account.remove(u);                       // حذف نفسه
  u = signup('u2');
  assert.equal((await act('u2', 'delete')).s, 200);   // حذفته أنت
  signup('u3');
  const t = await texts('u3');
  for (const w of ['سجّل في التطبيق', 'أُوقف مؤقتاً', 'أُعيد للعمل', 'حذف حسابه بنفسه', 'حُذف', 'عاد وسجّل من جديد']) assert.ok(t.includes(w), w + ' ⟵ ' + t);
  assert.equal(t.split('حذف حسابه بنفسه').length - 1, 1, 'حذفك لا يُكتب حذفاً منه');
});

test('الحظر يعمل على حساب بلا رقم ويبقى بعد إعادة التسجيل', async () => {
  assert.equal((await act('u3', 'ban')).s, 200);
  assert.ok(persons.banned(store.data().users.u3));
  account.remove(store.data().users.u3);
  assert.ok(persons.banned(signup('u4')));
  assert.equal((await act('u4', 'unban')).s, 200);
  assert.ok(!persons.banned(store.data().users.u4));
});
