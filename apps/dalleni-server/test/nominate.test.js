// سلسلة الترشيح: المدير ← المسوّق، المسوّق ← مشرف المنطقة والمستثمر، مشرف المنطقة ← الفني؛ وكل دور يرى مرشَّحيه فقط.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-nom-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t'; process.env.EXPANSION = '0';
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });
const call = async (m, p, body, key = 'k') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const staff = async (name, role) => { const r = await call('POST', '/api/admin/staff', { name, role, districts: role === 'area' ? [(await call('GET', '/api/admin/districts')).j.districts[0].id] : undefined }); assert.ok(r.j.key, JSON.stringify(r.j)); return r.j.key; };
const add = (key, role, name) => call('POST', '/api/admin/journeys', { name, phone: '0500000' + Math.floor(100 + Math.random() * 899), role }, key);

test('الترشيح بطبقات وكل دور يرى مرشَّحيه فقط', async () => {
  const mk = await staff('مسوق أ', 'area'), mk2 = await staff('مسوق ب', 'area'), ar = await staff('مشرف أ', 'area'), fin = await staff('مالية', 'finance');
  assert.equal((await add('k', 'marketer', 'مسوق جديد')).s, 200);          // المدير يرشح المسوّق
  assert.equal((await add(mk, 'area', 'محل 1')).s, 200);                    // المسوّق يرشح مشرف منطقة
  assert.equal((await add(mk, 'investor', 'مستثمر 1')).s, 200);             // ... ومستثمراً
  assert.equal((await add(mk, 'tech', 'فني')).s, 200);                      // ... وفنياً
  assert.equal((await add(mk, 'marketer', 'مسوق')).s, 403);                 // ... لا مسوّقاً (الدور دُمج)
  const li = (await call('GET', '/api/admin/journeys', null, mk)).j.items; assert.ok(li.filter((c) => c.role !== 'tech').every((c) => c.script && c.script.parts.length >= 3));   // نص مكالمة لكل مرشَّح
  assert.equal((await add(fin, 'tech', 'x')).s, 403);                       // المحاسب لا يرشح
  const l1 = (await call('GET', '/api/admin/journeys', null, mk)).j; assert.equal(l1.items.length, 3); assert.deepEqual(l1.canNominate, ['area', 'tech', 'investor']);
  assert.equal((await call('GET', '/api/admin/journeys', null, mk2)).j.items.length, 0);   // مسوّق آخر لا يرى
  assert.equal((await call('GET', '/api/admin/journeys', null, ar)).j.items.length, 0);
  const all = (await call('GET', '/api/admin/journeys')).j.items; assert.equal(all.length, 4); assert.equal(all.find((c) => c.name === 'محل 1').by.role, 'area');
  const id = l1.items[0].id; assert.equal((await call('POST', `/api/admin/journeys/${id}/next`, {}, mk2)).s, 404);   // لا يحرّك مرشَّح غيره
  assert.equal((await call('POST', `/api/admin/journeys/${id}/next`, {}, mk)).s, 200);
  const pg = await fetch(base + '/learn/investor'); assert.equal(pg.status, 200);
});

test('مستثمر الحي: لوحة برابط، صرف فعلي يغيّر التكلفة، ومسوّق آخر لا يراه', async () => {
  const mk = await staff('مسوق ج', 'area'), mk2 = await staff('مسوق د', 'area');
  const did = (await call('GET', '/api/admin/districts')).j.districts[0].id;
  const c = await call('POST', '/api/admin/investors', { name: 'مستثمر الحي', phone: '0500000999', districtId: did, budget: 3000 }, mk);
  assert.equal(c.s, 200); assert.equal(c.j.scenarios.length, 3); assert.equal(c.j.cac.source, 'افتراض أولي');
  assert.equal((await call('POST', '/api/admin/investors', { name: 'x', districtId: 'nope', budget: 1 }, mk)).s, 400);
  assert.equal((await call('GET', '/api/admin/investors', null, mk2)).j.items.length, 0);
  const id = c.j.id;
  const sp = await call('POST', `/api/admin/investors/${id}/spend`, { amount: 1000, channel: 'سناب', newCustomers: 20 }, mk);
  assert.equal(sp.s, 200); assert.equal(sp.j.cac.real, 50); assert.equal(sp.j.cac.used, 50); assert.equal(sp.j.losing, true);   // 50 ريال للعميل > 5×1.5
  assert.equal((await call('POST', `/api/admin/investors/${id}/spend`, { amount: 5, newCustomers: 1 }, mk2)).s, 404);
  const tok = (await call('GET', '/api/admin/investors', null, mk)).j.items[0].panel.split('/inv/')[1];
  const pub = await fetch(`${base}/api/inv/${tok}`); assert.equal(pub.status, 200); const pj = await pub.json(); assert.ok(!('phone' in pj));
  assert.equal((await fetch(`${base}/inv/${tok}`, { redirect: 'manual' })).status, 302);
});

