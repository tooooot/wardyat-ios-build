process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const crypto = require('crypto');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-oauth-${Date.now()}.json`);
process.env.GOOGLE_CLIENT_ID = 'cid-test'; process.env.APPLE_SERVICES_ID = 'Net.test.signin';
process.env.AUTH_SECRET = 's'; process.env.BASE_URL = 'http://t'; process.env.DEV_OTP = '0'; process.env.ADMIN_KEY = 'k';
const { server } = require('../server');
const oauth = require('../lib/oauth');
const store = require('../lib/store');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
oauth.setJwksForTest('google', { k1: jwk });
oauth.setJwksForTest('apple', { k1: jwk });

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (claims, key = privateKey) => {
  const h = b64({ alg: 'RS256', kid: 'k1' }); const p = b64(claims);
  return `${h}.${p}.${crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), key).toString('base64url')}`;
};
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const cb = (provider, form) => fetch(`${base}/auth/${provider}/callback`, { redirect: 'manual', method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() });
const claimsFor = (nonce, over = {}) => ({ iss: 'https://accounts.google.com', aud: 'cid-test', sub: 'g-123', email: 'a@b.c', name: 'سالم', exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce, ...over });
const begin = async (provider = 'google') => { const j = (await call('POST', '/api/auth/start', { provider })).j; const u = new URL(j.url); return { h: j.handoff, state: u.searchParams.get('state'), nonce: u.searchParams.get('nonce'), u }; };

test('المزوّدون المفعّلون والـOTP معطّل', async () => {
  const j = (await call('GET', '/api/auth/providers')).j;
  assert.deepEqual(j.providers.sort(), ['apple', 'google']); assert.equal(j.dev, false);
  assert.equal((await call('POST', '/api/auth/otp', { phone: '0500000000' })).s, 404);
});

test('رابط الدخول يحمل المعلمات الصحيحة', async () => {
  const { u } = await begin('google');
  assert.equal(u.searchParams.get('client_id'), 'cid-test'); assert.equal(u.searchParams.get('response_mode'), 'form_post');
  assert.equal(u.searchParams.get('redirect_uri'), 'http://t/auth/google/callback');
  const a = await begin('apple'); assert.equal(a.u.searchParams.get('response_type'), 'code id_token');
});

test('دخول Google كامل: callback ثم poll ثم استخدام الرمز، ثم جوال مطلوب للطلب', async () => {
  const b = await begin();
  assert.equal((await call('GET', `/api/auth/poll?h=${b.h}`)).j.status, 'pending');
  const r = await cb('google', { state: b.state, id_token: sign(claimsFor(b.nonce)) });
  assert.equal(r.status, 200);
  const p = (await call('GET', `/api/auth/poll?h=${b.h}`)).j;
  assert.equal(p.status, 'ok'); assert.ok(p.token);
  assert.equal((await call('GET', `/api/auth/poll?h=${b.h}`)).j.status, 'ok'); // قابل للقراءة ضمن 10 دقائق
  store.data().handoff[b.h].doneAt = Date.now() - 11 * 60000;
  assert.equal((await call('GET', `/api/auth/poll?h=${b.h}`)).j.status, 'unknown'); // ثم يزول
  const me = (await call('GET', '/api/me', null, p.token)).j; assert.equal(me.user.name, 'سالم'); assert.equal(me.user.hasPhone, false);
  const J = { craft: 'ac', lat: 21.5, lng: 39.1 };
  const no = await call('POST', '/api/requests', J, p.token); assert.equal(no.s, 400); assert.equal(no.j.needsPhone, true);
  const ok = await call('POST', '/api/requests', { ...J, phone: '0555123456' }, p.token); assert.equal(ok.s, 200);
  assert.equal((await call('GET', '/api/me', null, p.token)).j.user.phone, '966555123456');
  // نفس الحساب مرة ثانية = نفس المستخدم
  const b2 = await begin(); await cb('google', { state: b2.state, id_token: sign(claimsFor(b2.nonce)) });
  const t2 = (await call('GET', `/api/auth/poll?h=${b2.h}`)).j.token;
  assert.equal((await call('GET', '/api/me', null, t2)).j.user.id, me.user.id);
});

test('رفض الرموز المزوّرة', async () => {
  const bad = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  for (const [name, tok, nonceOverride] of [
    ['توقيع مزوّر', (n) => sign(claimsFor(n), bad)],
    ['جمهور خاطئ', (n) => sign(claimsFor(n, { aud: 'other' }))],
    ['مُصدِر خاطئ', (n) => sign(claimsFor(n, { iss: 'https://evil' }))],
    ['منتهٍ', (n) => sign(claimsFor(n, { exp: Date.now() / 1000 - 3600 }))],
    ['nonce خاطئ', () => sign(claimsFor('wrong'))],
  ]) {
    const b = await begin();
    const r = await cb('google', { state: b.state, id_token: tok(b.nonce) });
    assert.equal(r.status, 400, name);
    assert.equal((await call('GET', `/api/auth/poll?h=${b.h}`)).j.status, 'pending', name);
  }
  const b = await begin(); const r = await cb('google', { state: b.state.replace(/.$/, 'x'), id_token: sign(claimsFor(b.nonce)) });
  assert.equal(r.status, 400);
});

test('دخول Apple بالاسم الأول + رمز دعوة العامل المرشَّح', async () => {
  const b = await begin('apple');
  await cb('apple', { state: b.state, id_token: sign(claimsFor(b.nonce, { iss: 'https://appleid.apple.com', aud: 'Net.test.signin', sub: 'a-9', name: undefined })), user: JSON.stringify({ name: { firstName: 'أحمد', lastName: 'علي' } }) });
  const t = (await call('GET', `/api/auth/poll?h=${b.h}`)).j.token;
  assert.equal((await call('GET', '/api/me', null, t)).j.user.name, 'أحمد علي');
  store.data().workers.w9 = { id: 'w9', name: 'مرشَّح', phone: '966566000000', craft: 'ac', claimed: false, inviteCode: 'ABC123', slug: 'm', jobs: 0 };
  assert.equal((await call('POST', '/api/worker/claim', { code: 'zzz' }, t)).s, 404);
  const c = await call('POST', '/api/worker/claim', { code: 'abc123' }, t);
  assert.equal(c.s, 200); assert.equal(c.j.worker.claimed, true);
  assert.equal((await call('POST', '/api/worker/claim', { code: 'ABC123' }, t)).s, 404);
});

test('صفحة «تم الدخول» تعيد المستخدم للتطبيق بحسب جهازه', async () => {
  const run = async (ua) => { const b = await begin(); const r = await fetch(`${base}/auth/google/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': ua }, body: new URLSearchParams({ state: b.state, id_token: sign(claimsFor(b.nonce, { sub: 'ua-' + ua.length })) }).toString() }); return { s: r.status, t: await r.text(), h: b.h }; };
  const a = await run('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile'); assert.equal(a.s, 200);
  assert.match(a.t, /intent:\/\/done#Intent;scheme=dalleni;package=net\.wardyat\.dalleni;S\.browser_fallback_url=/); assert.match(a.t, /العودة إلى معلم/);
  const i = await run('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari'); assert.match(i.t, /dalleni:\/\/done/);
  const d = await run('Mozilla/5.0 (Windows NT 10.0) Chrome/120'); assert.doesNotMatch(d.t, /intent:\/\//); assert.match(d.t, /location\.replace/);
});

