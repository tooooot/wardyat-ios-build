process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-part-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', JOIN_LIMIT: '100' });
const { server } = require('../server'); const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
let P, panel, code; const reg = (name, phone, extra = {}) => call('POST', '/api/join', { name, phone, craft: 'ac', ...J, sponsorName: 'كفيل', sponsorPhone: '0500000999', ...extra });

test('الإدارة تنشئ شريكاً: رابط تجنيد ولوحة برمز سري، ولا تكرار', async () => {
  const a = await call('POST', '/api/admin/partners', { name: 'مؤسسة النور', phone: '0555000001', area: 'شمال جدة' }, null, 'k');
  assert.equal(a.s, 200); P = a.j; code = a.j.code; panel = a.j.panel.split('/p/')[1];
  assert.match(a.j.recruit, new RegExp(`/join\\?p=${code}`)); assert.match(panel, /^[a-f0-9]{32}$/);
  assert.equal((await call('POST', '/api/admin/partners', { name: 'مكرر', phone: '0555000001' }, null, 'k')).s, 409);
  assert.equal((await fetch(`${base}/p/${panel}`)).status, 200); assert.equal((await fetch(`${base}/p/${'0'.repeat(32)}`)).status, 404);
  const html = await (await fetch(`${base}/p/${panel}`)).text(); assert.match(html, /لوحة المحل/);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]; assert.doesNotThrow(() => new Function(script));   // سكربت اللوحة سليم نحوياً
  assert.equal((await call('GET', `/api/partner/${'0'.repeat(32)}/state`)).s, 404);
});

test('تسجيل فني برمز الشريك: ينتسب ويبقى بانتظار موافقته ولا يظهر على الخريطة', async () => {
  assert.equal((await reg('عادل', '0555111001', { partner: 'ZZZZZZ' })).s, 400);
  const r = await reg('عادل', '0555111001', { partner: code.toLowerCase() }); assert.equal(r.s, 200); assert.equal(r.j.partner, 'مؤسسة النور');
  const st = (await call('GET', `/api/partner/${panel}/state`)).j; assert.equal(st.stats.pending, 1); assert.equal(st.workers[0].name, 'عادل');
  assert.equal((await call('GET', `/api/coverage?lat=21.54&lng=39.17&craft=ac`)).j.technicians.length, 0);
  const gone = await fetch(`${base}/join?p=${code}`, { redirect: 'manual' }); assert.equal(gone.status, 302); assert.equal(gone.headers.get('location'), '/');
});

test('موافقة الشريك توثّق العامل وتظهر شارة الشريك، والرفض يفكّ الانتساب', async () => {
  const wid = (await call('GET', `/api/partner/${panel}/state`)).j.workers[0].id;
  assert.equal((await call('POST', `/api/partner/${panel}/workers/${wid}/approve`, {})).s, 200);
  const cov = (await call('GET', `/api/coverage?lat=21.54&lng=39.17&craft=ac`)).j; assert.equal(cov.technicians[0].verified, true); assert.equal(cov.technicians[0].shopName, 'مؤسسة النور');
  assert.equal((await reg('منتحل', '0555111002', {})).s, 200);
  const w2 = Object.values(store.data().workers).find((x) => x.phone === '966555111002');
  assert.equal((await call('POST', `/api/partner/${panel}/workers/${w2.id}/approve`, {})).s, 400);   // ليس من فريقه
  await reg('رفيق', '0555111003', { partner: code }); const w3 = Object.values(store.data().workers).find((x) => x.phone === '966555111003');
  assert.equal((await call('POST', `/api/partner/${panel}/workers/${w3.id}/reject`, {})).s, 200); assert.equal(store.data().workers[w3.id].partnerId, null);
  assert.equal((await call('POST', `/api/partner/${panel}/workers/${wid}/reject`, {})).s, 400);       // لا يُرفض موثّق
});

test('سقف العمال غير المقيَّمين يمنع الكفالة الزائدة', async () => {
  store.data().partners[P.id].maxUnrated = 2;
  const ids = [];
  for (const [n, ph] of [['س1', '0555222001'], ['س2', '0555222002'], ['س3', '0555222003']]) { await reg(n, ph, { partner: code }); ids.push(Object.values(store.data().workers).find((x) => x.phone === '966' + ph.slice(1)).id); }
  assert.equal((await call('POST', `/api/partner/${panel}/workers/${ids[0]}/approve`, {})).s, 200);   // 2 مع عادل
  const r = await call('POST', `/api/partner/${panel}/workers/${ids[1]}/approve`, {}); assert.equal(r.s, 400); assert.match(r.j.error, /حد 2/);
});