test('عمولة المستثمر 5 ريال: تُحمَّل على الفني وتتراكم وتُسوّى من الإدارة فقط', async () => {
  const store = require('../lib/store'); const d = store.data();
  const mk = await staff('مسوق هـ', 'area');
  const dz = (await call('GET', '/api/admin/districts')).j.districts[1];
  const v = await call('POST', '/api/admin/investors', { name: 'مستثمر ٢', districtId: dz.id, budget: 1000 }, mk);
  d.commissions = d.commissions || [];
  d.commissions.push({ id: 'cx1', requestId: 'rq1', workerId: 'w', platform: 5, sponsor: 0, investor: 5, investorId: v.j.id, amount: 10, status: 'due' });
  const l = (await call('GET', '/api/admin/investors', null, mk)).j.items[0];
  assert.equal(l.earnings.earned, 5); assert.equal(l.earnings.balance, 5);
  assert.equal((await call('POST', `/api/admin/investors/${v.j.id}/payout`, { amount: 5 }, mk)).s, 403);   // المسوّق لا يسوّي
  assert.equal((await call('POST', `/api/admin/investors/${v.j.id}/payout`, { amount: 9 })).s, 400);       // أكبر من الرصيد
  const ok = await call('POST', `/api/admin/investors/${v.j.id}/payout`, { amount: 5 }); assert.equal(ok.s, 200); assert.equal(ok.j.earnings.balance, 0);
});

test('التجار المرشَّحون: ترتيب بحجم النشاط، استبعاد الأفراد والسيارات والمكرَّر، ومسوّق يراها', async () => {
  const store = require('../lib/store'); const d = store.data();
  const dz = (await call('GET', '/api/admin/districts')).j.districts[0];
  const mk = (id, name, phone, cls, rc, rt, craft) => { d.shops[id] = { id, name, phone, lat: dz.lat, lng: dz.lng, craft, city: 'jeddah', status: 'unreached', source: 'places', ai: { cls, fit: 8 }, ratingCount: rc, rating: rt }; };
  mk('m1', 'مواد البناء الكبرى', '966555000001', 'material_store', 400, 4.5, 'plumbing');
  mk('m2', 'مواد البناء الكبرى', '966555000001', 'material_store', 400, 4.5, 'paint');      // نفس الرقم: يُدمج
  mk('m3', 'محل صغير للأدوات', '966555000002', 'material_store', 5, 4, 'electric');
  mk('m4', 'فني فرد', '966555000003', 'individual', 900, 5, 'ac');                          // فرد: يُستبعد
  mk('m5', 'ورشة سيارات', '966555000004', 'material_store', 900, 5, 'electric');            // سيارات: يُستبعد
  store.save();
  const mkKey = await staff('مسوق تجار', 'area');
  const r = await call('GET', `/api/admin/merchants?district=${dz.id}`, null, mkKey);
  assert.equal(r.s, 200); const names = r.j.items.map((x) => x.phone);
  assert.deepEqual(names.filter((p) => ['966555000001', '966555000002', '966555000003', '966555000004'].includes(p)), ['966555000001', '966555000002']);
  assert.deepEqual(r.j.items[0].crafts.sort(), ['paint', 'plumbing']); assert.equal(r.j.items.find((x) => x.phone === '966555000002').small, true);
  assert.equal((await call('GET', '/api/admin/merchants?district=nope', null, mkKey)).s, 404);
});