test('دخول Apple الأصلي داخل التطبيق: جمهور معرّف الحزمة + ردّ JSON بلا صفحة', async () => {
  const b = await begin('apple');
  const claims = (aud) => claimsFor(b.nonce, { iss: 'https://appleid.apple.com', aud, sub: 'a-native', name: undefined });
  const bad = await call('POST', '/auth/apple/callback', { state: b.state, id_token: sign(claims('net.other.app')) });
  assert.equal(bad.s, 400); assert.ok(bad.j.error);
  const ok = await call('POST', '/auth/apple/callback', { state: b.state, id_token: sign(claims('net.wardyat.dalleni')), user: JSON.stringify({ name: { firstName: 'نورة', lastName: 'سعد' } }) });
  assert.equal(ok.s, 200); assert.equal(ok.j.ok, true);
  const p = (await call('GET', `/api/auth/poll?h=${b.h}`)).j;
  assert.equal(p.status, 'ok');
  assert.equal((await call('GET', '/api/me', null, p.token)).j.user.name, 'نورة سعد');
  // جمهور معرّف الحزمة لا يصلح لـ Google
  const g = await begin('google');
  assert.equal((await call('POST', '/auth/google/callback', { state: g.state, id_token: sign(claimsFor(g.nonce, { aud: 'net.wardyat.dalleni' })) })).s, 400);
});

