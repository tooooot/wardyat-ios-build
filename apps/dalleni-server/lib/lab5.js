// صفحة الجوالات الخمسة (2026-12-11): المالك يجرّب التطبيق بالأدوار الخمسة جنباً إلى جنب بحسابات تجريبية معزولة.
// كل جوال على نطاق فرعي مستقل (moallem-lab-<دور>.wardyat.net) لأن التخزين المحلي يُشارَك داخل النطاق الواحد.
// /lab5/<سر>            ← صفحة الجوالات الخمسة
// /lab5/<سر>/<دور>      ← يضع كوكي المعاينة وجلسة الحساب التجريبي للدور ثم يفتح التطبيق
// السر الخاطئ = 404. الحسابات كلها test:true فلا تدخل السلّم ولا التغطية ولا المقاييس، وطلب العميل التجريبي لا يصل إلا لفني تجريبي.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const store = require('./store');
const d = () => store.data();

const ROLES = ['customer', 'worker', 'shop', 'area', 'owner'];
const LABEL = { customer: 'العميل', worker: 'الفني', shop: 'المحل', area: 'مشرف الحي', owner: 'المالك' };
const host = (role) => `moallem-lab-${role}.wardyat.net`;

function secret(dir) {
  const f = path.join(dir, 'lab5_secret');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (_) { const s = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(f, s, { mode: 0o600 }); return s; }
}

// يضمن الحسابات التجريبية الخمسة وروابطها (الفني ضمن فريق المحل) ويعيد المستخدم للدور المطلوب
function ensure(role, { sha, districts }) {
  const db = d(); const L = (db.lab5 = db.lab5 || { users: {}, tokens: {} });
  const user = (key, phone, r, name) => {
    let u = db.users[L.users[key]];
    if (!u) { u = Object.values(db.users).find((x) => x.phone === phone) || { id: store.id('u'), phone, createdAt: Date.now() }; db.users[u.id] = u; L.users[key] = u.id; }
    Object.assign(u, { role: r, name: u.name || name, test: true, lab: true }); return u;
  };
  const staff = (u, email, r, name, extra) => {
    Object.assign(u, { email, emailVerified: true });
    db.staff = db.staff || {}; db.staff[sha('email:' + email)] = { name, role: r, email, at: Date.now(), test: true, lab: true, ...extra };
  };
  // المحل وصاحبه
  const su = user('shop', '966500009961', 'customer', 'محل تجربة');
  let pt = (db.partners || {})[L.partnerId];
  if (!pt) {
    pt = { id: store.id('p'), name: 'محل تجربة', phone: su.phone, type: 'shop', shopId: null, area: 'حي التجربة', code: 'LAB' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      token: store.token(), createdAt: Date.now() };
    (db.partners = db.partners || {})[pt.id] = pt; L.partnerId = pt.id;
  }
  Object.assign(pt, { userId: su.id, status: 'active', test: true, maxUnrated: 50 });
  // الفني ضمن فريق المحل
  const wu = user('worker', '966500009962', 'worker', 'فني تجربة');
  let w = db.workers[L.workerId] || Object.values(db.workers).find((x) => x.userId === wu.id);
  if (!w) { w = { id: store.id('w'), userId: wu.id, phone: wu.phone, name: 'فني تجربة', craft: 'plumbing', slug: 'lab5-' + Date.now().toString(36), claimed: true, jobs: 0, rating: 0, ratingCount: 0, createdAt: Date.now() }; db.workers[w.id] = w; }
  L.workerId = w.id;
  Object.assign(w, { test: true, verified: true, partnerId: pt.id, partnerSince: w.partnerSince || Date.now(), partnerRemoved: null, lat: w.lat != null ? w.lat : 21.5433, lng: w.lng != null ? w.lng : 39.1728, sponsor: w.sponsor || { name: 'كفيل تجربة', phone: '966500009999' } });
  const cu = user('customer', '966500009963', 'customer', 'عميل تجربة');
  const au = user('area', '966500009964', 'customer', 'مشرف تجربة'); staff(au, 'lab-area@dalleni.invalid', 'area', 'مشرف حي (تجربة)', { districts: districts() });
  const ou = user('owner', '966500009965', 'customer', 'مالك تجربة'); staff(ou, 'lab-owner@dalleni.invalid', 'owner', 'مالك (تجربة)');
  const u = { customer: cu, worker: wu, shop: su, area: au, owner: ou }[role];
  // جلسة ثابتة لكل دور: لا تتكاثر، ولا تمس جلسات أي حساب آخر
  let t = L.tokens[role];
  if (!t || db.sessions[t] !== u.id) { t = store.token(); db.sessions[t] = u.id; L.tokens[role] = t; }
  store.save(); return t;
}

