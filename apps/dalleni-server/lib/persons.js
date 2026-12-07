// الملف الدائم لكل شخص: مفتاحه بصمة مجزأة لرقمه أو بريده أو حساب دخوله، فلا اسم ولا رقم ولا بريد هنا. يبقى بعد الحذف ليُعرف إن عاد (قرار المالك 2026-12-07)
const crypto = require('crypto');
const store = require('./store');
const d = () => store.data();
const all = () => (d().persons = d().persons || {});
// بمفتاح سرّي في الخادم: لا يُستخرج الرقم من البصمة بتجربة الأرقام. تغيير AUTH_SECRET يُضيّع السجلات
const secret = () => process.env.AUTH_SECRET || process.env.ADMIN_KEY || 'dalleni';
const hash = (v) => crypto.createHmac('sha256', secret()).update('person:' + v).digest('hex');
const keyOf = (phone) => (phone ? hash(String(phone).replace(/\D/g, '')) : null);
// «who»: رقم جوال، أو {phone, email, identities}: من دخل بقوقل أو آبل قد لا يكون له رقم
function keysOf(who) {
  if (!who) return [];
  if (typeof who !== 'object') return [keyOf(who)];
  const k = [keyOf(who.phone)];
  if (who.email) k.push(hash('email:' + String(who.email).toLowerCase()));
  for (const i of who.identities || []) k.push(hash('id:' + i));
  return k.filter(Boolean);
}
const alias = () => (d().personAlias = d().personAlias || {});
const primaries = (keys) => [...new Set(keys.map((k) => (d().personAlias || {})[k] || k).filter((k) => all()[k]))];
function get(who) {
  const hit = primaries(keysOf(who)).map((k) => all()[k]);
  if (hit.length < 2) return hit[0] || null;
  return { log: hit.flatMap((p) => p.log).sort((a, b) => a.t - b.t), banned: (hit.find((p) => p.banned) || {}).banned, ask: (hit.find((p) => p.ask) || {}).ask };
}
// سجل واحد للشخص: كل معرّفاته تشير إليه، وإن ظهر أن سجلين لشخص واحد دُمجا
function ensure(who) {
  const keys = keysOf(who); if (!keys.length) return null;
  const hit = primaries(keys); const main = hit[0] || keys[0];
  const p = (all()[main] = all()[main] || { log: [] });
  for (const k of hit.slice(1)) {
    const o = all()[k]; p.log = p.log.concat(o.log).sort((a, b) => a.t - b.t);
    if (o.banned) p.banned = p.banned || o.banned;
    if (o.ask) p.ask = p.ask || o.ask;
    delete all()[k];
    for (const [a, to] of Object.entries(alias())) if (to === k) alias()[a] = main;
    alias()[k] = main;
  }
  for (const k of keys) if (k !== main) alias()[k] = main;
  return p;
}
function note(who, role, action, reason, by) {
  const p = ensure(who); if (!p) return false;
  p.log.push({ t: Date.now(), role, action, reason: reason ? String(reason).slice(0, 160) : null, by: by || null });
  if (p.log.length > 200) p.log.splice(0, 50);
  store.save(); return true;
}
/** تسجيل حساب جديد: من له أثر سابق «عاد وسجّل» */
const joined = (who, role) => note(who, role, ((get(who) || {}).log || []).length ? 'rejoin' : 'register', null, null);
const banned = (who) => { const p = get(who); return (p && p.banned) || null; };
function ban(who, reason, by) { const p = ensure(who); if (!p) return false; p.banned = { at: Date.now(), reason: String(reason || '').slice(0, 160), by: by || null }; store.save(); return true; }
function unban(who) { if (!banned(who)) return false; delete ensure(who).banned; store.save(); return true; }
const BANNED_MSG = 'هذا الحساب محظور من إدارة معلم. للمراجعة تواصل مع الدعم';
module.exports = { get, ensure, note, joined, banned, ban, unban, keyOf, keysOf, BANNED_MSG };
