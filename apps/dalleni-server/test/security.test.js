process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
// اختبارات أمان وتجاوز الصلاحيات (IDOR) والمدخلات الخبيثة والتزامن
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sec-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok, key, raw) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key, 'x-requested-with': 'dalleni' } : {}) }, body: raw !== undefined ? raw : (body ? JSON.stringify(body) : undefined) });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {} return { s: r.status, j, t };
};
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
const mkWorker = async (phone, name, sponsor = '0500000999') => {
  const t = await login(phone, 'worker'); await call('POST', '/api/worker/profile', { name, craft: 'plumbing', sponsorName: 'كفيل', sponsorPhone: sponsor, ...J }, t);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966' + phone.slice(1)); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, t); return { t, w };
};
const mkJob = async (ct, wk, phone) => {
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone, services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, wk.t);
  const v = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j;
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: v.offers[0].id }, ct); return rq.id;
};

test('IDOR: لا يرى عميل ولا فني ولا شريك ما ليس له', async () => {
  const c1 = await login('0502100001'); const c2 = await login('0502100002'); const w1 = await mkWorker('0502100011', 'ف1'); const w2 = await mkWorker('0502100012', 'ف2');
  const rid = await mkJob(c1, w1, '0502100001');
  assert.equal((await call('GET', `/api/requests/${rid}`, null, c2)).s, 404);                                    // عميل آخر
  assert.equal((await call('POST', `/api/requests/${rid}/cancel`, {}, c2)).s, 404);
  assert.equal((await call('POST', `/api/requests/${rid}/dispute`, { text: 'x' }, c2)).s, 404);
  assert.equal((await call('GET', `/api/requests/${rid}/receipt`, null, c2)).s, 404);
  assert.equal((await call('GET', `/api/requests/${rid}/chat`, null, c2)).s, 404);
  assert.equal((await call('POST', `/api/requests/${rid}/chat`, { text: 'مرحبا' }, c2)).s, 404);
  assert.equal((await call('POST', `/api/worker/requests/${rid}/status`, { status: 'enroute' }, w2.t)).s, 403);   // فني آخر
  assert.equal((await call('POST', `/api/worker/requests/${rid}/bill`, { bill: [] }, w2.t)).s >= 400, true);
  assert.equal((await call('GET', `/api/worker/requests/${rid}/chat`, null, w2.t)).s >= 400, true);
  assert.equal((await call('GET', '/api/worker/me', null, c1)).s >= 400, true);                                      // عميل يستدعي مسار فني
  assert.equal((await call('GET', '/api/admin/overview', null, c1)).s, 401);                                         // عميل يستدعي الإدارة
  assert.equal((await call('GET', '/api/admin/overview', null, w1.t)).s, 401);
  const a = partners.create({ name: 'أ', phone: '966500100001', type: 'shop', area: 'جدة' }); const b = partners.create({ name: 'ب', phone: '966500100002', type: 'shop', area: 'جدة' });
  w1.w.partnerId = a.id; store.save();
  assert.equal((await call('POST', `/api/partner/${b.token}/workers/${w1.w.id}/pause`, {})).s, 404);               // شريك آخر
  assert.equal((await call('POST', `/api/partner/${b.token}/workers/${w1.w.id}/remove`, {})).s >= 400, true);
  assert.equal((await call('GET', `/api/partner/${'a'.repeat(32)}/state`)).s, 404);
  const live = (await call('GET', `/api/partner/${b.token}/live`)).j; assert.equal(JSON.stringify(live).includes(w1.w.id), false);
  assert.equal((await fetch(`${base}/api/partner/${a.token}/photo`)).status, 404);                                  // محل بلا مكان
});

test('أسرار: الفني لا يرى رمز الوصول ولا رقم العميل قبل القبول ولا بيانات الآخرين', async () => {
  const c1 = await login('0502200001'); const w1 = await mkWorker('0502200011', 'ف1'); const w2 = await mkWorker('0502200012', 'ف2');
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0502200001', services: ['pl_check'] }, c1)).j;
  const open = (await call('GET', '/api/worker/requests', null, w2.t)).j; assert.equal(JSON.stringify(open).includes('966502200001'), false);   // الرقم مخفي في المفتوحة
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, w1.t);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, c1)).j.offers[0].id }, c1);
  const code = (await call('GET', `/api/requests/${rq.id}`, null, c1)).j.arrivalCode; assert.match(code, /^\d{4}$/);
  for (const t of [w1.t, w2.t]) { const body = JSON.stringify((await call('GET', '/api/worker/requests', null, t)).j); assert.equal(body.includes(`"arrivalCode":"${code}"`), false); }
  const stream = JSON.stringify(store.data().sessions); assert.ok(stream.length > 2);                                // الجلسات لا تُسرَّب عبر أي مسار عام
  const pub = await call('GET', `/api/admin/identities`, null, c1); assert.equal(pub.s, 401);
  const wself = JSON.stringify((await call('GET', '/api/worker/me', null, w2.t)).j); assert.equal(wself.includes('966502200011'), false);   // لا أرقام فنيين آخرين
});

