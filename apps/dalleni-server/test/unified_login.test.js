process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const crypto = require('crypto');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-ulogin-${Date.now()}.json`);
process.env.GOOGLE_CLIENT_ID = 'cid-test'; process.env.APPLE_SERVICES_ID = 'Net.test.signin';
process.env.AUTH_SECRET = 's'; process.env.BASE_URL = 'http://t'; process.env.DEV_OTP = '0'; process.env.ADMIN_KEY = 'k';
const { server } = require('../server');
const oauth = require('../lib/oauth');
const store = require('../lib/store');
store.data().staff = Object.assign(store.data().staff || {}, { mk9: { name: 'مسوّق', role: 'marketer', at: Date.now() } });   // بطاقة التقدّم للمدير تفترض مسوّقاً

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



const claims2 = (nonce, over = {}) => ({ iss: 'https://accounts.google.com', aud: 'cid-test', sub: 'g-u1', email: 'u1@b.c', email_verified: true, name: 'سعد', exp: Date.now() / 1000 + 600, iat: Date.now() / 1000, nonce, ...over });
const startWith = async (invite) => { const j = (await call('POST', '/api/auth/start', { provider: 'google', ...(invite ? { invite } : {}) })).j; const u = new URL(j.url); return { h: j.handoff, state: u.searchParams.get('state'), nonce: u.searchParams.get('nonce') }; };
const inviteSup = async (name, phone) => (await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name, phone }] }, null, 'k')).j.added[0];

const admin = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
test('الدخول والربط في طلب واحد: poll يعيد الرمز ونتيجة الربط، ولا حاجة لطلب ربط ثانٍ', async () => {
  const inv = (await admin('/api/admin/invites', { type: 'supervisor', items: [{ name: 'سعد', phone: '0555700001' }] })).j.added[0];
  const path_ = inv.link.replace('http://t', '');
  const b = await startWith(path_);
  const r = await cb('google', { state: b.state, id_token: sign(claims2(b.nonce)) }); assert.equal(r.status < 500, true);
  const p = (await call('GET', `/api/auth/poll?h=${b.h}`)).j;
  assert.equal(p.status, 'ok'); assert.ok(p.token);
  assert.equal(p.bound.ok, true); assert.equal(p.bound.type, 'supervisor'); assert.equal(p.bound.message, 'صرت مشرف منطقة');
  const me = (await call('GET', '/api/me', null, p.token)).j; assert.equal(me.user.staff.role, 'area', 'صار مشرفاً بلا طلب ربط منفصل');
  // طلب الربط القديم بعده لا يفسد شيئاً (يُعاد بأمان)
  assert.equal((await call('POST', '/api/link/bind', { path: path_ }, p.token)).s, 200);
});

test('دعوة مربوطة بحساب آخر: الدخول ينجح ونتيجة الربط خطأ بسببه، لا دور ممنوح', async () => {
  const inv = (await admin('/api/admin/invites', { type: 'supervisor', items: [{ name: 'خالد', phone: '0555700002' }] })).j.added[0];
  const path_ = inv.link.replace('http://t', '');
  const a = await startWith(path_); await cb('google', { state: a.state, id_token: sign(claims2(a.nonce, { sub: 'g-u2', email: 'u2@b.c' })) });
  assert.equal((await call('GET', `/api/auth/poll?h=${a.h}`)).j.bound.ok, true);
  const b = await startWith(path_); await cb('google', { state: b.state, id_token: sign(claims2(b.nonce, { sub: 'g-u3', email: 'u3@b.c' })) });
  const p = (await call('GET', `/api/auth/poll?h=${b.h}`)).j;
  assert.equal(p.status, 'ok'); assert.equal(p.bound.ok, false); assert.match(p.bound.error, /مربوط/);
  const me = (await call('GET', '/api/me', null, p.token)).j; assert.ok(!me.user.staff, 'لم يأخذ دور غيره');
});

test('رابط غير صالح الشكل يُتجاهل، والدخول العادي بلا invite لا يحمل bound', async () => {
  const b = await startWith('/l/zzz'); await cb('google', { state: b.state, id_token: sign(claims2(b.nonce, { sub: 'g-u4', email: 'u4@b.c' })) });
  const p = (await call('GET', `/api/auth/poll?h=${b.h}`)).j; assert.equal(p.status, 'ok'); assert.equal(p.bound, undefined);
});
