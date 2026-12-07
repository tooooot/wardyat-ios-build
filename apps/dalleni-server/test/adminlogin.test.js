process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-adm-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), GOOGLE_CLIENT_ID: 'cid-t', AUTH_SECRET: 's', ADMIN_KEY: 'owner-k', BASE_URL: 'http://t' });
const { server } = require('../server'); const oauth = require('../lib/oauth'); const store = require('../lib/store');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
oauth.setJwksForTest('google', { k1: { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' } });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (claims) => { const h = b64({ alg: 'RS256', kid: 'k1' }); const p = b64(claims); return `${h}.${p}.${crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`; };
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const H = { 'x-requested-with': 'dalleni' };
const j = async (m, p, body, headers = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})), h: r.headers }; };
// يبدأ مسار Google ويكمله بهوية مزوّرة التوقيع بمفتاحنا الاختباري
async function googleFlow(startPath, startHeaders, email, over = {}) {
  const st = await j('POST', startPath, {}, startHeaders); const u = new URL(st.j.url);
  const claims = { iss: 'https://accounts.google.com', aud: 'cid-t', sub: 'sub-' + email, email, email_verified: true, exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce: u.searchParams.get('nonce'), ...over };
  const r = await fetch(`${base}/auth/google/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ state: u.searchParams.get('state'), id_token: tokenFor(claims) }).toString() });
  const ck = (r.headers.get('set-cookie') || '').split(';')[0];
  return { status: r.status, cookie: ck, text: await r.text() };
}

test('بريد غير مصرَّح له يُرفض ولا كوكي', async () => {
  const r = await googleFlow('/api/admin-auth/start', {}, 'stranger@x.com'); assert.equal(r.status, 403); assert.equal(r.cookie, ''); assert.match(r.text, /ليس ضمن فريق الإدارة/);
});

test('المالك يربط حسابه بالمفتاح ثم يدخل بـ Google كمالك', async () => {
  assert.equal((await j('POST', '/api/admin/auth/bind-start', {}, { 'x-admin-key': 'wrong' })).s, 401);
  const b = await googleFlow('/api/admin/auth/bind-start', { 'x-admin-key': 'owner-k' }, 'Boss@Gmail.com'); assert.equal(b.status, 200); assert.match(b.text, /تم ربط حسابك/);
  assert.deepEqual((await j('GET', '/api/admin/owner-emails', null, { 'x-admin-key': 'owner-k' })).j.items, ['boss@gmail.com']);
  const l = await googleFlow('/api/admin-auth/start', {}, 'boss@gmail.com'); assert.equal(l.status, 200); assert.match(l.cookie, /^dl_admin=[a-f0-9]{32}$/);
  const me = await j('GET', '/api/admin/me', null, { cookie: l.cookie, ...H }); assert.equal(me.s, 200); assert.equal(me.j.role, 'owner'); assert.equal(me.j.email, 'boss@gmail.com');
  assert.equal((await j('GET', '/api/admin/health', null, { cookie: l.cookie, ...H })).s, 200);     // صلاحيات المالك كاملة
});

test('حماية CSRF: الكوكي وحده لا يكفي بلا الترويسة المخصصة', async () => {
  const l = await googleFlow('/api/admin-auth/start', {}, 'boss@gmail.com');
  assert.equal((await j('GET', '/api/admin/me', null, { cookie: l.cookie })).s, 401);
  assert.equal((await j('POST', '/api/admin/settings', { messagingPaused: true }, { cookie: l.cookie })).s, 401);
  assert.equal((await j('GET', '/api/admin/me', null, { cookie: 'dl_admin=' + '0'.repeat(32), ...H })).s, 401);
});

test('موظف بالبريد: يدخل بدوره فقط، وبريد غير موثّق يُرفض، والحذف يقطع الجلسة فوراً', async () => {
  assert.equal((await j('POST', '/api/admin/staff', { name: 'سعد', role: 'finance', email: 'bad' }, { 'x-admin-key': 'owner-k' })).s, 400);
  const a = await j('POST', '/api/admin/staff', { name: 'سعد', role: 'finance', email: 'Saad@Company.com' }, { 'x-admin-key': 'owner-k' }); assert.equal(a.s, 200); assert.ok(!a.j.key); assert.match(a.j.note, /الدخول بحساب Google/);
  assert.equal((await j('POST', '/api/admin/staff', { name: 'تكرار', role: 'finance', email: 'saad@company.com' }, { 'x-admin-key': 'owner-k' })).s, 409);
  const un = await googleFlow('/api/admin-auth/start', {}, 'saad@company.com', { email_verified: false }); assert.equal(un.status, 403); assert.match(un.text, /بريد غير موثّق/);
  const l = await googleFlow('/api/admin-auth/start', {}, 'saad@company.com'); assert.equal(l.status, 200);
  const hd = { cookie: l.cookie, ...H };
  assert.equal((await j('GET', '/api/admin/me', null, hd)).j.roleName, 'المالية');
  assert.equal((await j('GET', '/api/admin/finance', null, hd)).s, 200);
  assert.equal((await j('GET', '/api/admin/dispatch-queue', null, hd)).s, 403);
  assert.equal((await j('GET', '/api/admin/health', null, hd)).s, 403);                         // الصحة للمالك
  assert.equal((await j('POST', '/api/admin/staff', { name: 'x', role: 'finance', email: 'z@z.com' }, hd)).s, 403);
  const list = (await j('GET', '/api/admin/staff', null, { 'x-admin-key': 'owner-k' })).j.items; assert.equal(list[0].email, 'saad@company.com');
  await j('POST', `/api/admin/staff/${list[0].id}/delete`, {}, { 'x-admin-key': 'owner-k' });
  assert.equal((await j('GET', '/api/admin/me', null, hd)).s, 401);                              // حُذف → انتهت جلسته فوراً
});

test('الخروج يلغي الجلسة، وانتهاء الجلسة، والمفتاح القديم يعمل', async () => {
  const l = await googleFlow('/api/admin-auth/start', {}, 'boss@gmail.com'); const hd = { cookie: l.cookie, ...H };
  assert.equal((await j('POST', '/api/admin/logout', {}, hd)).s, 200); assert.equal((await j('GET', '/api/admin/me', null, hd)).s, 401);
  const l2 = await googleFlow('/api/admin-auth/start', {}, 'boss@gmail.com'); const hd2 = { cookie: l2.cookie, ...H };
  for (const s of Object.values(store.data().adminSessions)) s.exp = Date.now() - 1;
  assert.equal((await j('GET', '/api/admin/me', null, hd2)).s, 401);
  assert.equal((await j('GET', '/api/admin/me', null, { 'x-admin-key': 'owner-k' })).j.role, 'owner');
  const au = (await j('GET', '/api/admin/audit', null, { 'x-admin-key': 'owner-k' })).j.items.map((x) => x.what); assert.ok(au.includes('login') && au.includes('loginDenied') && au.includes('bindOwner'));
});

test('الموظف داخل التطبيق: جلسة المستخدم نفسها تعطيه لوحته وفق دوره فقط', async () => {
  // موظف مالية بالبريد + عميل عادي، كلاهما يدخلان التطبيق بـ Google
  await j('POST', '/api/admin/staff', { name: 'منى', role: 'finance', email: 'mona@company.com' }, { 'x-admin-key': 'owner-k' });
  const appLogin = async (email, over = {}) => {
    const st = await j('POST', '/api/auth/start', { provider: 'google' }); const u = new URL(st.j.url);
    const claims = { iss: 'https://accounts.google.com', aud: 'cid-t', sub: 'app-' + email, email, email_verified: true, exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce: u.searchParams.get('nonce'), ...over };
    await fetch(`${base}/auth/google/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ state: u.searchParams.get('state'), id_token: tokenFor(claims) }).toString() });
    return (await j('GET', `/api/auth/poll?h=${st.j.handoff}`)).j.token;
  };
  const mona = await appLogin('mona@company.com'); const B = { authorization: `Bearer ${mona}` };
  const me = await j('GET', '/api/me', null, B); assert.equal(me.j.user.staff.role, 'finance'); assert.equal(me.j.user.staff.roleName, 'المالية');
  assert.equal((await j('GET', '/api/admin/finance', null, B)).s, 200);                       // تصرّفاته حسب دوره
  assert.equal((await j('GET', '/api/admin/dispatch-queue', null, B)).s, 403);
  assert.equal((await j('GET', '/api/admin/health', null, B)).s, 403);
  // عميل عادي: لا شارة ولا وصول
  const cust = await appLogin('random@x.com'); const CB = { authorization: `Bearer ${cust}` };
  assert.equal((await j('GET', '/api/me', null, CB)).j.user.staff, null); assert.equal((await j('GET', '/api/admin/me', null, CB)).s, 401);
  // بريد غير موثّق لا يمنح شيئاً حتى لو طابق
  const fake = await appLogin('mona@company.com', { sub: 'attacker', email_verified: false }); const FB = { authorization: `Bearer ${fake}` };
  assert.equal((await j('GET', '/api/me', null, FB)).j.user.staff, null); assert.equal((await j('GET', '/api/admin/finance', null, FB)).s, 401);
  // المالك بعد ربط بريده يرى لوحة كاملة في التطبيق
  const boss = await appLogin('boss@gmail.com'); assert.equal((await j('GET', '/api/admin/health', null, { authorization: `Bearer ${boss}` })).s, 200);
  // تغيير الدور: للمالك فقط، يسري فوراً على صلاحيات الموظف
  const lst0 = (await j('GET', '/api/admin/staff', null, { 'x-admin-key': 'owner-k' })).j.items; const mid = lst0.find((x) => x.email === 'mona@company.com').id;
  assert.equal((await j('POST', `/api/admin/staff/${mid}/role`, { role: 'owner' }, { 'x-admin-key': 'owner-k' })).s, 400);
  await j('GET', '/api/admin/districts', null, { 'x-admin-key': 'owner-k' });
  Object.assign(store.data().districts ||= {}, { dz: { id: 'dz', name: 'حي الاختبار', lat: 21.5, lng: 39.2 } });
  assert.equal((await j('POST', `/api/admin/staff/${mid}/role`, { role: 'area', districts: ['dz'] }, { authorization: `Bearer ${B.authorization ? B.authorization.slice(7) : ''}` })).s, 403);
  assert.equal((await j('POST', `/api/admin/staff/${mid}/role`, { role: 'area', districts: ['dz'] }, { 'x-admin-key': 'owner-k' })).s, 200);
  assert.equal((await j('GET', '/api/me', null, B)).j.user.staff.role, 'area');
  assert.equal((await j('GET', '/api/admin/workers', null, B)).s, 200); assert.equal((await j('GET', '/api/admin/finance', null, B)).s, 403);
  // حذف الموظف يقطع وصوله من التطبيق فوراً
  const list = (await j('GET', '/api/admin/staff', null, { 'x-admin-key': 'owner-k' })).j.items; const id = list.find((x) => x.email === 'mona@company.com').id;
  await j('POST', `/api/admin/staff/${id}/delete`, {}, { 'x-admin-key': 'owner-k' });
  assert.equal((await j('GET', '/api/admin/workers', null, B)).s, 401); assert.equal((await j('GET', '/api/me', null, B)).j.user.staff, null);
});

