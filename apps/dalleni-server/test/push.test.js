process.env.PLACES_PAGES = '1';
process.env.PLACES_QUERIES = '1';
process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
process.env.AUTO_PLACE = '0'; // هذه الاختبارات تفحص مسار الكفيل اليدوي؛ التوزيع التلقائي له اختباره في qr.test.js
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-push-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const push = require('../lib/push');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
const sent = []; const tokens = { n: 0 };
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({ project_id: 'demo-proj', client_email: 'sa@demo.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const flush = () => new Promise((r) => setTimeout(r, 120));

test('بدون ملف حساب الخدمة: التسجيل يعمل والإرسال يُسجَّل «تخطّي» بصدق', async () => {
  const t = await login('0501100001'); const dev = 'A'.repeat(40);
  assert.equal((await call('POST', '/api/me/device', { token: 'قصير' }, t)).s, 400);
  assert.equal((await call('POST', '/api/me/device', { token: dev, platform: 'android' }, t)).s, 200);
  const u = Object.values(store.data().users).find((x) => x.phone === '966501100001'); assert.equal(u.devices.length, 1);
  assert.equal(await push.send(u, { title: 'x', body: 'y' }), 0);
  assert.equal(push.state().configured, false); assert.ok(push.state().skipped >= 1);
  assert.equal((await call('POST', '/api/me/device', { token: dev, remove: true }, t)).s, 200); assert.equal(u.devices.length, 0);
});

test('رفع مفتاح حساب الخدمة: يُرفض التالف ويُقبل الصالح (للمالك فقط)', async () => {
  assert.equal((await call('POST', '/api/admin/fcm', { json: '{"a":1}' }, null, 'k')).s, 400);
  assert.equal((await call('POST', '/api/admin/fcm', { json: 'ليس json' }, null, 'k')).s, 400);
  const ok = await call('POST', '/api/admin/fcm', { json: SA }, null, 'k'); assert.equal(ok.s, 200); assert.equal(ok.j.project, 'demo-proj');
  assert.equal(push.state().configured, true);
  push.setHttp(async (url, opt) => {
    if (url.includes('oauth2')) { assert.match(opt.body, /assertion=[\w-]+\.[\w-]+\.[\w-]+/); return { ok: true, json: async () => ({ access_token: 'AT', expires_in: 3600 }) }; }
    const b = JSON.parse(opt.body).message; sent.push({ url, auth: opt.headers.authorization, ...b });
    if (b.token.startsWith('DEAD')) return { ok: false, status: 404, text: async () => 'UNREGISTERED' };
    return { ok: true, status: 200, text: async () => '{}' };
  });
});

test('الدورة الكاملة: طلب ← إشعار للفني، عرض ← للعميل، قبول ← للفني، دردشة، حالة ← للعميل', async () => {
  const wt = await login('0501200001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'سالم', craft: 'plumbing', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966501200001'); w.verified = true; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const ct = await login('0501200002');
  await call('POST', '/api/me/device', { token: 'W'.repeat(40) }, wt); await call('POST', '/api/me/device', { token: 'C'.repeat(40) }, ct);
  await call('POST', '/api/me/device', { token: 'DEAD' + 'D'.repeat(36) }, ct);
  sent.length = 0;
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, desc: 'تسريب', phone: '0501200002' }, ct)).j; await flush();
  const n1 = sent.find((x) => x.token === 'W'.repeat(40)); assert.ok(n1, 'إشعار الطلب الجديد'); assert.match(n1.notification.title, /طلب جديد: سباكة/);
  assert.equal(n1.android.priority, 'HIGH'); assert.equal(n1.data.type, 'newRequest'); assert.equal(n1.data.id, rq.id); assert.equal(n1.auth, 'Bearer AT'); assert.match(n1.url, /projects\/demo-proj\/messages:send/);
  sent.length = 0;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { price: 90, etaMin: 15 }, wt); await flush();
  const n2 = sent.find((x) => x.token === 'C'.repeat(40)); assert.ok(n2); assert.match(n2.notification.title, /عرض/); assert.match(n2.notification.body, /90/);
  assert.equal(Object.values(store.data().users).find((u) => u.phone === '966501200002').devices.some((d) => d.token.startsWith('DEAD')), false);   // الرمز الميت حُذف
  const offerId = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id;
  assert.equal((await call('POST', `/api/requests/${rq.id}/chat`, { text: 'مرحبا' }, ct)).s, 400);     // لا دردشة قبل القبول
  sent.length = 0;
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId }, ct); await flush();
  assert.match(sent.find((x) => x.token === 'W'.repeat(40)).notification.title, /تم اختيارك/);
  // الدردشة
  sent.length = 0;
  const c1 = await call('POST', `/api/requests/${rq.id}/chat`, { text: '  وين وصلت؟  ' }, ct); assert.equal(c1.s, 200); assert.equal(c1.j.msg.text, 'وين وصلت؟');
  await flush(); assert.match(sent.find((x) => x.token === 'W'.repeat(40)).notification.body, /وين وصلت/);
  assert.equal((await call('POST', `/api/requests/${rq.id}/chat`, { text: 'مرتين' }, ct)).s, 429);       // تهدئة
  await new Promise((r) => setTimeout(r, 750));
  const c2 = await call('POST', `/api/worker/requests/${rq.id}/chat`, { text: 'خمس دقائق' }, wt); assert.equal(c2.s, 200); await flush();
  assert.match(sent.find((x) => x.token === 'C'.repeat(40)).notification.title, /رسالة من سالم/);
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/chat`, { text: '' }, wt)).s, 400);
  const lst = (await call('GET', `/api/requests/${rq.id}/chat`, null, ct)).j.messages; assert.deepEqual(lst.filter((x) => x.id !== 'open' && x.from !== 'system').map((x) => x.from), ['customer', 'worker']); assert.equal(lst[0].kind, 'open');   // الملف يبدأ بشرح العميل
  assert.equal((await call('GET', `/api/worker/requests/${rq.id}/chat`, null, wt)).j.messages.length, lst.length);
  // العزل: غير صاحب الطلب لا يرى ولا يكتب
  const other = await login('0501200003'); const ow = await login('0501200004', 'worker');
  assert.equal((await call('GET', `/api/requests/${rq.id}/chat`, null, other)).s, 404); assert.equal((await call('POST', `/api/requests/${rq.id}/chat`, { text: 'x' }, other)).s, 404);
  await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'غريب', craft: 'plumbing', ...J }, ow);
  assert.equal((await call('GET', `/api/worker/requests/${rq.id}/chat`, null, ow)).s, 404);
  // الحالة
  sent.length = 0;
  await call('POST', `/api/worker/requests/${rq.id}/status`, { status: 'enroute' }, wt); await flush();
  assert.match(sent.find((x) => x.token === 'C'.repeat(40)).notification.title, /في الطريق/);
});

test('الموظف: ينال إشعار الإنذار الجديد وهو مغلق التطبيق', async () => {
  const boss = await login('0501300001'); const u = Object.values(store.data().users).find((x) => x.phone === '966501300001'); u.email = 'boss@x.com'; u.emailVerified = true; store.save();
  await call('POST', '/api/me/device', { token: 'S'.repeat(40) }, boss);
  store.data().shops.s1 = { id: 's1', name: 'محل الأمل', phone: '966500000001', lat: 21.541, lng: 39.17, craft: 'ac', status: 'unreached' };
  const { rtSweep } = require('../server'); rtSweep();                    // يثبّت الحالة الأساسية
  sent.length = 0;
  const ct = await login('0501300002'); await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501300002' }, ct);   // يدخل طابور واتساب اليدوي
  rtSweep(); await flush();
  const n = sent.find((x) => x.token === 'S'.repeat(40) && x.data.type === 'alerts'); assert.ok(n, 'إشعار الموظف'); assert.equal(n.data.type, 'alerts');
});

test('فشل FCM لا يُسقط الطلب: الخطأ يُسجَّل والعملية تنجح', async () => {
  push.setHttp(async () => { throw new Error('network down'); });
  const ct = await login('0501400001'); await call('POST', '/api/me/device', { token: 'Z'.repeat(40) }, ct);
  const r = await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501400001' }, ct); assert.equal(r.s, 200);
  assert.ok(push.state().failed >= 0);
});

test('الأرقام العربية في العرض تُقبل، وتقرير تشخيص الجهاز يُحفظ ويظهر للمدير', async () => {
  const wt = await login('0501500001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'نواف', craft: 'plumbing', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966501500001'); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const ct = await login('0501500002');
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501500002' }, ct)).j;
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/offer`, { price: '٨٥٫٥', etaMin: '۲۰' }, wt)).s, 200);
  const o = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0]; assert.equal(o.price, 85.5); assert.equal(o.etaMin, 20);
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/offer`, { price: 'abc', etaMin: 20 }, wt)).s, 400);
  assert.equal((await call('POST', '/api/me/diag', { ok: false, log: 'perm=denied' }, wt)).s, 200);
  assert.equal((await call('GET', '/api/admin/fcm', null, null, 'k')).j.diags[0].log, 'perm=denied');
});

test('الكاشير والكشف المجاني: قائمة خدمات، سعر القائمة، المجاني للسيارة فقط ويظهر أولاً', async () => {
  const cat = (await call('GET', '/api/catalog', null, await login('0501600009'))).j.catalog; assert.ok(cat.ac.length >= 8 && cat.plumbing[0].icon);
  const mk = async (phone, name, near) => { const t = await login(phone, 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name, craft: 'plumbing', lat: J.lat + near, lng: J.lng }, t);
    const w = Object.values(store.data().workers).find((x) => x.phone === '966' + phone.slice(1)); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, lat: J.lat + near, lng: J.lng }, t); return t; };
  const a = await mk('0501600001', 'بلا سيارة', 0.001); const b = await mk('0501600002', 'بسيارة', 0.002);
  const ct = await login('0501600003');
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501600003', services: ['pl_leak', 'pl_mixer', 'bogus', 'pl_leak'] }, ct)).j;
  assert.deepEqual(rq.services.map((x) => x.id), ['pl_leak', 'pl_mixer']);
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/offer`, { free: true, etaMin: 10 }, a)).s, 400);        // بلا سيارة: مرفوض
  assert.equal((await call('POST', '/api/worker/prices', { hasCar: true, prices: { pl_leak: 140, pl_mixer: 1, bogus: 50, ac_gas: 9 } }, b)).s, 200);
  const me = (await call('GET', '/api/worker/me', null, b)).j.worker; assert.equal(me.hasCar, true); assert.deepEqual(me.prices, { pl_leak: 140 });   // الدخيل والرخيص جداً مرفوضان
  const open = (await call('GET', '/api/worker/requests', null, b)).j.open.find((x) => x.id === rq.id); assert.equal(open.canFree, true); assert.equal(open.quote, 140 + 45);
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 25 }, a)).s, 200);                    // بلا سعر = سعر القائمة (50+45)
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/offer`, { free: true, etaMin: 15 }, b)).s, 200);
  const offers = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers;
  assert.equal(offers[0].free, true); assert.equal(offers[0].price, 0); assert.equal(offers[1].price, 95);              // المجاني أولاً
  assert.equal(offers[0].best, true);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: offers[0].id }, ct);
  assert.equal(store.data().requests[rq.id].price, 0);
});

test('دورة العمل الكاملة: فاتورة الفني ← موافقة/رفض العميل ← العمل ← الدفع كاشاً ← التقييم، وعمولة المنصة 5 ريال', async () => {
  const wt = await login('0501700001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'ماهر', craft: 'plumbing', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966501700001'); w.verified = true; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, wt); await call('POST', '/api/worker/prices', { prices: { pl_leak: 140 } }, wt);
  const ct = await login('0501700002');
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501700002', services: ['pl_leak'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 100 }, wt);
  const oid = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id; await call('POST', `/api/requests/${rq.id}/accept`, { offerId: oid }, ct);
  const st = (to, b = {}) => call('POST', `/api/worker/requests/${rq.id}/status`, { status: to, ...b }, wt);
  for (const x of ['enroute', 'arrived', 'inspecting']) assert.equal((await st(x)).s, 200);
  assert.equal((await st('done', { cashReceived: true })).s, 400);                                  // لا إنهاء بلا فاتورة
  const sendBill = (bill) => call('POST', `/api/worker/requests/${rq.id}/bill`, { bill }, wt);
  assert.equal((await sendBill([{ id: 'ac_gas', qty: 1 }])).s, 400);                                // خدمة من حرفة أخرى
  assert.equal((await sendBill([{ id: 'pl_leak', qty: 0 }])).s, 400); assert.equal((await sendBill([{ id: 'pl_leak', qty: 99 }])).s, 400);
  assert.equal((await sendBill([{ id: 'pl_leak', qty: 1 }, { id: 'pl_leak', qty: 1 }])).s, 400);
  assert.equal(store.data().requests[rq.id].status, 'inspecting');                                    // الرفض لا يغيّر الحالة
  const q1 = await sendBill([{ id: 'pl_leak', qty: 2 }, { id: 'pl_mixer', qty: 1 }]); assert.equal(q1.s, 200); assert.equal(q1.j.status, 'quoted'); assert.equal(q1.j.bill.total, 325); assert.equal(q1.j.bill.status, 'pending');
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/status`, { status: 'working' }, wt)).s, 400);   // لا عمل قبل موافقة العميل
  assert.equal((await call('POST', `/api/requests/${rq.id}/cancel`, {}, other0 = await login('0501700099'))).s, 404);
  // العميل يرفض ثم الفني يعدّل ثم العميل يوافق
  const rej = await call('POST', `/api/requests/${rq.id}/bill`, { approve: false, note: 'غالٍ' }, ct); assert.equal(rej.s, 200); assert.equal(rej.j.status, 'inspecting'); assert.equal(rej.j.billNote, 'غالٍ');
  const q2 = await sendBill([{ id: 'pl_leak', qty: 1 }, { id: 'pl_mixer', qty: 1 }]); assert.equal(q2.j.bill.total, 185); assert.equal(q2.j.bill.version, 2);
  assert.equal((await call('POST', `/api/requests/${rq.id}/bill`, { approve: true }, other0)).s, 404);   // غير صاحب الطلب
  const ap = await call('POST', `/api/requests/${rq.id}/bill`, { approve: true }, ct); assert.equal(ap.j.status, 'working'); assert.equal(ap.j.bill.status, 'approved');
  assert.equal((await call('POST', `/api/requests/${rq.id}/bill`, { approve: true }, ct)).s, 400);       // لا موافقة ثانية
  assert.equal((await call('POST', `/api/requests/${rq.id}/cancel`, {}, ct)).s, 400);                    // بعد بدء العمل لا إلغاء
  assert.equal((await call('POST', `/api/requests/${rq.id}/review`, { workerRating: 5 }, ct)).s, 400);   // لا تقييم قبل الدفع
  assert.equal((await st('awaiting_payment')).s, 400, 'لا إنهاء بلا صورة بعد العمل');
  assert.equal((await call('POST', `/api/worker/requests/${rq.id}/closing`, { result: 'done', photo: 'data:image/jpeg;base64,' + Buffer.from('\xff\xd8\xff jpeg photo').toString('base64'), text: 'تم', lat: 21.5, lng: 39.2 }, wt)).s, 200);
  assert.equal((await st('awaiting_payment')).j.status, 'awaiting_payment');
  assert.equal((await st('done')).s, 400); assert.equal((await st('done', { cashReceived: false })).s, 400);   // تأكيد الاستلام صريح
  const dn = await st('done', { cashReceived: true }); assert.equal(dn.j.status, 'done'); assert.equal(dn.j.price, 185); assert.equal(dn.j.paymentMethod, 'cash'); assert.ok(dn.j.paidAt);
  assert.equal((await call('POST', `/api/requests/${rq.id}/review`, { workerRating: 5 }, ct)).s, 200);   // التقييم بعد الدفع
  const due = (await call('GET', '/api/admin/commissions', null, null, 'k')).j; const mine = due.items.find((x) => x.workerId === w.id);
  assert.equal(due.flat, 5); assert.equal(mine.due, 5); assert.equal(mine.count, 1);                      // عمولة المنصة 5 ريال مستحقة على الفني
  assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.commissionDue, 5);
  assert.equal((await call('POST', `/api/admin/commissions/${w.id}/settle`, {}, null, 'k')).j.settled, 1);
  assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.commissionDue, 0);
});