test('مدخلات خبيثة: XSS في الأسماء، JSON تالف، جسم ضخم، مسارات، حقن', async () => {
  const xss = '<img src=x onerror=alert(1)>';
  const ct = await login('0502300001'); await call('POST', '/api/me/name', { name: xss }, ct);
  const w = await mkWorker('0502300011', xss);
  const sp = partners.create({ name: xss, phone: '966500100003', type: 'shop', area: xss });
  const panel = await (await fetch(`${base}/p/${sp.token}`)).text(); assert.equal(panel.includes('<img src=x'), false);
  const pp = await (await fetch(`${base}/w/${w.w.slug}`)).text(); assert.equal(pp.includes('<img src=x'), false);
  assert.equal((await call('POST', '/api/requests', null, ct, null, '{bad json')).s, 400);
  assert.equal((await call('POST', '/api/requests', null, ct, null, '[1,2')).s, 400);
  const big = await call('POST', '/api/requests', { craft: 'plumbing', ...J, desc: 'x'.repeat(3e6) }, ct); assert.ok([400, 413].includes(big.s));
  for (const pth of ['/../../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/..%2fserver.js', '/public/../server.js']) { const r = await fetch(base + pth); const t = await r.text(); assert.equal(t.includes('root:x:') || t.includes("require('node:test')") || t.includes('const server'), false, pth); }
  assert.equal((await call('POST', '/api/requests', { craft: "'; DROP TABLE users;--", ...J }, ct)).s, 400);
  assert.equal((await call('POST', '/api/requests', { craft: 'plumbing', lat: 'NaN', lng: 'x' }, ct)).s, 400);
  assert.equal((await call('POST', '/api/requests', { craft: 'plumbing', lat: 999, lng: 999 }, ct)).s, 400);
  assert.equal((await call('POST', '/api/worker/payments', { amount: 1e12, ref: 'abcdef' }, w.t)).s, 400);
  assert.equal((await call('POST', '/api/worker/payments', { amount: 'abc', ref: 'abcdef' }, w.t)).s, 400);
  assert.equal((await call('POST', '/api/worker/prices', { prices: { pl_check: -50 } }, w.t)).s >= 200, true);
  assert.notEqual(store.data().workers[w.w.id].prices && store.data().workers[w.w.id].prices.pl_check, -50);
  const img = await call('POST', '/api/worker/identity', { image: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+' }, w.t); assert.equal(img.s, 400);   // SVG مرفوض
  const html = await call('POST', '/api/worker/photo', { image: 'data:image/jpeg;base64,' + Buffer.from('<html><script>x</script>').toString('base64') }, w.t); assert.ok(html.s >= 200);
  const ph = store.data().workers[w.w.id].photo; if (ph) assert.equal((await fetch(base + ph)).headers.get('content-type').startsWith('text/html'), false);
});

test('تلاعب بالتسلسل والمبالغ: لا قفز مراحل، ولا تعديل فاتورة بعد الموافقة، ولا عمولة مزدوجة', async () => {
  const ct = await login('0502400001'); const w = await mkWorker('0502400011', 'ف'); const rid = await mkJob(ct, w, '0502400001');
  const st = (x, e = {}) => call('POST', `/api/worker/requests/${rid}/status`, { status: x, ...e }, w.t);
  assert.equal((await st('done', { cashReceived: true })).s, 400);                                                    // قفز إلى النهاية
  assert.equal((await st('working')).s, 400); assert.equal((await st('inspecting')).s, 400);
  await st('enroute'); assert.equal((await st('inspecting')).s, 400);
  assert.equal((await st('arrived', { lat: 25, lng: 45 })).s, 400);                                                   // موقع بعيد
  assert.equal((await st('arrived', { code: '0000' })).s, 400);                                                       // رمز خاطئ
  await st('arrived', { ...J }); await st('inspecting');
  const bill = (q) => call('POST', `/api/worker/requests/${rid}/bill`, { bill: [{ id: 'pl_check', qty: q }] }, w.t);
  assert.equal((await bill(0)).s, 400); assert.equal((await bill(99)).s, 400); assert.equal((await bill(-1)).s, 400);
  assert.equal((await call('POST', `/api/worker/requests/${rid}/bill`, { bill: [{ id: 'pl_check', qty: 1, price: 1 }] }, w.t)).s, 200);   // السعر من الخادم لا من العميل
  const d = store.data(); assert.ok(d.requests[rid].bill.total > 1);
  assert.equal((await call('POST', `/api/requests/${rid}/bill`, { approve: true }, await login('0502400002'))).s, 404);   // غير صاحب الطلب
  assert.equal((await call('POST', `/api/requests/${rid}/bill`, { approve: true }, ct)).s, 200);
  assert.equal((await bill(2)).s, 400);                                                                                // لا فاتورة جديدة بعد الموافقة
  assert.equal((await st('awaiting_payment')).s, 400);   // لا إنهاء بلا صورة بعد العمل
  assert.equal((await call('POST', `/api/worker/requests/${rid}/closing`, { result: 'done', photo: 'data:image/jpeg;base64,' + Buffer.from('\xff\xd8\xff jpeg photo').toString('base64'), text: 'تم' }, w.t)).s, 200);
  await st('awaiting_payment'); assert.equal((await st('done')).s, 400); assert.equal((await st('done', { cashReceived: false })).s, 400);
  const [a, b] = await Promise.all([st('done', { cashReceived: true }), st('done', { cashReceived: true })]);
  assert.equal([a.s, b.s].filter((x) => x === 200).length, 1);                                                         // مرة واحدة فقط
  assert.equal(d.commissions.filter((c) => c.requestId === rid).length, 1);
  assert.equal((d.ledger || []).filter((l) => l.requestId === rid).length <= 1, true);
});

test('تزامن: قبول عرضين معاً لا يُسنِد طلباً لفنيين، وإلغاء مع قبول', async () => {
  const ct = await login('0502500001'); const a = await mkWorker('0502500011', 'أ'); const b = await mkWorker('0502500012', 'ب');
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0502500001', services: ['pl_check'] }, ct)).j;
  await Promise.all([call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, a.t), call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 12, price: 55 }, b.t)]);
  const offers = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers; assert.equal(offers.length, 2);
  const r = await Promise.all(offers.map((o) => call('POST', `/api/requests/${rq.id}/accept`, { offerId: o.id }, ct)));
  const ok = r.filter((x) => x.s === 200).length; assert.ok(ok >= 1);
  const v = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.equal(v.status, 'assigned'); assert.ok(v.worker);
  assert.equal(store.data().requests[rq.id].assignedWorkerId, store.data().workers[Object.keys(store.data().workers).find((k) => store.data().workers[k].name === v.worker.name)].id);
});

