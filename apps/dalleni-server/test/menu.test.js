process.env.PLACES_PAGES = '1';
process.env.PLACES_QUERIES = '1';
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-mn-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const { server } = require('../server'); const store = require('../lib/store'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('قائمة المحل تُعمَّم على عماله، وسعر العامل الخاص يغلبها', async () => {
  const sp = partners.create({ name: 'محل', phone: '966500777001', type: 'shop', area: 'جدة' });
  const w = { id: 'w1', phone: '966500777002', name: 'ع', craft: 'plumbing', partnerId: sp.id, verified: true, claimed: true, prices: {} };
  store.data().workers.w1 = w; store.save();
  const g0 = await call('GET', `/api/partner/${sp.token}/menu`); assert.equal(g0.s, 200); assert.ok(g0.j.crafts.some((c) => c.id === 'plumbing'));
  assert.equal((await call('POST', `/api/partner/${sp.token}/menu`, { prices: { pl_leak: 140, pl_clog: 9999 } })).s, 200);
  assert.equal(sp.menu.pl_leak, 140); assert.equal(sp.menu.pl_clog, undefined);
  const g1 = await call('GET', `/api/partner/${sp.token}/menu`); assert.equal(g1.j.crafts.find((c) => c.id === 'plumbing').services.find((x) => x.id === 'pl_leak').price, 140);
  await call('POST', `/api/partner/${sp.token}/menu`, { prices: { pl_leak: 0 } }); assert.equal(sp.menu.pl_leak, undefined);
});

test('القائمة التشاركية: اقتراح خدمة ← اعتماد ← تظهر في الكتالوج ويمكن تسعيرها', async () => {
  const call2 = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const o = await call2('POST', '/api/auth/otp', { phone: '0501770001' }); const wk = (await call2('POST', '/api/auth/verify', { phone: '0501770001', code: o.j.devCode, role: 'worker' })).j.token;
  await call2('POST', '/api/worker/profile', { name: 'كهربائي', craft: 'electric', sponsorName: 'محل', sponsorPhone: '0500777001', lat: 21.54, lng: 39.17 }, wk);
  const a = await call2('POST', '/api/worker/service', { name: 'تركيب فيش', price: 35, icon: '🔌' }, wk); assert.equal(a.s, 200);
  assert.equal((await call2('POST', '/api/worker/service', { name: 'تركيب  فيش', price: 40 }, wk)).s, 409);
  assert.ok(!(await call2('GET', '/api/catalog', null, wk)).j.catalog.electric.some((x) => x.name === 'تركيب فيش'));
  assert.equal((await call2('GET', '/api/admin/services', null, null, 'k')).j.items.length, 1);
  assert.equal((await call2('POST', `/api/admin/services/${a.j.item.id}/approve`, { price: 30 }, null, 'k')).s, 200);
  assert.ok((await call2('GET', '/api/catalog', null, wk)).j.catalog.electric.some((x) => x.name === 'تركيب فيش' && x.price === 30));
  assert.equal((await call2('POST', '/api/worker/prices', { prices: { [a.j.item.id]: 45 } }, wk)).s, 200);
});

test('المراكز الآلية: مركز لكل حرفة في الحي أو الخلية، بلا اسم ولا موقع محل', async () => {
  const d = store.data();
  d.shops.o1 = { id: 'o1', name: 'محل سري', phone: '966500000555', lat: 22.80, lng: 39.03, craft: 'paint', status: 'unreached', source: 'osm' };
  d.shops.g1 = { id: 'g1', name: 'قوقل', phone: '966500000556', lat: 22.80, lng: 39.03, craft: 'electric', status: 'unreached', source: 'places' };
  const j = (await call('GET', '/api/hubs?lat=22.8&lng=39.03')).j;
  assert.ok(j.hubs.some((h) => h.craft === 'paint' && h.live === false)); assert.ok(j.hubs.some((h) => h.craft === 'electric' && h.live === false));   // آلي من أي مصدر
  assert.ok(j.hubs.some((h) => h.craft === 'paint' && Math.abs(h.lat - 22.80) < 1e-4 && Math.abs(h.lng - 39.03) < 1e-4));   // على موقع المحل الفعلي
  assert.ok(!JSON.stringify(j).includes('سري')); assert.equal(j.hubs.filter((x) => x.craft === 'paint').length, 1);
});

test('مراكز يدوية: المدير يضيف ويحذف، وتظهر للعميل بلا اسم', async () => {
  const k = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  assert.equal((await k('POST', '/api/admin/hubs', { craft: 'ac', lat: 22.8, lng: 39.03 })).j.ok, true);
  assert.equal((await k('POST', '/api/admin/hubs', { craft: 'other', lat: 22.8, lng: 39.03 })).s, 400);
  assert.equal((await k('POST', '/api/admin/hubs', { craft: 'ac', lat: 1, lng: 1 })).s, 400);
  const id = (await k('GET', '/api/admin/hubs')).j.items.find((x) => x.craft === 'ac').id;
  const pub = (await call('GET', '/api/hubs?lat=22.8&lng=39.03')).j; assert.ok(pub.hubs.some((h) => h.craft === 'ac' && !h.live)); assert.ok(!JSON.stringify(pub).includes('مركز تكييف'));
  assert.equal((await k('POST', `/api/admin/hubs/${id}/delete`)).j.ok, true);
});

test('المراكز تبقى بعد حذف بيانات المحل، والسقف اليومي لـPlaces يمنع الاستهلاك الزائد', async () => {
  const d = store.data();
  d.shops.o9 = { id: 'o9', name: 'مؤقت', phone: '966500000999', lat: 21.0, lng: 40.0, craft: 'carpentry', status: 'unreached', source: 'places' };
  assert.ok((await call('GET', '/api/hubs?lat=21.0&lng=40.0')).j.hubs.some((h) => h.craft === 'carpentry'));
  delete d.shops.o9;
  assert.ok((await call('GET', '/api/hubs?lat=21.0&lng=40.0')).j.hubs.some((h) => h.craft === 'carpentry' && !h.live));
  const pl = require('../lib/places'); process.env.PLACES_API_KEY = 'x'; process.env.PLACES_DAILY_CAP = '2';
  let n = 0; pl.setFetchForTest(async () => { n++; return { ok: true, json: async () => ({ places: [] }) }; });
  for (let i = 0; i < 4; i++) await pl.discover({ craft: 'ac', lat: 21.5 + i, lng: 39.1 });
  assert.equal(n, 2); const u = pl.usage(); assert.equal(u[pl.monthKey()], 2);
  delete process.env.PLACES_API_KEY; delete process.env.PLACES_DAILY_CAP;
});

test('المحل المرشح لا يضيع بعد 30 يوماً: يُؤرشف بدرجته، يظهر في غرفة التوسع، وتُجلب بياناته بضغطة', async () => {
  const pl = require('../lib/places'); const d = store.data();
  const J = { lat: 21.58, lng: 39.142 };
  d.shops.pz = { id: 'pz', name: 'محل المرشح', phone: '966500123123', ...J, craft: 'electric', status: 'contacted', source: 'places', osmKey: 'place:PZ:electric', placeId: 'PZ', expiresAt: Date.now() - 1000, rating: 4.8, ratingCount: 120 };
  d.requests.rx = { id: 'rx', customerId: 'u', craft: 'electric', ...J, status: 'waiting', expansion: true, expansionUntil: Date.now() + 1e8, createdAt: Date.now(), offers: [], referrals: [], events: [] };
  assert.equal(pl.purgeExpired(), 1);
  const st = d.shops.pz; assert.equal(st.stub, true); assert.equal(st.phone, null); assert.equal(st.lat, undefined); assert.ok(st.lastScore > 40); assert.equal(st.placeId, 'PZ');
  const k = async (m, p) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' } }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const ex = (await k('GET', '/api/admin/expansion')).j.items.find((g) => g.craft === 'electric');
  const c = ex.candidates.find((x) => x.shopId === 'pz'); assert.ok(c && c.stub === true && c.invite === null);
  process.env.PLACES_API_KEY = 'x'; process.env.PLACES_DAILY_CAP = '50';
  pl.setFetchForTest(async () => ({ ok: true, json: async () => ({ displayName: { text: 'محل المرشح' }, internationalPhoneNumber: '+966 50 012 3123', location: { latitude: 21.58, longitude: 39.142 }, businessStatus: 'OPERATIONAL', rating: 4.8, userRatingCount: 120 }) }));
  assert.equal((await k('POST', '/api/admin/shops/pz/refresh')).s, 200);
  assert.equal(d.shops.pz.stub, false); assert.equal(d.shops.pz.phone, '966500123123');
  const c2 = (await k('GET', '/api/admin/expansion')).j.items.find((g) => g.craft === 'electric').candidates.find((x) => x.shopId === 'pz'); assert.ok(c2.invite);
  delete process.env.PLACES_API_KEY; delete process.env.PLACES_DAILY_CAP;
});

test('راسلنا: يصل مشرف الحي إن وُجد، وإلا الإدارة، والمشرف يرد، والغريب لا يرى', async () => {
  const c2 = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const dist = require('../lib/districts'); const d = store.data(); d.shops = d.shops || {};
  const hay = dist.list().find((x) => x.name === 'الحمراء');
  d.shops.sp1 = { id: 'sp1', name: 'مشرف', phone: '966500888001', lat: hay.lat, lng: hay.lng, craft: 'paint', status: 'unreached' };
  const pt = partners.create({ name: 'مشرف', phone: '966500888001', type: 'shop', area: 'جدة', shopId: 'sp1' });
  dist.assign(hay.id, 'paint', 'sp1');
  const o = await c2('POST', '/api/auth/otp', { phone: '0501770077' }); const ct = (await c2('POST', '/api/auth/verify', { phone: '0501770077', code: o.j.devCode, role: 'customer' })).j.token;
  assert.equal((await c2('POST', '/api/support', { text: '  ' }, ct)).s, 400);
  const a = await c2('POST', '/api/support', { text: 'متى يأتي الدهان؟', lat: hay.lat, lng: hay.lng, craft: 'paint' }, ct); assert.equal(a.s, 200); assert.equal(a.j.to, 'supervisor');
  const lst = (await c2('GET', `/api/partner/${pt.token}/support`)).j.threads; assert.equal(lst.length, 1); assert.equal(lst[0].messages[0].text, 'متى يأتي الدهان؟');
  assert.equal((await c2('POST', `/api/partner/${pt.token}/support/${lst[0].userId}`, { text: 'غداً بإذن الله' })).s, 200);
  const mine = (await c2('GET', '/api/support', null, ct)).j; assert.deepEqual(mine.messages.map((x) => x.from), ['user', 'admin']); assert.equal(mine.to, 'supervisor');
  await new Promise((r) => setTimeout(r, 800));
  const b = await c2('POST', '/api/support', { text: 'سؤال آخر', lat: 24.7, lng: 46.7, craft: 'paint' }, ct); assert.equal(b.j.to, 'admin');
  assert.equal((await c2('GET', `/api/partner/${pt.token}/support`)).j.threads.length, 0);
  const ad = (await c2('GET', '/api/admin/support', null, null, 'k')).j.threads; assert.equal(ad.length, 1);
  assert.equal((await c2('POST', `/api/admin/support/${ad[0].userId}`, { text: 'أهلاً' }, null, 'k')).s, 200);
  assert.equal((await c2('GET', '/api/support', null, ct)).j.messages.length, 4);
});

test('لوحة الحي: اسم الحي القريب فقط، وعدّ الخدمات المنجزة الحقيقية', async () => {
  const dist = require('../lib/districts'); const d = store.data();
  const hay = dist.list().find((x) => x.name === 'الحمراء');
  d.requests = d.requests || {};
  for (let i = 0; i < 2; i++) d.requests['dz' + i] = { id: 'dz' + i, status: 'done', lat: hay.lat + 0.001, lng: hay.lng, createdAt: Date.now() - 1000, craft: 'ac' };
  d.requests.dz9 = { id: 'dz9', status: 'done', test: true, lat: hay.lat, lng: hay.lng, createdAt: Date.now(), craft: 'ac' };
  d.requests.dz8 = { id: 'dz8', status: 'done', lat: hay.lat, lng: hay.lng, createdAt: Date.now() - 40 * 24 * 3600e3, craft: 'ac' };
  const o = await fetch(base + '/api/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '0501770088' }) }).then((r) => r.json());
  const tok = (await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '0501770088', code: o.devCode, role: 'customer' }) }).then((r) => r.json())).token;
  const cov = (lat, lng) => fetch(`${base}/api/coverage?lat=${lat}&lng=${lng}&craft=ac`, { headers: { authorization: `Bearer ${tok}` } }).then((r) => r.json());
  const a = await cov(hay.lat, hay.lng); assert.equal(a.district.name, 'الحمراء'); assert.equal(a.district.done, 2);
  assert.equal((await cov(22.7986, 39.0349)).district, null);
});

