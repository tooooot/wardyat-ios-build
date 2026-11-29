// المحل الأقرب: يبقى فلا يُعرض ثانية، أو ينتقل فينتظر قبول المحل الجديد
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-nearer-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const post = async (body) => { const r = await fetch(`${base}/api/worker/nearer`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer tk' }, body: JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };

test('البقاء ثم الانتقال', async () => {
  const d = store.data();
  d.users.u1 = { id: 'u1', role: 'worker', createdAt: 1 };
  d.sessions.tk = { userId: 'u1', at: Date.now(), createdAt: Date.now() };
  d.partners = { far: { id: 'far', name: 'البعيد', status: 'active' }, near: { id: 'near', name: 'القريب', status: 'active' } };
  d.workers.w1 = { id: 'w1', userId: 'u1', name: 'سالم', craft: 'ac', slug: 's', partnerId: 'far', verified: true, claimed: true, nearer: { partnerId: 'near', name: 'القريب', km: 1 } };
  assert.equal((await post({ move: false })).s, 200);
  assert.equal(d.workers.w1.partnerId, 'far'); assert.equal(d.workers.w1.nearerNo, 'near'); assert.equal(d.workers.w1.verified, true);
  assert.equal((await post({ move: true })).s, 404);
  d.workers.w1.nearer = { partnerId: 'near', name: 'القريب', km: 1 };
  const r = await post({ move: true }); assert.equal(r.s, 200);
  assert.equal(d.workers.w1.partnerId, 'near'); assert.equal(d.workers.w1.verified, false); assert.equal(r.j.worker.shop.name, 'القريب');
});
