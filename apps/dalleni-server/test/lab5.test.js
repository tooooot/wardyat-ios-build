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

test('سلّم السكرتير في العالم التجريبي: المحل ثم المشرف ثم المالك التجريبيون، ولا يراه الحقيقيون', async () => {
  const T = require('../lib/tasks'); const D = store.data(); const L = D.lab5; const MIN = 60e3;
  const pt = D.partners[L.partnerId]; const w = D.workers[L.workerId]; w.online = false;
  const mk = (ago) => { const id = 'qw' + ago; D.requests[id] = { id, customerId: L.users.customer, craft: 'plumbing', status: 'waiting', createdAt: Date.now() - ago * MIN, lat: 21.54, lng: 39.17, events: [], referrals: [], offers: [], notified: [], test: true, internal: true }; return id; };
  const a = mk(1), b = mk(3), c = mk(5); store.save();
  const ids = (xs) => xs.map((t) => t.id);
  const shopT = ids(T.forShop(pt)); assert.ok([a, b, c].every((id) => shopT.includes('swait:' + id)), 'المحل يرى الثلاثة');
  const scope = { inScope: () => true, userInScope: () => true };
  const area = { role: 'area', name: 'مشرف حي (تجربة)', districts: [], lab: true };
  const own = { role: 'owner', name: 'مالك (تجربة)', lab: true };
  const areaT = ids(T.list(area, scope).items); const ownT = ids(T.list(own, scope).items);
  assert.ok(!areaT.includes('req:' + a) && areaT.includes('req:' + b), 'المشرف بعد دقيقتين');
  assert.ok(!ownT.includes('req:' + b) && ownT.includes('req:' + c), 'المالك بعد أربع');
  assert.ok(ownT.every((id) => [a, b, c].some((q) => id.includes(q))), 'لا مهمة حقيقية عند المالك التجريبي');
  // لا فني: للمالك خيار توظيف فني مباشرة، وللمشرف لا (التجنيد عنده للمحلات)
  const ot = T.list(own, scope).items.find((t) => t.id === 'req:' + c); const at = T.list(area, scope).items.find((t) => t.id === 'req:' + b);
  assert.ok([ot.fix, ...ot.alts].some((x) => x && x.go === 'addworker'), 'المالك: جنّد فنياً');
  assert.ok(![at.fix, ...(at.alts || [])].some((x) => x && x.go === 'addworker'), 'المشرف لا يوظف فنياً');
  const realT = ids(T.list({ role: 'owner', name: 'المالك' }, scope).items);
  assert.ok(!realT.some((id) => [a, b, c].some((q) => id.includes(q))), 'المالك الحقيقي لا يرى التجريبي');
  const realShop = { id: 'pr', token: 'x', name: 'حقيقي', status: 'active' };
  assert.ok(!ids(T.forShop(realShop)).some((id) => [a, b, c].some((q) => id.includes(q))));
});

test('بداية السيناريو: reset يلغي طلبات التجربة وحدها، والسائق يُحقن في نطاقات الأدوار فقط', async () => {
  const D = store.data(); const L = D.lab5;
  D.requests.qreal = { id: 'qreal', customerId: 'someone', status: 'waiting', createdAt: Date.now() };
  D.requests.qlab2 = { id: 'qlab2', customerId: L.users.customer, status: 'assigned', createdAt: Date.now(), chase: { level: 'shop' } };
  store.save();
  assert.equal((await fetch(`${base}/lab5/${'f'.repeat(24)}/reset`, { method: 'POST' })).status, 404);
  const j = await (await fetch(`${base}/lab5/${SEC}/reset`, { method: 'POST' })).json();
  assert.ok(j.ok && j.n >= 1);
  assert.equal(D.requests.qlab2, undefined, 'طلب المختبر الجاري يُلغى ثم يُحذف فلا يزاحم الطلب الجديد');
  assert.equal(D.requests.qreal.status, 'waiting', 'الحقيقي لا يُلمس');
  const L5 = require('../lib/lab5'); const f = path.join(dir, 'i.html'); fs.writeFileSync(f, '<html><head></head><body>x</body></html>');
  let out = ''; const res = { writeHead() {}, end(b) { out = String(b); } };
  assert.equal(L5.injectIndex({ headers: { host: 'moallem.wardyat.net' } }, res, f), false);
  assert.equal(L5.injectIndex({ headers: { host: 'moallem-lab-shop.wardyat.net' } }, res, f), true);
  assert.match(out, /lab5\/drv\.js/);
  assert.equal((await fetch(`${base}/lab5/drv.js`)).status, 200);
});

