// صفحة اختبار الأدوار: نتائج مشتركة بين الجوالين + تحقق تلقائي من الخادم (قراءة فقط) + تنظيف بيانات الاختبار بمعاينة وتأكيد.
// الرابط سري: /qa/<24 hex>/ . بيانات الاختبار تُعرف باسم يبدأ بـQA أو بحسابات يسجّلها المالك في الصفحة.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const store = require('./store'); const devdiag = require('./devdiag');
let FILE = null; let st = { start: 0, cursor: 0, results: {}, accounts: [], notes: {}, labels: {} };
function init(dir) { FILE = path.join(dir, 'qa.json'); try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (_) {} if (!st.start) st.start = Date.now(); }
const save = () => { try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(st), { mode: 0o600 }); fs.renameSync(FILE + '.tmp', FILE); } catch (_) {} };
const d = () => store.data();
const isQA = (x) => /^QA/i.test(String((x && x.name) || ''));

const CHECKS = {
  S1: () => seen('محمد عبدالله', 'جوال المالك'), S2: () => seen('ماهر', 'جوال ماهر'),
  A1: (s) => { const u = Object.values(d().users).filter((x) => x.createdAt >= s && x.role === 'customer'); return u.length ? ok(`حساب عميل جديد (${u.length})`) : no('لا حساب عميل جديد منذ بدء الجلسة'); },
  A2: (s) => { const w = Object.values(d().workers).filter((x) => x.createdAt >= s && x.claimed && !x.test); return w.length ? ok(`فني «${w[0].name}» ${w[0].verified ? 'موثّق' : 'بانتظار التوثيق'}`) : no('لا فني جديد'); },
  A4: (s) => { const x = Object.values(d().shops).filter((y) => y.source === 'signup' && y.createdAt >= s); return x.length ? ok(`محل «${x[0].name}» حالته ${x[0].status}`) : no('لا محل سجّل بنفسه'); },
  A5: (s) => ev(s, /POST \/api\/worker\/profile 409/) ? ok('رُفض التسجيل فنياً (409) كما يجب') : no('لم يُسجَّل رفض 409 بعد'),
  A7: (s) => { const p = Object.values(d().partners || {}).filter((x) => x.createdAt >= s && x.shopId); return p.length ? ok(`شريك «${p[0].name}» ${p[0].status}`) : no('لا شريك جديد معتمد'); },
  L1: (s) => inv('worker', s), L5: (s) => inv('supervisor', s), L6: (s) => inv('shop', s), E1: (s) => inv('est', s),
  L2: (s) => { const x = Object.values(d().invites || {}).filter((i) => i.boundAt >= s); return x.length ? ok(`ارتبطت دعوة «${x[0].name}»`) : no('لم ترتبط أي دعوة'); },
  L3: (s) => ev(s, /link_bind_ok/) ? ok('سُجّل ربط ناجح من الجهاز') : no('لا ربط ناجح مسجّل'),
  C1: (s) => aud(s, 1), C4: (s) => aud(s, 2),
  C2: (s) => { const x = Object.values(d().invites || {}).filter((i) => i.convertedFrom && i.boundAt >= s); return x.length ? ok(`ارتبطت دعوة محوَّلة «${x[0].name}»`) : no('لم تُفتح الدعوة المحوَّلة'); },
  W1: (s) => { const w = Object.values(d().workers).filter((x) => x.online && !x.test && x.lastSeen >= s); return w.length ? ok(`«${w[0].name}» متصل`) : no('لا فني متصل منذ البدء'); },
  K1: (s) => { const r = Object.values(d().requests).filter((x) => x.createdAt >= s && !x.test); return r.length ? ok(`طلب جديد حالته ${r[0].status}`) : no('لا طلب جديد'); },
  W2: (s) => { const r = Object.values(d().requests).filter((x) => x.createdAt >= s && !['open', 'waiting', 'cancelled'].includes(x.status)); return r.length ? ok(`طلب تقدّم، حالته ${r[0].status}`) : no('لم يتقدّم أي طلب بعد (ما زال قيد البحث)'); },
  F1: (s) => staff('finance', s), F2: (s) => staff('marketer', s), F3: (s) => staff('support', s),
  D1: () => { const l = devdiag.list('').filter((x) => Date.now() - x.last < 5 * 60e3); return l.length ? ok(`${l.length} جهاز نشط الآن`) : no('لا جهاز نشط في آخر 5 دقائق'); },
};
const ok = (t) => ({ ok: true, detail: t }); const no = (t) => ({ ok: false, detail: t });
function seen(name, label) { const x = devdiag.list('').find((y) => y.user && String(y.user.name).includes(name) && Date.now() - y.last < 15 * 60e3); return x ? ok(`${label} ظهر منذ ${Math.round((Date.now() - x.last) / 60e3)} د (${x.model || x.platform || ''}, نسخة ${x.ver || '؟'})`) : no(`${label} لم يظهر في آخر 15 دقيقة`); }
function ev(s, re) { return devdiag.list('').some((x) => x.ev.some((e) => e.t >= s && re.test(`${e.k} ${e.m}`))); }
function inv(type, s) { const x = Object.values(d().invites || {}).filter((i) => i.type === type && i.createdAt >= s); return x.length ? ok(`دعوة ${type} «${x[0].name}» حالتها ${x[0].boundAt ? 'ارتبطت' : x[0].openedAt ? 'فُتحت' : 'جاهزة'}`) : no(`لا دعوة ${type} جديدة`); }
function aud(s, n) { const a = (d().audit || []).filter((x) => x.what === 'convertRole' && x.at >= s); return a.length >= n ? ok(`${a.length} تبديل دور مسجّل`) : no(`مسجّل ${a.length} من ${n} تبديل`); }
function staff(role, s) { const x = Object.values(d().staff || {}).filter((y) => y.role === role && (y.at || 0) >= s); return x.length ? ok(`موظف ${role}: ${x[0].name}`) : no('لا موظف بهذا الدور منذ البدء'); }