test('مركز فني موثّق لا يُوضع على موقعه الحقيقي، وcoverage تقبل كل الحرف', async () => {
  const d = store.data();
  d.workers.hubw = { id: 'hubw', name: 'دهّان', phone: '966500777099', craft: 'paint', claimed: true, verified: true, online: true, lastSeen: Date.now(), lat: 22.8288, lng: 38.9359 };
  store.save();
  const j = (await call('GET', '/api/hubs?lat=22.8288&lng=38.9359&r=10')).j;
  const h = j.hubs.find((x) => x.craft === 'paint' && x.live === true); assert.ok(h);
  const dist = Math.hypot((h.lat - 22.8288) * 111, (h.lng - 38.9359) * 102);
  assert.ok(dist > 0.15, `المركز التصق بموقع الفني: ${dist} كم`);
  const all = (await call('GET', '/api/coverage?lat=22.8288&lng=38.9359&craft=all')).j;
  assert.ok(all.technicians.some((t) => t.id === 'hubw'));
});

test('طلب في حي بلا مشرف ولا فني ينبّه الإدارة فوراً للتجنيد', async () => {
  const alerts = require('../lib/alerts'); const d = store.data();
  d.requests.rq1 = { id: 'rq1', customerId: 'cx', craft: 'ac', status: 'searching', path: 'expansion', lat: 22.7235, lng: 39.0116, createdAt: Date.now() - 30000, referrals: [] };
  store.save();
  const a = alerts.compute().find((x) => x.kind === 'recruit' && x.requestId === 'rq1');
  assert.ok(a, 'لا تنبيه تجنيد'); assert.ok(/جنّد|وظّف/.test(a.detail));
  d.workers.near1 = { id: 'near1', name: 'قريب', craft: 'ac', verified: true, online: true, lastSeen: Date.now(), lat: 22.7236, lng: 39.0117 }; store.save();
  const one = alerts.compute().find((x) => x.kind === 'recruit' && x.requestId === 'rq1');
  assert.ok(one, 'التنبيه يبقى مع فني واحد'); assert.equal(one.have, 1); assert.match(one.title, /متاح 1 فقط من 5/);
  for (let i = 2; i <= 5; i++) d.workers['near' + i] = { id: 'near' + i, name: 'ق' + i, craft: 'ac', verified: true, online: true, lastSeen: Date.now(), lat: 22.7236, lng: 39.0117 }; store.save();
  assert.ok(!alerts.compute().some((x) => x.kind === 'recruit' && x.requestId === 'rq1'));   // خمسة متاحين: يزول
});

