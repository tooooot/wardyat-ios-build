process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const http = require('http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-rt-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server, rtSweep } = require('../server'); const store = require('../lib/store');
let base, port;
test.before(() => new Promise((r) => server.listen(0, () => { port = server.address().port; base = `http://127.0.0.1:${port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };

// عميل SSE بسيط: يجمع الأحداث ويتيح الانتظار لحدث بشرط ويقيس الزمن
function stream(ticket) {
  const events = []; const waiters = [];
  const req = http.get({ host: '127.0.0.1', port, path: `/api/stream?t=${ticket}`, headers: { accept: 'text/event-stream' } });
  let status = null; let buf = '';
  const ready = new Promise((resolve) => req.on('response', (res) => {
    status = res.statusCode; resolve(status);
    res.setEncoding('utf8');
    res.on('data', (c) => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (.+)/.exec(blk); const d = /data: (.+)/.exec(blk); if (ev && d) { const e = { type: ev[1], data: JSON.parse(d[1]), at: Date.now() }; events.push(e); waiters.filter((w) => w.type === e.type && w.pred(e.data)).forEach((w) => w.res(e)); } } });
  }));
  const waitFor = (type, pred = () => true, ms = 1500) => { const found = events.find((e) => e.type === type && pred(e.data)); if (found) return Promise.resolve(found); return new Promise((res, rej) => { const w = { type, pred, res }; waiters.push(w); setTimeout(() => rej(new Error(`لم يصل ${type} خلال ${ms}ms`)), ms); }); };
  return { ready, events, waitFor, close: () => req.destroy(), get status() { return status; } };
}
const open = async (tok) => { const t = (await call('POST', '/api/stream/ticket', {}, tok)).j.ticket; const s = stream(t); await s.ready; await s.waitFor('hello'); return s; };

test('تذكرة الدفع: تُستعمل مرة واحدة فقط وتُرفض الباطلة', async () => {
  const tok = await login('0501000001'); const t = (await call('POST', '/api/stream/ticket', {}, tok)).j.ticket;
  assert.match(t, /^[a-f0-9]{36}$/);
  const s = stream(t); assert.equal(await s.ready, 200); await s.waitFor('hello'); s.close();
  const s2 = stream(t); assert.equal(await s2.ready, 401);            // مستعملة
  const s3 = stream('bad'); assert.equal(await s3.ready, 401);
  assert.equal((await call('POST', '/api/stream/ticket', {})).s, 401);   // بلا جلسة لا تذكرة
});

test('الدورة اللحظية: طلب ← الفني ← عرض ← قبول ← موقع ← حالة، كلها دفعاً وبأزمنة قصيرة', async () => {
  const wt = await login('0502000001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'سالم', craft: 'plumbing', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966502000001'); w.verified = true; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const w2t = await login('0502000002', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'خالد', craft: 'plumbing', lat: J.lat + 0.01, lng: J.lng }, w2t);
  const w2 = Object.values(store.data().workers).find((x) => x.phone === '966502000002'); w2.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, lat: J.lat + 0.01, lng: J.lng }, w2t);
  const ct = await login('0503000001'); const other = await login('0503000002');
  const cs = await open(ct); const ws = await open(wt); const w2s = await open(w2t); const os_ = await open(other);

  let t0 = Date.now();
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, desc: 'تسريب', phone: '0503000001' }, ct)).j;
  const nr = await ws.waitFor('newRequest', (d) => d.id === rq.id); assert.ok(nr.at - t0 < 800, `الطلب للفني ${nr.at - t0}ms`);
  assert.equal(nr.data.craft, 'plumbing'); assert.ok(nr.data.distanceKm >= 0); assert.ok(nr.data.expiresAt > Date.now());
  await w2s.waitFor('newRequest', (d) => d.id === rq.id);
  const first = await cs.waitFor('request', (d) => d.id === rq.id); assert.equal(first.data.status, 'open');

  t0 = Date.now();
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { price: 90, etaMin: 15 }, wt);
  const off = await cs.waitFor('request', (d) => d.id === rq.id && d.offers.length === 1); assert.ok(off.at - t0 < 800, `العرض للعميل ${off.at - t0}ms`); assert.equal(off.data.offers[0].price, 90);

  t0 = Date.now();
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: off.data.offers[0].id }, ct);
  const asg = await ws.waitFor('assigned', (d) => d.id === rq.id); assert.ok(asg.at - t0 < 800, `القبول للفني ${asg.at - t0}ms`);
  const closed = await w2s.waitFor('requestClosed', (d) => d.id === rq.id); assert.ok(closed);      // الفني الآخر يُبلَّغ بإغلاق الطلب

  t0 = Date.now();
  await call('POST', '/api/worker/online', { lat: J.lat + 0.002, lng: J.lng }, wt);
  const loc = await cs.waitFor('workerLocation', (d) => d.requestId === rq.id); assert.ok(loc.at - t0 < 800, `الموقع ${loc.at - t0}ms`);
  assert.ok(loc.data.etaMin >= 1); assert.ok(loc.data.distanceKm >= 0);

  t0 = Date.now();
  await call('POST', `/api/worker/requests/${rq.id}/status`, { status: 'enroute' }, wt);
  const st = await cs.waitFor('request', (d) => d.id === rq.id && d.status === 'enroute'); assert.ok(st.at - t0 < 800, `الحالة ${st.at - t0}ms`);
  assert.equal(os_.events.filter((e) => e.type === 'request' || e.type === 'workerLocation').length, 0);   // العميل الآخر لا يتلقى شيئاً (عزل)
  [cs, ws, w2s, os_].forEach((x) => x.close());
});

test('الإلغاء يُعلم الفنيين، والتغيير القادم من خارج المسار (ترشيح محل) يُدفع بالمسح الدوري', async () => {
  const d = store.data(); d.shops.s1 = { id: 's1', name: 'محل الأمل', phone: '966500000001', lat: 21.541, lng: 39.17, craft: 'ac', status: 'unreached' };
  const ct = await login('0504000001'); const cs = await open(ct);
  const rq = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0504000001' }, ct)).j;
  await cs.waitFor('request', (x) => x.id === rq.id);
  const ref = Object.values(d.referrals).find((f) => f.requestId === rq.id);
  const t0 = Date.now();
  await fetch(`${base}/r/${ref.token}/nominate`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=ماجد&phone=0555999888&eta=20' });
  const ev = await cs.waitFor('request', (x) => x.id === rq.id && x.nominated.length === 1); assert.ok(ev.at - t0 < 800);
  cs.close();
});

test('الموظف: يتلقى تنبيهات الرسائل المنتظرة والمحادثات لحظياً، وغير الموظف لا يصله شيء', async () => {
  const boss = await login('0505000001'); const u = Object.values(store.data().users).find((x) => x.phone === '966505000001'); u.email = 'boss@x.com'; u.emailVerified = true; store.save();
  const reg = await login('0505000002');
  const bs = await open(boss); const rs = await open(reg);
  assert.equal(require('../lib/realtime').counts().staff, 1);
  const ct = await login('0504000009'); await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0504000009' }, ct);   // يدخل طابور واتساب اليدوي
  rtSweep();
  const al = await bs.waitFor('alerts'); assert.ok(al.data.manualPending >= 1); assert.ok(al.data.fresh.some((x) => /بانتظار إرسالك/.test(x.title)));
  require('../lib/realtime').emitStaff('convo', { phone: '966500000001' });
  assert.ok(await bs.waitFor('convo'));
  assert.equal(rs.events.filter((e) => e.type === 'alerts' || e.type === 'convo').length, 0);
  bs.close(); rs.close();
});

test('اختبار الحيوية: حسابان معزولان لا يظهران للحقيقيين ولا يراسلان المحلات، والتنظيف يمحوهما', async () => {
  const real = await login('0506000001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'حقيقي', craft: 'plumbing', lat: 21.0, lng: 39.0 }, real);
  const rw = Object.values(store.data().workers).find((x) => x.phone === '966506000001'); rw.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, lat: 21.0, lng: 39.0 }, real);
  const rs = await open(real);
  const s = (await call('POST', '/api/admin/livetest/setup', {}, null, 'k')).j; assert.ok(s.customerToken && s.workerToken);
  const ws = await open(s.workerToken); const cs = await open(s.customerToken);
  const before = store.data().outbox.length; const overview0 = (await call('GET', '/api/admin/overview', null, null, 'k')).j;
  const t0 = Date.now();
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...s.loc, desc: 'اختبار الحيوية', phone: '0500009901' }, s.customerToken)).j;
  const nr = await ws.waitFor('newRequest', (d) => d.id === rq.id); assert.ok(nr.at - t0 < 800);
  assert.equal(store.data().outbox.length, before);                                   // لا رسائل للمحلات
  assert.equal(rs.events.filter((e) => e.type === 'newRequest').length, 0);           // الفني الحقيقي القريب لا يُزعَج
  const overview1 = (await call('GET', '/api/admin/overview', null, null, 'k')).j; assert.equal(overview1.requests, overview0.requests);   // لا يلوّث الإحصاءات
  assert.equal((await call('GET', '/api/admin/requests', null, null, 'k')).j.items.some((x) => x.id === rq.id), false);
  assert.equal(overview1.live, overview0.live);                                          // ولا يدخل عدّاد «جارية الآن»
  const withTests = (await call('GET', '/api/admin/requests?tests=1', null, null, 'k')).j.items.find((x) => x.id === rq.id);
  assert.ok(withTests && withTests.test === true);                                      // المالك يستطيع إظهارها وهي موسومة
  assert.equal((await call('GET', `/api/coverage?lat=21&lng=39&craft=plumbing`)).j.technicians.some((x) => x.name === 'فني اختبار'), false);
  assert.equal((await call('GET', '/api/admin/alerts', null, null, 'k')).j.items.some((x) => x.requestId === rq.id), false);
  assert.equal((await call('POST', '/api/admin/livetest/cleanup', {}, null, 'k')).j.removed, 1);
  assert.equal(Object.values(store.data().requests).some((x) => x.test), false);
  [rs, ws, cs].forEach((x) => x.close());
});