// ----- تنظيف: يحذف فقط ما كان باسم QA أو لحسابات يسجّلها المالك، ولا يمس موظفاً أبداً -----
function plan(identityFor) {
  const U = Object.values(d().users).filter((u) => (st.accounts || []).includes(String(u.email || '').toLowerCase()));
  const refused = U.filter((u) => identityFor(String(u.email || '').toLowerCase())).map((u) => u.email);
  const uids = new Set(U.filter((u) => !refused.includes(u.email)).map((u) => u.id));
  const by = (o) => Object.values(o || {});
  return {
    refused,
    users: U.filter((u) => uids.has(u.id)).map((u) => u.id),
    workers: by(d().workers).filter((w) => uids.has(w.userId) || isQA(w)).map((w) => w.id),
    shops: by(d().shops).filter((s) => (uids.has(s.userId) || isQA(s)) && s.source !== 'places').map((s) => s.id),
    partners: by(d().partners).filter((p) => uids.has(p.userId) || isQA(p)).map((p) => p.id),
    invites: by(d().invites).filter((i) => uids.has(i.userId) || isQA(i)).map((i) => i.id),
    requests: by(d().requests).filter((r) => uids.has(r.customerId)).map((r) => r.id),
  };
}
function names(p) { const g = (o, id) => ((o || {})[id] || {}).name || id; return { workers: p.workers.map((i) => g(d().workers, i)), shops: p.shops.map((i) => g(d().shops, i)), partners: p.partners.map((i) => g(d().partners, i)), invites: p.invites.map((i) => g(d().invites, i)), users: p.users.length, requests: p.requests.length, refused: p.refused }; }
function run(p) {
  for (const [k, col] of [['users', d().users], ['workers', d().workers], ['shops', d().shops], ['partners', d().partners], ['invites', d().invites], ['requests', d().requests]]) for (const id of p[k]) if (col && col[id]) delete col[id];
  for (const [sid, uid] of Object.entries(d().sessions || {})) if (p.users.includes(uid)) delete d().sessions[sid];
  (d().audit = d().audit || []).push({ at: Date.now(), what: 'qaCleanup', users: p.users.length, workers: p.workers.length, shops: p.shops.length, partners: p.partners.length, invites: p.invites.length });
  store.save();
}

