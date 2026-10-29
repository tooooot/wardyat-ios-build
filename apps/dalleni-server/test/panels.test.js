process.env.PLACES_PAGES = '1';
process.env.PLACES_QUERIES = '1';
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-pn-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const { server } = require('../server'); const store = require('../lib/store'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const api = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch (_) { j = t; } return { s: r.status, j }; };
const login = async (ph, role) => { const o = await api('POST', '/api/auth/otp', { phone: ph }); return (await api('POST', '/api/auth/verify', { phone: ph, code: o.j.devCode, role })).j.token; };
const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('الفني: خدمة خاصة تظهر في الفاتورة بوسمها، وتُعدَّل وتُحذف', async () => {
  const wk = await login('0501880001', 'worker');
  await api('POST', '/api/worker/profile', { name: 'سباك', craft: 'plumbing', sponsorName: 'محل', sponsorPhone: '0500777001', lat: 21.54, lng: 39.17 }, wk);
  const a = await api('POST', '/api/worker/myservice', { name: 'غسيل خزان', price: 300, icon: '🛢️' }, wk); assert.equal(a.s, 200);
  const sv = a.j.worker.myServices[0]; assert.ok(sv.id.startsWith('m_')); assert.equal(sv.price, 300);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'غسيل خزان', price: 200 }, wk)).s, 409);   // مكررة
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'س', price: 200 }, wk)).s, 400);
  assert.equal((await api('POST', '/api/worker/myservice', { id: sv.id, name: 'غسيل الخزان', price: 350, icon: '🛢️' }, wk)).j.worker.myServices[0].price, 350);
  assert.equal((await api('POST', '/api/worker/myservice', { remove: sv.id }, wk)).j.worker.myServices.length, 0);
});

test('الفني: نصف القطر والمعرض، وحذف الصورة يمسح الملف', async () => {
  const wk = await login('0501880002', 'worker');
  await api('POST', '/api/worker/profile', { name: 'كهربائي', craft: 'electric', sponsorName: 'محل', sponsorPhone: '0500777001', lat: 21.54, lng: 39.17 }, wk);
  assert.equal((await api('POST', '/api/worker/settings', { radiusKm: 40 }, wk)).s, 400);
  const s = await api('POST', '/api/worker/settings', { radiusKm: 8 }, wk); assert.equal(s.j.worker.radiusKm, 8);
  assert.equal(s.j.worker.hours, undefined);   // لا ساعات عمل: الاتصال بزر «متصل»
  const g = await api('POST', '/api/worker/gallery', { image: IMG }, wk); assert.equal(g.j.worker.gallery.length, 1);
  const file = path.join(path.dirname(process.env.DB_FILE), 'photos', path.basename(g.j.worker.gallery[0]));
  assert.ok(fs.existsSync(file));
  assert.equal((await api('POST', '/api/worker/gallery', { remove: g.j.worker.gallery[0] }, wk)).j.worker.gallery.length, 0);
  assert.ok(!fs.existsSync(file), 'الملف بقي على القرص');
});

test('الخدمة الخاصة: سقف السعر ومنع الأرقام والروابط في الاسم، والترتيب يدمج ولا يمحو', async () => {
  const wk = await login('0501880005', 'worker');
  await api('POST', '/api/worker/profile', { name: 'سباك', craft: 'plumbing', sponsorName: 'محل', sponsorPhone: '0500777001', lat: 21.54, lng: 39.17 }, wk);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'خدمة', price: 2000 }, wk)).s, 400);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'اتصل 0501234567', price: 100 }, wk)).s, 400);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'واتساب ٠٥٠١٢٣٤٥', price: 100 }, wk)).s, 400);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'موقع example.com', price: 100 }, wk)).s, 400);
  assert.equal((await api('POST', '/api/worker/myservice', { name: 'غسيل خزان 2 متر', price: 100 }, wk)).s, 200);
  await api('POST', '/api/worker/settings', { order: ['pl_leak', 'pl_clog'] }, wk);
  const o = await api('POST', '/api/worker/settings', { order: ['pl_pipe'] }, wk);
  assert.deepEqual(o.j.worker.serviceOrder.slice(0, 3), ['pl_pipe', 'pl_leak', 'pl_clog']);
});

