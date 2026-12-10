// إشعارات الجوال بلا اعتماديات: أندرويد عبر FCM HTTP v1 (توقيع JWT بمفتاح حساب الخدمة)، وiOS مباشرة عبر APNs (HTTP/2 بتوقيع ES256).
// يعمل فور وضع ملف حساب الخدمة (data/fcm-service-account.json أو من لوحة الإدارة)، وقبل ذلك يسجّل «تخطّي» صادقاً.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http2 = require('http2');
const store = require('./store');

const SA_FILE = process.env.FCM_SA_FILE || path.join(path.dirname(process.env.DB_FILE || '/data/db.json'), 'fcm-service-account.json');
const stats = { sent: 0, failed: 0, skipped: 0, pruned: 0 };
let tok = null;                        // { value, exp }
let http = (...a) => fetch(...a);      // قابل للاستبدال في الاختبارات

const b64 = (b) => Buffer.from(b).toString('base64url');
function account() {
  try { const j = JSON.parse(fs.readFileSync(SA_FILE, 'utf8')); return j.private_key && j.client_email && j.project_id ? j : null; } catch (_) { return null; }
}
const configured = () => !!account();
function saveAccount(text) {
  const j = JSON.parse(text);
  if (!j.private_key || !j.client_email || !j.project_id) throw new Error('الملف ليس مفتاح حساب خدمة صالحاً');
  crypto.createSign('RSA-SHA256').update('x').sign(j.private_key);        // يتحقق أن المفتاح صالح
  fs.mkdirSync(path.dirname(SA_FILE), { recursive: true });
  fs.writeFileSync(SA_FILE, JSON.stringify(j), { mode: 0o600 }); tok = null;
  return { project: j.project_id, email: j.client_email };
}

