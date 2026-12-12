const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-e2e-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', CHASE: '0', EXPANSION: '0' });
const store = require('../lib/store'); const e2e = require('../lib/labe2e'); const net = require('../lib/network');

test('مدعو الاختبار: دعوة وجلسة لكل نوع، والتنظيف يحذف كل أثر', () => {
  const D = store.data(); D.lab5 = { partnerId: 'pl' }; D.partners = { pl: { id: 'pl', name: 'محل تجربة', test: true, status: 'active' } };
  D.staff = { abcdef12345678: { name: 'مشرف', role: 'area', test: true, email: 'lab-area@dalleni.invalid' } };
  const before = { inv: Object.keys(net.invites()).length, users: Object.keys(D.users).length };
  for (const k of Object.keys(e2e.KINDS)) {
    const r = e2e.make(k); assert.ok(r.ok, k + ': ' + r.error); assert.match(r.link, /^\/l\/[a-f0-9]{32}$/);
    assert.equal(D.sessions[r.token], r.userId); assert.ok(net.invites()[r.inviteId].test);
    assert.equal(e2e.state(r.inviteId).bound, false);
  }
  assert.equal(Object.keys(net.invites()).length, before.inv + 4);
  e2e.clean();
  assert.equal(Object.keys(net.invites()).length, before.inv); assert.equal(Object.keys(D.users).length, before.users);
  assert.equal(Object.values(D.sessions).filter((u) => !D.users[u]).length, 0);
});
