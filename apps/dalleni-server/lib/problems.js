// تنبيه المالك لحظة تعثّر مستخدم: من أحداث تشخيص الأجهزة وأعطال الخادم. لا يرسل شيئاً لغير المالك.
// ويكتب كل تنبيه في problems.jsonl ليُتابَع من السيرفر.
const fs = require('fs'); const path = require('path');
const QUIET = 30 * 60e3; const PER_HOUR = 20;
let FILE = null; let send = () => {};
const seen = new Map(); const bursts = new Map(); let sentAt = [];
function init(dir, notify) { FILE = path.join(dir, 'problems.jsonl'); send = notify || send; reset(); }
function reset() { seen.clear(); bursts.clear(); sentAt = []; }
const status = (m) => Number((/ ([45]\d\d) /.exec(m + ' ') || [])[1] || 0);
const ms = (m) => Number((/ (\d+)ms/.exec(m) || [])[1] || 0);
const route = (m) => String(m).split(' ').slice(0, 2).join(' ');
// يتكرر n مرات خلال عشر دقائق؟
function burst(key, n, now) { const a = (bursts.get(key) || []).filter((t) => now - t < 600e3); a.push(now); bursts.set(key, a); return a.length >= n; }
function classify(d, e, now) {
  const m = String(e.m || '');
  if (e.s === 'srv') return ['auth_fail', 'link_fail', 'link_bind_fail'].includes(e.k) ? { title: e.k === 'auth_fail' ? 'تعذّر على مستخدم الدخول' : 'رابط دعوة لم يعمل', detail: m, key: e.k } : null;
  if (e.k === 'js_err' || e.k === 'promise_err') return { title: 'عطل في الواجهة', detail: m, key: e.k + m.slice(0, 60) };
  if (e.k === 'api_fail') {
    const s = status(m);
    if (s >= 500) return { title: 'خطأ من الخادم', detail: m, key: '5xx' + route(m) };
    // رفضٌ مفهوم مرة واحدة؛ ثلاث مرات يعني أن صاحبه عالق
    if (s >= 400 && s !== 401 && burst(d.did + route(m), 3, now)) return { title: 'مستخدم عالق', detail: m, key: 'stuck' + route(m) };
    return null;
  }
  // الفشل الفوري = التطبيق في الخلفية، فلا يُنبَّه. المهم ما انتظره المستخدم
  if (e.k === 'slow' || (e.k === 'api_err' && ms(m) >= 3000 && ms(m) < 120000)) return burst(d.did + 'net', 3, now) ? { title: 'اتصال بطيء أو منقطع', detail: m, key: 'net' } : null;
  return null;
}
function raise(who, p, now) {
  const key = who + '|' + p.key;
  if (now - (seen.get(key) || 0) < QUIET) return false;
  seen.set(key, now);
  const row = { at: now, title: p.title, who: p.who || '', device: p.device || '', detail: String(p.detail || '').slice(0, 240) };
  try { fs.appendFileSync(FILE, JSON.stringify(row) + '\n', { mode: 0o600 }); } catch (_) {}
  sentAt = sentAt.filter((t) => now - t < 3600e3);
  if (sentAt.length >= PER_HOUR) return false;
  sentAt.push(now);
  send({ title: '⚠️ ' + p.title, body: [row.who, row.device, row.detail].filter(Boolean).join(' · ').slice(0, 180) });
  return true;
}
function event(d, e) {
  try {
    const now = Date.now(); if (now - e.t > 15 * 60e3) return false;   // حدث قديم أُرسل متأخراً
    const p = classify(d, e, now); if (!p) return false;
    return raise(d.did, { ...p, who: d.user ? d.user.name : 'زائر', device: [d.model, d.os, d.net].filter(Boolean).join(' ') }, now);
  } catch (_) { return false; }
}
// عطل من التطبيق (client-error) أو من الخادم
function crash(title, detail, who) {
  const t = String(detail || '');
  if (/^(perm |ok perm|timeout perm)/.test(t)) return false;   // تشخيص إذن الموقع، ليس عطلاً
  return raise(who || 'server', { title, detail: t, who, key: t.slice(0, 60) }, Date.now());
}
// من فتح دعوته ولم يصل: ليس خطأً يُسجَّل بل غيابٌ، فيُفحص دورياً. يعيد true إن تغيّر شيء يلزم حفظه
const WAIT = 10 * 60e3;
const plat = (ua) => (/iphone|ipad|^ios/i.test(ua || '') ? 'ios' : /android/i.test(ua || '') ? 'android' : '');
function stage(inv) {
  if (inv.boundAt) return 'دخل وارتبط ولم يكمل بياناته';
  const ev = inv.evidence || []; const web = ev.filter((e) => e.k === 'web_open').pop();
  const p = plat(web && web.ua);
  const mine = (k) => ev.some((e) => e.k === k && plat(e.ua) === p);   // فتح المالك للرابط من جواله لا يُحسب
  if (mine('app_match')) return 'فتح التطبيق وسُئل «هل أنت؟» ولم يؤكد';
  if (mine('app_open')) return 'فتح التطبيق ولم يكتمل الربط';
  if (mine('web_login')) return 'فتح صفحة الدخول ولم يُكمل';
  return 'فتح صفحة الدعوة ولم يصل للتطبيق' + (p === 'ios' ? ' (آيفون)' : p ? ' (أندرويد)' : '');
}
function stalled(list, now = Date.now()) {
  let changed = false;
  for (const inv of list) {
    const from = inv.boundAt || inv.openedAt;
    if (!from || inv.doneAt || inv.expiresAt < now || now - from < WAIT || now - from > 24 * 3600e3) continue;
    const k = inv.boundAt ? 'stallSetup' : 'stall';
    inv.pushed = inv.pushed || {}; if (inv.pushed[k]) continue;
    inv.pushed[k] = now; changed = true;
    raise(inv.id + k, { title: 'دعوة توقفت: ' + inv.name, who: inv.phone || '', detail: stage(inv), key: k }, now);
  }
  return changed;
}
module.exports = { init, event, crash, reset, stalled, stage };