async function accessToken(a) {
  if (tok && tok.exp > Date.now() + 60000) return tok.value;
  const iat = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64(JSON.stringify({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(a.private_key).toString('base64url');
  const r = await http('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${sig}` });
  const j = await r.json();
  if (!j.access_token) throw new Error('رفض Google التوقيع: ' + (j.error_description || j.error || r.status));
  tok = { value: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tok.value;
}

// يُحفظ مع البيانات: إعادة تشغيل الخادم لا تمسح ما أُرسل
function log(e) { const db = store.data(); const a = db.pushLog || (db.pushLog = []); a.push({ at: Date.now(), ...e }); if (a.length > 200) a.splice(0, a.length - 200); store.save(); }

// ───── iOS: APNs مباشرة (مفتاح .p8 من حساب المطوّر، بلا Firebase)
const apnsCfg = () => {
  const f = process.env.APNS_P8_FILE, kid = process.env.APNS_KEY_ID, team = process.env.APNS_TEAM_ID;
  if (!f || !kid || !team) return null;
  try { return { key: fs.readFileSync(f, 'utf8'), kid, team, topic: process.env.APNS_TOPIC || 'net.wardyat.dalleni', host: process.env.APNS_HOST || 'api.push.apple.com' }; } catch (_) { return null; }
};
let apnsJwtCache = null;               // { value, at }
function apnsJwt(c) {
  if (apnsJwtCache && apnsJwtCache.kid === c.kid && Date.now() - apnsJwtCache.at < 40 * 60 * 1000) return apnsJwtCache.value;
  const head = b64(JSON.stringify({ alg: 'ES256', kid: c.kid })), claim = b64(JSON.stringify({ iss: c.team, iat: Math.floor(Date.now() / 1000) }));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${claim}`), { key: c.key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  apnsJwtCache = { value: `${head}.${claim}.${sig}`, at: Date.now(), kid: c.kid }; return apnsJwtCache.value;
}
// النقل الفعلي (قابل للاستبدال في الاختبارات): يعيد { status, body }
let apnsSend = (host, headers, payload) => new Promise((resolve, reject) => {
  const cl = http2.connect(`https://${host}`); let done = false;
  const fin = (fn, v) => { if (done) return; done = true; try { cl.close(); } catch (_) {} fn(v); };
  cl.on('error', (e) => fin(reject, e)); cl.setTimeout(15000, () => fin(reject, new Error('انتهت مهلة APNs')));
  const rq = cl.request({ ':method': 'POST', ...headers }); let st = 0, buf = '';
  rq.on('response', (h) => { st = h[':status']; }); rq.setEncoding('utf8'); rq.on('data', (c) => { buf += c; });
  rq.on('end', () => fin(resolve, { status: st, body: buf })); rq.on('error', (e) => fin(reject, e));
  rq.end(payload);
});
function apnsPayload(message) {
  const data = Object.fromEntries(Object.entries(message.data || {}).map(([k, v]) => [k, String(v)]));
  // badgeOnly: تحديث رقم الأيقونة بصمت (لا نص ولا صوت)؛ badge: الرقم يرافق الإشعار العادي
  if (message.badgeOnly) return JSON.stringify({ aps: { badge: Number(message.badge) || 0 }, ...data });
  // silent: بلا صوت (لا يوجد مكافئ آيفوني لملء الشاشة بلا تدخل المستخدم؛ هذا أقرب بديل مسموح من آبل)
  return JSON.stringify({ aps: { alert: { title: message.title, body: message.body }, ...(message.silent ? {} : { sound: 'default' }), ...(message.category ? { category: String(message.category) } : {}), ...(message.timeSensitive ? { 'interruption-level': 'time-sensitive' } : {}), ...(message.badge != null ? { badge: Number(message.badge) || 0 } : {}), ...(message.tag ? { 'thread-id': String(message.tag) } : {}) }, ...data });
}
async function sendApns(user, dev, message) {
  const c = apnsCfg();
  if (!c) { stats.skipped++; log({ to: user.id, title: message.title, skipped: 'APNs غير مفعّل' }); return 0; }
  const headers = { ':path': `/3/device/${dev.token}`, authorization: `bearer ${apnsJwt(c)}`, 'apns-topic': c.topic, 'apns-push-type': 'alert',
    'apns-priority': message.urgent ? '10' : '5', 'apns-expiration': String(Math.floor(Date.now() / 1000) + (message.urgent ? 600 : 3600)), 'content-type': 'application/json' };
  try {
    const r = await apnsSend(c.host, headers, apnsPayload(message));
    if (r.status === 200) { stats.sent++; log({ to: user.id, title: message.title, ok: true, via: 'apns' }); return 1; }
    stats.failed++; log({ to: user.id, title: message.title, error: `APNs ${r.status} ${String(r.body).slice(0, 120)}` });
    if (r.status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(r.body || '')) { unregister(user, dev.token); stats.pruned++; }
  } catch (e) { stats.failed++; log({ to: user.id, title: message.title, error: 'APNs ' + e.message }); }
  return 0;
}

// تسجيل جهاز المستخدم (حتى 5 أجهزة، الأحدث يبقى)
function register(user, token, platform) {
  token = String(token || '').slice(0, 400); if (token.length < 20) return false;
  user.devices = (user.devices || []).filter((d) => d.token !== token);
  const plat = /^[0-9a-f]{64,200}$/i.test(token) ? 'ios' : String(platform || 'android').slice(0, 10);   // رمز APNs سداسي طويل، ورمز FCM يحوي رموزاً أخرى
  user.devices.push({ token, platform: plat, at: Date.now() });
  user.devices = user.devices.slice(-5); store.save(); return true;
}
function unregister(user, token) { user.devices = (user.devices || []).filter((d) => d.token !== token); store.save(); }

// message: { title, body, data?:{}, tag?, urgent? }
async function send(user, message) {
  if (!user || !(user.devices || []).length) { stats.skipped++; return 0; }
  let n = 0;
  for (const dev of [...user.devices]) if (dev.platform === 'ios') n += await sendApns(user, dev, message);
  const droid = message.badgeOnly ? [] : user.devices.filter((d) => d.platform !== 'ios');       // رقم الأيقونة الصامت لـiOS فقط
  if (!droid.length) return n;
  const a = account();
  if (!a) { stats.skipped++; log({ to: user.id, title: message.title, skipped: 'FCM غير مفعّل' }); return n; }
  let at; try { at = await accessToken(a); } catch (e) { stats.failed++; log({ to: user.id, title: message.title, error: e.message }); return n; }
  for (const dev of droid) {
    // fullScreen: رسالة data فقط (لا notification) ليعالجها التطبيق بنفسه ويعرضها بشاشة كاملة كالمكالمة. silent: بلا صوت ولا اهتزاز (fs=2، قناة alert_silent)
    const dataObj = Object.fromEntries(Object.entries({ ...(message.data || {}), ...(message.fullScreen ? { title: message.title, body: message.body, fs: message.silent ? '2' : '1' } : {}) }).map(([k, v]) => [k, String(v)]));
    const body = { message: { token: dev.token, ...(message.fullScreen ? {} : { notification: { title: message.title, body: message.body } }),
      data: dataObj,
      android: { priority: message.urgent ? 'HIGH' : 'NORMAL', ttl: message.urgent ? '600s' : '3600s', notification: { channel_id: message.silent ? 'alert_silent' : message.urgent ? 'urgent' : 'default', tag: message.tag || undefined, ...(message.silent ? {} : { sound: 'default' }), ...(message.badge != null ? { notification_count: Number(message.badge) || 0 } : {}) } },
      apns: { headers: { 'apns-priority': message.urgent ? '10' : '5' }, payload: { aps: { sound: 'default', ...(message.badge != null ? { badge: Number(message.badge) || 0 } : {}) } } } } };
    try {
      const r = await http(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${at}` }, body: JSON.stringify(body) });
      if (r.ok) { n++; stats.sent++; log({ to: user.id, title: message.title, ok: true }); }
      else {
        const t = await r.text(); stats.failed++; log({ to: user.id, title: message.title, error: `${r.status} ${t.slice(0, 120)}` });
        if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(t)) { unregister(user, dev.token); stats.pruned++; }
      }
    } catch (e) { stats.failed++; log({ to: user.id, title: message.title, error: e.message }); }
  }
  return n;
}

const diags = [];                      // آخر تقارير الجهاز عن تسجيل الإشعارات
function diag(user, b) { diags.push({ at: Date.now(), user: user.id, name: user.name || '', ok: !!b.ok, log: String(b.log || '').slice(0, 900), devices: (user.devices || []).length }); if (diags.length > 15) diags.shift(); }
const state = () => ({ diags: diags.slice(-6).reverse(), configured: configured(), apns: (() => { const c = apnsCfg(); return c ? { configured: true, keyId: c.kid, topic: c.topic } : { configured: false }; })(), project: (account() || {}).project_id || null, ...stats, recent: (store.data().pushLog || []).slice(-30).reverse() });
module.exports = { diag, register, unregister, send, configured, saveAccount, state, setHttp: (f) => { http = f; tok = null; }, setApns: (f) => { apnsSend = f; apnsJwtCache = null; } };
