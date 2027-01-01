// العين (2026-12-09): خط زمني لكل مستخدم: الشاشات والضغطات والخمول والضغطات المتكررة (ضغطة ميتة).
// الخصوصية: أسماء شاشات ومفاتيح أزرار وأزمنة فقط؛ لا نصوص مكتوبة ولا أرقام ولا محتوى. الحفظ ٣٠ يوماً.
const fs = require('fs'); const path = require('path');
const DAYS = 30; const KINDS = new Set(['screen', 'tap', 'idle', 'fg', 'bg', 'rage', 'dead', 'err', 'api', 'toast']);   // dead: ضغطة لم يتغيّر بعدها شيء · err: خطأ JS · api: طلب فشل · toast: رسالة ظهرت للمستخدم
let DIR = null; let onRage = () => {};
const taps = new Map();   // did → آخر الضغطات للكشف عن التكرار
const clip = (s, n) => String(s == null ? '' : s).replace(/[^\p{L}\p{N}_:\-. ]/gu, '').slice(0, n);
const okId = (s) => /^[A-Za-z0-9_-]{8,40}$/.test(String(s || ''));
const dayOf = (t) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);
function init(dir, rage) {
  DIR = path.join(dir, 'eye'); onRage = rage || onRage;
  try { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); } catch (_) {}
  purge(); setInterval(purge, 6 * 3600e3).unref();
}
function purge() {
  if (!DIR) return; const cut = dayOf(Date.now() - DAYS * 864e5);
  try { for (const f of fs.readdirSync(DIR)) if (/^\d{4}-\d\d-\d\d\.jsonl$/.test(f) && f.slice(0, 10) < cut) fs.unlinkSync(path.join(DIR, f)); } catch (_) {}
}
/** يستقبل دفعة أحداث من التطبيق. يعيد عدد المقبول */
function ingest(body, user) {
  if (!DIR || !body || !okId(body.did)) return 0;
  const evs = Array.isArray(body.ev) ? body.ev.slice(0, 100) : []; const now = Date.now(); const out = [];
  for (const e of evs) {
    if (!e || !KINDS.has(e.k)) continue;
    const t = Number(e.t) > 1e12 && Number(e.t) < now + 60e3 ? Number(e.t) : now;
    const row = { t, did: body.did, u: user ? user.id : null, r: user ? user.role : null, k: e.k, n: clip(e.n, 60), s: clip(e.s, 30), v: clip(body.ver, 12) };
    out.push(row);
    if (e.k === 'tap') {   // ثلاث ضغطات على المفتاح نفسه خلال ١٠ ثوانٍ = ضغطة ميتة غالباً
      const a = (taps.get(body.did) || []).filter((x) => t - x.t < 10e3 && x.n === row.n); a.push({ t, n: row.n }); taps.set(body.did, a);
      if (a.length === 3) { const r2 = { ...row, k: 'rage' }; out.push(r2); try { onRage(user, r2); } catch (_) {} }
    }
  }
  if (taps.size > 500) taps.clear();
  if (out.length) { try { for (const [day, rows] of Object.entries(out.reduce((o, r) => { (o[dayOf(r.t)] = o[dayOf(r.t)] || []).push(r); return o; }, {}))) fs.appendFileSync(path.join(DIR, day + '.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n', { mode: 0o600 }); } catch (_) {} }
  return out.length;
}
function readDays(n) {
  if (!DIR) return []; const rows = [];
  try { const fs0 = fs.readdirSync(DIR).filter((f) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)).sort().slice(-n); for (const f of fs0) for (const l of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) if (l) { try { rows.push(JSON.parse(l)); } catch (_) {} } } catch (_) {}
  return rows;
}
/** الخط الزمني لمستخدم: أحداثه + أحداث أجهزته من التشخيص (أخطاء واتصال) مرتبة بالزمن */
function timeline(userId, devEvents, limit = 200, days = 7) {
  const mine = readDays(days).filter((r) => r.u === userId);
  const dids = new Set(mine.map((r) => r.did));
  const ev = mine.map((r) => ({ t: r.t, k: r.k, n: r.n, src: 'eye' }));
  for (const e of devEvents || []) ev.push({ t: e.t, k: e.k, n: String(e.m || '').slice(0, 80), src: e.s || 'app' });
  ev.sort((a, b) => a.t - b.t);
  const last = ev.slice(-limit);
  const count = (k) => mine.filter((r) => r.k === k).length;
  return { events: last, summary: { screens: count('screen'), taps: count('tap'), rage: count('rage'), idle: count('idle'), devices: dids.size, last: mine.length ? mine[mine.length - 1].t : null, lastScreen: (mine.filter((r) => r.k === 'screen').pop() || {}).n || null } };
}
/** الأجهزة التي فيها خلل (آخر n يوماً): لكل جهاز أعداد الأخطاء والضغطات الميتة والطلبات الفاشلة، وآخر ما فعله قبل أول خلل */
function defects(days = 2) {
  const rows = readDays(days); const by = {};
  for (const r of rows) (by[r.did] = by[r.did] || []).push(r);
  const bad = new Set(['dead', 'err', 'api', 'rage']); const out = [];
  for (const [did, evs] of Object.entries(by)) {
    evs.sort((a, b) => a.t - b.t);
    const n = {}; for (const e of evs) if (bad.has(e.k)) n[e.k] = (n[e.k] || 0) + 1;
    if (!Object.keys(n).length) continue;
    const i = evs.findIndex((e) => bad.has(e.k));
    out.push({ did, user: (evs.find((e) => e.u) || {}).u || null, role: (evs.find((e) => e.r) || {}).r || null, ver: evs[evs.length - 1].v, counts: n, last: evs[evs.length - 1].t,
      around: evs.slice(Math.max(0, i - 6), i + 3).map((e) => ({ t: e.t, k: e.k, n: e.n, s: e.s })) });
  }
  return out.sort((a, b) => b.last - a.last);
}
/** خط زمني لجهاز واحد (لا لمستخدم) */
function device(did, limit = 300, days = 3) { return readDays(days).filter((r) => r.did === did).slice(-limit); }
module.exports = { init, ingest, timeline, purge, defects, device };
