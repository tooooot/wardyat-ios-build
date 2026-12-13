'use strict';
// ثبات (آية اليوم سابقاً) — خادم بلا اعتماديات. البيانات: ملف JSON واحد + نسخ يومي.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUPS = path.join(DATA_DIR, 'backups');
const PORT = +process.env.PORT || 3000;
const ORIGIN = process.env.ORIGIN || 'https://thabat.wardyat.net';

const Q = JSON.parse(fs.readFileSync(path.join(SITE, 'data', 'quran.json'), 'utf8'));
const SURAH = Object.fromEntries(Q.map(s => [s.n, s]));
const STARTS = Q.map(s => s.n);
const INT = [1, 3, 7, 30, 30]; // فواصل المراجعة بالأيام
const REVIEW_CAP = 3;
// مستويات الحفظ (يختارها الأب): آيات جديدة يومياً وحد المراجعات اليومية
const LEVELS = { 1: { perDay: 1, rev: 3, name: 'مبتدئ' }, 2: { perDay: 2, rev: 5, name: 'ثابت' }, 3: { perDay: 3, rev: 7, name: 'نشيط' }, 4: { perDay: 4, rev: 10, name: 'مجتهد' } };
const levelOf = k => (LEVELS[k.level] ? +k.level : 1);

// ───────── التخزين ─────────
fs.mkdirSync(BACKUPS, { recursive: true });
let db = { families: [] };
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { /* أول تشغيل */ }
let saving = Promise.resolve();
function save() {
  saving = saving.then(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }).catch(e => console.error('save failed', e));
  return saving;
}
function backup() {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const d = new Date(Date.now() + 3 * 3600e3).toISOString();   // توقيت الرياض
    const f = path.join(BACKUPS, 'db-' + d.slice(0, 10) + '-' + d.slice(11, 13) + d.slice(14, 16) + '.json');
    fs.copyFileSync(DB_FILE, f);
    const all = fs.readdirSync(BACKUPS).filter(x => x.startsWith('db-')).sort();
    all.slice(0, Math.max(0, all.length - 60)).forEach(x => fs.unlinkSync(path.join(BACKUPS, x)));
  } catch (e) { console.error('backup failed', e); }
}
// لقطة قبل أي حذف (حساب/عائلة/ولد): تُحفظ 30 يوماً ثم تُمحى، وتُذكر في سياسة الخصوصية
function snapshot(reason) {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(DB_FILE, path.join(BACKUPS, `pre-delete-${reason}-${ts}.json`));
    for (const x of fs.readdirSync(BACKUPS).filter(n => n.startsWith('pre-delete-'))) {
      const p = path.join(BACKUPS, x); if (Date.now() - fs.statSync(p).mtimeMs > 30 * 86400e3) fs.unlinkSync(p);
    }
  } catch (e) { console.error('snapshot failed', e); }
}

// ───────── نسخ تسجيل التسميع للأب: تُحفظ هنا حتى يؤكد الأب استماعه أو 14 يوماً أيهما أقرب (قرار المالك 2026-11-05) ─────────
const RELAY_DIR = path.join(DATA_DIR, 'relay'); fs.mkdirSync(RELAY_DIR, { recursive: true });
const RELAY_TTL = +process.env.RELAY_TTL_MS || 14 * 24 * 3600e3;
db.relays = db.relays || [];
const relayOf = id => db.relays.find(r => r.id === id);
function dropRelay(id) {
  const r = relayOf(id); if (!r) return;
  try { fs.unlinkSync(path.join(RELAY_DIR, r.id + '.bin')); } catch (_) {}
  db.relays = db.relays.filter(x => x !== r);
  for (const f of db.families) for (const k of f.kids) for (const s of k.log) { if (s.rec === id) delete s.rec; if (s.recs) { s.recs = s.recs.filter(x => x !== id); if (!s.recs.length) delete s.recs; } }
}
const dropKidRelays = k => { k.log.forEach(s => { [s.rec, ...(s.recs || [])].filter(Boolean).forEach(dropRelay); }); db.relays.filter(r => r.kidId === k.id).map(r => r.id).forEach(dropRelay); };   // وكل نسخة مرفوعة باسم الولد ولو لم تُربط بجلسة
function purgeRelays() { const now = Date.now(), old = db.relays.filter(r => now - r.t > RELAY_TTL).map(r => r.id); old.forEach(dropRelay); if (old.length) save(); }

