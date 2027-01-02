// مسارات اختبار الأجهزة (محاكي أندرويد/آيفون على GitHub): تنشئ مدعواً تجريبياً وجلسته بدل نافذة Google/Apple
// محصورة بسرّ المختبر (lab5_secret)، وكل ما تنشئه علامته test:true وبريده @dalleni.invalid، وتحذفه /e2e/clean.
// لا شيء منها في التطبيق نفسه: المحاكي يحقن الجلسة في الواجهة من الخارج، فنسخة المتجر لا تحمل أي كود اختبار.
const crypto = require('crypto');
const store = require('./store');
const d = () => store.data();

const TAG = 'e2e';
const KINDS = {   // من يدعو ← ماذا يُدعى، والدور الذي يجب أن تفتح به لوحة المدعو
  'owner-sup': { type: 'supervisor', by: () => ({ type: 'owner', id: 'owner', name: 'إدارة معلم' }), extra: { district: 'd7', districtName: 'النزهة' } },
  'owner-worker': { type: 'worker', by: () => ({ type: 'owner', id: 'owner', name: 'إدارة معلم' }) },
  'area-shop': { type: 'shop', by: (L) => { const s = Object.entries(d().staff || {}).find(([, v]) => v.test && v.role === 'area'); return { type: 'supervisor', id: (s ? s[0] : '').slice(0, 10), name: s ? s[1].name : 'مشرف (تجربة)' }; } },
  'shop-worker': { type: 'worker', by: (L) => { const p = L && (d().partners || {})[L.partnerId]; return { type: 'shop', id: p ? p.id : '', name: p ? p.name : 'محل تجربة' }; } },
};

function json(res, code, o) { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); return true; }

function make(kind, normPhone) {
  const K = KINDS[kind]; if (!K) return { error: 'نوع غير معروف' };
  const network = require('./network'); const db = d(); const L = db.lab5;
  if (!L) return { error: 'المختبر غير مهيّأ: افتح أحد جوالات المختبر مرة' };
  const rnd = crypto.randomBytes(3).toString('hex'); const n = String(Math.floor(Math.random() * 9000) + 1000);
  const phone = '96650000' + n; const email = `${TAG}-${rnd}@dalleni.invalid`;
  const r = network.add(K.type, [{ name: `مدعو اختبار ${rnd} (تجربة)`, phone }], K.by(L), { ...(K.extra || {}), test: true, e2e: true }, normPhone || ((p) => String(p)));
  if (!r.added || !r.added[0]) return { error: (r.failed && r.failed[0] && r.failed[0].error) || 'تعذّر إنشاء الدعوة' };
  const inv = Object.values(network.invites()).find((x) => x.phone === phone && x.e2e);
  // المدعو: حساب جديد بلا دور، بريده موثّق كأن Google أعاده؛ جلسته تُحقن في الواجهة بدل نافذة الدخول
  const u = { id: store.id('u'), name: inv.name, email, emailVerified: true, phone: '', role: 'customer', test: true, e2e: true, createdAt: Date.now() };
  db.users[u.id] = u; const t = store.token(); db.sessions[t] = u.id; store.save();
  return { ok: true, kind, token: t, link: `/l/${inv.token}`, inviteId: inv.id, userId: u.id, email, phone, type: K.type };
}

/** يحذف كل ما أنشأه الاختبار: المستخدمون والجلسات والدعوات والسجلات المربوطة (علامة e2e أو بريد @dalleni.invalid الخاص به) */
function clean(onlyInvite) {   // بلا معرّف: كل ما أنشأه الاختبار؛ بمعرّف: دعوة تشغيل واحد وصاحبها (الأجهزة تعمل معاً)
  const db = d(); let n = 0;
  const mineInv = (i) => i.e2e && (!onlyInvite || i.id === onlyInvite);
  const invUser = onlyInvite && (db.invites || {})[onlyInvite] && (db.invites[onlyInvite].userId || null);
  const lastUid = onlyInvite ? new Set(Object.values(db.users).filter((u) => u.e2e && (u.id === invUser || (db.invites[onlyInvite] && u.name === db.invites[onlyInvite].name))).map((u) => u.id)) : null;
  const isMine = (u) => u.e2e && (!lastUid || lastUid.has(u.id));
  const uids = new Set(Object.values(db.users).filter(isMine).map((u) => u.id));
  const emails = new Set(Object.values(db.users).filter(isMine).map((u) => String(u.email).toLowerCase()));
  const phones = new Set(Object.values(db.invites || {}).filter(mineInv).map((i) => i.phone));
  for (const [k, i] of Object.entries(db.invites || {})) if (mineInv(i)) { delete db.invites[k]; n++; }
  for (const [t, uid] of Object.entries(db.sessions || {})) if (uids.has(uid)) delete db.sessions[t];
  for (const [k, s] of Object.entries(db.staff || {})) if (emails.has(String(s.email || '').toLowerCase())) { delete db.staff[k]; n++; }
  for (const [k, w] of Object.entries(db.workers || {})) if (uids.has(w.userId) || phones.has(w.phone)) { delete db.workers[k]; n++; }
  for (const [k, p] of Object.entries(db.partners || {})) if (uids.has(p.userId) || (phones.has(p.phone) && p.test !== true && !p.lab)) { delete db.partners[k]; n++; }
  for (const id of uids) { delete db.users[id]; n++; }
  if (Array.isArray(db.linklog)) db.linklog = db.linklog.filter((x) => !(x.phone && phones.has(x.phone)));
  store.save(); return n;
}

/** حالة ما حدث للمدعو بعد الربط: تأكيد من قاعدة البيانات لا من الشاشة */
function state(inviteId) {
  const db = d(); const inv = (db.invites || {})[inviteId]; if (!inv) return { error: 'لا دعوة' };
  const u = db.users[inv.userId] || null;
  return { bound: !!inv.boundAt, doneAt: inv.doneAt || null, userId: inv.userId || null, route: inv.route || null, routeSys: inv.routeSys || null,
    evidence: (inv.evidence || []).map((e) => ({ k: e.k, s: Math.round((e.t - inv.createdAt) / 1000) })), staff: !!inv.staffId, partner: !!inv.partnerId, setupKey: !!inv.setupKey, user: u ? { id: u.id, role: u.role } : null };
}

function handle(req, res, url, { dir, secret }) {
  const m = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/e2e\/(new|clean|state|fp)$/);
  if (!m) return false;
  if (m[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
  if (m[2] === 'new' && req.method === 'POST') return json(res, 200, make(url.searchParams.get('kind') || 'owner-sup'));
  if (m[2] === 'clean' && req.method === 'POST') return json(res, 200, { ok: true, removed: clean(url.searchParams.get('id') || '') });
  if (m[2] === 'fp' && req.method === 'GET') return json(res, 200, require('./network').diag());
  if (m[2] === 'state' && req.method === 'GET') return json(res, 200, state(url.searchParams.get('id') || ''));
  res.writeHead(405); res.end(); return true;
}

module.exports = { handle, make, clean, state, KINDS };
