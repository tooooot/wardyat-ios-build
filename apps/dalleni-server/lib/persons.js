// الملف الدائم لكل شخص: مفتاحه بصمة مجزأة لرقمه، فلا اسم ولا رقم هنا. يبقى بعد الحذف ليُعرف إن عاد (قرار المالك 2026-12-07)
const crypto = require('crypto');
const store = require('./store');
const d = () => store.data();
const all = () => (d().persons = d().persons || {});
// بمفتاح سرّي في الخادم: لا يُستخرج الرقم من البصمة بتجربة الأرقام. تغيير AUTH_SECRET يُضيّع السجلات
const secret = () => process.env.AUTH_SECRET || process.env.ADMIN_KEY || 'dalleni';
const keyOf = (phone) => (phone ? crypto.createHmac('sha256', secret()).update('person:' + String(phone).replace(/\D/g, '')).digest('hex') : null);
const get = (phone) => { const k = keyOf(phone); return k ? all()[k] || null : null; };
function ensure(phone) { const k = keyOf(phone); if (!k) return null; return (all()[k] = all()[k] || { log: [] }); }
function note(phone, role, action, reason, by) {
  const p = ensure(phone); if (!p) return false;
  p.log.push({ t: Date.now(), role, action, reason: reason ? String(reason).slice(0, 160) : null, by: by || null });
  if (p.log.length > 200) p.log.splice(0, 50);
  store.save(); return true;
}
const banned = (phone) => { const p = get(phone); return (p && p.banned) || null; };
function ban(phone, reason, by) { const p = ensure(phone); if (!p) return false; p.banned = { at: Date.now(), reason: String(reason || '').slice(0, 160), by: by || null }; store.save(); return true; }
function unban(phone) { const p = get(phone); if (!p || !p.banned) return false; delete p.banned; store.save(); return true; }
const BANNED_MSG = 'هذا الرقم موقوف من إدارة معلم. للمراجعة تواصل مع الدعم';
module.exports = { get, ensure, note, banned, ban, unban, keyOf, BANNED_MSG };
