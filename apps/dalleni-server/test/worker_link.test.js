process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const crypto = require('crypto');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-wlink-${Date.now()}.json`);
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
const cb = (provider, form) => fetch(`${base}/auth/${provider}/callback`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() });
const claimsFor = (nonce, over = {}) => ({ iss: 'https://accounts.google.com', aud: 'cid-test', sub: 'g-123', email: 'a@b.c', name: 'سالم', exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce, ...over });
const begin = async (provider = 'google') => { const j = (await call('POST', '/api/auth/start', { provider })).j; const u = new URL(j.url); return { h: j.handoff, state: u.searchParams.get('state'), nonce: u.searchParams.get('nonce'), u }; };



test('ملفا الروابط العميقة: assetlinks وapple-app-site-association', async () => {
  const al = await (await fetch(`${base}/.well-known/assetlinks.json`)).json();
  assert.equal(al[0].target.package_name, 'net.wardyat.dalleni'); assert.ok(al[0].target.sha256_cert_fingerprints.length >= 2);
  const aa = await (await fetch(`${base}/.well-known/apple-app-site-association`)).json();
  assert.deepEqual(aa.applinks.details[0].appIDs, ['823299AJGN.net.wardyat.dalleni']);
  assert.deepEqual(aa.applinks.details[0].components.map((c) => c['/']), ['/i/*', '/j/*', '/l/*', '/q/*.svg', '/q/*/poster', '/q/*']);
});

test('دعوة الفني بلا رمز: الدخول من رابطها يربط الحساب بملفه، ورابط /api/link/bind يفعل المثل من التطبيق', async () => {
  const st = store.data();
  const mkW = (id, phone, tok) => (st.workers[id] = { id, phone, name: id, craft: 'ac', slug: id, claimed: false, verified: true, online: false, jobs: 0, rating: 0, ratingCount: 0, inviteToken: tok, inviteCode: id.toUpperCase().slice(0, 6), createdAt: Date.now() });
  const t1 = 'b'.repeat(32), t2 = 'c'.repeat(32);
  mkW('w_web', '966500000801', t1); mkW('w_app', '966500000802', t2);
  // 1) من الويب: صفحة الدعوة فيها زرّا الدخول ولا يظهر رمز
  const page = await (await fetch(`${base}/i/${t1}`)).text();
  assert.ok(page.includes(`/i/${t1}/go/google`)); assert.ok(!page.includes('class="cp"') && !page.includes('رمز دعوتك'), 'لا رمز معروض للمستخدم');
  const go = await fetch(`${base}/i/${t1}/go/google`, { redirect: 'manual' }); assert.equal(go.status, 302);
  const u = new URL(go.headers.get('location'));
  assert.equal((await cb('google', { state: u.searchParams.get('state'), id_token: sign(claimsFor(u.searchParams.get('nonce'), { sub: 'g-w1', email: 'w1@x.y', name: 'فني ويب' })) })).status, 200);
  assert.equal(st.workers.w_web.claimed, true); const uid = st.workers.w_web.userId; assert.ok(uid); assert.equal(st.users[uid].role, 'worker');
  // 2) من التطبيق: مستخدم مسجّل يربط نفسه بالرابط
  const b = await begin(); await cb('google', { state: b.state, id_token: sign(claimsFor(b.nonce, { sub: 'g-w2', email: 'w2@x.y', name: 'فني تطبيق' })) });
  const tok = (await call('GET', `/api/auth/poll?h=${b.h}`)).j.token;
  assert.equal((await call('POST', '/api/link/bind', { path: '/x/abc' }, tok)).s, 400);
  const ok = await call('POST', '/api/link/bind', { path: `/i/${t2}` }, tok); assert.equal(ok.s, 200); assert.match(ok.j.message, /ربط/);
  assert.equal(st.workers.w_app.claimed, true);
  // ملف مأخوذ لا يُربط بحساب آخر
  const b3 = await begin(); await cb('google', { state: b3.state, id_token: sign(claimsFor(b3.nonce, { sub: 'g-w3', email: 'w3@x.y' })) });
  const tok3 = (await call('GET', `/api/auth/poll?h=${b3.h}`)).j.token;
  assert.equal((await call('POST', '/api/link/bind', { path: `/i/${t2}` }, tok3)).s, 409);
  // رابط مرشَّح /j/
  const j = require('../lib/journeys'); const c = j.add({ name: 'مرشح التطبيق', phone: '0555000999', role: 'tech' }, (x) => '966' + String(x).replace(/^0/, ''), { role: 'owner', name: '' }).contact;
  assert.equal((await call('POST', '/api/link/bind', { path: `/j/${c.token}` }, tok3)).s, 200); assert.ok(c.userId);
  assert.equal((await call('POST', '/api/link/bind', { path: `/j/${'0'.repeat(32)}` }, tok3)).s, 404);
});
