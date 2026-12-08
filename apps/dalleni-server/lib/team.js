// تجربة الإخوة: صفحة برابط سري /team-test/<24 hex>/ فيها الدور والمهام والملاحظات، وتسجيل تشخيص لحساباتهم وحدها.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const PEOPLE = ['owner', 'yasin', 'nasser', 'ali'];
const DAYS = 14;   // يتوقف التسجيل تلقائياً بعدها
let DIR = null; let st = { ids: {}, marks: {}, notes: [] };
const file = (n) => path.join(DIR, n);
function init(dir) { DIR = dir; try { st = Object.assign(st, JSON.parse(fs.readFileSync(file('team.json'), 'utf8'))); } catch (_) {} }
const save = () => { fs.writeFileSync(file('team.json.tmp'), JSON.stringify(st), { mode: 0o600 }); fs.renameSync(file('team.json.tmp'), file('team.json')); };
// الرقم بآخر 9 خانات، والبريد كما هو
const norm = (s) => { s = String(s || '').trim().toLowerCase(); if (s.includes('@')) return s.slice(0, 80); const n = s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, ''); return n.length >= 9 ? n.slice(-9) : ''; };
function member(u) {
  if (!u) return null;
  const mine = [norm(u.phone), String(u.email || '').toLowerCase()].filter(Boolean);
  for (const who of PEOPLE) { const x = st.ids[who]; if (x && Date.now() - x.at < DAYS * 864e5 && x.list.some((i) => mine.includes(i))) return who; }
  return null;
}
function log(who, user, e) {
  try {
    const f = file('teamlog.jsonl');
    try { if (fs.statSync(f).size > 1e7) fs.renameSync(f, f + '.old'); } catch (_) {}
    fs.appendFileSync(f, JSON.stringify({ at: Date.now(), who, uid: user.id, ...e }) + '\n', { mode: 0o600 });
  } catch (_) {}
}
// تلقائي لكل المستخدمين: العملية ونتيجتها والأعطال فقط، بلا نصوص ولا لقطات
function action(user, e) {
  try {
    const f = file('actions.jsonl');
    try { if (fs.statSync(f).size > 1e7) fs.renameSync(f, f + '.old'); } catch (_) {}
    fs.appendFileSync(f, JSON.stringify({ at: Date.now(), uid: user ? user.id : null, ...e }) + '\n', { mode: 0o600 });
  } catch (_) {}
}
function secret() {
  try { return fs.readFileSync(file('team_secret'), 'utf8').trim(); } catch (_) { const s = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(file('team_secret'), s, { mode: 0o600 }); return s; }
}
// آخر ظهور لتسجيل كل شخص: يعرف أن تشخيصه يعمل فعلاً
function lastSeen() {
  const out = {};
  try { for (const l of fs.readFileSync(file('teamlog.jsonl'), 'utf8').split('\n')) { if (!l) continue; const e = JSON.parse(l); out[e.who] = e.at; } } catch (_) {}
  return out;
}
function handle(req, res, url, { send, page }) {
  const m = url.pathname.match(/^\/team-test\/([a-f0-9]{24})(\/.*)?$/); if (!m) return false;
  if (m[1] !== secret()) { res.writeHead(404); res.end(); return true; }
  const sub = m[2] || '';
  if (!sub) { res.writeHead(302, { location: url.pathname + '/' }); res.end(); return true; }
  if (sub === '/' && req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); return true; }
  const im = sub.match(/^\/img\/([a-c]\d)\.jpg$/);   // صور توضيحية من الاختبار الآلي (حسابات وهمية)
  if (im && req.method === 'GET') { const f = path.join(__dirname, 'team_img', im[1] + '.jpg'); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' }); fs.createReadStream(f).pipe(res); return true; }
  if (sub === '/api/state' && req.method === 'GET') {
    // لا نعيد الأرقام والإيميلات كاملة: الرابط يتناقل
    const ids = {}; for (const [k, v] of Object.entries(st.ids)) ids[k] = v.list.map((i) => (i.includes('@') ? i.slice(0, 3) + '…' : '…' + i.slice(-4)));
    send(res, 200, { ids, marks: st.marks, notes: st.notes, seen: lastSeen() }); return true;
  }
  if (req.method !== 'POST') { res.writeHead(404); res.end(); return true; }
  let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e4) req.destroy(); });
  req.on('end', () => {
    let j = {}; try { j = JSON.parse(b || '{}'); } catch (_) {}
    if (!PEOPLE.includes(j.who)) return send(res, 400, { error: 'من أنت؟' });
    if (sub === '/api/ids') {
      const list = String(j.text || '').split(/[\n,،]+/).map(norm).filter(Boolean).slice(0, 4);
      if (!list.length) return send(res, 400, { error: 'اكتب رقم جوال أو بريداً صحيحاً' });
      st.ids[j.who] = { list, at: Date.now() }; save(); return send(res, 200, { ok: true });
    }
    if (sub === '/api/mark' && /^[a-z0-9]{1,8}$/.test(j.id)) { if (j.r === 'ok' || j.r === 'no') st.marks[j.id] = { r: j.r, who: j.who, at: Date.now() }; else delete st.marks[j.id]; save(); return send(res, 200, { ok: true }); }
    if (sub === '/api/note' && String(j.text || '').trim()) { st.notes.push({ who: j.who, text: String(j.text).trim().slice(0, 1000), at: Date.now() }); st.notes = st.notes.slice(-300); save(); return send(res, 200, { ok: true }); }
    send(res, 404, { error: 'no' });
  });
  return true;
}
module.exports = { init, handle, member, log, action, secret };