// ───────── أدوات ─────────
const rid = (n = 18) => crypto.randomBytes(n).toString('base64url');
function today() { return new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); } // توقيت الرياض
function addDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
const pad = n => String(n).padStart(3, '0');

function queue(start) {
  const order = [];
  if (start >= 78) for (let n = start; n >= 78; n--) order.push(n); else order.push(start);
  const out = [];
  for (const n of order) SURAH[n].ayahs.forEach((a, i) => out.push({ n, i: i + 1, key: pad(n) + pad(i + 1) }));
  return out;
}
function unitOf(key) {
  const n = +key.slice(0, 3), i = +key.slice(3);
  const s = SURAH[n]; if (!s || !s.ayahs[i - 1]) return null;
  const a = s.ayahs[i - 1];
  return { key, n, i, name: s.name, t: a.t, c: a.c };
}
const thresholdFor = age => age <= 7 ? 0.7 : age <= 10 ? 0.8 : 0.9;
const repeatsFor = age => age <= 7 ? 12 : age <= 10 ? 10 : 8; // مرات حلقة الاستماع والترديد


// عدّاد استعمال الويب (لقرار إغلاقه): زيارات صفحات التطبيق من متصفح لا من التطبيق، حسب اليوم ونوع الجهاز، بلا أي بيانات شخصية
const WEB_HITS_FILE = path.join(DATA_DIR, 'web_hits.json'); let WEB_HITS = {}; try { WEB_HITS = JSON.parse(fs.readFileSync(WEB_HITS_FILE, 'utf8')); } catch (_) {}
let webDirty = false;
function countWeb(req, p, url) {
  if (!(p === '/' || p === '/app' || /^\/lesson\/[\w-]+$/.test(p) || (/^\/[ir]\/[\w-]+$/.test(p) && url.searchParams.get('web') === '1'))) return;
  const ua = String(req.headers['user-agent'] || ''); if (ua.includes('ThabatApp')) return;
  const dev = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop', d = today();
  const day = WEB_HITS[d] = WEB_HITS[d] || {}; day[dev] = (day[dev] || 0) + 1; webDirty = true;
}
setInterval(() => { if (!webDirty) return; webDirty = false; const keep = Object.keys(WEB_HITS).sort().slice(-60); WEB_HITS = Object.fromEntries(keep.map(k => [k, WEB_HITS[k]])); try { fs.writeFileSync(WEB_HITS_FILE, JSON.stringify(WEB_HITS)); } catch (_) {} }, 60000).unref();

// كمية اليوم: مقطع الحفظ يُحسب من أول آية لم تُحفظ قبل اليوم (فيبقى ثابتاً طوال اليوم). من لم يضبط كميته يبقى على مستواه القديم.
const LOC = (() => { try { return JSON.parse(fs.readFileSync(path.join(SITE, 'data', 'loc.json'), 'utf8')); } catch (_) { return {}; } })();
const PLAN_CACHE = new Map();
function dayPlan(kid, mem) {
  const t = today(), type = kid.memoSet ? kid.memoType : 'lines', amount = kid.memoSet ? kid.memoAmount : 1;   // الافتراضي: سطر واحد يومياً (تُقصّ عند نهاية آية)
  const ck = [kid.id, t, kid.start, type, amount, [...mem.values()].filter(m => m.first < t).length].join('|');
  let r = PLAN_CACHE.get(ck);
  if (!r) {
    const first = {}; mem.forEach((m, key) => { first[key] = m.first; });
    const u = PL.dayPassage(queue(kid.start).map(x => x.key), first, t, LOC, type, amount);
    r = { keys: u.keys, type, amount, page: u.page, lines: u.lines };
    if (PLAN_CACHE.size > 500) PLAN_CACHE.clear();
    PLAN_CACHE.set(ck, r);
  }
  return r;
}
function memOf(kid) {
  const mem = new Map();
  for (const s of kid.log) if (s.kind === 'new' && s.status !== 'rejected' && !mem.has(s.key)) mem.set(s.key, { first: s.date });
  return mem;
}
const perDayOf = kid => Math.max(1, dayPlan(kid, memOf(kid)).keys.length);