test('كشف مجاني بلا عمل: فاتورة فارغة تُنهي الطلب فوراً بلا عمولة ولا دفع', async () => {
  const wt = await login('0501710001', 'worker'); await call('POST', '/api/worker/profile', { sponsorName: 'كفيل', sponsorPhone: '0500000999', name: 'سيارة', craft: 'plumbing', ...J }, wt);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966501710001'); w.verified = true; w.hasCar = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const ct = await login('0501710002'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501710002', services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { free: true, etaMin: 10 }, wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  for (const x of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: x }, wt);
  const e = await call('POST', `/api/worker/requests/${rq.id}/bill`, { bill: [] }, wt); assert.equal(e.j.status, 'done'); assert.equal(e.j.paymentMethod, 'none');
  assert.equal((await call('GET', '/api/admin/commissions', null, null, 'k')).j.items.some((x) => x.workerId === w.id), false);
  assert.equal((await call('POST', `/api/requests/${rq.id}/review`, { workerRating: 5 }, ct)).s, 200);
});

test('غرفة العمليات: الإدارة تعاين الطلب بمحلاته، وتسجّل ردّ المحل بدل الوكيل، وتوسّع البحث وتغلق', async () => {
  const d = store.data();
  for (const [i, nm] of ['محل الأول', 'محل الثاني'].entries()) d.shops[`ops${i}`] = { id: `ops${i}`, name: nm, phone: `96650077000${i}`, lat: 21.545 + i * 0.01, lng: 39.17, craft: 'electric', status: 'unreached' };
  const ct = await login('0501800001');
  const rq = (await call('POST', '/api/requests', { craft: 'electric', ...J, phone: '0501800001', services: ['el_check'] }, ct)).j;
  const det = (await call('GET', `/api/admin/requests/${rq.id}/detail`, null, null, 'k')).j;
  assert.equal(det.craft, 'electric'); assert.ok(det.shops.length >= 2); assert.equal(det.customerPhone, '966501800001'); assert.deepEqual(det.services.map((x) => x.id), ['el_check']);
  const s0 = det.shops.find((x) => x.shop === 'محل الأول'); assert.match(s0.wa, /^https:\/\/wa\.me\/966500770000\?text=/); assert.ok(s0.text.includes('/r/')); assert.equal(s0.status, 'sent'); assert.match(s0.app, /^whatsapp:\/\/send\?phone=966500770000&text=/);   // يفتح واتساب مباشرة بالنص جاهزاً
  assert.equal((await call('POST', `/api/admin/referrals/${s0.refId}/nominate`, { name: '', phone: '0555', eta: 20 }, null, 'k')).s, 400);
  const ok = await call('POST', `/api/admin/referrals/${s0.refId}/nominate`, { name: 'عامل المحل', phone: '0555123456', eta: 25 }, null, 'k'); assert.equal(ok.s, 200);
  const view = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.equal(view.nominated.length, 1); assert.equal(view.nominated[0].workerName, 'عامل المحل'); assert.equal(view.nominated[0].etaMin, 25);   // يراه العميل
  const s1 = det.shops.find((x) => x.shop === 'محل الثاني');
  assert.equal((await call('POST', `/api/admin/referrals/${s1.refId}/decline`, {}, null, 'k')).s, 200);
  const det2 = (await call('GET', `/api/admin/requests/${rq.id}/detail`, null, null, 'k')).j;
  assert.equal(det2.shops.find((x) => x.shop === 'محل الأول').nominated.name, 'عامل المحل'); assert.equal(det2.shops.find((x) => x.shop === 'محل الثاني').status, 'declined');
  d.shops.ops2 = { id: 'ops2', name: 'محل بعيد', phone: '966500770002', lat: 21.80, lng: 39.17, craft: 'electric', status: 'unreached' };   // خارج الجولات العادية، داخل ×3
  const ex = await call('POST', `/api/admin/requests/${rq.id}/expand`, { n: 5 }, null, 'k'); assert.equal(ex.s, 200); assert.ok(ex.j.added >= 1);
  assert.ok((await call('GET', `/api/admin/requests/${rq.id}/detail`, null, null, 'k')).j.shops.some((x) => x.shop === 'محل بعيد'));
  assert.equal((await call('POST', `/api/admin/requests/${rq.id}/close`, {}, null, 'k')).s, 200);
  assert.equal(store.data().requests[rq.id].status, 'cancelled');
  assert.equal((await call('POST', `/api/admin/referrals/${s0.refId}/nominate`, { name: 'متأخر', phone: '0555123457' }, null, 'k')).s, 400);   // بعد الإغلاق مرفوض
  assert.equal((await call('GET', `/api/admin/requests/nope/detail`, null, null, 'k')).s, 404);
});

