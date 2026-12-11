// الجوالات الخمسة (2026-12-11): السر الخاطئ 404، كل دور يأخذ جلسته الثابتة بحساب تجريبي، والفني ضمن فريق المحل
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-lab5-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', APP_PREVIEW_KEY: 'pk', CHASE: '0', EXPANSION: '0' });
const { server } = require('../server'); const store = require('../lib/store');
let base; const SEC = 'e'.repeat(24);
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const tok = (h) => JSON.parse(JSON.parse(h.match(/flutter\.token',("(?:[^"\\]|\\.)*")/)[1]));

test('الصفحة والأدوار الخمسة بحسابات تجريبية', async () => {
  fs.writeFileSync(path.join(dir, 'lab5_secret'), SEC);
  assert.equal((await fetch(`${base}/lab5/${'f'.repeat(24)}`)).status, 404);
  assert.equal((await fetch(`${base}/lab5/${SEC}/hacker`)).status, 404);
  const pg = await (await fetch(`${base}/lab5/${SEC}`)).text();
  for (const r of ['customer', 'worker', 'shop', 'area', 'owner']) assert.ok(pg.includes(`moallem-lab-${r}.wardyat.net/lab5/${SEC}/${r}`));
  const D = store.data(); const T = {};
  for (const r of ['customer', 'worker', 'shop', 'area', 'owner']) {
    const res = await fetch(`${base}/lab5/${SEC}/${r}`); assert.equal(res.status, 200);
    assert.match(res.headers.get('set-cookie') || '', /dl_preview=/);
    T[r] = tok(await res.text()); const u = D.users[D.sessions[T[r]]];
    assert.ok(u && u.test, r);
  }
  const w = Object.values(D.workers).find((x) => x.userId === D.sessions[T.worker]);
  const pt = Object.values(D.partners).find((x) => x.userId === D.sessions[T.shop]);
  assert.ok(w.test && pt.test && w.partnerId === pt.id && pt.type === 'shop');
  const st = Object.values(D.staff); assert.ok(st.some((s) => s.role === 'owner' && s.test && s.email === 'lab-owner@dalleni.invalid'));
  assert.ok(st.some((s) => s.role === 'area' && s.test && s.email === 'lab-area@dalleni.invalid'));
  const again = tok(await (await fetch(`${base}/lab5/${SEC}/owner`)).text());
  assert.equal(again, T.owner, 'لا تتكاثر الجلسات');
  const me = await (await fetch(`${base}/api/me`, { headers: { authorization: 'Bearer ' + T.shop } })).json();
  assert.ok(me && !me.error, 'جلسة المحل صالحة');
});
