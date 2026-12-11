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

test('التصعيد في عالم الجوالات الخمسة: الفني ← المحل ← المشرف ← المالك التجريبيون فقط، بمهلة دقيقتين', async () => {
  const { chaseFx } = require('../server'); const chase = require('../lib/chase'); const push = require('../lib/push');
  process.env.CHASE = '1'; const sent = []; push.send = async (u, m) => { sent.push({ uid: u.id, ...m }); return 1; };
  const D = store.data(); const L = D.lab5.users; const MIN = 60e3; const t0 = Date.now();
  // مالك حقيقي ومشرف حقيقي ومحل حقيقي: يجب ألا يصلهم شيء
  D.users.realboss = { id: 'realboss', role: 'customer', email: 'boss@x.com', emailVerified: true };
  D.staff.rrrrrrrrrr99 = { name: 'مشرف حقيقي', role: 'area', email: 'boss@x.com', districts: Object.keys(D.districts || {}) };
  const w = D.workers[D.lab5.workerId]; w.lastSeen = t0;
  D.requests.qlab = { id: 'qlab', customerId: L.customer, craft: 'plumbing', status: 'assigned', assignedWorkerId: w.id, assignedAt: t0 - 3 * MIN, createdAt: t0 - 4 * MIN, etaMin: 30, lat: 21.54, lng: 39.17, events: [], referrals: [], offers: [], notified: [], test: true, internal: true };
  store.save();
  const lv = () => D.requests.qlab.chase.level; const got = (k) => sent.some((x) => x.uid === L[k] && x.data && x.data.type === 'chase');
  chase.tick(chaseFx, t0); await new Promise((r) => setTimeout(r, 30));
  assert.equal(lv(), 'worker'); assert.ok(got('worker'));
  chase.tick(chaseFx, t0 + 2 * MIN + 1e3); assert.equal(lv(), 'shop', 'بلا بدلاء قريبين: من الفني للمحل مباشرة'); 
  chase.tick(chaseFx, t0 + 4 * MIN + 2e3); assert.equal(lv(), 'supervisor');
  chase.tick(chaseFx, t0 + 6 * MIN + 3e3); assert.equal(lv(), 'owner');
  await new Promise((r) => setTimeout(r, 30));
  for (const k of ['shop', 'area', 'owner']) assert.ok(got(k), k);
  assert.ok(!sent.some((x) => x.uid === 'realboss'), 'لا شيء للمالك أو المشرف الحقيقي');
  assert.ok(!sent.some((x) => ![L.worker, L.shop, L.area, L.owner, L.customer].includes(x.uid)), 'لا أحد خارج الجوالات الخمسة');
});
