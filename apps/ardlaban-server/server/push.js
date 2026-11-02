// إشعارات أندرويد عبر FCM HTTP v1 بلا اعتماديات (مفتاح حساب الخدمة في data/fcm-sa.json).
// iOS (APNs) غير مُفعَّل بعد: يُضاف عند تجهيز تطبيق آبل.
const crypto = require('crypto'), fs = require('fs');
const SA_FILE = process.env.FCM_SA_FILE || '/data/fcm-sa.json';
const stats = { sent: 0, failed: 0, pruned: 0, skipped: 0 };
let tok = null;
const b64 = (b) => Buffer.from(b).toString('base64url');
const account = () => { try { const j = JSON.parse(fs.readFileSync(SA_FILE, 'utf8')); return j.private_key && j.client_email && j.project_id ? j : null; } catch { return null; } };
async function accessToken(a) {
  if (tok && tok.exp > Date.now() + 60000) return tok.v;
  const iat = Math.floor(Date.now() / 1000), head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64(JSON.stringify({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(a.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${sig}` });
  const j = await r.json(); if (!j.access_token) throw new Error('رفض Google التوقيع');
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return tok.v;
}
// يرسل لقائمة رموز أندرويد؛ يعيد الرموز غير الصالحة لتُحذف
async function sendAndroid(tokens, { title, body, url }) {
  const a = account(); if (!a) { stats.skipped += tokens.length; return []; }
  const t = await accessToken(a), dead = [];
  for (const token of tokens) {
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'content-type': 'application/json' },
        body: JSON.stringify({ message: { token, notification: { title, body }, data: { url: url || '/' }, android: { priority: 'HIGH', notification: { channel_id: 'offers' } } } }) });
      if (r.ok) stats.sent++; else { stats.failed++; const j = await r.json().catch(() => ({})); if (/UNREGISTERED|INVALID_ARGUMENT|NOT_FOUND/.test(JSON.stringify(j))) { dead.push(token); stats.pruned++; } }
    } catch { stats.failed++; }
  }
  return dead;
}
module.exports = { sendAndroid, configured: () => !!account(), stats };