test('دفتر الحصة: يتراكم عند إتمام عمل مرة واحدة، والمالك فقط يسوّي', async () => {
  const w = Object.values(store.data().workers).find((x) => x.name === 'عادل');
  const wt = await login('0555111001', 'worker'); assert.equal(store.data().workers[w.id].claimed, true);   // دخول OTP يربط الملف بالجوال
  await call('POST', '/api/worker/online', { online: true, ...J }, wt);
  const c = await login('0504555001'); const rq = (await call('POST', '/api/requests', { craft: 'ac', ...J, phone: '0504555001' }, c)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { price: 200, etaMin: 10 }, wt);
  const o = (await call('GET', `/api/requests/${rq.id}`, null, c)).j.offers[0]; await call('POST', `/api/requests/${rq.id}/accept`, { offerId: o.id }, c);
  for (const s of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: s }, wt);
  await require('./job_helper').finishJob(call, rq.id, wt);
  await call('POST', `/api/requests/${rq.id}/review`, { workerRating: 5 }, c);                         // تقييم → يصير «مقيَّماً»
  const money = (await call('GET', `/api/partner/${panel}/state`)).j.money; assert.equal(money.accrued, 5); assert.equal(money.jobs, 1);   // 5 ريال للكفيل على كل طلب مكتمل (غير حصة المنصة 5)
  assert.equal(store.data().ledger.length, 1);
  await call('GET', '/api/admin/districts', null, null, 'k');
  const ops = (await call('POST', '/api/admin/staff', { name: 'سعد', role: 'area', districts: [Object.keys(store.data().districts)[0]] }, null, 'k')).j.key;
  assert.equal((await call('GET', '/api/admin/partners', null, null, ops)).s, 403);
  assert.equal((await call('POST', `/api/admin/partners/${P.id}/settle`, {}, null, ops)).s, 403);
  assert.equal((await call('POST', `/api/admin/partners/${P.id}/settle`, {}, null, 'k')).j.settled, 1);
  const m2 = (await call('GET', `/api/partner/${panel}/state`)).j.money; assert.equal(m2.paid, 5); assert.equal(m2.accrued, 0);
});

test('لا سقف زمني لعمولة الكفيل، وإيقاف الشريك يسحب توثيق غير المقيَّمين من كفالته', async () => {
  const w = Object.values(store.data().workers).find((x) => x.name === 'س1'); const wid = w.id;
  w.partnerSince = Date.now() - 400 * 24 * 3600 * 1000; w.assignedTest = true;
  require('../lib/partners').accrue({ id: 'fake', assignedWorkerId: wid, price: 100 }); assert.equal(store.data().ledger.length, 2);   // بعد 400 يوم ما زالت العمولة تتراكم (بلا سقف زمني)
  assert.equal((await call('POST', `/api/admin/partners/${P.id}/suspend`, {}, null, 'k')).s, 200);
  assert.equal(store.data().workers[wid].verified, false);
  assert.equal(store.data().workers[Object.values(store.data().workers).find((x) => x.name === 'عادل').id].verified, true);               // مقيَّم: يبقى
  const r = await call('POST', `/api/partner/${panel}/workers/${wid}/approve`, {}); assert.equal(r.s, 400); assert.match(r.j.error, /موقوف/);
});

test('شريك هو محل: العامل المرشَّح من محله ينتسب إليه، وطلباته المفتوحة تظهر في لوحته', async () => {
  const d = store.data(); d.shops.sx = { id: 'sx', name: 'محل الصفا', phone: '966500777001', lat: 21.545, lng: 39.17, craft: 'plumbing', status: 'unreached' };
  const a = await call('POST', '/api/admin/partners', { name: 'محل الصفا', phone: '0500777001' }, null, 'k'); assert.equal(a.s, 200);
  assert.equal(d.shops.sx.status, 'responsible'); const tok = a.j.panel.split('/p/')[1];
  const c = await login('0504555002'); const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: '0504555002' }, c)).j;
  let st = (await call('GET', `/api/partner/${tok}/state`)).j; assert.equal(st.openRequests.length, 1); assert.match(st.openRequests[0].link, /\/r\/[a-f0-9]{32}/);
  const ref = Object.values(d.referrals).find((f) => f.requestId === rq.id && f.shopId === 'sx');
  const f = await fetch(`${base}/r/${ref.token}/nominate`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=ماجد&phone=0555999888&eta=20' });
  assert.equal(f.status, 200); const w = Object.values(d.workers).find((x) => x.phone === '966555999888'); assert.ok(w.partnerId);
  st = (await call('GET', `/api/partner/${tok}/state`)).j; assert.equal(st.stats.workers, 1);
});

