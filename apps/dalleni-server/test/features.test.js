process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-feat-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
const alerts = require('../lib/alerts');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, extra = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const A = { 'x-admin-key': 'k' };
const login = async (phone, role) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
const mkWorker = async (phone, name, rating) => {
  const t = await login(phone, 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name, craft: 'ac', ...J }, t);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966' + phone.slice(1));
  w.verified = true; w.rating = rating; w.ratingCount = rating ? 5 : 0; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, t); return { t, w };
};

test('ترتيب العروض: الأفضل أولاً وبشارة best', async () => {
  const a = await mkWorker('0501000001', 'غالٍ', 5); const b = await mkWorker('0501000002', 'رخيص سريع', 4.5);
  const c = await login('0501000003');
  const r = await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501000003' }, c);
  await call('POST', `/api/worker/requests/${r.j.id}/offer`, { price: 300, etaMin: 40 }, a.t);
  await call('POST', `/api/worker/requests/${r.j.id}/offer`, { price: 100, etaMin: 15 }, b.t);
  const g = (await call('GET', `/api/requests/${r.j.id}`, null, c)).j;
  assert.equal(g.offers[0].worker.name, 'رخيص سريع'); assert.equal(g.offers[0].best, true); assert.equal(g.offers[1].best, undefined);
});

test('حالة العامل مشغول لا يُوزَّع عليه، والخريطة تعرض الحالات', async () => {
  const c = await login('0501000010');
  const r = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501000010' }, c)).j;
  const off = (await call('GET', `/api/requests/${r.id}`, null, c)).j.offers;
  const w1 = Object.values(store.data().workers).find((x) => x.name === 'غالٍ'); // لم يعرض بعد على هذا الطلب
  // اجعل العامل الأول يعرض ويُقبل
  const w1t = Object.keys(store.data().sessions).find((tok) => store.data().sessions[tok] === w1.userId);
  await call('POST', `/api/worker/requests/${r.id}/offer`, { price: 90, etaMin: 10 }, w1t);
  const o = (await call('GET', `/api/requests/${r.id}`, null, c)).j.offers[0];
  await call('POST', `/api/requests/${r.id}/accept`, { offerId: o.id }, c);
  const cov = (await call('GET', `/api/coverage?lat=${J.lat}&lng=${J.lng}&craft=ac`)).j;
  assert.ok(cov.busy >= 1); assert.ok(cov.technicians.some((t) => t.state === 'busy'));
  const c2 = await login('0501000011');
  const r2 = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501000011' }, c2)).j;
  assert.equal(store.data().requests[r2.id].notified.includes(w1.id), false);
  const map = (await call('GET', '/api/admin/map', null, null, A)).j;
  assert.equal(map.workers.find((x) => x.id === w1.id).state, 'busy');
});

