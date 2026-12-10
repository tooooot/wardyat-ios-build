// ملاحقة الفني بالتصعيد: الفني ← المحل يرسل فنياً آخر ← المشرف يرسل لمحل آخر ← المالك يختار مشرفاً آخر (لكل الطلبات)
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-chase-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', PLACES_PAGES: '0', EXPANSION: '0' });
const { server, chaseFx } = require('../server'); const store = require('../lib/store'); const chase = require('../lib/chase'); const push = require('../lib/push');
let base; const sent = [];
push.send = async (u, m) => { sent.push({ uid: u.id, ...m }); return 1; };
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const MIN = 60e3;
const flush = () => new Promise((r) => setTimeout(r, 30));
const to = (uid) => sent.filter((x) => x.uid === uid && x.data && x.data.type === 'chase');
const btns = (m) => JSON.parse(m.data.btns);

function seed(now) {
  const d = store.data();
  const U = (id, extra = {}) => { d.users[id] = { id, name: id, phone: '9665' + String(Math.abs([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1e8).padStart(8, '0'), role: 'customer', ...extra }; };
  ['cust', 'uw1', 'uw2', 'uw3', 'ushop1', 'ushop2'].forEach((x) => U(x));
  U('usup1', { email: 'sup1@x.com', emailVerified: true }); U('usup2', { email: 'sup2@x.com', emailVerified: true }); U('uboss', { email: 'boss@x.com', emailVerified: true });
  d.users.cust.name = 'أم سارة';
  d.staff = d.staff || {};
  d.staff.aaaaaaaaaa11 = { name: 'مشرف أول', role: 'area', email: 'sup1@x.com', districts: ['dz1'] };
  d.staff.bbbbbbbbbb22 = { name: 'مشرف ثان', role: 'area', email: 'sup2@x.com', districts: [] };
  d.shops = d.shops || {};
  d.shops.s1 = { id: 's1', name: 'محل الأول', phone: '966500000101', lat: 22.80, lng: 39.03, supervisorId: 'aaaaaaaaaa', status: 'responsible' };
  d.shops.s2 = { id: 's2', name: 'محل الثاني', phone: '966500000102', lat: 22.81, lng: 39.04, status: 'responsible' };
  d.partners = d.partners || {};
  d.partners.p1 = { id: 'p1', name: 'محل الأول', shopId: 's1', userId: 'ushop1', status: 'active', phone: '966500000101' };
  d.partners.p2 = { id: 'p2', name: 'محل الثاني', shopId: 's2', userId: 'ushop2', status: 'active', phone: '966500000102' };
  const Wk = (id, uid, pid, online) => { d.workers[id] = { id, name: 'فني ' + id, phone: '96650000' + id.slice(1).padStart(4, '0'), craft: 'plumbing', verified: true, claimed: true, online, userId: uid, partnerId: pid, lat: 22.8, lng: 39.03, lastSeen: now }; };
  Wk('w1', 'uw1', 'p1', true); Wk('w2', 'uw2', 'p1', true); Wk('w3', 'uw3', 'p2', true);
  d.requests.q1 = { id: 'q1', customerId: 'cust', craft: 'plumbing', status: 'assigned', assignedWorkerId: 'w1', assignedAt: now - 16 * MIN, createdAt: now - 20 * MIN, etaMin: 30, lat: 22.8, lng: 39.03, events: [], referrals: [], offers: [], notified: [] };
  store.save();
}

test('السلّم كاملاً: الفني ثم المحل ثم المشرف ثم المالك، وكل درجة تبحث عن بديل لمن تحتها', async () => {
  const t0 = Date.now(); seed(t0);
  const r = store.data().requests.q1;
  chase.tick(chaseFx, t0);
  assert.equal(r.chase.level, 'worker'); assert.equal(to('uw1').length, 1);
  const m1 = to('uw1')[0]; assert.equal(m1.fullScreen, true); assert.equal(m1.silent, false, 'الفني بصوت');
  assert.deepEqual(btns(m1).map((b) => b.id), ['enroute', 'late15', 'cant']);
  assert.match(m1.body, /أم سارة ينتظرك منذ 16 دقيقة/);
  chase.tick(chaseFx, t0 + 3 * MIN); assert.equal(to('uw1').length, 2, 'يتكرر كل 3 دقائق');
  // بعد 10 دقائق: المحل
  store.data().workers.w1.lastSeen = t0 + 10 * MIN;
  chase.tick(chaseFx, t0 + 10 * MIN); assert.equal(r.chase.level, 'open', 'بعد 10 دقائق: أقرب الفنيين بلا إذن المحل');
  const o2 = to('uw2').pop(); const o3 = to('uw3').pop(); assert.equal(btns(o2)[0].id, 'take'); assert.ok(o3, 'فني محل آخر وصله العرض أيضاً');
  assert.equal((await call('POST', '/api/chase/act', { t: o2.data.t, a: 'skip' })).s, 200);
  assert.equal((await call('POST', '/api/chase/act', { t: o3.data.t, a: 'skip' })).s, 200);
  assert.equal(r.chase.level, 'shop', 'اعتذر البدلاء كلهم: المحل يرسل من فريقه');
  const ms = to('ushop1').pop(); assert.equal(ms.silent, false, 'المحل بصوت');
  assert.equal(btns(ms)[0].id, 'pick'); assert.equal(btns(ms)[0].arg, 'w2', 'أول بديل من فريق المحل');
  assert.ok(sent.some((x) => x.uid === 'cust' && x.title === 'نتابع مع الفني'), 'العميل يُطمأن');
  // المحل يقول ليس عندي فني ← المشرف فوراً
  const tShop = ms.data.t;
  const n = await call('POST', '/api/chase/act', { t: tShop, a: 'none' }); assert.equal(n.s, 200, JSON.stringify(n.j));
  assert.equal(r.chase.level, 'supervisor');
  const msup = to('usup1').pop(); assert.equal(msup.silent, true, 'المشرف بلا صوت');
  assert.equal(btns(msup)[0].id, 'shop'); assert.equal(btns(msup)[0].arg, 'p2', 'أقرب محل آخر له فني');
  // المشرف لا يتصرف 15 دقيقة ← المالك
  const tLv = r.chase.levelAt; store.data().workers.w1.lastSeen = tLv + 15 * MIN;
  chase.tick(chaseFx, tLv + 15 * MIN); assert.equal(r.chase.level, 'owner');
  const mo = to('uboss').pop(); assert.equal(mo.silent, true);
  assert.equal(btns(mo)[0].id, 'sup'); assert.equal(btns(mo)[0].arg, 'bbbbbbbbbb', 'المشرف الآخر');
  // المالك يسلّم المشرف الثاني: يحلّ محل الأول في كل الطلبات
  const so = await call('POST', '/api/chase/act', { t: mo.data.t, a: 'sup', arg: 'bbbbbbbbbb' }); assert.equal(so.s, 200, JSON.stringify(so.j));
  assert.equal(store.data().shops.s1.supervisorId, 'bbbbbbbbbb', 'محلاته انتقلت');
  assert.deepEqual(store.data().staff.bbbbbbbbbb22.districts, ['dz1'], 'وأحياؤه انتقلت');
  assert.deepEqual(store.data().staff.aaaaaaaaaa11.districts, []);
  assert.equal(r.chase.level, 'supervisor');
  const msup2 = to('usup2').pop(); assert.ok(msup2, 'المشرف الجديد وصله الطلب');
  // المشرف القديم لم يعد يملك شيئاً
  assert.equal((await call('POST', '/api/chase/act', { t: msup.data.t, a: 'shop', arg: 'p2' })).s, 410);
  // المشرف الجديد يحوّله للمحل الثاني ← المحل الثاني يرسل فنيه
  assert.equal((await call('POST', '/api/chase/act', { t: msup2.data.t, a: 'shop', arg: 'p2' })).s, 200);
  assert.equal(r.chase.level, 'shop'); assert.equal(r.chase.partnerId, 'p2');
  assert.equal((await call('POST', '/api/chase/act', { t: tShop, a: 'pick', arg: 'w2' })).s, 410, 'المحل الأول لم يعد مسؤولاً');
  const ms2 = to('ushop2').pop(); assert.equal(btns(ms2)[0].arg, 'w3', 'فني المحل الثاني');
  const pk = await call('POST', '/api/chase/act', { t: ms2.data.t, a: 'pick', arg: 'w3' }); assert.equal(pk.s, 200, JSON.stringify(pk.j));
  assert.equal(r.assignedWorkerId, 'w3'); assert.ok(r.chase.closedAt);
  assert.ok(r.events.some((e) => /سلّم المالك المسؤولية/.test(e.text || '')), 'كل خطوة في الخط الزمني');
});

test('الفني يضغط «في الطريق» من الإشعار: تنتهي الملاحقة ويتحرك الطلب', async () => {
  const t0 = Date.now(); sent.length = 0;
  const d = store.data();
  d.requests.q2 = { id: 'q2', customerId: 'cust', craft: 'plumbing', status: 'assigned', assignedWorkerId: 'w2', assignedAt: t0 - 16 * MIN, createdAt: t0 - 20 * MIN, etaMin: 30, lat: 22.8, lng: 39.03, events: [], referrals: [], offers: [], notified: [] };
  d.workers.w2.lastSeen = t0; store.save();
  chase.tick(chaseFx, t0);
  const m = to('uw2').pop(); assert.ok(m);
  const r = await call('POST', '/api/chase/act', { t: m.data.t, a: 'enroute' }); assert.equal(r.s, 200, JSON.stringify(r.j));
  assert.equal(d.requests.q2.status, 'enroute'); assert.ok(d.requests.q2.chase.closedAt);
  chase.tick(chaseFx, t0 + MIN); assert.ok(d.requests.q2.chase.closedAt, 'لا ملاحقة جديدة في مهلة الهدوء');
});

test('«لا أستطيع»: يُعرض الطلب فوراً على أقرب الفنيين، وأول من يقبل يُسند إليه بلا إذن المحل', async () => {
  const t0 = Date.now(); sent.length = 0;
  const d = store.data(); d.partners.p1.status = 'active'; d.requests.q1.status = 'done';   // w3 أنهى طلبه فصار متاحاً
  d.requests.q3 = { id: 'q3', customerId: 'cust', craft: 'plumbing', status: 'assigned', assignedWorkerId: 'w1', assignedAt: t0 - 16 * MIN, createdAt: t0 - 20 * MIN, etaMin: 30, price: 120, lat: 22.8, lng: 39.03, events: [], referrals: [], offers: [], notified: [] };
  d.workers.w1.lastSeen = t0; store.save();
  chase.tick(chaseFx, t0);
  const mw = to('uw1').pop();
  assert.equal((await call('POST', '/api/chase/act', { t: mw.data.t, a: 'cant' })).s, 200);
  assert.equal(d.requests.q3.chase.level, 'open', '«لا أستطيع» يفتحه للبدلاء فوراً');
  assert.ok(!to('ushop1').length, 'المحل لا يُستأذن');
  const o3 = to('uw3').pop(); assert.ok(o3, 'w2 مشغول بطلب آخر، فالعرض لـw3'); assert.match(btns(o3)[0].label, /120 ريال/);
  const tk = await call('POST', '/api/chase/act', { t: o3.data.t, a: 'take' }); assert.equal(tk.s, 200, JSON.stringify(tk.j));
  assert.equal(d.requests.q3.assignedWorkerId, 'w3'); assert.equal(d.requests.q3.status, 'assigned');
  assert.ok(sent.some((x) => x.uid === 'uw3' && x.title === 'تم اختيارك!'));
  assert.ok(sent.some((x) => x.uid === 'uw1' && x.title === 'سُحب منك الطلب'));
  assert.ok(sent.some((x) => x.uid === 'cust' && x.title === 'أرسلنا لك فنياً آخر'));
  assert.ok(d.requests.q3.chase.closedAt);
});

test('طلبات الاختبار لا تُلاحَق، والمفتاح CHASE=0 يوقفها', () => {
  const t0 = Date.now(); const d = store.data();
  d.requests.q4 = { id: 'q4', test: true, customerId: 'cust', craft: 'plumbing', status: 'assigned', assignedWorkerId: 'w3', assignedAt: t0 - 60 * MIN, createdAt: t0 - 60 * MIN, etaMin: 10, events: [], referrals: [], offers: [] };
  chase.tick(chaseFx, t0); assert.ok(!d.requests.q4.chase);
  process.env.CHASE = '0'; d.requests.q4.test = false; chase.tick(chaseFx, t0); assert.ok(!d.requests.q4.chase); delete process.env.CHASE;
});