test('السيارة: لا شارة كشف مجاني قبل اعتماد الإدارة، والصورة خاصة بها', async () => {
  const wk = await login('0501880003', 'worker');
  await api('POST', '/api/worker/profile', { name: 'مكيفات', craft: 'ac', sponsorName: 'محل', sponsorPhone: '0500777001', lat: 21.54, lng: 39.17 }, wk);
  assert.equal((await api('POST', '/api/worker/vehicle', { type: 'هيلوكس', color: 'أبيض', plate: '1234' }, wk)).s, 400);   // بلا صورة
  const v = await api('POST', '/api/worker/vehicle', { type: 'هيلوكس', color: 'أبيض', plate: '1234', image: IMG }, wk); assert.equal(v.s, 200);
  assert.equal(v.j.worker.vehicle.status, 'pending'); assert.equal(v.j.worker.hasCarOk, false);
  const list = await api('GET', '/api/admin/vehicles', null, null, 'k'); const it = list.j.items.find((x) => x.type === 'هيلوكس'); assert.ok(it);
  assert.ok(require('../lib/alerts').compute().some((x) => x.kind === 'vehicle' && x.key === `vehicle:${it.workerId}`), 'لا تنبيه للإدارة بسيارة جديدة');
  const img = await fetch(base + `/api/admin/vehicles/${it.workerId}/image`, { headers: { 'x-admin-key': 'k' } }); assert.equal(img.status, 200);
  assert.equal((await fetch(base + `/api/admin/vehicles/${it.workerId}/image`)).status, 401);
  assert.equal((await api('POST', `/api/admin/vehicles/${it.workerId}/approve`, {}, null, 'k')).s, 200);
  assert.equal((await api('GET', '/api/worker/me', null, wk)).j.worker.hasCarOk, true);
  assert.ok(!require('../lib/alerts').compute().some((x) => x.kind === 'vehicle' && x.key === `vehicle:${it.workerId}`), 'التنبيه يزول بعد الاعتماد');
});

test('نطاق الأسعار يقلّم الشاذ: سعر واحد غريب لا يهدم النطاق', async () => {
  const ct = await login('0501880006', 'customer'); const d = store.data();
  [100, 110, 120, 130, 5].forEach((p, i) => { d.workers['ow' + i] = { id: 'ow' + i, name: 'ن' + i, craft: 'electric', verified: true, claimed: true, lat: 21.54, lng: 39.17, prices: { el_check: p } }; });
  store.save();
  const it = (await api('GET', '/api/prices?craft=electric&lat=21.54&lng=39.17', null, ct)).j.items.find((x) => x.id === 'el_check');
  assert.equal(it.from, 100); assert.equal(it.to, 130); assert.equal(it.n, 4);
});

test('نصف قطر الفني يحكم الخريطة والتنبيه', async () => {
  const d = store.data(); const alerts = require('../lib/alerts');
  d.workers.rw1 = { id: 'rw1', name: 'بعيد', craft: 'paint', verified: true, claimed: true, online: true, lastSeen: Date.now(), lat: 21.60, lng: 39.17, radiusKm: 5 }; store.save();   // ~6.6 كم
  const cov = (await api('GET', '/api/coverage?lat=21.54&lng=39.17&craft=paint')).j;
  assert.ok(!cov.technicians.some((t) => t.id === 'rw1'), 'ظهر خارج نطاقه');
  d.workers.rw1.radiusKm = 10; store.save();
  assert.ok((await api('GET', '/api/coverage?lat=21.54&lng=39.17&craft=paint')).j.technicians.some((t) => t.id === 'rw1'));
});