test('بطاقات العامل: أجر اليوم ومناطق ساخنة', async () => {
  const w = Object.values(store.data().workers).find((x) => x.name === 'غالٍ');
  const t = Object.keys(store.data().sessions).find((tok) => store.data().sessions[tok] === w.userId);
  const req = Object.values(store.data().requests).find((r) => r.assignedWorkerId === w.id);
  for (const st of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${req.id}/status`, { status: st }, t);
  const paid = await require('./job_helper').finishJob(call, req.id, t);
  const j = (await call('GET', '/api/worker/requests', null, t)).j;
  assert.equal(j.today.jobs, 1); assert.equal(j.today.earned, paid); assert.ok(paid > 0); assert.ok(Array.isArray(j.hot));
});

test('الإنذارات: طلب عالق، نزاع، تأجيل', async () => {
  const c = await login('0501000020');
  const r = (await call('POST', '/api/requests', { craft: 'paint', ...J, phone: '0501000020' }, c)).j;
  store.data().requests[r.id].createdAt = Date.now() - 45 * 60000;
  await call('POST', `/api/requests/${r.id}/dispute`, { text: 'مشكلة' }, c);
  let al = (await call('GET', '/api/admin/alerts', null, null, A)).j.items;
  const stuck = al.find((a) => a.key === `stuck:${r.id}`); assert.equal(stuck.sev, 'critical'); assert.equal(stuck.customerPhone, '966501000020');
  assert.ok(al.some((a) => a.kind === 'dispute'));
  await call('POST', '/api/admin/alerts/snooze', { key: `stuck:${r.id}`, minutes: 30 }, null, A);
  al = (await call('GET', '/api/admin/alerts', null, null, A)).j.items;
  assert.equal(al.some((a) => a.key === `stuck:${r.id}`), false);
});

test('إنذار انقطاع عامل أثناء مهمة', async () => {
  const w = Object.values(store.data().workers).find((x) => x.name === 'رخيص سريع');
  const c = await login('0501000030');
  const r = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501000030' }, c)).j;
  const tb = Object.keys(store.data().sessions).find((tok) => store.data().sessions[tok] === w.userId);
  await call('POST', `/api/worker/requests/${r.id}/offer`, { price: 80, etaMin: 10 }, tb);
  const o = (await call('GET', `/api/requests/${r.id}`, null, c)).j.offers[0];
  await call('POST', `/api/requests/${r.id}/accept`, { offerId: o.id }, c);
  w.lastSeen = Date.now() - 10 * 60000;
  assert.ok(alerts.compute().some((a) => a.kind === 'lost' && a.requestId === r.id));
});

test('الصحة ومفتاح الإيقاف والتدقيق', async () => {
  const h = (await call('GET', '/api/admin/health', null, null, A)).j;
  assert.ok(h.diskFreeMB > 0); assert.equal(h.messagingPaused, false);
  await call('POST', '/api/admin/settings', { messagingPaused: true }, null, A);
  store.data().shops.sp = { id: 'sp', name: 'محل', phone: '966500000055', lat: 21.55, lng: 39.18, craft: 'carpentry', city: 'jeddah', status: 'unreached' };
  const c = await login('0501000040');
  await call('POST', '/api/requests', { craft: 'carpentry', ...J, phone: '0501000040' }, c);
  assert.equal(store.data().outbox.at(-1).error, 'paused by admin');
  const au = (await call('GET', '/api/admin/audit', null, null, A)).j.items; assert.ok(au.some((x) => x.what === 'messagingPaused'));
});

test('رفع صورة العامل وتقديمها', async () => {
  const t = await login('0501000050', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'بصورة', craft: 'ac', ...J }, t);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal((await call('POST', '/api/worker/photo', { image: 'bad' }, t)).s, 400);
  const p = await call('POST', '/api/worker/photo', { image: png }, t); assert.equal(p.s, 200);
  const img = await fetch(base + p.j.photo); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
});

test('قائمة الانتظار والتغطية (serviceable) وإنشاء فني من الإدارة', async () => {
  const c = await login('0501000060');
  const J2 = { lat: 24.7, lng: 46.7 }; // الرياض: لا تغطية
  const cov = (await call('GET', `/api/coverage?lat=${J2.lat}&lng=${J2.lng}&craft=ac`)).j;
  assert.equal(cov.serviceable, false); assert.equal(cov.interested, 0);
  assert.equal((await call('POST', '/api/waitlist', { craft: 'ac', ...J2, phone: '0501000061' }, await login('0501000061'))).s, 200);
  assert.equal((await call('GET', `/api/coverage?lat=${J2.lat}&lng=${J2.lng}&craft=ac`)).j.interested, 1);
  const wl = (await call('GET', '/api/admin/waitlist', null, null, A)).j; assert.equal(wl.total >= 1, true);
  const a = await call('POST', '/api/admin/workers', { name: 'ياسر', phone: '0555000111', craft: 'ac' }, null, A);
  assert.equal(a.s, 200); assert.ok(a.j.wa.startsWith('https://wa.me/966555000111')); assert.ok(a.j.code);
  assert.equal((await call('POST', '/api/admin/workers', { name: 'ياسر', phone: '0555000111', craft: 'ac' }, null, A)).s, 409);
  const t = await login('0566000222', 'worker');
  assert.equal((await call('POST', '/api/worker/claim', { code: a.j.code }, t)).s, 200);
  const me = (await call('GET', '/api/me', null, t)).j.worker; assert.equal(me.verified, true); assert.equal(me.claimed, true);
});