test('محلات السيارات والبطاريات لا تُرشَّح للحرف المنزلية', async () => {
  const rel = require('../lib/relevance'); const exp = require('../lib/expansion'); const d = store.data();
  for (const n of ['كهربائي سيارات', 'ابو عمر كهربائي سيارات واصلاح مكيفات', 'مؤسسة البطاريات الحديثة', 'Car Battery Center', 'التوبة كهربائي وتكييف السيارات']) assert.equal(rel.unfit(n), true, n);
  for (const n of ['مؤسسة النور للكهرباء المنزلية', 'كهربائي منازل جدة', 'رجال البيت للتكييف والتبريد والكهرباء ( سياره متنقله )']) assert.equal(rel.unfit(n), false, n);
  d.shops.rl1 = { id: 'rl1', name: 'كهربائي سيارات الروضة', phone: '966500123401', lat: 22.8, lng: 39.03, craft: 'electric', status: 'unreached', source: 'osm' };
  d.shops.rl2 = { id: 'rl2', name: 'النور للكهرباء المنزلية', phone: '966500123402', lat: 22.8, lng: 39.03, craft: 'electric', status: 'unreached', source: 'osm' };
  store.save();
  const ids = exp.ranked({ craft: 'electric', lat: 22.8, lng: 39.03, key: 'x|electric' }).map((x) => x.s.id);
  assert.ok(ids.includes('rl2')); assert.ok(!ids.includes('rl1'));
});