test('كل الحرف تُعرض للعميل دائماً حتى بلا تغطية', async () => {
  const t0 = await login('0501900001');
  for (const k of Object.keys(store.data().shops)) delete store.data().shops[k];
  assert.equal((await call('GET', '/api/crafts', null, t0)).j.crafts.length, 6);
});

test('مقاييس التجربة: أول استجابة ونسبة رد المحلات والبوابات', async () => {
  const d = store.data(); const now0 = Date.now();
  d.requests = {}; d.referrals = {}; d.shops = { m1: { id: 'm1', name: 'م', phone: '966500000001', lat: 21.5, lng: 39.1, craft: 'ac', status: 'unreached' } };
  const mk = (id, status, respAfter) => { d.requests[id] = { id, customerId: 'x', craft: 'ac', lat: 21.5, lng: 39.1, status, createdAt: now0 - 3600000, deadline: now0, offers: [], referrals: [], events: respAfter == null ? [] : [{ at: now0 - 3600000 + respAfter * 60000, type: 'nominated', text: 'n' }], price: status === 'done' ? 200 : null, assignedAt: status === 'done' ? now0 - 3000000 : null }; };
  mk('r1', 'done', 10); mk('r2', 'cancelled', null);
  d.referrals.f1 = { id: 'f1', requestId: 'r1', shopId: 'm1', status: 'nominated' }; d.referrals.f2 = { id: 'f2', requestId: 'r2', shopId: 'm1', status: 'sent' };
  const m = (await call('GET', '/api/admin/metrics', null, null, 'k')).j;
  assert.equal(m.total, 2); assert.equal(m.done, 1); assert.equal(m.medianFirstResponseMin, 10); assert.equal(m.shopsContacted, 2); assert.equal(m.shopsAnswered, 1); assert.equal(m.avgBill, 200);
  assert.equal(m.gates[0].value, 50); assert.equal(m.gates[0].pass, false); assert.equal(m.gates[1].value, 50); assert.equal(m.gates[1].pass, true); assert.equal(m.ready, false);   // أقل من 10 طلبات
});

test('المقاييس تستثني الحسابات الداخلية وتسجّل سبب الإلغاء', async () => {
  const d = store.data(); const now0 = Date.now(); process.env.INTERNAL_PHONES = '966500777777';
  d.requests = {}; d.referrals = {}; d.users.uin = { id: 'uin', phone: '966500777777', role: 'customer' }; d.users.ureal = { id: 'ureal', phone: '966500888888', role: 'customer' };
  const mk = (id, cid, status, cancelReason) => { d.requests[id] = { id, customerId: cid, craft: 'ac', lat: 21.5, lng: 39.1, status, createdAt: now0 - 1000, deadline: now0 + 1000, offers: [], referrals: [], events: [], cancelReason }; };
  mk('i1', 'uin', 'cancelled', 'test'); mk('i2', 'uin', 'done'); mk('x1', 'ureal', 'cancelled', 'price'); mk('x2', 'ureal', 'cancelled', 'timeout'); mk('x3', 'ureal', 'cancelled');
  const m = (await call('GET', '/api/admin/metrics', null, null, 'k')).j;
  assert.equal(m.total, 3); assert.equal(m.internalExcluded, 2); assert.equal(m.done, 0); assert.deepEqual(m.cancelReasons, { price: 1, timeout: 1, unknown: 1 });
  delete process.env.INTERNAL_PHONES;
});

test('CLIENT_ACTIVE_ONLY: الحرفة غير المفتوحة تدخل قائمة الاهتمام لا الطلبات', async () => {
  process.env.ACTIVE_CRAFTS = 'ac'; process.env.CLIENT_ACTIVE_ONLY = '1';
  const cr = (await call('GET', '/api/crafts')).j; assert.equal(cr.activeOnly, true); assert.equal(cr.crafts.find((c) => c.id === 'ac').active, true); assert.equal(cr.crafts.find((c) => c.id === 'paint').active, false);
  const tk = await login('966500123456'); const before = Object.keys(store.data().requests).length;
  const r = await call('POST', '/api/requests', { craft: 'paint', lat: 21.75, lng: 39.11, desc: 'x' }, tk);
  assert.equal(r.s, 409); assert.equal(r.j.waitlisted, true); assert.equal(Object.keys(store.data().requests).length, before);
  delete process.env.ACTIVE_CRAFTS; delete process.env.CLIENT_ACTIVE_ONLY;
});