test('نطاق التحويل moallem-go يعيد /admin لنطاقنا فقط', async () => {
  const http = require('http'); const port = server.address().port;
  const hit = (pth) => new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: pth, headers: { host: 'moallem-go.wardyat.net' } }, (r) => { r.resume(); resolve({ s: r.statusCode, loc: r.headers.location }); }));
  const a = await hit('/admin'); assert.equal(a.s, 302); assert.equal(a.loc, 'http://t/admin');   // ثم يحوّلها نطاقنا للرئيسية
  assert.equal((await hit('/api/config')).s, 404);
});

test('الفريق: مشرف المنطقة، نطاق الأحياء، العملاء حسب المنطقة، والترقية من قائمة', async () => {
  const OK = { 'x-admin-key': 'owner-k' };
  const appLogin = async (email) => {
    const st = await j('POST', '/api/auth/start', { provider: 'google' }); const u = new URL(st.j.url);
    const claims = { iss: 'https://accounts.google.com', aud: 'cid-t', sub: 'app-' + email, email, email_verified: true, exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce: u.searchParams.get('nonce') };
    await fetch(`${base}/auth/google/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ state: u.searchParams.get('state'), id_token: tokenFor(claims) }).toString() });
    return (await j('GET', `/api/auth/poll?h=${st.j.handoff}`)).j.token;
  };
  const dist = (await j('GET', '/api/admin/districts', null, OK)).j.items;
  const rawd = store.data().districts; const rawa = Object.values(rawd).find((x) => x.name === 'الروضة'); const rawb = Object.values(rawd).find((x) => x.name === 'الحمراء');
  assert.ok(rawa && rawb);
  // مستخدمان عميلان بطلبين في حيين مختلفين
  const D = store.data();
  D.users.cu1 = { id: 'cu1', phone: '966500001111', name: 'عميل الروضة', role: 'customer', createdAt: 1 };
  D.users.cu2 = { id: 'cu2', phone: '966500002222', name: 'عميل الحمراء', role: 'customer', createdAt: 1 };
  const mk = (id, cid, dd) => ({ id, customerId: cid, craft: 'ac', status: 'searching', createdAt: Date.now(), lat: dd.lat, lng: dd.lng, referrals: [], offers: [], events: [], disputes: [], path: 'direct', desc: 'x' });
  D.requests.rq1 = mk('rq1', 'cu1', rawa); D.requests.rq2 = mk('rq2', 'cu2', rawb);
  // الإضافة: مشرف منطقة بلا أحياء مرفوض، وبأحياء مقبول
  assert.equal((await j('POST', '/api/admin/staff', { name: 'سارة', role: 'area', email: 'sara@company.com' }, OK)).s, 400);
  assert.equal((await j('POST', '/api/admin/staff', { name: 'سارة', role: 'area', email: 'sara@company.com', districts: [rawa.id] }, OK)).s, 200);
  assert.equal((await j('POST', '/api/admin/staff', { name: 'خالد', role: 'area', email: 'khalid@company.com', districts: [rawa.id, rawb.id] }, OK)).s, 200);
  const lst = (await j('GET', '/api/admin/staff', null, OK)).j.items; const sara = lst.find((x) => x.email === 'sara@company.com');
  assert.deepEqual(sara.districtNames, ['الروضة']); assert.equal(sara.roleName, 'مشرف منطقة');
  // مشرفة المناطق ترى حيّها فقط
  const SB = { authorization: `Bearer ${await appLogin('sara@company.com')}` };
  const rq = (await j('GET', '/api/admin/requests', null, SB)); assert.equal(rq.s, 200); assert.deepEqual(rq.j.items.map((x) => x.id), ['rq1']);
  const cs = (await j('GET', '/api/admin/customers', null, SB)).j; assert.equal(cs.total, 1); assert.equal(cs.items[0].district, 'الروضة'); assert.equal(cs.items[0].phone, '966500001111');
  assert.equal((await j('GET', '/api/admin/requests/rq2/detail', null, SB)).s, 403);
  assert.equal((await j('GET', '/api/admin/finance', null, SB)).s, 403); assert.equal((await j('GET', '/api/admin/staff', null, SB)).s, 403);
  // تغيير أحيائها يسري فوراً
  assert.equal((await j('POST', `/api/admin/staff/${sara.id}/districts`, { districts: [rawb.id] }, OK)).s, 200);
  assert.deepEqual((await j('GET', '/api/admin/requests', null, SB)).j.items.map((x) => x.id), ['rq2']);
  // المالك يرى كل العملاء مجمّعين حسب الحي، ويصفّي بحيّ
  const all = (await j('GET', '/api/admin/customers', null, OK)).j; const asked = all.items.filter((x) => x.requests); assert.equal(asked.length, 2); assert.ok(all.items.filter((x) => !x.requests).every((x) => x.district === 'لم يطلب بعد')); assert.deepEqual(all.districts.filter((x) => x.id).map((x) => x.name).sort(), ['الحمراء', 'الروضة']);   // من سجّل ولم يطلب يظهر أيضاً
  assert.equal((await j('GET', `/api/admin/customers?district=${rawa.id}`, null, OK)).j.items.length, 1);
  // مشرف بحيّين: عملاؤهما وفنيوهما نعم، والمحادثات والمالية لا
  const KB = { authorization: `Bearer ${await appLogin('khalid@company.com')}` };
  assert.equal((await j('GET', '/api/admin/customers', null, KB)).j.total, 2); assert.equal((await j('GET', '/api/admin/convos', null, KB)).s, 403);
  assert.equal((await j('GET', '/api/admin/finance', null, KB)).s, 403); assert.equal((await j('GET', '/api/admin/workers', null, KB)).s, 200);
  // تحويل مشرفة المنطقة إلى المالية يزيل أحياءها
  assert.equal((await j('POST', `/api/admin/staff/${sara.id}/role`, { role: 'finance' }, OK)).s, 200);
  assert.deepEqual((await j('GET', '/api/admin/staff', null, OK)).j.items.find((x) => x.id === sara.id).districts, []);
  assert.equal((await j('POST', `/api/admin/staff/${sara.id}/districts`, { districts: [rawa.id] }, OK)).s, 400);
  // الترقية من قائمة مستخدمي التطبيق ببريد موثّق (من ليس موظفاً)
  await appLogin('newbie@gmail.com');
  const pr = (await j('GET', '/api/admin/users-promotable', null, OK)).j.items.map((x) => x.email);
  assert.ok(pr.includes('newbie@gmail.com')); assert.ok(!pr.includes('sara@company.com') && !pr.includes('khalid@company.com'));
  assert.equal((await j('GET', '/api/admin/users-promotable', null, SB)).s, 403);
});

test('المواد الإعلانية: الكتالوج للمالك فقط، والصورة تجهز برفعها، والمسار العام مقيّد بالأسماء', async () => {
  const OK = { 'x-admin-key': 'owner-k' };
  const adsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-ads-')); process.env.ADS_DIR = adsDir;
  const a0 = (await j('GET', '/api/admin/ads', null, OK)).j;
  assert.equal(a0.whatsapp.length, 11); assert.equal(a0.tiktok.length, 9); assert.equal(a0.images.length, 21);
  assert.ok(a0.images.every((i) => !i.ready && i.url === null && i.file.startsWith('dalleni_ad_')));
  assert.match(a0.whatsapp[0].text, /http:\/\/t/);                       // رابط التحميل من BASE_URL
  assert.ok(a0.tiktok.every((t) => t.scenes.length >= 4 && t.hook && t.caption && t.hashtags));
  // رفع صورة في مصنع الصور يجعلها جاهزة بلا نشر
  fs.writeFileSync(path.join(adsDir, 'dalleni_ad_story_ac.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  const a1 = (await j('GET', '/api/admin/ads', null, OK)).j; const ac = a1.images.find((i) => i.file === 'dalleni_ad_story_ac.png');
  assert.equal(ac.ready, true); assert.match(ac.url, /\/api\/ads\/img\/dalleni_ad_story_ac\.png\?v=\d+$/);
  const pub = await fetch(`${base}/api/ads/img/dalleni_ad_story_ac.png`); assert.equal(pub.status, 200); assert.equal(pub.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${base}/api/ads/img/dalleni_ad_post_map.png`)).status, 404);          // غير مرفوعة
  fs.writeFileSync(path.join(adsDir, 'secret.png'), 'x'); assert.equal((await fetch(`${base}/api/ads/img/secret.png`)).status, 404);   // خارج الأسماء المسموحة
  assert.equal((await fetch(`${base}/api/ads/img/..%2F..%2Fetc%2Fpasswd`)).status, 404);
  // الصلاحيات: المالك نعم، مشرف المنطقة لا
  await j('GET', '/api/admin/districts', null, { 'x-admin-key': 'owner-k' });
  Object.assign(store.data().districts ||= {}, { dz: { id: 'dz', name: 'حي الاختبار', lat: 21.5, lng: 39.2 } });
  const sup = (await j('POST', '/api/admin/staff', { name: 'ريم', role: 'area', districts: ['dz'] }, OK)).j.key;
  assert.equal((await j('GET', '/api/admin/ads', null, { 'x-admin-key': sup })).s, 403);
  delete process.env.ADS_DIR;
});