test('ملاءمة اسم المحل للحرفة: كهرباء تتقدم، وأدوات صحية لا تُرشَّح للكهرباء', async () => {
  const rel = require('../lib/relevance'); const exp = require('../lib/expansion'); const d = store.data();
  assert.equal(rel.craftFit('النور للكهرباء المنزلية', 'electric'), 1);
  assert.equal(rel.craftFit('مركز شموع للأدوات الصحية والسباكة', 'electric'), -1);
  assert.equal(rel.craftFit('Western Transformers', 'electric'), 0);
  assert.equal(rel.craftFit('سجاد كهربائي سباك', 'electric'), 1);
  d.shops.cf1 = { id: 'cf1', name: 'مركز شموع للأدوات الصحية والسباكة', phone: '966500123411', lat: 22.8, lng: 39.03, craft: 'electric', status: 'unreached', source: 'osm' };
  d.shops.cf2 = { id: 'cf2', name: 'Western Transformers', phone: '966500123412', lat: 22.8, lng: 39.03, craft: 'electric', status: 'unreached', source: 'osm' };
  d.shops.cf3 = { id: 'cf3', name: 'ورش الكهرباء الحديثة', phone: '966500123413', lat: 22.8, lng: 39.03, craft: 'electric', status: 'unreached', source: 'osm' };
  store.save();
  const r = exp.ranked({ craft: 'electric', lat: 22.8, lng: 39.03, key: 'x|electric' }, 20); const ids = r.map((x) => x.s.id);
  assert.ok(!ids.includes('cf1')); assert.ok(ids.indexOf('cf3') < ids.indexOf('cf2'));
});