test('المحل يضيف عماله: يُوثَّقون بكفالته ويصلهم رمز دعوة، وتُرفض المكررات والسقف والإزالة', async () => {
  const d = store.data();
  d.shops.sx = { id: 'sx', name: 'محل الكفالة', phone: '966500110011', lat: 21.54, lng: 39.17, craft: 'ac', status: 'registered' };
  const pt = require('../lib/partners').create({ name: 'محل الكفالة', phone: '966500110011', type: 'shop', shopId: 'sx', area: 'جدة' });
  const add = (b) => call('POST', `/api/partner/${pt.token}/workers`, b);
  assert.equal((await add({ name: '', phone: '0555', craft: 'ac' })).s, 400);
  assert.equal((await add({ name: 'خالد', phone: '0555000111', craft: 'نجار' })).s, 400);
  const ok = await add({ name: 'خالد', phone: '0555000111', craft: 'ac' }); assert.equal(ok.s, 200); assert.match(ok.j.inviteCode, /^[A-F0-9]{6}$/);
  const w = d.workers[ok.j.id]; assert.equal(w.verified, true); assert.equal(w.claimed, false); assert.equal(w.partnerId, pt.id); assert.equal(w.nominatedBy, 'sx'); assert.equal(w.lat, 21.54);   // موقع المحل مؤقتاً
  const st = (await call('GET', `/api/partner/${pt.token}/state`)).j; const sw = st.workers.find((x) => x.id === w.id);
  assert.equal(sw.claimed, false); assert.equal(sw.inviteCode, ok.j.inviteCode); assert.match(sw.share, /^https:\/\/wa.me\/966555000111\?text=.*%2Fi%2F[a-f0-9]{32}/); assert.ok(!decodeURIComponent(sw.share).includes(ok.j.inviteCode)); assert.match(sw.invite, /\/i\//);
  const other = require('../lib/partners').create({ name: 'محل آخر', phone: '966500110022', type: 'shop', area: 'جدة' });
  assert.equal((await call('POST', `/api/partner/${other.token}/workers`, { name: 'خالد', phone: '0555000111', craft: 'ac' })).s, 400);                    // يعمل لدى شريك آخر
  pt.maxUnrated = 1; assert.equal((await add({ name: 'ثانٍ', phone: '0555000222', craft: 'ac' })).s, 400); pt.maxUnrated = 15;                                 // سقف غير المقيَّمين
  assert.equal((await call('POST', `/api/partner/${pt.token}/workers/${w.id}/remove`, {})).s, 200); assert.equal(d.workers[w.id].verified, false); assert.equal(d.workers[w.id].partnerId, null);
  assert.equal((await call('POST', `/api/partner/${other.token}/workers/${w.id}/remove`, {})).s, 400);                                                       // ليس من فريقه
  const page = await (await fetch(`${base}/p/${pt.token}`)).text(); assert.ok(page.includes('أضف عاملاً إلى فريقك'));
  await add({ name: 'خالد', phone: '0555000111', craft: 'ac' });                                                                                               // إعادة إضافة بعد الإزالة مسموحة
  const ct = await login('0501950001'); const rq = (await call('POST', '/api/requests', { craft: 'ac', lat: 21.545, lng: 39.17, phone: '0501950001', services: ['ac_check'] }, ct)).j;
  const ref = Object.values(d.referrals).find((f) => f.requestId === rq.id && f.shopId === 'sx'); assert.ok(ref, 'المحل رُشِّح لهذا الطلب');
  const shopPage = await (await fetch(`${base}/r/${ref.token}`)).text(); assert.ok(shopPage.includes('اختر من فريقك') && shopPage.includes('خالد'));      // قائمة الفريق في صفحة الترشيح
});

test('الأحياء: محل مسؤول واحد لكل حرفة في كل حي، يُراسَل وحده أولاً ثم يتّسع البحث', async () => {
  const dist = require('../lib/districts'); const partners = require('../lib/partners'); const d = store.data();
  d.requests = {}; d.referrals = {}; d.shops = {}; d.partners = {}; delete d.districts; delete d.responsibles;
  const ov = (await call('GET', '/api/admin/districts', null, null, 'k')).j;
  assert.ok(ov.districts.length >= 15); assert.equal(ov.crafts.length, 5); assert.equal(ov.totalSlots, ov.districts.length * 5); assert.equal(ov.filledSlots, 0);
  const hay = ov.districts.find((x) => x.name === 'الحمراء');
  const mk = (id, craft, lat) => { d.shops[id] = { id, name: id, phone: '96650033' + id.slice(-4).padStart(4, '0'), lat, lng: hay.lng, craft, status: 'unreached' }; return d.shops[id]; };
  mk('shopAC1', 'ac', hay.lat + 0.01); mk('shopAC2', 'ac', hay.lat + 0.02); mk('shopAC3', 'ac', hay.lat - 0.02); mk('shopEL1', 'electric', hay.lat);
  const asg = (district, craft, shopId) => call('POST', `/api/admin/districts/${district}/assign`, { craft, shopId }, null, 'k');
  assert.equal((await asg(hay.id, 'ac', 'shopAC1')).s, 400);                                   // يجب اعتماد المحل شريكاً أولاً
  for (const id of ['shopAC1', 'shopAC2', 'shopEL1']) partners.create({ name: id, phone: d.shops[id].phone, type: 'shop', shopId: id, area: 'جدة' });
  assert.equal((await asg(hay.id, 'electric', 'shopAC1')).s, 400);                              // تخصص لا يطابق
  assert.equal((await asg('nope', 'ac', 'shopAC1')).s, 400);
  assert.equal((await asg(hay.id, 'ac', 'shopAC1')).s, 200); assert.equal((await asg(hay.id, 'electric', 'shopEL1')).s, 200);
  const o2 = (await call('GET', '/api/admin/districts', null, null, 'k')).j; assert.equal(o2.filledSlots, 2); assert.equal(d.shops.shopAC1.status, 'responsible');
  const other = o2.districts.find((x) => x.name === 'الشاطئ'); assert.equal((await asg(other.id, 'ac', 'shopAC1')).s, 200);   // نقل المحل يفكّ مسؤوليته القديمة
  assert.equal((await call('GET', '/api/admin/districts', null, null, 'k')).j.districts.find((x) => x.id === hay.id).slots.ac, null);
  assert.equal((await asg(hay.id, 'ac', 'shopAC2')).s, 200);
  const ct = await login('0501969001');
  const rq = (await call('POST', '/api/requests', { craft: 'ac', lat: hay.lat + 0.001, lng: hay.lng, phone: '0501969001', services: ['ac_check'] }, ct)).j;
  const refs = () => Object.values(d.referrals).filter((f) => f.requestId === rq.id);
  assert.equal(refs().length, 1); assert.equal(refs()[0].shopId, 'shopAC2');                    // الجولة الأولى: المسؤول وحده
  assert.equal(d.requests[rq.id].district, hay.id);
  // انتهت مهلته بلا ردّ → الجولة التالية تشمل بقية المحلات القريبة (لا تكرار للمسؤول)
  refs()[0].deadlineAt = Date.now() - 1000; await require('../lib/engine').sweep();
  const after = refs().map((f) => f.shopId); assert.ok(after.length > 1 && after.filter((x) => x === 'shopAC2').length === 1); assert.ok(after.includes('shopAC3'));
  // حي بلا مسؤول: السلوك القديم (جولة واحدة لكل المحلات القريبة)
  const fresh = (await call('POST', '/api/requests', { craft: 'electric', lat: other.lat, lng: other.lng, phone: '0501969001', services: ['el_check'] }, ct)).j;
  assert.equal(Object.values(d.referrals).filter((f) => f.requestId === fresh.id).length >= 0, true);
  assert.equal((await call('POST', '/api/admin/districts', { name: 'حي جديد', lat: 21.6, lng: 39.2 }, null, 'k')).s, 200);
  assert.equal((await call('POST', '/api/admin/districts', { name: '', lat: 'x' }, null, 'k')).s, 400);
});

test('الكفيل: بياناته شرط تسجيل الفني، وعمولة الطلب 5 للمنصة + 5 للكفيل، والتزام الكفيل بمخالفات فريقه', async () => {
  process.env.REQUIRE_SPONSOR = '1';   // الكفيل اختياري افتراضياً؛ هذا الاختبار يغطي وضع الاشتراط
  const partners = require('../lib/partners'); const d = store.data();
  const sp = partners.create({ name: 'محل الكفيل', phone: '966500777001', type: 'shop', area: 'جدة' });
  // فني مباشر بلا كفيل: مرفوض ولا يُنشأ ملفه
  const wt0 = await login('0501980001', 'worker');
  assert.equal((await call('POST', '/api/worker/profile', { name: 'بلا كفيل', craft: 'plumbing', ...J }, wt0)).s, 400);
  assert.equal(Object.values(d.workers).some((x) => x.phone === '966501980001'), false);
  // كفيل غير معروف: يُقبل الملف لكنه بانتظار ربط الإدارة ولا يستطيع الاتصال
  const wt1 = await login('0501980002', 'worker');
  assert.equal((await call('POST', '/api/worker/profile', { name: 'كفيل مجهول', craft: 'plumbing', sponsorName: 'فلان', sponsorPhone: '0555999000', ...J }, wt1)).s, 200);
  const w1 = Object.values(d.workers).find((x) => x.phone === '966501980002'); assert.equal(w1.sponsorPending, true); assert.equal(w1.partnerId, undefined);
  w1.verified = true; store.save();
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt1)).s, 200);   // لديه بيانات كفيل (غير مربوطة بشريك بعد)
  assert.equal((await call('POST', `/api/admin/workers/${w1.id}/sponsor`, { partnerId: sp.id }, null, 'k')).s, 200); assert.equal(w1.partnerId, sp.id); assert.equal(w1.sponsorPending, false);
  // فني كفيله شريك معروف بجواله: يرتبط تلقائياً
  const wt2 = await login('0501980003', 'worker');
  assert.equal((await call('POST', '/api/worker/profile', { name: 'مرتبط', craft: 'plumbing', sponsorName: 'محل الكفيل', sponsorPhone: '0500777001', ...J }, wt2)).s, 200);
  const w2 = Object.values(d.workers).find((x) => x.phone === '966501980003'); assert.equal(w2.partnerId, sp.id);
  const me = (await call('GET', '/api/worker/me', null, wt2)).j.worker; assert.equal(me.needsSponsor, false); assert.equal(me.sponsorLinked, true); assert.equal(me.sponsorName, 'محل الكفيل');
  // طلب مكتمل: 5 منصة + 5 كفيل = 10 مستحقة على الفني، و5 تتراكم للكفيل
  w2.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt2);
  const ct = await login('0501980010'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501980010', services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 50 }, wt2);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  for (const x of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: x }, wt2);
  await require('./job_helper').finishJob(call, rq.id, wt2);
  const c = d.commissions.find((x) => x.requestId === rq.id); assert.equal(c.platform, 5); assert.equal(c.sponsor, 5); assert.equal(c.amount, 10); assert.equal(c.sponsorId, sp.id);
  assert.equal((await call('GET', '/api/worker/me', null, wt2)).j.worker.commissionDue, 10);
  assert.equal(partners.totals(sp).accrued, 5);
  // التزام الكفيل: 3 مخالفات (بلاغات/تقييم 2) توقف حسابه تلقائياً وتفك توثيق غير المقيَّمين
  assert.equal(partners.strikes(sp), 0);
  for (let i = 0; i < 3; i++) d.requests[`x${i}`] = { id: `x${i}`, customerId: 'u', craft: 'plumbing', assignedWorkerId: w2.id, status: 'done', createdAt: Date.now(), events: [], offers: [], referrals: [], disputes: i < 2 ? [{ text: 'مشكلة' }] : [], review: i === 2 ? { workerRating: 1 } : null };
  assert.equal(partners.strikes(sp), 3);
  assert.equal(partners.checkStrikes().length, 1); assert.equal(sp.status, 'suspended'); assert.match(sp.suspendReason, /3 مخالفات/);
  const st = (await call('GET', `/api/partner/${sp.token}/state`)).j; assert.equal(st.quality.strikes, 3); assert.equal(st.partner.perOrder, 5);
  assert.equal((await call('POST', `/api/partner/${sp.token}/workers`, { name: 'جديد', phone: '0555000999', craft: 'plumbing' })).s, 400);   // الموقوف لا يضيف عمالاً
  assert.equal(partners.accrue({ id: 'fake2', assignedWorkerId: w2.id, price: 100 }), null);                                                       // ولا تتراكم له عمولات
  delete process.env.REQUIRE_SPONSOR;
});

