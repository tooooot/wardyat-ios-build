// مختبر الأجهزة (2026-12-11): رابط سري يُدخل المحاكي بحساب المراجعة وحده ويفتح التبويب؛ السر الخاطئ 404
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-lab-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', REVIEW_PHONES: '966500000001,966500000002', REVIEW_CODE: '1234', CHASE: '0', EXPANSION: '0' });
const { server } = require('../server'); const store = require('../lib/store');
let base; const SEC = 'c'.repeat(24);
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });

test('السر الصحيح يضع جلسة حساب المراجعة ويفتح التبويب، والجلسة نفسها تُعاد، والسر الخاطئ 404', async () => {
  fs.writeFileSync(path.join(dir, 'lab_secret'), SEC);
  assert.equal((await fetch(`${base}/lab/${'d'.repeat(24)}/worker`)).status, 404);
  const h = await (await fetch(`${base}/lab/${SEC}/worker?tab=2`)).text();
  const t = JSON.parse(JSON.parse(h.match(/flutter\.token',("(?:[^"\\]|\\.)*")/)[1]));
  const u = store.data().users[store.data().sessions[t]];
  assert.equal(u.reviewer, true); assert.equal(u.role, 'worker');
  assert.match(h, /\?tab=2/);
  const h2 = await (await fetch(`${base}/lab/${SEC}/worker`)).text();
  assert.ok(h2.includes(t), 'لا تتكاثر الجلسات');
  assert.equal((await fetch(`${base}/lab/${SEC}/owner`)).status, 404, 'لا حساب غير المراجعة');
});
