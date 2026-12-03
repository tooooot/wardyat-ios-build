const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-md-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

const bound = (id, uid) => ({ id, token: id.padEnd(32, 'a'), type: 'shop', name: 'محل ' + id, phone: '96655' + id, by: { type: 'owner', id: 'owner', name: 'x' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, sentAt: Date.now(), openedAt: Date.now(), boundAt: Date.now(), doneAt: Date.now(), userId: uid, partnerId: 'p' + id });

test('حذف الحساب بنفسه يحرّر دعوته المربوطة (فلا يبقى المحل «مربوطاً» بحساب محذوف)', async () => {
  const d = store.data(); d.users = { u1: { id: 'u1', role: 'customer', name: 'أ', phone: null, createdAt: Date.now() } }; d.sessions = { tok1: 'u1' };
  d.partners = { pa: { id: 'pa', userId: 'u1', status: 'active', name: 'محل a', phone: '96655a' } };
  d.invites = { a: bound('a', 'u1') };
  const r = await fetch(base + '/api/me/delete', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer tok1' }, body: JSON.stringify({ confirm: true }) });
  assert.equal(r.status, 200);
  assert.ok(!d.users.u1);
  assert.ok(!d.invites.a.doneAt && !d.invites.a.userId && !d.invites.a.boundAt, 'عادت الدعوة قابلة للربط');
});

test('دعوات مربوطة بحسابات محذوفة سابقاً تُحرَّر عند الإقلاع، ولا تُمسّ دعوات الأحياء', () => {
  const d = store.data(); d.users = { live: { id: 'live', role: 'customer', name: 'ب', createdAt: 1 } };
  d.invites = { dead: bound('dead', 'gone'), ok: bound('ok', 'live') };
  assert.equal(network.releaseOrphans(), 1);
  assert.ok(!d.invites.dead.doneAt); assert.ok(d.invites.ok.doneAt);
});