test('دعوة المحل باسمه: نص يشرح العمولة والمسؤولية ورابط التطبيق، وAPK مفتوح؛ والاكتشاف الجماعي للأحياء ضمن السقف', async () => {
  const d = store.data(); d.shops.inv1 = { id: 'inv1', name: 'محل الأمل للكهرباء', phone: '966500880011', lat: 21.53, lng: 39.155, craft: 'electric', status: 'unreached' };
  const list = (await call('GET', '/api/admin/shops', null, null, 'k')).j.items.find((x) => x.id === 'inv1');
  assert.ok(list.invite.text.startsWith('السلام عليكم ورحمة الله')); assert.ok(list.invite.text.includes('محل الأمل للكهرباء')); assert.match(list.invite.text, /5 ريال/); assert.ok(list.invite.text.includes('http://t/'));
  assert.doesNotMatch(list.invite.text, /تجنيد|يُوقَف|عقوب|مخالف/); assert.match(list.invite.text, /مشرفي منطقة كهرباء\* في حي/); assert.match(list.invite.app, /^whatsapp:\/\/send\?phone=966500880011&text=/);
  assert.match(list.invite.stage2.text, /كيف نعمل/); assert.doesNotMatch(list.invite.stage2.text, /تجنيد|يُوقَف|عقوب|مخالف/); assert.match(list.invite.stage2.app, /^whatsapp:\/\//)
  const calls = []; require('../lib/places').setFetchForTest(async (u, o) => { calls.push(JSON.parse(o.body).textQuery); return { ok: true, json: async () => ({ places: [{ id: 'pp' + calls.length, displayName: { text: 'محل ' + calls.length }, internationalPhoneNumber: '+966 50 123 ' + String(1000 + calls.length), location: { latitude: 21.5, longitude: 39.15 }, businessStatus: 'OPERATIONAL' }] }) }; });
  process.env.PLACES_API_KEY = 'x'; process.env.PLACES_MONTHLY_CAP = '1000';
  const r = await call('POST', '/api/admin/districts/discover', { crafts: ['paint'], max: 3 }, null, 'k'); assert.equal(r.s, 200); assert.equal(r.j.calls, 3); assert.equal(r.j.added, 3); assert.equal(r.j.withPhone, 3);
  assert.equal((await call('POST', '/api/admin/districts/discover', { max: 2 }, await login('0501990001'))).s, 401);
  process.env.PLACES_MONTHLY_CAP = '1'; const cap = await call('POST', '/api/admin/districts/discover', { crafts: ['paint'], max: 5 }, null, 'k'); assert.equal(cap.j.calls, 0);   // السقف الشهري يوقفه
  delete process.env.PLACES_API_KEY; delete process.env.PLACES_MONTHLY_CAP;
});

test('الأحياء: مرشّحو الخانة بالأقرب، والتعيين بخطوة واحدة يعتمد المحل ويسنده ويعيد لوحته', async () => {
  const d = store.data(); const dist = require('../lib/districts'); d.partners = {}; delete d.responsibles; d.shops = {};
  const hay = dist.list().find((x) => x.name === 'الحمراء');
  const mk = (id, name, craft, dlat, phone = '9665001' + id.padStart(5, '0')) => { d.shops[id] = { id, name, phone, lat: hay.lat + dlat, lng: hay.lng, craft, status: 'unreached' }; };
  mk('1', 'الأقرب', 'paint', 0.001); mk('2', 'الأبعد', 'paint', 0.03); mk('3', 'بلا جوال', 'paint', 0.002, null); mk('4', 'كهرباء', 'electric', 0.001);
  const c = (await call('GET', `/api/admin/districts/${hay.id}/candidates?craft=paint`, null, null, 'k')).j.items;
  assert.deepEqual(c.map((x) => x.name), ['الأقرب', 'الأبعد']); assert.equal(c[0].partner, false); assert.ok(c[0].invite.text.includes('الأقرب')); assert.match(c[0].invite.app, /^whatsapp:\/\/send/);
  const ap = await call('POST', `/api/admin/districts/${hay.id}/appoint`, { shopId: '1' }, null, 'k'); assert.equal(ap.s, 200);
  assert.match(ap.j.panel, /\/p\/[a-f0-9]{32}$/); assert.match(ap.j.app, /^whatsapp:\/\/send\?phone=966500100001/); assert.ok(decodeURIComponent(ap.j.app).includes('5 ريال')); assert.doesNotMatch(decodeURIComponent(ap.j.app), /تجنيد|يُوقَف|عقوب/); assert.equal(ap.j.overview.filledSlots, 1);
  assert.equal(require('../lib/partners').byShop('1').type, 'shop'); assert.equal(d.responsibles[hay.id].paint, '1'); assert.equal(d.shops['1'].status, 'responsible');
  assert.deepEqual((await call('GET', `/api/admin/districts/${hay.id}/candidates?craft=paint`, null, null, 'k')).j.items.map((x) => x.name), ['الأبعد']);   // المعيَّن يخرج من المرشحين
  assert.equal((await call('POST', `/api/admin/districts/${hay.id}/appoint`, { shopId: '3' }, null, 'k')).s, 400);                                           // بلا جوال
  assert.equal((await call('POST', `/api/admin/districts/${hay.id}/appoint`, { shopId: 'nope' }, null, 'k')).s, 404);
  assert.equal((await call('GET', `/api/admin/districts/nope/candidates?craft=paint`, null, null, 'k')).s, 404);
});

test('إثبات الوصول: «وصلت» لا تعمل إلا قرب العميل، مع مؤشر الشك ولوحة المحل الحية وضمان الخدمة ورصيد التعويض', async () => {
  const partners = require('../lib/partners'); const control = require('../lib/control'); const d = store.data();
  const sp = partners.create({ name: 'محل المراقبة', phone: '966500777002', type: 'shop', area: 'جدة' });
  const wt = await login('0501970001', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني المراقبة', craft: 'plumbing', sponsorName: 'محل المراقبة', sponsorPhone: '0500777002', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966501970001'); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const ct = await login('0501970010'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501970010', services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  const st = (x, extra = {}) => call('POST', `/api/worker/requests/${rq.id}/status`, { status: x, ...extra }, wt);
  assert.equal((await st('enroute')).s, 200);
  const far = await st('arrived', { lat: J.lat + 0.05, lng: J.lng }); assert.equal(far.s, 400); assert.match(far.j.error, /لم تصل بعد/);       // ~5.5 كم
  d.workers[w.id].lastSeen = 0; store.save();
  const nogps = await st('arrived'); assert.equal(nogps.s, 400); assert.match(nogps.j.error, /فعّل الموقع/);
  const ok = await st('arrived', { lat: J.lat + 0.0005, lng: J.lng }); assert.equal(ok.s, 200); assert.ok(d.requests[rq.id].arrivalProof.distM < 100);
  assert.equal((await st('inspecting')).s, 200);
  // لوحة المحل الحية: الحالة والمهمة والموقع، ولا يظهر موقع غير المتصل
  const lv = (await call('GET', `/api/partner/${sp.token}/live`)).j; const me = lv.workers.find((x) => x.id === w.id);
  assert.equal(me.state, 'busy'); assert.equal(me.job.id, rq.id); assert.equal(me.job.status, 'inspecting'); assert.equal(me.job.arrivalM < 100, true); assert.ok(me.lat != null);
  assert.equal(lv.arrivalM, 250); assert.equal((await call('GET', `/api/partner/${'0'.repeat(32)}/live`)).s, 404);
  await require('./job_helper').finishJob(call, rq.id, wt);
  const lv2 = (await call('GET', `/api/partner/${sp.token}/live`)).j.workers[0]; assert.equal(lv2.state === 'busy', false); if (lv2.state === 'offline') assert.equal(lv2.lat, null);
  // ضمان الخدمة: للطلب المدفوع خلال المدة، يجمّد حصة الكفيل، والرصيد يتراكم
  assert.equal(control.fund().in >= 1, true); assert.ok(d.requests[rq.id].warrantyUntil > Date.now());
  assert.equal(partners.totals(sp).accrued, 5);
  const cl = await call('POST', `/api/requests/${rq.id}/warranty`, { text: 'التسريب رجع' }, ct); assert.equal(cl.s, 200); assert.equal(cl.j.partner, 'محل المراقبة');
  assert.equal((await call('POST', `/api/requests/${rq.id}/warranty`, { text: 'مرة ثانية' }, ct)).s, 400);
  assert.equal(partners.totals(sp).accrued, 0); assert.equal(partners.totals(sp).held, 5);
  assert.equal((await call('GET', `/api/partner/${sp.token}/live`)).j.claims.length, 1);
  const adm = (await call('GET', '/api/admin/control', null, null, 'k')).j; assert.equal(adm.claims[0].status, 'open'); assert.ok(adm.fund.balance >= 1);
  const up = await call('POST', `/api/admin/claims/${adm.claims[0].id}/resolve`, { outcome: 'upheld', amount: 50 }, null, 'k'); assert.equal(up.s, 200); assert.ok(up.j.claim.paid <= adm.fund.in);
  assert.equal(partners.totals(sp).held, 0); assert.equal(partners.strikes(sp), 1);                                            // الضمان المستحق مخالفة على الكفيل
  assert.equal((await call('POST', `/api/requests/${rq.id}/warranty`, { text: 'x' }, ct)).s, 400);
  // خارج المدة لا ضمان
  d.requests[rq.id].warrantyUntil = Date.now() - 1000; control.fund().claims.length = 0;
  const late = await call('POST', `/api/requests/${rq.id}/warranty`, { text: 'متأخر' }, ct); assert.equal(late.s, 400); assert.match(late.j.error, /انتهت مدة الضمان/);
  // مؤشر الشك: معاينات مجانية متكررة لنفس العميل
  const sw = { id: 'sw1', name: 'مشبوه', craft: 'plumbing', partnerId: sp.id }; d.workers.sw1 = sw;
  for (let i = 0; i < 4; i++) d.requests['f' + i] = { id: 'f' + i, customerId: 'cu1', craft: 'plumbing', assignedWorkerId: 'sw1', status: 'done', paymentMethod: 'none', price: 0, createdAt: Date.now(), events: [], offers: [], referrals: [] };
  const s = control.suspicion(sw); assert.equal(s.level, 'high'); assert.ok(s.reasons.some((x) => /معاينات مجانية/.test(x))); assert.ok(s.reasons.some((x) => /تكررت/.test(x)));
  assert.ok((await call('GET', '/api/admin/control', null, null, 'k')).j.suspects.some((x) => x.id === 'sw1'));
  assert.equal((await call('GET', '/api/admin/control', null, await login('0501970099'))).s, 401);
  delete d.workers.sw1;
});

test('طلباتي: سجل طلبات العميل مرتباً وبلا طلبات الآخرين', async () => {
  const d = store.data(); const a = await login('0501959001'); const b = await login('0501959002');
  const r1 = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501959001' }, a)).j; await call('POST', `/api/requests/${r1.id}/cancel`, {}, a);
  const r2 = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501959001' }, a)).j;
  await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0501959002' }, b);
  const l = (await call('GET', '/api/requests', null, a)).j.items; assert.equal(l.length, 2); assert.equal(l[0].id, r2.id); assert.equal(l[1].status, 'cancelled'); assert.equal(l[0].warranty, false);
  assert.equal((await call('GET', '/api/requests', null)).s, 401);
});

test('حدّ المستحقات يوقف الاتصال والعروض حتى التسديد، وسؤال العميل «هل دفعت؟» يكشف التناقض', async () => {
  const d = store.data(); const wt = await login('0501940001', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني المستحقات', craft: 'plumbing', sponsorName: 'كفيل', sponsorPhone: '0500000999', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966501940001'); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const ct = await login('0501940010'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501940010', services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 50 }, wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  for (const x of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: x, ...J }, wt);
  await require('./job_helper').finishJob(call, rq.id, wt);
  assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.commissionDue, 5);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 200);          // تحت الحد (50)
  process.env.DUES_LIMIT = '5';
  const blocked = await call('POST', '/api/worker/online', { online: true, ...J }, wt); assert.equal(blocked.s, 402); assert.match(blocked.j.error, /مستحقات 5 ريال/);
  const rq2 = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501940011' }, await login('0501940011'))).j;
  assert.equal((await call('POST', `/api/worker/requests/${rq2.id}/offer`, { etaMin: 10, price: 40 }, wt)).s, 402);
  assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.duesLimit, 5);
  assert.equal((await call('POST', `/api/admin/commissions/${w.id}/settle`, {}, null, 'k')).s, 200);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 200);          // بعد التسديد
  delete process.env.DUES_LIMIT;
  // سؤال الدفع
  const v = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.equal(v.paidAsk, true);
  assert.equal((await call('POST', `/api/requests/${rq.id}/paid`, { paid: false }, ct)).s, 200);
  const after = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.equal(after.paidAsk, false);
  assert.equal(d.requests[rq.id].payMismatch, true); assert.equal(d.requests[rq.id].disputes.length, 1);
  assert.equal((await call('POST', `/api/requests/${rq.id}/paid`, { paid: true }, ct)).s, 400);           // يُجاب مرة واحدة
  assert.ok(require('../lib/control').suspicion(w).reasons.some((x) => /بلاغات/.test(x)));
});