function kidState(kid) {
  const t = today();
  const mem = new Map();
  for (const s of kid.log) {
    if (s.status === 'rejected') continue;
    if (s.kind === 'new') { if (!mem.has(s.key)) mem.set(s.key, { stage: 0, last: s.date, first: s.date }); }
    else if (mem.has(s.key)) {
      const m = mem.get(s.key);
      m.stage = s.fail ? 0 : Math.min(m.stage + 1, 4);
      m.last = s.date;
    }
  }
  const newDays = new Set(kid.log.filter(s => s.kind === 'new' && s.status !== 'rejected').map(s => s.date));
  const dp = dayPlan(kid, mem), perDay = Math.max(1, dp.keys.length);
  const lv = { ...LEVELS[levelOf(kid)], perDay, ...(kid.memoSet ? { rev: Math.max(LEVELS[levelOf(kid)].rev, Math.min(15, perDay)) } : {}) };
  const todayNew = kid.log.filter(s => s.kind === 'new' && s.date === t && s.status !== 'rejected').length;
  const newToday = todayNew >= lv.perDay;   // أتمّ هدف اليوم من الآيات الجديدة
  const reviewedToday = kid.log.filter(s => s.kind === 'review' && s.date === t).length;
  const due = [...mem].map(([key, m]) => ({ key, due: addDays(m.last, INT[m.stage]) }))
    .filter(x => x.due <= t && mem.get(x.key).last !== t)
    .sort((a, b) => a.due < b.due ? -1 : 1);
  const reviews = due.slice(0, Math.max(0, lv.rev - reviewedToday)).map(x => unitOf(x.key));
  const qArr = queue(kid.start);
  const next = qArr.find(u => !mem.has(u.key));
  // ربط: الآية المحفوظة قبل آية اليوم مباشرة في الترتيب، لتسميعهما معاً بعد الحفظ
  const todayNewKey = (() => { const l = kid.log.filter(s => s.kind === 'new' && s.date === t && s.status !== 'rejected').pop(); return l ? l.key : null; })();
  const prevUnit = (() => { if (!todayNewKey) return null; const idx = qArr.findIndex(x => x.key === todayNewKey); return idx > 0 ? unitOf(qArr[idx - 1].key) : null; })();
  // الآية المحفوظة التي تسبق أول مقطع اليوم، والتي تسبق الآية التالية: للتسميع والربط
  const beforeOf = k => { const i = qArr.findIndex(x => x.key === k); return i > 0 && mem.has(qArr[i - 1].key) ? unitOf(qArr[i - 1].key) : null; };
  // الربط: لكل آية يمكن أن يبدأ بها درس اليوم، ما يسبقها من مرساة نصف الصفحة أو السورة
  const linkFrom = {}, qKeys = qArr.map(x => x.key);
  for (const k of [...dp.keys, ...(next ? [next.key] : [])]) {
    const back = PL.linkBack(qKeys, mem, LOC, k).map(unitOf).filter(Boolean);
    if (back.length) linkFrom[k] = back.map(u => ({ key: u.key, i: u.i, name: u.name, t: u.t, c: u.c }));
  }
  const streakFrom = (floor) => {
    let d = newDays.has(t) ? t : addDays(t, -1), c = 0;
    while (newDays.has(d) && (!floor || d > floor)) { c++; d = addDays(d, -1); }
    return c;
  };
  const last14 = [];
  for (let i = 13; i >= 0; i--) last14.push(newDays.has(addDays(t, -i)));
  const weekNew = [...Array(7).keys()].filter(i => newDays.has(addDays(t, -i))).length;
  const pending = kid.log.filter(s => s.status === 'pending').map(s => { let d = {}; try { d = JSON.parse(s.diag || '{}'); } catch (_) {} return { sid: s.id, date: s.date, label: label(s.key), why: d.sr === false ? 'unsupported' : (d.err || 'declined'), hasRec: !!(s.rec && relayOf(s.rec)), nRec: (s.recs && s.recs.length) || (s.rec && relayOf(s.rec) ? 1 : 0) }; });
  return {
    id: kid.id, name: kid.name, age: kid.age, start: kid.start, startName: SURAH[kid.start].name,
    reward: kid.reward, rewardDays: kid.rewardDays, time: kid.time,
    streak: streakFrom(null), rewardProg: Math.min(streakFrom(kid.rewardSince || null), kid.rewardDays),
    level: levelOf(kid), levelName: lv.name, target: lv.perDay, passage: dp.keys.map(unitOf).filter(Boolean).map(u => ({ key: u.key, i: u.i, name: u.name, t: u.t, c: u.c, done: mem.has(u.key) })), passageInfo: { type: dp.type, amount: dp.amount, page: dp.page, lines: dp.lines }, newToday, memorized: mem.size, reviewsDue: due.length, last14, weekNew, pending,
    next: next ? unitOf(next.key) : null, finished: !next,
    todayCount: kid.log.filter(x => x.kind === 'new' && x.date === t && x.status !== 'rejected').length,
    todayUnit: (() => { const l = kid.log.filter(x => x.kind === 'new' && x.date === t && x.status !== 'rejected').pop(); return l ? unitOf(l.key) : null; })(),
    avgNewSecs: (() => { const a = kid.log.filter(x => x.kind === 'new' && x.secs > 0).slice(-7).map(x => x.secs); return a.length ? Math.round(a.reduce((u, v) => u + v, 0) / a.length) : null; })(),
    avgReviewSecs: (() => { const a = kid.log.filter(x => x.kind === 'review' && x.secs > 0).slice(-7).map(x => x.secs); return a.length ? Math.round(a.reduce((u, v) => u + v, 0) / a.length) : null; })(),
    reviews, threshold: thresholdFor(kid.age), repeats: repeatsFor(kid.age), prevUnit, before: beforeOf(dp.keys[0]), beforeNext: next ? beforeOf(next.key) : null, linkFrom,
    current: next ? label(next.key) : null,
  };
}
function label(key) { const u = unitOf(key); return u ? `${u.name} ${u.i}` : key; }