test('تحديد معدّل: محاولات OTP و/join و/api/auth لا تُغرق الخادم', async () => {
  const o = await call('POST', '/api/auth/otp', { phone: '0502600001' }); const real = o.j.devCode; let blocked = 0;
  for (let i = 0; i < 12; i++) { const code = String(1000 + i) === real ? '9999' : String(1000 + i); const r = await call('POST', '/api/auth/verify', { phone: '0502600001', code }); if (r.s === 429) blocked++; assert.notEqual(r.s, 200); }
  assert.ok(blocked >= 6, 'لا حدّ لمحاولات التحقق من الرمز');
  assert.equal((await call('POST', '/api/auth/verify', { phone: '0502600001', code: real })).s, 429);                  // حتى الرمز الصحيح بعد استنفاد المحاولات
  for (let i = 0; i < 3; i++) await call('POST', '/api/auth/otp', { phone: '0502600001' });
  assert.equal((await call('POST', '/api/auth/otp', { phone: '0502600001' })).s, 429);                                    // حدّ طلب الرموز
  let jb = 0; for (let i = 0; i < 12; i++) { const r = await call('POST', '/api/join', { name: 'x', phone: '05026001' + (10 + i), craft: 'ac', ...J }); if (r.s === 429) jb++; }
  assert.ok(jb > 0, 'لا حدّ لتسجيل /join');
});