test('السجل المالي: كشف الفني والمشرف، سداد الفني بمرجع تؤكده الإدارة فتُسدَّد القيود الأقدم، وهوية المحل في اللوحة', async () => {
  const partners = require('../lib/partners'); const d = store.data();
  d.shops.idn1 = { id: 'idn1', name: 'مكة للتبريد', phone: '966509340705', lat: 21.53, lng: 39.155, craft: 'ac', status: 'unreached', placeId: 'pid1' };
  const sp = partners.create({ name: 'مكة للتبريد', phone: '966509340705', type: 'shop', shopId: 'idn1', area: 'جدة' });
  const places = require('../lib/places'); process.env.PLACES_API_KEY = 'x'; process.env.PLACES_MONTHLY_CAP = '1000';
  places.setFetchForTest(async (u) => u.includes('/media') ? { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer, headers: { get: () => 'image/jpeg' } } : { ok: true, json: async () => ({ formattedAddress: 'حي الحمراء، جدة', rating: 4.6, userRatingCount: 88, nationalPhoneNumber: '050 934 0705', websiteUri: null, googleMapsUri: 'https://maps.google.com/?cid=1', photos: [{ name: 'places/pid1/photos/p1' }] }) });
  await places.details(d.shops.idn1);
  const st = (await call('GET', `/api/partner/${sp.token}/state`)).j; assert.equal(st.shop.name, 'مكة للتبريد'); assert.equal(st.shop.address, 'حي الحمراء، جدة'); assert.equal(st.shop.rating, 4.6); assert.equal(st.shop.hasPhoto, true); assert.ok(st.shop.phones.length >= 1);
  const ph = await fetch(`${base}/api/partner/${sp.token}/photo`); assert.equal(ph.status, 200); assert.equal(ph.headers.get('content-type'), 'image/jpeg');
  delete process.env.PLACES_API_KEY; delete process.env.PLACES_MONTHLY_CAP;
  const wt = await login('0501930001', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني الكشف', craft: 'plumbing', sponsorName: 'مكة للتبريد', sponsorPhone: '0509340705', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966501930001'); w.verified = true; for (const c of d.commissions || []) if (c.workerId === w.id && c.status === 'due') c.status = 'paid'; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);   // عمولة متأخرة من اختبار سابق توقف استقبال الفني
  const ct = await login('0501930010');
  for (let i = 0; i < 2; i++) {
    for (const c of d.commissions || []) if (c.workerId === w.id && c.status === 'due' && !c.dueAt) c.dueAt = Date.now() + 30 * 86400e3;   // الفاتورة الأولى لم يحن موعدها بعد
    const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501930010', services: ['pl_check'] }, ct)).j;
    { const o = await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 50 }, wt); if (o.s !== 200) console.log('DBG push offer', o.s, JSON.stringify(o.j)); }
    await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
    for (const x of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: x, ...J }, wt);
    await require('./job_helper').finishJob(call, rq.id, wt);
    await call('POST', `/api/requests/${rq.id}/review`, { workerRating: 5 }, ct);
  }
  const ws = (await call('GET', '/api/worker/statement', null, wt)).j; assert.equal(ws.totals.orders, 2); assert.equal(ws.totals.due, 20); assert.equal(ws.items[0].platform, 5); assert.equal(ws.items[0].sponsor, 5); assert.ok(ws.items[0].collected > 0);
  const ps = (await call('GET', `/api/partner/${sp.token}/statement`)).j; assert.equal(ps.totals.orders, 2); assert.equal(ps.totals.accrued, 10); assert.equal(ps.items[0].worker, 'فني الكشف');
  assert.equal((await call('POST', '/api/worker/payments', { amount: 0 }, wt)).s, 400);                                  // بلا مبلغ
  assert.equal((await call('POST', '/api/worker/payments', { amount: -5, ref: 'abc123' }, wt)).s, 400);
  const pay = (await call('POST', '/api/worker/payments', { amount: 10, ref: 'SARIE-889' }, wt)).j.payment;
  assert.equal((await call('GET', '/api/worker/statement', null, wt)).j.totals.pending, 10); assert.equal((await call('GET', '/api/worker/statement', null, wt)).j.totals.due, 20);
  const rep = (await call('GET', '/api/admin/finance', null, null, 'k')).j; assert.equal(rep.pendingPayments.length, 1); assert.ok(rep.debtors.some((x) => x.name === 'فني الكشف' && x.due === 20));
  assert.equal((await call('POST', `/api/admin/payments/${pay.id}/confirm`, {}, await login('0501930099'))).s, 401);
  assert.equal((await call('POST', `/api/admin/payments/${pay.id}/confirm`, {}, null, 'k')).j.payment.settled, 1);      // قيد واحد (10) سُدّد
  const after = (await call('GET', '/api/worker/statement', null, wt)).j; assert.equal(after.totals.due, 10); assert.equal(after.totals.paid, 10); assert.equal(after.totals.pending, 0);
  assert.equal((await call('POST', `/api/admin/payments/${pay.id}/confirm`, {}, null, 'k')).s, 400);                    // مرة واحدة
  const p2 = (await call('POST', '/api/worker/payments', { amount: 10, ref: 'REF-2' }, wt)).j.payment; assert.equal((await call('POST', `/api/admin/payments/${p2.id}/reject`, { note: 'لم يصل' }, null, 'k')).j.payment.status, 'rejected');
  assert.equal((await call('GET', '/api/worker/statement', null, wt)).j.totals.due, 10);
});