test('مرشحو التوسع يحملون رابط موقع المحل للتحقق', async () => {
  const rel = require('../lib/relevance');
  assert.ok(/query_place_id=ChIJabc/.test(rel.mapUrl({ name: 'محل', placeId: 'ChIJabc' })));
  assert.ok(/query=22\.8,39\.03/.test(rel.mapUrl({ name: 'م', lat: 22.8, lng: 39.03 })));
  assert.equal(rel.mapUrl({ name: 'بلا موقع' }), null);
  const exp = require('../lib/expansion'); const d = store.data();
  d.shops.mu1 = { id: 'mu1', name: 'النور للكهرباء المنزلية', phone: '966500123421', lat: 22.8, lng: 39.03, craft: 'electric', placeId: 'ChIJmu1', status: 'unreached', source: 'places' }; store.save();
  const r = exp.ranked({ craft: 'electric', lat: 22.8, lng: 39.03, key: 'x|electric' }, 30).find((x) => x.s.id === 'mu1'); assert.ok(r && rel.mapUrl(r.s));
});

test('الفرز الذكي: الأفراد وورش السيارات لا يُرشَّحون مشرفين، والشركة تبقى', async () => {
  const ai = require('../lib/aisort'); const exp = require('../lib/expansion');
  process.env.DEEPSEEK_SORT_KEY = 'x';
  ai.setFetchForTest(async (u, o) => { const items = JSON.parse(o.body).messages[1].content; const list = JSON.parse(items);
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ items: list.map((x) => ({ id: x.id, cls: /شركة/.test(x.name) ? 'company' : 'individual' })) }) } }] }) }; });
  const shops = [{ id: 'a1', name: 'شركة البلد للكهرباء', craft: 'electric', phone: '966501112233' }, { id: 'a2', name: 'كهربائي منازل جدة', craft: 'electric', phone: '966501112244' }];
  const r = await ai.run(shops);
  assert.equal(r.done, 2);
  assert.equal(ai.supervisorOk(shops[0]), true); assert.equal(ai.supervisorOk(shops[1]), false);
  assert.equal(ai.supervisorOk({ name: 'جديد' }), true);   // غير مصنَّف: لا يُحجب
  delete process.env.DEEPSEEK_SORT_KEY; ai.setFetchForTest((...a) => fetch(...a));
});
