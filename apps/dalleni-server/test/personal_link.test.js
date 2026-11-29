process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const crypto = require('crypto');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-plink-${Date.now()}.json`);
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


const j = require('../lib/journeys');
const actions = require('../lib/actions');
const noRedirect = (p) => fetch(base + p, { redirect: 'manual' });

test('الرابط الشخصي: صفحة ترحيب، ثم الدخول بـ Google يربط الحساب بسجل المرشَّح وينقله ويرفع علم «تقدّم»', async () => {
  const c = j.add({ name: 'محل النور', phone: '0555000111', role: 'area', craft: 'ac', area: 'رابغ' }, (x) => '966' + String(x).replace(/^0/, ''), { role: 'owner', name: '' }).contact;
  while (j.JOURNEYS.area[c.step].kind !== 'signup') j.move(c, 1);
  const step0 = c.step;
  assert.ok(j.view(c).current.text.includes(`/j/${c.token}`), 'الرابط الشخصي داخل نص خطوة التسجيل');
  const bad = await noRedirect(`/j/${'0'.repeat(32)}`); assert.equal(bad.status, 404);
  const page = await noRedirect(`/j/${c.token}`); assert.equal(page.status, 200);
  const txt = await page.text(); assert.ok(txt.includes('Google') && txt.includes(`/j/${c.token}/go/google`));
  const go = await noRedirect(`/j/${c.token}/go/google`); assert.equal(go.status, 302);
  const u = new URL(go.headers.get('location'));
  assert.equal(u.searchParams.get('redirect_uri'), 'http://t/auth/google/callback');
  const r = await cb('google', { state: u.searchParams.get('state'), id_token: sign(claimsFor(u.searchParams.get('nonce'), { sub: 'g-plink', email: 'n@n.n', name: 'صاحب المحل' })) });
  assert.equal(r.status, 200);
  assert.ok(c.userId, 'رُبط الحساب بلا رمز'); assert.equal(c.step, step0 + 1);
  assert.match(c.news.text, /بالرابط الشخصي/);
  const owner = actions.compute({ role: 'owner', name: '' }, { inScope: () => true, userInScope: () => true });
  const card = owner.cards.find((x) => x.key === 'progress'); assert.ok(card && card.count >= 1);
  const other = actions.compute({ role: 'area', name: 'غيره' }, { inScope: () => true, userInScope: () => true });
  assert.equal(other.cards.some((x) => x.key === 'progress'), false, 'لا يرى تقدّم مرشحي غيره');
  // دخول ثانٍ لا يكرر الانتقال
  const go2 = await noRedirect(`/j/${c.token}/go/google`); const u2 = new URL(go2.headers.get('location'));
  await cb('google', { state: u2.searchParams.get('state'), id_token: sign(claimsFor(u2.searchParams.get('nonce'), { sub: 'g-plink', email: 'n@n.n' })) });
  assert.equal(c.step, step0 + 1);
});

test('إتمام الدورة بالرابط يرفع علم التقدّم أيضاً', () => {
  const c = { id: 'jt9', name: 'ف', role: 'area', step: 6, token: 'c'.repeat(32), history: [], createdAt: 1 };
  j.contacts()[c.id] = c;
  assert.equal(j.completeCourse(c.token, 'area', j.COURSES.area.quiz.map((q) => q.ok)).moved, true);
  assert.match(c.news.text, /أتمّ الدورة/);
});