test('إضافة جماعية من جهات الاتصال: تضيف الصالحين وتُبلغ بغيرهم، وسكربت اللوحة سليم', async () => {
  const np = (await call('POST', '/api/admin/partners', { name: 'مشرف جماعي', phone: '0555000777' }, null, 'k')).j; const panel = np.panel.split('/p/')[1];
  const r = await call('POST', `/api/partner/${panel}/workers/bulk`, { craft: 'ac', items: [{ name: 'خالد', phone: '0555333001' }, { name: 'سعد', phone: '966555333002' }, { name: 'بلا رقم', phone: '123' }] });
  assert.equal(r.s, 200); assert.equal(r.j.added, 2); assert.equal(r.j.failed.length, 1); assert.equal(r.j.failed[0].name, 'بلا رقم');
  assert.ok(Object.values(store.data().workers).some((w) => w.phone === '966555333001' && w.partnerId));
  assert.equal((await call('POST', `/api/partner/${panel}/workers/bulk`, { craft: 'ac', items: [] })).s, 400);
  assert.equal((await call('POST', `/api/partner/${'0'.repeat(32)}/workers/bulk`, { craft: 'ac', items: [{ name: 'x', phone: '0555333003' }] })).s, 404);
  const html = await (await fetch(`${base}/p/${panel}`)).text(); const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]; assert.doesNotThrow(() => new Function(script));
  assert.match(html, /id="bulk"/); assert.match(html, /rel="icon"/);
});

test('رحلة العامل: رسالة دعوة برابط واحد، وصفحة الدعوة بخطواتها، وتتبّع المراحل حتى أول عمل', async () => {
  const np = (await call('POST', '/api/admin/partners', { name: 'مشرف الرحلة', phone: '0555000888' }, null, 'k')).j; const pn = np.panel.split('/p/')[1];
  const a = await call('POST', `/api/partner/${pn}/workers`, { name: 'ماجد', phone: '0555444001', craft: 'ac' });
  assert.equal(a.s, 200); assert.match(decodeURIComponent(a.j.wa), /دعاك مشرف الرحلة[\s\S]*\/i\/[a-f0-9]{32}/); assert.doesNotMatch(decodeURIComponent(a.j.wa), /رمز دعوتك/);
  let st = (await call('GET', `/api/partner/${pn}/state`)).j; let w = st.workers.find((x) => x.name === 'ماجد');
  assert.deepEqual(w.journey.steps, [true, false, false, false, false]); assert.match(w.journey.next, /أرسل له الدعوة/);
  assert.equal((await call('POST', `/api/partner/${pn}/workers/${w.id}/invited`, {})).s, 200);
  w = (await call('GET', `/api/partner/${pn}/state`)).j.workers.find((x) => x.name === 'ماجد'); assert.deepEqual(w.journey.steps, [true, true, false, false, false]); assert.match(w.journey.next, /لم يسجّل/);
  const wk = Object.values(store.data().workers).find((x) => x.phone === '966555444001');
  const pg = await (await fetch(`${base}/i/${wk.inviteToken}`)).text(); assert.match(pg, /خطواتك حتى أول مبلغ/); assert.match(pg, new RegExp(`invite=${wk.inviteCode}`)); assert.match(pg, /مشرف الرحلة/);
  wk.claimed = true; wk.online = true; w = (await call('GET', `/api/partner/${pn}/state`)).j.workers.find((x) => x.name === 'ماجد'); assert.deepEqual(w.journey.steps, [true, true, true, true, false]);
  wk.jobs = 1; w = (await call('GET', `/api/partner/${pn}/state`)).j.workers.find((x) => x.name === 'ماجد'); assert.equal(w.journey.done, 5);
});