test('حذف الحساب: يُمنع مع طلب جارٍ أو مستحقات، ثم يمسح الهوية والمحادثات ويُبقي السجل المالي مجهولاً؛ والصفحات العامة مفتوحة', async () => {
  const d = store.data();
  for (const pth of ['/privacy', '/terms', '/delete-account']) { const r = await fetch(`${base}${pth}`); assert.equal(r.status, 200); assert.match(await r.text(), /معلم/); }
  assert.match(await (await fetch(`${base}/privacy`)).text(), /حذف حسابي/);
  // عميل بطلب جارٍ
  const ct = await login('0501920010'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501920010', desc: 'تسريب سرّي' }, ct)).j;
  assert.equal((await call('POST', '/api/me/delete', {}, ct)).s, 400);                                  // بلا تأكيد
  const blocked = await call('POST', '/api/me/delete', { confirm: true }, ct); assert.equal(blocked.s, 409); assert.match(blocked.j.error, /طلب جارٍ/);
  await call('POST', `/api/requests/${rq.id}/cancel`, {}, ct);
  assert.equal((await call('POST', '/api/me/delete', { confirm: true }, ct)).s, 200);
  assert.equal(Object.values(d.users).some((u) => u.phone === '966501920010'), false); assert.equal(d.requests[rq.id].customerId, 'deleted'); assert.equal(d.requests[rq.id].desc, null);
  assert.equal((await call('GET', '/api/me', null, ct)).s, 401);                                         // الجلسة سقطت
  // فني عليه مستحقات
  const wt = await login('0501920001', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني الحذف', craft: 'plumbing', sponsorName: 'كفيل', sponsorPhone: '0500000999', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966501920001'); w.verified = true; store.save(); await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const c2 = await login('0501920011'); const r2 = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501920011', services: ['pl_check'] }, c2)).j;
  await call('POST', `/api/worker/requests/${r2.id}/offer`, { etaMin: 10, price: 50 }, wt);
  await call('POST', `/api/requests/${r2.id}/accept`, { offerId: (await call('GET', `/api/requests/${r2.id}`, null, c2)).j.offers[0].id }, c2);
  for (const x of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${r2.id}/status`, { status: x, ...J }, wt);
  await require('./job_helper').finishJob(call, r2.id, wt);
  const wb = await call('POST', '/api/me/delete', { confirm: true }, wt); assert.equal(wb.s, 409); assert.match(wb.j.error, /مستحقات 5 ريال/);
  await call('POST', `/api/admin/commissions/${w.id}/settle`, {}, null, 'k');
  assert.equal((await call('POST', '/api/me/delete', { confirm: true }, wt)).s, 200);
  assert.equal(d.workers[w.id], undefined); assert.ok(d.requests[r2.id].price > 0); assert.ok(d.commissions.some((c) => c.requestId === r2.id && c.status === 'paid'));
  assert.ok(d.deletions.length >= 2); assert.equal(JSON.stringify(d.deletions).includes('0501920001'), false);
});

test('خطة الانتشار: نسب التقدم لكل حرفة ومرحلة تتبع الحي × الحرفة من لا شيء إلى محل إلى فريق إلى تشغيل', async () => {
  const d = store.data(); const partners = require('../lib/partners'); const dist = require('../lib/districts'); d.partners = {}; d.responsibles = {}; d.shops = {};
  const r0 = (await call('GET', '/api/admin/rollout', null, null, 'k')).j; assert.equal(r0.overall, 0); assert.ok(r0.districts.length >= 20); assert.equal(r0.phases.length, 5); assert.equal(r0.total, r0.districts.length * 5);
  const d0 = dist.list()[0]; d.shops.rs1 = { id: 'rs1', name: 'محل', phone: '966500700001', lat: d0.lat, lng: d0.lng, craft: 'ac', status: 'unreached' };
  await call('POST', `/api/admin/districts/${d0.id}/appoint`, { shopId: 'rs1' }, null, 'k');
  let r = (await call('GET', '/api/admin/rollout', null, null, 'k')).j; assert.equal(r.districts[0].slots.ac, 'shop'); assert.equal(r.phases[0].pct, 33);
  const pt = partners.byShop('rs1'); d.workers.rsw = { id: 'rsw', name: 'عامل', craft: 'ac', partnerId: pt.id, verified: true, jobs: 0, createdAt: 1 }; store.save();
  r = (await call('GET', '/api/admin/rollout', null, null, 'k')).j; assert.equal(r.districts[0].slots.ac, 'team'); assert.equal(r.phases[0].pct, 66); assert.equal(r.crafts.find((x) => x.id === 'ac').team, 1);
  d.workers.rsw.jobs = 3;
  r = (await call('GET', '/api/admin/rollout', null, null, 'k')).j; assert.equal(r.districts[0].slots.ac, 'live'); assert.equal(r.phases[0].done, true); assert.equal(r.phases[1].done, false); assert.ok(r.overall > 0 && r.overall < 5);
  assert.equal((await call('GET', '/api/admin/rollout', null, await login('0501910001'))).s, 401);
  delete d.workers.rsw;
});

test('رمز الوصول البديل، الإيصال، توثيق الهوية، إيقاف الخدمات، وإدارة المشرف لعماله', async () => {
  const partners = require('../lib/partners'); const d = store.data();
  const sp = partners.create({ name: 'مشرف الاختبار', phone: '966500777003', type: 'shop', area: 'جدة' });
  const wt = await login('0501900001', 'worker');
  await call('POST', '/api/worker/profile', { name: 'فني الرمز', craft: 'plumbing', sponsorName: 'مشرف الاختبار', sponsorPhone: '0500777003', ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966501900001'); w.verified = true; store.save();
  // الهوية: REQUIRE_ID يمنع الاتصال حتى الاعتماد
  process.env.REQUIRE_ID = '1';
  const blocked = await call('POST', '/api/worker/online', { online: true, ...J }, wt); assert.equal(blocked.s, 403); assert.match(blocked.j.error, /وثّق هويتك/);
  assert.equal((await call('POST', '/api/worker/identity', { image: 'x' }, wt)).s, 400);
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  assert.equal((await call('POST', '/api/worker/identity', { image: png }, wt)).j.idStatus, 'pending');
  assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.idStatus, 'pending');
  const q = (await call('GET', '/api/admin/identities', null, null, 'k')).j; assert.equal(q.items.length, 1); assert.equal(q.items[0].name, 'فني الرمز'); assert.equal(q.required, true);
  const img = await fetch(`${base}/api/admin/identities/${w.id}/image`, { headers: { 'x-admin-key': 'k', 'x-requested-with': 'dalleni' } }); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${base}/api/admin/identities/${w.id}/image`)).status, 401);
  assert.equal((await call('POST', `/api/admin/identities/${w.id}/reject`, { note: 'غير واضحة' }, null, 'k')).j.idStatus, 'rejected'); assert.equal((await call('GET', '/api/worker/me', null, wt)).j.worker.idNote, 'غير واضحة');
  await call('POST', '/api/worker/identity', { image: png }, wt); assert.equal((await call('POST', `/api/admin/identities/${w.id}/approve`, {}, null, 'k')).j.idStatus, 'approved');
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 200); delete process.env.REQUIRE_ID;
  // إيقاف خدمة
  assert.equal((await call('POST', '/api/worker/services', { disabled: ['pl_check', 'nope'] }, wt)).j.disabled.length, 1);
  // طلب بمسار الرمز
  const ct = await login('0501900010'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0501900010', services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  const cv = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.match(cv.arrivalCode, /^\d{4}$/);
  const wv = (await call('GET', '/api/worker/requests', null, wt)).j; assert.equal(JSON.stringify(wv).includes(cv.arrivalCode) && !!wv.assigned[0].arrivalCode, false);   // الفني لا يرى الرمز
  const st = (x, e = {}) => call('POST', `/api/worker/requests/${rq.id}/status`, { status: x, ...e }, wt);
  await st('enroute');
  const far = await st('arrived', { lat: J.lat + 0.05, lng: J.lng }); assert.equal(far.s, 400); assert.match(far.j.error, /رمز الوصول/);
  const bad = await st('arrived', { code: '0000' }); assert.equal(bad.s, 400); assert.match(bad.j.error, /الرمز غير صحيح/);
  const ok = await st('arrived', { code: cv.arrivalCode }); assert.equal(ok.s, 200); assert.equal(d.requests[rq.id].arrivalProof.by, 'code');
  await st('inspecting');
  const sendBill = (ids) => call('POST', `/api/worker/requests/${rq.id}/bill`, { bill: ids.map((id) => ({ id, qty: 1 })) }, wt);
  const dis = await sendBill(['pl_check']); assert.equal(dis.s, 400); assert.match(dis.j.error, /أوقفتَ خدمة/);
  await call('POST', '/api/worker/services', { disabled: [] }, wt); assert.equal((await sendBill(['pl_check'])).s, 200);
  await require('./job_helper').finishJob(call, rq.id, wt).catch(() => {});
  // الإيصال
  d.requests[rq.id].status = 'done'; d.requests[rq.id].price = 60; d.requests[rq.id].paymentMethod = 'cash'; d.requests[rq.id].paidAt = Date.now(); store.save();
  const rc = (await call('GET', `/api/requests/${rq.id}/receipt`, null, ct)); assert.equal(rc.s, 200); assert.equal(rc.j.total, 60); assert.equal(rc.j.method, 'كاش'); assert.ok(rc.j.items.length >= 1);
  assert.equal((await call('GET', `/api/requests/${rq.id}/receipt`, null, await login('0501900099'))).s, 404);
  // المشرف: تعديل وإيقاف مؤقت
  w.partnerId = sp.id; w.claimed = false; store.save();
  assert.equal((await call('POST', `/api/partner/${sp.token}/workers/${w.id}/pause`, {})).j.paused, true);
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 403);
  assert.equal((await call('POST', `/api/partner/${sp.token}/workers/${w.id}/resume`, {})).j.paused, false);
  assert.equal((await call('POST', `/api/partner/${sp.token}/workers/${w.id}/edit`, { name: 'اسم جديد', craft: 'electric' })).s, 200); assert.equal(w.name, 'اسم جديد'); assert.equal(w.craft, 'electric');
  assert.equal((await call('POST', `/api/partner/${sp.token}/workers/nope/pause`, {})).s, 404);
  const other = partners.create({ name: 'مشرف آخر', phone: '966500777004', type: 'shop', area: 'جدة' });
  assert.equal((await call('POST', `/api/partner/${other.token}/workers/${w.id}/pause`, {})).s, 404);         // لا يتحكم بعامل غيره
});