// ───────── HTTP ─────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SEC = { 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SEC, ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((ok, no) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 20000) { no(new Error('big')); req.destroy(); } });
    req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(e); } });
  });
}
function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'not found' });
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    const h = { 'Content-Type': type, 'Cache-Control': cache, 'Accept-Ranges': 'bytes', ...SEC, ...(/^(privacy|terms|delete)\.html$/.test(path.basename(file)) ? { 'X-Robots-Tag': 'all' } : {}) };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) {
      let a = m[1] === '' ? st.size - +m[2] : +m[1], b = m[2] === '' || m[1] === '' ? st.size - 1 : +m[2];
      b = Math.min(b, st.size - 1);
      if (isNaN(a) || a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
      return fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { ...h, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

const PL = require('./plans');
const cleanKid = b => {
  const mem = PL.cleanMember(b), age = PL.cleanAge(b.age, mem.kind);
  const start = STARTS.includes(+b.start) ? +b.start : (age >= 10 ? 67 : 114);
  return {
    name: String(b.name || '').trim().slice(0, 30), age, start, ...mem,
    reward: String(b.reward || '').trim().slice(0, 80),
    rewardDays: Math.max(3, Math.min(60, +b.rewardDays || 7)),
    time: /^\d{2}:\d{2}$/.test(b.time || '') ? b.time : '06:30',
    habits: Array.isArray(b.habits) && b.habits.length ? b.habits.filter(h => ['ayah', 'word', 'read', 'read_en', 'tilawa'].includes(h)) : ['ayah'],
    plan: require('./points').cleanPlan(b.plan || {}),
  };
};

// تسجيل نتيجة درس: يُرجع {err:[code,msg]} أو {ok:true}
async function submitResult(k, body) {
      const st = kidState(k), t = today();
      const score = Math.max(0, Math.min(1, +body.score || 0));
      const secs = Math.max(0, Math.min(3600, Math.round(+body.secs || 0)));   // مدة الدرس الفعلية (ثوانٍ)
      const okRel = x => x && relayOf(String(x)) && relayOf(String(x)).kidId === k.id;
      const recs = Array.isArray(body.recs) ? body.recs.slice(0, 12).filter(okRel).map(String) : [];   // تسميع على مقاطع: تسجيل لكل مقطع
      const rec = recs[0] || (okRel(body.rec) ? String(body.rec) : '');
      const diag = body.diag && typeof body.diag === 'object' ? JSON.stringify(body.diag).slice(0, 300) : '';   // لماذا لم يسمع التطبيق (تشخيص)
      if (body.kind === 'new') {
        // آية جديدة ثانية في اليوم مسموحة بطلب صريح (extra) وبحد 4 آيات جديدة يومياً
        const newCount = k.log.filter(x => x.kind === 'new' && x.date === t && x.status !== 'rejected').length;
        if ((st.newToday && !body.extra) || newCount >= Math.max(4, st.target + 3) || !st.next || st.next.key !== body.key) return { err: [409, 'ليست آية اليوم'] };
        let status;
        if (body.method === 'voice') { if (score < st.threshold) return { err: [400, 'low'] }; status = 'ok'; }
        else if (body.method === 'pending') status = 'pending';
        else return { err: [400, 'طريقة غير صحيحة'] };
        k.log.push({ id: rid(6), date: t, key: body.key, kind: 'new', score, method: body.method, status, secs, ...(diag ? { diag } : {}), ...(rec ? { rec, ...(recs.length > 1 ? { recs } : {}) } : {}) });
      } else if (body.kind === 'review') {
        if (!st.reviews.some(u => u.key === body.key)) return { err: [409, 'ليست مراجعة اليوم'] };
        const fail = body.method === 'voice' && score < st.threshold;
        k.log.push({ id: rid(6), date: t, key: body.key, kind: 'review', score, method: body.method === 'voice' ? 'voice' : 'self', status: 'ok', fail, secs, ...(rec ? { rec, ...(recs.length > 1 ? { recs } : {}) } : {}) });
      } else return { err: [400, 'نوع غير صحيح'] };
  await save();
  return { ok: true };
}

var V2 = require('./v2').mount({ queue, unitOf, LEVELS, levelOf, db, save, rid, today, ORIGIN, send, readBody, kidState, cleanKid, perDayOf, submitResult, snapshot, relayOf, dropRelay, dropKidRelays, RELAY_DIR });
if (V2.migrate()) { try { fs.copyFileSync(DB_FILE, path.join(DATA_DIR, 'db.pre-v2.json')); } catch (_) {} save(); }
const diagHandler = require('./diag').mount({ DATA_DIR, send, readBody });
const trace = require('./trace').mount({ DATA_DIR, db });
const tltestHandler = require('./tltest').mount({ DATA_DIR });
const authHandler = require('./auth').mount({ db, save, rid, today, ORIGIN, send, readBody, V2 });
const TEAM = process.env.APPLE_TEAM_PUB || '823299AJGN', BUNDLE = 'net.wardyat.thabat';
const WEB_OPEN = process.env.WEB_OPEN === '1';   // الويب مغلق للجمهور (قرار المالك 2026-11-09)؛ WEB_OPEN=1 يعيده للطوارئ والاختبارات
const GET_APP = 'invite.html';
const PAGES = { '/app': WEB_OPEN ? 'app.html' : GET_APP, '/auth/done': 'auth-done.html', '/privacy': 'privacy.html', '/terms': 'terms.html', '/delete': 'delete.html' };

const CORS_OK=new Set(['capacitor://localhost','https://localhost','http://localhost','ionic://localhost']);
function cors(q,r){const o=q.headers.origin;if(o&&(CORS_OK.has(o)||(process.env.CORS_LOCALHOST_ANYPORT==='1'&&/^http:\/\/localhost:\d+$/.test(o)))){r.setHeader('Access-Control-Allow-Origin',o);r.setHeader('Vary','Origin');r.setHeader('Access-Control-Allow-Headers','content-type,authorization,x-signature,x-session');r.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');r.setHeader('Access-Control-Max-Age','600');if(q.method==='OPTIONS'){r.statusCode=204;r.end();return true}}return false}
const server = http.createServer(async (req, res) => {
  try {
    if (cors(req, res)) return;
    trace(req, res);
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    countWeb(req, p, url);
    // مفتاح اختبارات الأجهزة على GitHub: ?wt=<السر> (من DATA_DIR/webtest.secret) يفتح صفحات الويب لتلك الجلسة بكوكي، والإنتاج للجمهور يبقى مغلقاً
    let WEBT = WEB_OPEN;
    if (!WEBT) { try { const sec = fs.readFileSync(path.join(DATA_DIR, 'webtest.secret'), 'utf8').trim(); if (sec) { if (url.searchParams.get('wt') === sec) { WEBT = true; res.setHeader('Set-Cookie', 'wt=' + sec + '; Path=/; Max-Age=7200; Secure; SameSite=None'); } else if ((req.headers.cookie || '').split(/;\s*/).includes('wt=' + sec)) WEBT = true; } } catch (_) {} }
    if (p === '/healthz') return send(res, 200, { ok: true });
    // الروابط العميقة: iOS Universal Links وAndroid App Links (بصمة التوقيع من البيئة)
    if (p === '/.well-known/apple-app-site-association')
      return send(res, 200, { applinks: { details: [{ appIDs: [`${TEAM}.${BUNDLE}`], components: [{ '/': '/i/*' }, { '/': '/r/*' }] }] }, appclips: { apps: [`${TEAM}.${BUNDLE}.Clip`] } });
    if (p === '/.well-known/assetlinks.json') {
      const fp = (process.env.ANDROID_SHA256 || '').split(',').map(x => x.trim()).filter(Boolean);
      return send(res, 200, [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: BUNDLE, sha256_cert_fingerprints: fp } }]);
    }
    if (PAGES[p]) return serveFile(req, res, path.join(SITE, PAGES[p]), 'no-store');
    if (await V2.handle(req, res, url, p) !== false) return;
    if (await authHandler(req, res, url, p) !== false) return;
    if (await diagHandler(req, res, url, p) !== false) return;
    if (await tltestHandler(req, res, url, p) !== false) return;
    if (p.startsWith('/api/')) return send(res, 404, { error: 'غير موجود' });
    let m;
    if (/^\/[ir]\/[\w-]+$/.test(p)) return serveFile(req, res, path.join(SITE, WEB_OPEN && url.searchParams.get('web') === '1' ? 'app.html' : 'invite.html'), 'no-store');   // دعوة: من لا تفتح عنده التطبيق ترى صفحة التحميل؛ ?web=1 مسار مؤقت للمتصفح حتى يُغلق الويب   // دعوة ابن: التطبيق الجديد يعالجها
    if (p === '/manifest.webmanifest') return send(res, 200, { name: 'ثبات', short_name: 'ثبات', start_url: '/app', display: 'standalone', orientation: 'portrait', lang: 'ar', dir: 'rtl', background_color: '#0f3d33', theme_color: '#0f3d33', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }, 'application/manifest+json');
    if (/^\/lesson\/[\w-]+$/.test(p)) return serveFile(req, res, path.join(SITE, WEB_OPEN ? 'kid.html' : GET_APP), 'no-store');   // شاشة الدرس بجلسة الحساب
    if (p === '/') return serveFile(req, res, path.join(SITE, WEB_OPEN ? 'app.html' : GET_APP), 'no-store');
    const rel = p;
    // الويب مغلق: لا يُخدَّم من الملفات إلا ما يحتاجه التطبيقان (الحزمة الحيّة والصوت والخطوط) والصفحات القانونية (قرار المالك 2026-11-15)
    if (!WEBT && !/^\/(live|audio|audio-fast|audio-sud|audio-ab|audio-ab2|fonts|models)\//.test(rel) && !/^\/(app\.css|common\.js|native\.js|icon-192\.png|icon-512\.png)$/.test(rel)) return send(res, 404, { error: 'غير موجود' });
    const file = path.normalize(path.join(SITE, rel));
    if (!file.startsWith(SITE + path.sep)) return send(res, 403, { error: 'no' });
    const cache = /^\/(audio|audio-fast|audio-sud|audio-ab|fonts|models)\//.test(rel) ? 'public, max-age=31536000, immutable' : 'no-cache';
    return serveFile(req, res, file, cache);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 400, { error: 'طلب غير صحيح' });
  }
});

backup(); setInterval(backup, 6 * 3600e3);
purgeRelays(); setInterval(purgeRelays, +process.env.RELAY_PURGE_MS || 3600e3);

if (require.main === module) server.listen(PORT, () => console.log('thabat on', PORT));