test('نافذة الدخول داخل التطبيق: بعد النجاح تحويل إلى dalleni://done فتُغلق، ثم poll يعطي الجلسة', async () => {
  const s = await (await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'google', sheet: true }) })).json();
  const u = new URL(s.url);
  const r = await fetch(`${base}/auth/google/callback`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ state: u.searchParams.get('state'), id_token: sign({ iss: 'https://accounts.google.com', aud: 'cid-test', sub: 'sheet-1', email: 'sheet@example.com', email_verified: true, nonce: u.searchParams.get('nonce'), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 }) }).toString() });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'dalleni://done');
  assert.equal((await (await fetch(`${base}/api/auth/poll?h=${s.handoff}`)).json()).status, 'ok');
});

test('النسخة التجريبية: العودة من المتصفح إلى حزمتها لا إلى نسخة المتجر، وسجل الشاشة محجوب الأرقام', async () => {
  const s = await (await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'google', pkg: 'net.wardyat.dalleni.test' }) })).json();
  const u = new URL(s.url);
  const r = await fetch(`${base}/auth/google/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Android' }, body: new URLSearchParams({ state: u.searchParams.get('state'), id_token: sign(claimsFor(u.searchParams.get('nonce'), { sub: 'tp-1' })) }).toString() });
  assert.match(await r.text(), /package=net\.wardyat\.dalleni\.test;/);
  const log = (body) => fetch(`${base}/api/screen-log`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await log({ pkg: 'net.wardyat.dalleni', texts: ['x'] })).status, 400);
  assert.equal((await log({ pkg: 'net.wardyat.dalleni.test', v: 't', texts: ['اتصل 0555123456 أو a@b.com'] })).status, 200);
  const line = require('fs').readFileSync(path.join(path.dirname(process.env.DB_FILE), 'screenlog.jsonl'), 'utf8');
  assert.match(line, /«رقم»/); assert.match(line, /«بريد»/); assert.doesNotMatch(line, /0555123456/);
});

test('رابط الدعوة: يذهب للدخول مباشرة ويُربط من الويب، والإلغاء يعيده لرابطه', async () => {
  const network = require('../lib/network');
  network.add('supervisor', [{ name: 'منى', phone: '0551112233' }], { type: 'owner', id: 'owner', name: 'الإدارة' }, {}, (p) => '966' + String(p).slice(1));
  const inv = Object.values(store.data().invites).find((x) => x.name === 'منى');
  const go = await fetch(`${base}/l/${inv.token}/go/apple`, { redirect: 'manual' }); assert.equal(go.status, 302);
  const u = new URL(go.headers.get('location')); assert.equal(u.hostname, 'appleid.apple.com');
  const state = u.searchParams.get('state');
  const cancel = await cb('apple', { state, error: 'user_cancelled_authorize' });
  assert.ok((await cancel.text()).includes(`/l/${inv.token}`));
  const ok = await cb('apple', { state, id_token: sign(claimsFor(u.searchParams.get('nonce'), { iss: 'https://appleid.apple.com', aud: 'Net.test.signin', sub: 'a-9', email: 'mona@x.test', email_verified: true })) });
  assert.equal(ok.status, 303); assert.match(ok.headers.get('location'), /apps\.apple\.com|play\.google\.com/);
  assert.ok(store.data().invites[inv.id].boundAt);
});

test('بعد الربط من الويب: التطبيق يعرف أن هذا الجهاز مدعو وبأي حساب', async () => {
  const network = require('../lib/network');
  network.add('supervisor', [{ name: 'هدى', phone: '0551112244' }], { type: 'owner', id: 'owner', name: 'الإدارة' }, {}, (p) => '966' + String(p).slice(1));
  const inv = Object.values(store.data().invites).find((x) => x.name === 'هدى');
  const fp = { plat: 'ios', scr: '390x844@3', lang: 'ar', tz: 'Asia/Riyadh' };
  await call('POST', '/api/link/hint', { token: inv.token, fp });
  const go = await fetch(`${base}/l/${inv.token}/go/apple`, { redirect: 'manual' }); const u = new URL(go.headers.get('location'));
  await cb('apple', { state: u.searchParams.get('state'), id_token: sign(claimsFor(u.searchParams.get('nonce'), { iss: 'https://appleid.apple.com', aud: 'Net.test.signin', sub: 'a-10', email: 'huda@x.test', email_verified: true })) });
  assert.equal((await call('POST', '/api/link/match', { fp })).j.bound, 'apple');
});

test('الدور يلحق بحساب التطبيق: ربط من الويب بحساب لم يُستعمل ثم دخول التطبيق بحساب آخر', async () => {
  const network = require('../lib/network');
  network.add('supervisor', [{ name: 'ريم', phone: '0551112255' }], { type: 'owner', id: 'owner', name: 'الإدارة' }, {}, (p) => '966' + String(p).slice(1));
  const inv = Object.values(store.data().invites).find((x) => x.name === 'ريم');
  const fp = { plat: 'ios', scr: '430x932@3', lang: 'ar', tz: 'Asia/Riyadh' };
  await call('POST', '/api/link/hint', { token: inv.token, fp });
  const go = await fetch(`${base}/l/${inv.token}/go/apple`, { redirect: 'manual' }); const u = new URL(go.headers.get('location'));
  await cb('apple', { state: u.searchParams.get('state'), id_token: sign(claimsFor(u.searchParams.get('nonce'), { iss: 'https://appleid.apple.com', aud: 'Net.test.signin', sub: 'a-11', email: 'reem@relay.test', email_verified: true })) });
  const m = (await call('POST', '/api/link/match', { fp })).j;
  assert.ok(m.auto, JSON.stringify(m));
  const b = await begin('google');
  await cb('google', { state: b.state, id_token: sign(claimsFor(b.nonce, { sub: 'g-reem', email: 'reem@gmail.test', email_verified: true })) });
  const tk = (await call('GET', `/api/auth/poll?h=${b.h}`)).j.token;
  const token = (await call('POST', '/api/link/claim', { mid: m.auto }, tk)).j.token;
  const r = await call('POST', '/api/link/bind', { path: `/l/${token}` }, tk);
  assert.equal(r.s, 200, JSON.stringify(r.j));
  const roles = Object.values(store.data().staff).filter((s) => s.name === 'ريم').map((s) => s.email);
  assert.deepEqual(roles, ['reem@gmail.test']);
});

test('App Clip: يعرف المدعو، ويربطه بدخول Apple الأصلي بلا صفحة', async () => {
  const network = require('../lib/network');
  network.add('supervisor', [{ name: 'لمى', phone: '0551112266' }], { type: 'owner', id: 'owner', name: 'الإدارة' }, {}, (p) => '966' + String(p).slice(1));
  const inv = Object.values(store.data().invites).find((x) => x.name === 'لمى');
  const info = (await call('GET', `/api/link/clip?token=${inv.token}`)).j;
  assert.equal(info.name, 'لمى'); assert.ok(info.state && info.nonce);
  const r = await fetch(`${base}/auth/apple/callback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ state: info.state, id_token: sign(claimsFor(info.nonce, { iss: 'https://appleid.apple.com', aud: 'net.wardyat.dalleni.Clip', sub: 'a-12', email: 'lama@x.test', email_verified: true })) }) });
  assert.deepEqual(await r.json(), { ok: true });
  assert.ok(store.data().invites[inv.id].boundAt);
});