test('البث المباشر: رفع اللقطات برمز الرفع وحده، والمشاهدة برمز المشاهدة وحده', async () => {
  const D = dir;   // مجلد بيانات الاختبار
  await fetch(`${base}/lab5live/${'0'.repeat(24)}`);   // يولّد الرمزين
  const up = fs.readFileSync(path.join(D, 'lab5_live_token'), 'utf8').trim(), view = fs.readFileSync(path.join(D, 'lab5_live_view'), 'utf8').trim();
  assert.notEqual(up, view);
  const jpg = Buffer.alloc(500, 7);
  assert.equal((await fetch(`${base}/lab5live/${'f'.repeat(24)}/frame?scn=full`, { method: 'POST', body: jpg })).status, 404);
  assert.equal((await fetch(`${base}/lab5live/${view}/frame?scn=full`, { method: 'POST', body: jpg })).status, 404, 'رمز المشاهدة لا يرفع');
  assert.equal((await fetch(`${base}/lab5live/${up}/frame?scn=full&cap=${encodeURIComponent('خطوة')}`, { method: 'POST', body: jpg })).status, 204);
  assert.equal((await fetch(`${base}/lab5live/${up}/state`)).status, 404, 'رمز الرفع لا يشاهد');
  const st = await (await fetch(`${base}/lab5live/${view}/state`)).json();
  assert.equal(st.length, 1); assert.equal(st[0].k, 'full'); assert.equal(st[0].cap, 'خطوة');
  const im = await fetch(`${base}/lab5live/${view}/img/full`); assert.equal(im.headers.get('content-type'), 'image/jpeg'); assert.equal((await im.arrayBuffer()).byteLength, 500);
  assert.match(await (await fetch(`${base}/lab5live/${view}`)).text(), /بث الاختبار المباشر/);
});

test('سكربت صفحة الجوالات يُحلَّل بلا أخطاء (خطأ هروب واحد يعطّل كل السيناريوهات)', async () => {
  fs.writeFileSync(path.join(dir, 'lab5_secret'), SEC);
  const h = await (await fetch(`${base}/lab5/${SEC}`)).text();
  const scripts = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 1);
  for (const js of scripts) assert.doesNotThrow(() => new Function(js));
});

test('حوالة فنيّ التجربة تظهر لمالك التجربة وحده لا للمالك الحقيقي', () => {
  const store = require('../lib/store'); const tasks = require('../lib/tasks'); const D = store.data();
  D.workers = D.workers || {}; D.workers.wl = { id: 'wl', name: 'فني تجربة', test: true }; D.workers.wr = { id: 'wr', name: 'فني حقيقي' };
  D.payments = [{ id: 'pl', workerId: 'wl', amount: 10, ref: 'TRX1', at: Date.now(), status: 'pending' }, { id: 'pr', workerId: 'wr', amount: 20, ref: 'TRX2', at: Date.now(), status: 'pending' }];
  const ids = (admin) => tasks.list(admin, { inScope: () => true, userInScope: () => true }, { can: () => true, expansionInvite: () => null }).items.map((t) => t.id);
  assert.ok(ids({ role: 'owner', name: 'م', lab: true }).includes('pay:pl') && !ids({ role: 'owner', name: 'م', lab: true }).includes('pay:pr'), 'مالك التجربة: حوالته وحدها');
  const real = ids({ role: 'owner', name: 'م' }); assert.ok(real.includes('pay:pr') && !real.includes('pay:pl'), 'المالك الحقيقي: حوالته وحدها');
});

test('الصرف الشهري لكل عالم: صرف التجربة لمالك التجربة وحده، والمختبر يقدّم القيود', () => {
  const store = require('../lib/store'); const tasks = require('../lib/tasks'); const lab5 = require('../lib/lab5'); const D = store.data(); const now = Date.now();
  D.lab5 = { workerId: 'wl2' }; D.workers.wl2 = { id: 'wl2', name: 'فني تجربة', test: true };
  D.partners = { pl2: { id: 'pl2', name: 'محل تجربة', test: true, status: 'active' }, pr2: { id: 'pr2', name: 'محل حقيقي', status: 'active' } };
  D.ledger = [{ id: 'l1', at: now, partnerId: 'pl2', workerId: 'wl2', requestId: 'q1', share: 5, status: 'accrued' }, { id: 'l2', at: now - 70 * 86400e3, partnerId: 'pr2', workerId: 'wr', requestId: 'q2', share: 5, status: 'accrued' }];
  const ids = (admin) => tasks.list(admin, { inScope: () => true, userInScope: () => true }, { can: () => true, expansionInvite: () => null }).items.map((t) => t.id);
  assert.ok(!ids({ role: 'owner', name: 'م', lab: true }).some((i) => i.startsWith('pout:')), 'لم يحن الشهر: لا صرف');
  assert.equal(lab5.ageShares(), 1);
  const whyOf = (admin) => { const t = tasks.list(admin, { inScope: () => true, userInScope: () => true }, { can: () => true, expansionInvite: () => null }).items.find((x) => x.id === 'pout:all'); return t ? t.why : ''; };
  assert.ok(/محل تجربة/.test(whyOf({ role: 'owner', name: 'م', lab: true })) && !/محل حقيقي/.test(whyOf({ role: 'owner', name: 'م', lab: true })), 'مهمة صرف التجربة بحصتها وحدها');
  assert.ok(/محل حقيقي/.test(whyOf({ role: 'owner', name: 'م' })) && !/محل تجربة/.test(whyOf({ role: 'owner', name: 'م' })), 'والحقيقي بحصته وحدها');
});