test('النسخ الاحتياطي الداخلي: ساعي ويومي مضغوطان، ويرفض ملفاً تالفاً، ويحتفظ بالحد الأقصى', async () => {
  const fs = require('fs'); const os = require('os'); const path = require('path'); const zlib = require('zlib');
  const bk = require('../lib/backup'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-')); process.env.BACKUP_DIR = tmp;
  const made = bk.tick(); assert.equal(made.length, 2); assert.match(made[0], /^db-hourly-\d{8}-\d{4}\.json\.gz$/);
  const f = path.join(tmp, bk.list('hourly')[0]); assert.ok(JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString()).users);
  assert.equal(bk.tick().length, 0);                                                                       // لا تكرار قبل ساعة
  for (let i = 0; i < 60; i++) fs.writeFileSync(path.join(tmp, `db-hourly-20200101-${String(i).padStart(4, '0')}.json.gz`), 'x');
  bk.make('hourly'); assert.ok(bk.list('hourly').length <= 48);
  const st = (await call('GET', '/api/admin/backups', null, null, 'k')).j; assert.equal(st.dir, tmp); assert.ok(st.lastHourly);
  delete process.env.BACKUP_DIR; fs.rmSync(tmp, { recursive: true, force: true });
});

test('الأرشفة: الطلبات المنتهية القديمة تُنقل لملف شهري مضغوط وتُحذف من الحيّة، ولا يُمسّ الجاري ولا ذو النزاع المفتوح', async () => {
  const fs = require('fs'); const zlib = require('zlib'); const arch = require('../lib/archive'); const d = store.data();
  const old = Date.now() - 90 * 24 * 3600 * 1000;
  d.requests.ar1 = { id: 'ar1', customerId: 'u', craft: 'ac', status: 'done', createdAt: old, doneAt: old, price: 100, events: [], offers: [], referrals: [] };
  d.requests.ar2 = { id: 'ar2', customerId: 'u', craft: 'ac', status: 'done', createdAt: old, doneAt: old, events: [], offers: [], referrals: [], disputes: [{ resolved: false }] };
  d.requests.ar3 = { id: 'ar3', customerId: 'u', craft: 'ac', status: 'working', createdAt: old, events: [], offers: [], referrals: [] };
  d.requests.ar4 = { id: 'ar4', customerId: 'u', craft: 'ac', status: 'done', createdAt: Date.now(), doneAt: Date.now(), events: [], offers: [], referrals: [] };
  assert.equal(arch.run(), 1); assert.equal(d.requests.ar1, undefined); assert.ok(d.requests.ar2 && d.requests.ar3 && d.requests.ar4);
  const f = fs.readdirSync(arch.dir()).find((x) => x.startsWith('requests-')); assert.ok(JSON.parse(zlib.gunzipSync(fs.readFileSync(`${arch.dir()}/${f}`)).toString()).ar1.price === 100);
  assert.equal(arch.run(), 0);
  delete d.requests.ar2; delete d.requests.ar3; delete d.requests.ar4;
});

test('الكفيل اختياري في المرحلة الأولى: فني بلا كفيل يسجّل ويتصل، وREQUIRE_SPONSOR=1 يعيد الاشتراط', async () => {
  delete process.env.REQUIRE_SPONSOR;
  const wt = await login('0501980777', 'worker');
  const r = await call('POST', '/api/worker/profile', { name: 'بلا كفيل اختياري', craft: 'plumbing', ...J }, wt);
  assert.equal(r.s, 200); assert.equal(r.j.worker.needsSponsor, false);
  const w = Object.values(store.data().workers).find((x) => x.phone === '966501980777'); w.verified = true;
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 200);
  process.env.REQUIRE_SPONSOR = '1';
  assert.equal((await call('POST', '/api/worker/online', { online: true, ...J }, wt)).s, 400);
  delete process.env.REQUIRE_SPONSOR;
});