test('أسعار العميل: سعر المنصة، ونطاق من أسعار الفنيين عند ثلاثة فأكثر بلا أسماء', async () => {
  const ct = await login('0501880004', 'customer');
  const r0 = await api('GET', '/api/prices?craft=plumbing&lat=21.54&lng=39.17', null, ct); assert.equal(r0.s, 200);
  const leak0 = r0.j.items.find((x) => x.id === 'pl_leak'); assert.ok(leak0.price > 0); assert.equal(leak0.from, undefined);
  const d = store.data();
  [90, 120, 150].forEach((p, i) => { d.workers['pw' + i] = { id: 'pw' + i, name: 'ZZNAME' + i, craft: 'plumbing', verified: true, claimed: true, lat: 21.54, lng: 39.17, prices: { pl_leak: p } }; });
  store.save();
  const r1 = await api('GET', '/api/prices?craft=plumbing&lat=21.54&lng=39.17', null, ct); const leak = r1.j.items.find((x) => x.id === 'pl_leak');
  assert.equal(leak.from, 90); assert.equal(leak.to, 150); assert.equal(leak.n, 3);
  assert.ok(!JSON.stringify(r1.j).includes('ZZNAME'));
  assert.equal((await api('GET', '/api/prices?craft=zzz', null, ct)).s, 400);
});

test('التجنيد: طلب عادي متاحوه أقل من 5 يظهر للإدارة بعلامة تجنيد ويدخل غرفة التوسع', async () => {
  const d = store.data();
  d.requests.rc1 = { id: 'rc1', customerId: 'cx', craft: 'paint', status: 'open', path: 'direct', lat: 21.70, lng: 39.30, createdAt: Date.now() - 60000, referrals: [], offers: [], events: [], deadline: Date.now() + 3600000 };
  d.workers.rcw = { id: 'rcw', name: 'دهان', craft: 'paint', verified: true, claimed: true, online: true, lastSeen: Date.now(), lat: 21.70, lng: 39.30 }; store.save();
  const lr = await api('GET', '/api/admin/requests', null, null, 'k'); const list = lr.j.items.find((x) => x.id === 'rc1');
  assert.ok(list.recruit, 'لا علامة تجنيد في قائمة الطلبات'); assert.equal(list.recruit.have, 1); assert.equal(list.recruit.min, 5);
  const det = (await api('GET', '/api/admin/requests/rc1/detail', null, null, 'k')).j; assert.ok(det.recruit);
  const room = (await api('GET', '/api/admin/expansion', null, null, 'k')).j; assert.ok(room.items.some((g) => g.requests.includes('rc1')), 'الطلب غائب عن غرفة التوسع');
  for (let i = 0; i < 4; i++) d.workers['rcx' + i] = { id: 'rcx' + i, name: 'د' + i, craft: 'paint', verified: true, claimed: true, lat: 21.70, lng: 39.30 }; store.save();
  assert.equal((await api('GET', '/api/admin/requests', null, null, 'k')).j.items.find((x) => x.id === 'rc1').recruit, null);   // اكتمل الحد
});

test('فنيون للتجنيد: فرد من مدينة غير مخدومة (المدينة المنورة) لا يظهر', async () => {
  const d = store.data();
  d.shops.ind1 = { id: 'ind1', name: 'سباك جدة', craft: 'plumbing', phone: '966500000501', lat: 21.55, lng: 39.17, ai: { cls: 'individual', fit: 8, why: 'فرد', v: 3 } };
  d.shops.ind2 = { id: 'ind2', name: 'سباك المدينة', craft: 'plumbing', phone: '966500000502', lat: 24.47, lng: 39.61, ai: { cls: 'individual', fit: 9, why: 'فرد', v: 3 } }; store.save();
  const r = (await api('GET', '/api/admin/expansion/individuals', null, null, 'k')).j;
  assert.ok(r.items.some((x) => x.shopId === 'ind1' && x.city === 'جدة'));
  assert.ok(!r.items.some((x) => x.shopId === 'ind2'), 'ظهر فرد من المدينة المنورة');
});
