// تسجيل الدخول بـ Google وApple (OpenID Connect، مسار id_token + form_post) — بلا مكتبات.
// مبني على نفس تصميم src/auth.py في مستشاري: الحالة موقّعة HMAC، والتطبيق يستطلع رمز تسليم
// لأن الدخول داخل WebView ممنوع عند Google فيُفتح المتصفح الخارجي.
const crypto = require('crypto');
const cfg = require('./config');

const PROVIDERS = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', jwks: 'https://www.googleapis.com/oauth2/v3/certs',
    iss: ['https://accounts.google.com', 'accounts.google.com'], env: 'GOOGLE_CLIENT_ID', scope: 'openid email profile' },
  apple: { auth: 'https://appleid.apple.com/auth/authorize', jwks: 'https://appleid.apple.com/auth/keys',
    iss: ['https://appleid.apple.com'], env: 'APPLE_SERVICES_ID', scope: 'name email' },
};
const STATE_TTL = 15 * 60 * 1000;
const jwksCache = {};

const APPLE_NATIVE_AUD = 'net.wardyat.dalleni';   // الدخول الأصلي داخل تطبيق iOS: جمهور الرمز هو معرّف الحزمة لا Services ID
const clientId = (p) => (process.env[PROVIDERS[p].env] || '').trim();
const enabled = () => Object.keys(PROVIDERS).filter((p) => clientId(p));
const secret = () => crypto.createHash('sha256').update('auth:' + (process.env.AUTH_SECRET || 'dev-secret')).digest();
const b64e = (b) => Buffer.from(b).toString('base64url');

function makeState(provider, handoff) {
  const nonce = crypto.randomBytes(16).toString('base64url');
  const body = [provider, handoff, nonce, Date.now()].join('.');
  const sig = b64e(crypto.createHmac('sha256', secret()).update(body).digest());
  return { state: `${body}.${sig}`, nonce };
}

function readState(state) {
  const parts = String(state || '').split('.');
  if (parts.length !== 5) throw new Error('state تالف');
  const body = parts.slice(0, 4).join('.');
  const want = b64e(crypto.createHmac('sha256', secret()).update(body).digest());
  const a = Buffer.from(parts[4]); const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('state غير موقّع');
  const [provider, handoff, nonce, ts] = parts;
  if (Date.now() - Number(ts) > STATE_TTL) throw new Error('انتهت مهلة الدخول');
  return { provider, handoff, nonce };
}

function authUrl(provider, handoff) {
  const { state, nonce } = makeState(provider, handoff);
  const q = new URLSearchParams({ client_id: clientId(provider), redirect_uri: `${cfg.baseUrl}/auth/${provider}/callback`,
    response_type: provider === 'google' ? 'id_token' : 'code id_token', response_mode: 'form_post',
    scope: PROVIDERS[provider].scope, state, nonce });
  if (provider === 'google') q.set('prompt', 'select_account');
  return `${PROVIDERS[provider].auth}?${q}`;
}

async function jwks(provider, force) {
  const hit = jwksCache[provider];
  if (hit && !force && Date.now() - hit.at < 3600e3) return hit.keys;
  const r = await fetch(PROVIDERS[provider].jwks, { headers: { 'user-agent': 'dalleni/1.0' }, signal: AbortSignal.timeout(10000) });
  const keys = Object.fromEntries((await r.json()).keys.filter((k) => k.kty === 'RSA').map((k) => [k.kid, k]));
  jwksCache[provider] = { at: Date.now(), keys };
  return keys;
}
const setJwksForTest = (provider, keys) => { jwksCache[provider] = { at: Date.now(), keys }; };

async function verifyIdToken(provider, token, nonce) {
  const [h64, p64, s64] = String(token).split('.');
  if (!h64 || !p64 || !s64) throw new Error('رمز تالف');
  const header = JSON.parse(Buffer.from(h64, 'base64url')); const claims = JSON.parse(Buffer.from(p64, 'base64url'));
  if (header.alg !== 'RS256') throw new Error('خوارزمية غير مقبولة');
  let keys = await jwks(provider);
  if (!keys[header.kid]) keys = await jwks(provider, true);
  const jwk = keys[header.kid];
  if (!jwk) throw new Error('مفتاح غير معروف');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h64}.${p64}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s64, 'base64url'));
  if (!ok) throw new Error('توقيع غير صالح');
  const now = Date.now() / 1000;
  if (!PROVIDERS[provider].iss.includes(claims.iss)) throw new Error('مُصدِر غير متوقع');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId(provider)) && !(provider === 'apple' && (aud.includes(APPLE_NATIVE_AUD) || aud.includes(APPLE_NATIVE_AUD + '.Clip')))) throw new Error('جمهور غير متوقع');
  if (!(claims.exp > now - 60 && (claims.iat || now) < now + 300)) throw new Error('رمز منتهٍ');
  if (String(claims.nonce || '') !== nonce) throw new Error('nonce لا يطابق');
  if (!claims.sub) throw new Error('بلا معرّف');
  return claims;
}

module.exports = { PROVIDERS, enabled, clientId, authUrl, readState, verifyIdToken, setJwksForTest };