function handle(req, res, url, { send, identityFor, dir, page, qrsvg }) {
  const m = url.pathname.match(/^\/qa\/([a-f0-9]{24})(\/.*)?$/); if (!m) return false;
  const sf = path.join(dir, 'qa_secret'); let sec = '';
  try { sec = fs.readFileSync(sf, 'utf8').trim(); } catch (_) { sec = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(sf, sec, { mode: 0o600 }); }
  if (m[1] !== sec) { res.writeHead(404); res.end(); return true; }
  const sub = m[2] || '/';
  if (sub === '/' && req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); return true; }
  if (sub === '/qr.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }); res.end(qrsvg(`https://moallem.wardyat.net/qa/${sec}/`)); return true; }
  // إثباتات التنفيذ الآلي: نتائج وصور من اختبارات GitHub (scripts/e2e_gh.sh publish)
  if (sub === '/api/proof' && req.method === 'GET') { let j = { tests: [] }; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'qa_proof', 'results.json'), 'utf8')); } catch (_) {} send(res, 200, j); return true; }
  const pm = sub.match(/^\/proof\/([A-Z]\d{1,2}-\d{1,2}\.jpg)$/);
  if (pm && req.method === 'GET') { const pf = path.join(dir, 'qa_proof', pm[1]); if (!fs.existsSync(pf)) { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); fs.createReadStream(pf).pipe(res); return true; }
  if (sub === '/api/state' && req.method === 'GET') { send(res, 200, { ...st, now: Date.now(), checks: Object.keys(CHECKS) }); return true; }
  if (sub === '/api/check' && req.method === 'GET') { const id = url.searchParams.get('id'); const f = CHECKS[id]; send(res, 200, f ? { id, ...f(st.start || 0) } : { id, none: true }); return true; }
  if (sub === '/api/people') {
    const mask = (e) => { e = String(e || ''); const i = e.indexOf('@'); return i < 0 ? '' : e.slice(0, Math.min(3, i)) + '…' + e.slice(i); };
    const seen = {}; for (const x of devdiag.list('')) if (x.user && x.user.id) seen[x.user.id] = Math.max(seen[x.user.id] || 0, x.last);
    const L = Object.values(d().users).map((u) => ({ id: u.id, name: u.name || '', mail: mask(u.email), role: u.role, at: u.createdAt || 0, seen: seen[u.id] || 0, label: u.ownerAlias || (Object.values(require('./network').invites()).find((x) => x.userId === u.id && x.boundAt && x.name) || {}).name || '', src: u.ownerAlias ? 'owner' : (Object.values(require('./network').invites()).some((x) => x.userId === u.id && x.boundAt) ? 'invite' : ''), fresh: (u.createdAt || 0) >= (st.start || 0), proof: (() => { const iv = Object.values(require('./network').invites()).find((x) => x.userId === u.id && x.boundAt); const pf = iv ? require('./network').proof(iv) : null; return pf ? pf.text : ''; })() }))
      .sort((a, b) => Math.max(b.seen, b.at) - Math.max(a.seen, a.at)).slice(0, 25);
    send(res, 200, L); return true;
  }
  if (sub === '/api/cleanup-preview') { send(res, 200, names(plan(identityFor))); return true; }
  if (req.method !== 'POST') { res.writeHead(404); res.end(); return true; }
  let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e5) req.destroy(); });
  req.on('end', () => {
    let j = {}; try { j = JSON.parse(b || '{}'); } catch (_) {}
    if (sub === '/api/start') { st.start = Date.now(); st.results = {}; st.cursor = 0; save(); return send(res, 200, { start: st.start }); }
    if (sub === '/api/result') { if (j.id) { st.results[String(j.id).slice(0, 8)] = { r: j.r, why: String(j.why || '').slice(0, 200), dev: String(j.dev || '').slice(0, 20), at: Date.now() }; save(); } return send(res, 200, { ok: true }); }
    if (sub === '/api/note') { st.notes = st.notes || {}; const id = String(j.id || '').slice(0, 8); const tx = String(j.text || '').slice(0, 1000); if (tx) st.notes[id] = { text: tx, dev: String(j.dev || '').slice(0, 20), at: Date.now() }; else delete st.notes[id]; save(); return send(res, 200, { ok: true }); }
    if (sub === '/api/label') { st.labels = st.labels || {}; const id = String(j.id || ''); const lb = String(j.label || '').slice(0, 40); if (d().users[id]) { if (lb) d().users[id].ownerAlias = lb; else delete d().users[id].ownerAlias; store.save(); } return send(res, 200, { ok: true }); }
    if (sub === '/api/clear-result') { delete st.results[String(j.id || '')]; save(); return send(res, 200, { ok: true }); }
    if (sub === '/api/cursor') { st.cursor = Math.max(0, Number(j.i) || 0); save(); return send(res, 200, { ok: true }); }
    if (sub === '/api/accounts') { st.accounts = (Array.isArray(j.emails) ? j.emails : []).map((e) => String(e).toLowerCase().trim()).filter((e) => /@/.test(e)).slice(0, 20); save(); return send(res, 200, { accounts: st.accounts }); }
    if (sub === '/api/cleanup' && j.confirm === true) { const p = plan(identityFor); run(p); return send(res, 200, { ok: true, deleted: names(p) }); }
    send(res, 404, { error: 'no' });
  });
  return true;
}
module.exports = { init, handle };