test('ترشيح الاستلام: المسوّق يرشّح، المدير وحده يعتمد فيصير المحل مسؤول الخانة؛ والوسائط تظهر جاهزة أو غير جاهزة', async () => {
  const store = require('../lib/store'); const d = store.data();
  const dz = (await call('GET', '/api/admin/districts')).j.districts[2];
  d.shops.sx1 = { id: 'sx1', name: 'محل التبريد النموذجي', phone: '966555000777', lat: dz.lat, lng: dz.lng, craft: 'ac', city: 'jeddah', status: 'unreached', source: 'places', ai: { cls: 'workshop', fit: 9 } }; store.save();
  const mk = await staff('مسوق ز', 'area');
  const c = await call('POST', '/api/admin/journeys', { name: 'محل التبريد النموذجي', phone: '0555000777', role: 'area', craft: 'مكيفات', area: dz.name, shopId: 'sx1', districtId: dz.id }, mk);
  assert.equal(c.s, 200); const id = c.j.id;
  assert.equal(c.j.current.media.find((m) => m.kind === 'image').ready, false);          // الصورة لم تُرفع بعد
  assert.ok(c.j.current.full.includes('السلام عليكم'));
  const bare = await call('POST', '/api/admin/journeys', { name: 'بلا محل', phone: '0555000778', role: 'area' }, mk);
  assert.equal((await call('POST', `/api/admin/journeys/${bare.j.id}/nominate`, {}, mk)).s, 400);   // يلزم محل وحي
  const n = await call('POST', `/api/admin/journeys/${id}/nominate`, {}, mk); assert.equal(n.s, 200); assert.ok(n.j.nominated);
  const pf = (await call('GET', `/api/admin/field?district=${dz.id}`, null, mk)).j.district.crafts.find((x) => x.id === 'ac');
  assert.equal(pf.pending.name, 'محل التبريد النموذجي'); assert.equal(pf.supervisor, null);   // مرشَّح لا مشرف
  assert.equal((await call('POST', `/api/admin/journeys/${id}/approve`, {}, mk)).s, 403);           // المسوّق لا يعتمد
  const ap = await call('POST', `/api/admin/journeys/${id}/approve`, {}); assert.equal(ap.s, 200, JSON.stringify(ap.j)); assert.ok(ap.j.nominated.approvedAt);
  const ov = (await call('GET', '/api/admin/districts')).j.districts.find((x) => x.id === dz.id);
  assert.equal(ov.slots.ac.shopId, 'sx1');
  fs = require('fs'); process.env.ADS_DIR = require('os').tmpdir(); fs.writeFileSync(require('path').join(process.env.ADS_DIR, 'dalleni_img_shop.jpg'), 'x');
  const l = (await call('GET', '/api/admin/journeys', null, mk)).j.items.find((x) => x.id === id);
  assert.ok(l); const r = await fetch(`${base}/api/ads/m/dalleni_img_shop.jpg`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal((await fetch(`${base}/api/ads/m/..%2Fetc.jpg`)).status, 404);
});

test('المسجلون: المالك يرى ويرقّي صاحب Google الموثّق، ولا يرقّي بلا بريد، والمسوّق لا يصل', async () => {
  const store = require('../lib/store'); const d = store.data();
  d.users.ux1 = { id: 'ux1', phone: '966500123456', name: 'صديق', role: 'customer', email: 'friend@example.com', emailVerified: true, createdAt: Date.now() };
  d.users.ux2 = { id: 'ux2', phone: '966500123457', name: 'بلا بريد', role: 'customer', createdAt: Date.now() };
  const mkKey = await staff('مسوق ح', 'area');
  assert.notEqual((await call('GET', '/api/admin/users', null, mkKey)).s, 200);
  const l = (await call('GET', '/api/admin/users')).j; const f = l.items.find((x) => x.id === 'ux1');
  assert.equal(f.canPromote, true); assert.equal(l.items.find((x) => x.id === 'ux2').canPromote, false);
  assert.equal((await call('POST', '/api/admin/users/ux2/promote', { role: 'finance' })).s, 400);
  assert.equal((await call('POST', '/api/admin/users/ux1/promote', { role: 'area' })).s, 400);
  assert.equal((await call('POST', '/api/admin/users/ux1/promote', { role: 'finance' })).s, 200);
  assert.equal((await call('POST', '/api/admin/users/ux1/promote', { role: 'finance' })).s, 409);
  assert.equal((await call('GET', '/api/admin/users')).j.items.find((x) => x.id === 'ux1').staffRole, 'المالية');
  assert.ok(Object.values(d.staff).some((s) => s.email === 'friend@example.com' && s.role === 'finance'));
});

test('صفحة اليوم: هدف واحد لكل دور، والقرارات للمدير، ومهمة المسوّق الأولى', async () => {
  const mk = await staff('مسوق ط', 'area'), fin = await staff('مالية ي', 'finance');
  await call('POST', '/api/admin/journeys', { name: 'محل اليوم', phone: '0555000901', role: 'area', craft: 'سباكة', area: 'رابغ' }, mk);
  const m = await call('GET', '/api/admin/today', null, mk); assert.equal(m.s, 200);
  assert.equal(m.j.goal.target, 10); assert.ok(!m.j.queue, 'مشرف المنطقة لا تظهر له مسارات التجنيد'); assert.ok(!m.j.decisions);
  const mkt = await call('GET', '/api/admin/today', null, await staff('مسوق م', 'marketer')); assert.ok(mkt.j.queue.count >= 1); assert.ok(mkt.j.queue.next.current.full);
  const o = await call('GET', '/api/admin/today'); assert.equal(o.s, 200); assert.ok(Array.isArray(o.j.decisions)); assert.ok(o.j.tiles && 'live' in o.j.tiles);
  const f = await call('GET', '/api/admin/today', null, fin); assert.equal(f.s, 200); assert.equal(f.j.decisions.length, 2); assert.ok(!f.j.queue);
});

test('اليوم بزر واحد: الفعل الأول، «لاحقاً» يؤجّله، وما ينتظر ردّاً يذهب لقائمة الانتظار', async () => {
  const mk = await staff('مسوق ك', 'marketer');
  const a = (await call('POST', '/api/admin/journeys', { name: 'الأول', phone: '0555000911', role: 'area', craft: 'سباكة', area: 'رابغ' }, mk)).j;
  await call('POST', '/api/admin/journeys', { name: 'الثاني', phone: '0555000912', role: 'area', craft: 'سباكة', area: 'رابغ' }, mk);
  let t = (await call('GET', '/api/admin/today', null, mk)).j; const n = t.queue.count; assert.ok(n >= 2); const first = t.queue.next.id;
  assert.equal((await call('POST', `/api/admin/journeys/${first}/later`, {}, mk)).s, 200);
  assert.ok(a.id);
  t = (await call('GET', '/api/admin/today', null, mk)).j; assert.equal(t.queue.count, n - 1); assert.notEqual(t.queue.next.id, first);
  await call('POST', `/api/admin/journeys/${t.queue.next.id}/next`, {}, mk);
  t = (await call('GET', '/api/admin/today', null, mk)).j; assert.ok(t.queue.doneToday >= 1);
  assert.equal((await call('POST', `/api/admin/journeys/${a.id}/later`, {}, await staff('مسوق ل', 'area'))).s, 404);   // ليس مرشَّحه
});

test('اجعله مشرف حيّ: من مسجَّل إلى شريك بخانة حرفة ولوحة، ولا يتكرر، وبلا جوال يُرفض', async () => {
  const store = require('../lib/store'); const d = store.data();
  d.users.us1 = { id: 'us1', name: 'أنا', email: 'me@example.com', emailVerified: true, role: 'customer', createdAt: Date.now() };
  const dz = (await call('GET', '/api/admin/districts')).j.districts[5];
  assert.equal((await call('POST', '/api/admin/users/us1/supervisor', { districtId: dz.id, craft: 'electric' })).s, 400);   // لا جوال
  const ok = await call('POST', '/api/admin/users/us1/supervisor', { districtId: dz.id, craft: 'electric', phone: '0500777123' });
  assert.equal(ok.s, 200, JSON.stringify(ok.j)); assert.match(ok.j.panel, /\/p\/[a-f0-9]{32}$/);
  const ov = (await call('GET', '/api/admin/districts')).j.districts.find((x) => x.id === dz.id);
  assert.equal(ov.slots.electric.phone, '966500777123');
  assert.equal((await call('POST', '/api/admin/users/us1/supervisor', { districtId: dz.id, craft: 'electric', phone: '0500777124' })).s, 409);
  assert.equal((await fetch(ok.j.panel.replace(/^https?:\/\/[^/]+/, base))).status, 200);
  const mk = await staff('مسوق م', 'area');
  assert.notEqual((await call('POST', '/api/admin/users/us1/supervisor', { districtId: dz.id, craft: 'ac', phone: '0500777125' }, mk)).s, 200);   // للمالك فقط
});
