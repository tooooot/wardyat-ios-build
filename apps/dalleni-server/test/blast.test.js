process.env.REQUIRE_SPONSOR = '1'; // الكفيل اختياري افتراضياً؛ هذا الملف يغطي وضع الاشتراط
process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-blast-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
process.env.WHATSAPP_LIVE = '1'; process.env.META_PHONE_NUMBER_ID = '123'; process.env.META_WHATSAPP_TOKEN = 'tok'; process.env.WA_TEMPLATE_SHOP = 'tpl_test';
const { server } = require('../server');
const store = require('../lib/store');
const engine = require('../lib/engine');
const outbox = require('../lib/outbox');

let base; const sent = [];
outbox.setFetchForTest(async (url, opt) => { const b = JSON.parse(opt.body); sent.push({ url, auth: opt.headers.authorization, b }); return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${sent.length}` }] }) }; });
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, extra = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const A = { 'x-admin-key': 'k' };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };
const J = { lat: 21.54, lng: 39.17 };

test('كل طلب يُراسل كل المحلات القريبة دفعة واحدة (حتى السقف) بنافذة 30 دقيقة', async () => {
  const d = store.data();
  for (let i = 0; i < 25; i++) d.shops[`s${i}`] = { id: `s${i}`, name: `محل ${i}`, phone: `9665000000${String(i).padStart(2, '0')}`, lat: 21.54 + i * 0.002, lng: 39.17, craft: 'plumbing', city: 'jeddah', status: i < 2 ? 'registered' : 'unreached' };
  d.shops.far = { id: 'far', name: 'بعيد', phone: '966500009999', lat: 25, lng: 46, craft: 'plumbing', status: 'unreached' };
  d.shops.opt = { id: 'opt', name: 'موقوف', phone: '966500008888', lat: 21.541, lng: 39.17, craft: 'plumbing', status: 'unreached', optedOut: true };
  const t = await login('0502000001');
  const r = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0502000001' }, t)).j;
  assert.equal(r.status, 'searching');
  assert.equal(sent.length, 20); // السقف
  assert.ok(sent.every((x) => x.b.template.components[1].parameters[0].text.length === 32 && x.b.template.components[0].parameters[0].text === 'سباكة'));
  assert.ok(sent.every((x) => x.b.template.name === 'tpl_test' && x.auth === 'Bearer tok' && x.url.includes('/123/messages')));
  assert.ok(sent.every((x) => x.b.to !== '966500009999' && x.b.to !== '966500008888')); // البعيد والموقوف لا يُراسَلان
  const refs = Object.values(d.referrals).filter((f) => f.requestId === r.id);
  assert.equal(refs.length, 20);
  assert.ok(refs.every((f) => f.deadlineAt - f.sentAt >= 29 * 60000)); // نافذة نصف ساعة
  assert.equal(d.outbox.at(-1).live, true); assert.ok(d.outbox.at(-1).waId);
  assert.equal(d.requests[r.id].path, 'shop'); // مسجّلة موجودة
  // لا ينتقل للانتظار قبل انتهاء النافذة
  await engine.sweep(); assert.equal(d.requests[r.id].status, 'searching');
});

test('بعد انتهاء النافذة: جولة ثانية موسّعة ثم الانتظار الصادق', async () => {
  const d = store.data();
  const t = await login('0502000002');
  const r = (await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.6, lng: 39.2, phone: '0502000002' }, t)).j;
  const before = sent.length;
  Object.values(d.referrals).filter((f) => f.requestId === r.id).forEach((f) => { f.deadlineAt = Date.now() - 1; });
  await engine.sweep();
  assert.equal(d.requests[r.id].round, 2);
  Object.values(d.referrals).filter((f) => f.requestId === r.id).forEach((f) => { f.deadlineAt = Date.now() - 1; });
  await engine.sweep();
  assert.equal(d.requests[r.id].status, 'waiting');
});

test('فشل Meta لا يكسر الطلب ويُسجَّل الخطأ، ومفتاح الإيقاف يمنع الإرسال', async () => {
  const d = store.data();
  outbox.setFetchForTest(async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'template not approved' } }) }));
  d.shops.one = { id: 'one', name: 'وحيد', phone: '966500007777', lat: 21.5, lng: 39.1, craft: 'paint', status: 'registered' };
  const t = await login('0502000003');
  const r = await call('POST', '/api/requests', { craft: 'paint', lat: 21.5, lng: 39.1, phone: '0502000003' }, t);
  assert.equal(r.s, 200); assert.match(d.outbox.at(-1).error, /template not approved/); assert.equal(d.outbox.at(-1).live, false);
  const n = sent.length;
  await call('POST', '/api/admin/settings', { messagingPaused: true }, null, A);
  outbox.setFetchForTest(async (u, o) => { sent.push({}); return { ok: true, json: async () => ({}) }; });
  d.shops.two = { id: 'two', name: 'ثاني', phone: '966500006666', lat: 30.001, lng: 31, craft: 'paint', status: 'registered' };
  await call('POST', '/api/requests', { craft: 'paint', lat: 21.5, lng: 39.1, phone: '0502000003' }, await login('0502000004'));
  assert.equal(sent.length, n); assert.equal(d.outbox.at(-1).error, 'paused by admin');
});

test('صفحة تسجيل الفنيين العامة: تسجيل، تكرار، حدود، ثم توثيق وظهور على الخريطة', async () => {
  const gone = await fetch(`${base}/join`, { redirect: 'manual' }); assert.equal(gone.status, 302); assert.equal(gone.headers.get('location'), '/');
  const body = { name: 'عادل', phone: '0555111222', craft: 'ac', lat: 21.55, lng: 39.18, worksFor: 'محل النور', sponsorName: 'محل النور', sponsorPhone: '0500000999' };
  assert.equal((await call('POST', '/api/join', { ...body, sponsorName: '', sponsorPhone: '' })).s, 400);   // الكفيل شرط التسجيل المباشر
  const a = await call('POST', '/api/join', body); assert.equal(a.s, 200); assert.ok(a.j.code);
  assert.equal((await call('POST', '/api/join', body)).j.code, a.j.code); // تسجيل مكرر لنفس الرقم يعيد نفس الرمز
  assert.equal((await call('POST', '/api/join', { ...body, phone: '123' })).s, 400);
  assert.equal((await call('POST', '/api/join', { ...body, phone: '0555111333', lat: 10, lng: 10 })).s, 400); // خارج النطاق
  // غير موثّق: لا يظهر على الخريطة
  let cov = (await call('GET', `/api/coverage?lat=21.55&lng=39.18&craft=ac`)).j; assert.equal(cov.technicians.length, 0);
  const al = (await call('GET', '/api/admin/alerts', null, null, A)).j.items; assert.ok(al.some((x) => x.kind === 'pending'));
  const w = Object.values(store.data().workers).find((x) => x.phone === '966555111222');
  assert.equal((await call('POST', `/api/admin/workers/${w.id}/verify`, {}, null, A)).s, 200);
  cov = (await call('GET', `/api/coverage?lat=21.55&lng=39.18&craft=ac`)).j;
  assert.equal(cov.technicians.length, 1); assert.equal(cov.technicians[0].state, 'offline'); assert.equal(cov.covered, false); // حقيقي وغير متصل = رمادي
  // يسجّل دخوله ويربط الملف بالرمز
  const t = await login('0502000009'); assert.equal((await call('POST', '/api/worker/claim', { code: a.j.code }, t)).s, 200);
});