function page(sec) {
  const phones = ROLES.map((r) => `<figure><figcaption><b>${LABEL[r]}</b><span><button onclick="rl('${r}')" title="أعد التحميل">↻</button><a href="https://${host(r)}/lab5/${sec}/${r}" target="_blank" title="افتح وحده">↗</a></span></figcaption>
<div class="ph"><iframe id="f-${r}" src="https://${host(r)}/lab5/${sec}/${r}" allow="geolocation; microphone; camera; clipboard-write"></iframe></div></figure>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>معلم: الجوالات الخمسة</title><style>
:root{--s:.78}
body{margin:0;background:#0f1720;color:#e8eef5;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
header{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:10px 18px;border-bottom:1px solid #223}
h1{font-size:17px;margin:0}header p{margin:0;color:#9fb0c3;font-size:13px}
.zoom{display:flex;gap:6px;align-items:center;font-size:13px;color:#9fb0c3}.zoom button{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:8px;padding:5px 11px;cursor:pointer;font-size:14px}
main{display:flex;gap:14px;padding:14px;overflow-x:auto;align-items:flex-start}
figure{margin:0;flex:none}
figcaption{display:flex;justify-content:space-between;align-items:center;padding:0 6px 6px;font-size:14px}
figcaption span{display:flex;gap:4px}figcaption button,figcaption a{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:7px;width:30px;height:28px;display:grid;place-items:center;text-decoration:none;cursor:pointer;font-size:15px}
.ph{width:calc(390px*var(--s));height:calc(844px*var(--s));border-radius:calc(44px*var(--s));border:calc(10px*var(--s)) solid #000;box-shadow:0 0 0 2px #333,0 12px 30px #0008;overflow:hidden;background:#fff;box-sizing:content-box}
iframe{width:390px;height:844px;border:0;transform:scale(var(--s));transform-origin:top right}
</style></head><body>
<header><div><h1>معلم: الجوالات الخمسة</h1><p>حسابات تجريبية معزولة. طلب العميل التجريبي لا يصل إلا للفني التجريبي، ولا يُراسَل أي شخص حقيقي.</p></div>
<div class="zoom">الحجم <button onclick="z(-.06)">−</button><button onclick="z(.06)">+</button></div></header>
<main>${phones}</main>
<script>
function rl(r){var f=document.getElementById('f-'+r);f.src=f.src}
function z(k){var s=Math.min(1.2,Math.max(.45,(+localStorage.lab5s||.78)+k));localStorage.lab5s=s;document.documentElement.style.setProperty('--s',s)}
z(0);
</script></body></html>`;
}

// يعيد true إن عالج الطلب
function handle(req, res, url, { dir, sha, previewCookie, districts }) {
  const m = url.pathname.match(/^\/lab5\/([a-f0-9]{24})(?:\/([a-z]+))?\/?$/);
  if (!m || req.method !== 'GET') return false;
  const no = () => { res.writeHead(404); res.end(); return true; };
  if (m[1] !== secret(dir)) return no();
  const H = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (!m[2]) { res.writeHead(200, H); res.end(page(m[1])); return true; }
  const role = m[2]; if (!ROLES.includes(role)) return no();
  const t = ensure(role, { sha, districts });
  const flags = ['intro_seen', 'tour_customer', 'tour_worker', 'tour_staff', 'lang_asked'];
  res.writeHead(200, { ...H, 'set-cookie': `${previewCookie()}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` });
  res.end(`<!doctype html><meta charset="utf-8"><script>localStorage.setItem('flutter.token',${JSON.stringify(JSON.stringify(t))});${JSON.stringify(flags)}.forEach(function(k){localStorage.setItem('flutter.'+k,'true')});location.replace('/');</script>`);
  return true;
}

// ── عالم الجوالات الخمسة: طلب عميلها التجريبي لا يمر إلا بمحلها ومشرفها ومالكها (أمر المالك 2026-12-11)
const isLabReq = (r) => !!(r && (d().users[r.customerId] || {}).lab);
const labShop = () => { const L = d().lab5; const p = L && (d().partners || {})[L.partnerId]; return p && p.status === 'active' ? p : null; };
const isLabShop = (pt) => !!(pt && d().lab5 && pt.id === d().lab5.partnerId);
const labSupId = () => crypto.createHash('sha256').update('email:lab-area@dalleni.invalid').digest('hex').slice(0, 10);
const LAB_H = [2 / 60, 4 / 60];   // دقيقتان حتى المشرف، وأربع حتى المالك

module.exports = { handle, ensure, ROLES, host, secret, isLabReq, labShop, isLabShop, labSupId, LAB_H };
