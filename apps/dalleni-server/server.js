const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const cfg = require('./lib/config');
const store = require('./lib/store');
const { km, approx, normPhone } = require('./lib/geo');
const control = require('./lib/control');
const finance = require('./lib/finance');
const account = require('./lib/account');
const engine = require('./lib/engine');
const pages = require('./lib/pages');
const marketing = require('./lib/marketing');
const oauth = require('./lib/oauth');
const alerts = require('./lib/alerts');
const actions = require('./lib/actions');
const places = require('./lib/places');
const expansion = require('./lib/expansion');
const aisort = require('./lib/aisort');
const tickets = require('./lib/tickets');
const casefile = require('./lib/casefile');
const collection = require('./lib/collection');
const agent = require('./lib/agent');
const partners = require('./lib/partners');
const mediation = require('./lib/mediation');
const journeys = require('./lib/journeys');
const learn = require('./lib/learn');
const investors = require('./lib/investors');
const merchants = require('./lib/merchants');
const shopSignup = require('./lib/shopsignup');
const shoprule = require('./lib/shoprule');
const shopnotify = require('./lib/shopnotify');
const network = require('./lib/network');
const netpages = require('./lib/netpages');
const shopSignupHits = {};
const districts = require('./lib/districts');
const ads = require('./lib/ads');
const ADS_DIR = () => process.env.ADS_DIR || '/ads-in';   // مجلد رفع مصنع الصور (للقراءة فقط)
const messenger = require('./lib/messenger');
const rt = require('./lib/realtime');
const push = require('./lib/push');
const catalog = require('./lib/catalog');
const extras = (craft) => (((db().catalogExtra || {})[craft]) || []).filter((x) => x.status === 'approved');
const catalogAll = () => Object.fromEntries(Object.keys(catalog).map((c) => [c, [...catalog[c], ...extras(c).map(({ id, icon, name, price }) => ({ id, icon, name, price }))]]));
const svcOf = (craft, id) => catalogAll()[craft] && catalogAll()[craft].find((x) => x.id === id);
const normName = (t) => String(t || '').replace(/[\u064B-\u0652ـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
function suggestService(craft, body, by) {
  const name = String(body.name || '').trim().slice(0, 24); const price = num(body.price);
  if (!name || name.length < 2) return { code: 400, error: 'اكتب اسم الخدمة' };
  if (price == null || price < 5 || price > 5000) return { code: 400, error: 'السعر بين 5 و5000' };
  const all = catalogAll()[craft] || []; const ex = ((db().catalogExtra || {})[craft] || []);
  if ([...all, ...ex.filter((x) => x.status === 'pending')].some((x) => normName(x.name) === normName(name))) return { code: 409, error: 'الخدمة موجودة أو مقترحة بالفعل' };
  db().catalogExtra = db().catalogExtra || {}; (db().catalogExtra[craft] = db().catalogExtra[craft] || []);
  const it = { id: `x_${craft}_${store.id('s').slice(-6)}`, icon: String(body.icon || '🛠️').slice(0, 4), name, price: Math.round(price), status: 'pending', by, at: now() };
  db().catalogExtra[craft].push(it); store.save();
  require('./lib/directory').announce('خدمة مقترحة تنتظر اعتمادك', `${by && by.name ? by.name + ': ' : ''}${name} ${it.price} ريال`);
  return { ok: true, item: it };
}
// سعر الخدمة عند فني معيّن: سعره الخاص إن حدّده وإلا الافتراضي
// ترتيب السعر: سعر الفني الخاص ← قائمة محله ← وسيط السوق (3 عيّنات فأكثر) ← الافتراضي
const medianOf = (a) => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : 0; };
const marketPrice = (craft, id) => {
  const vals = [...Object.values(db().workers).map((x) => x.prices && x.prices[id]), ...Object.values(db().partners || {}).map((x) => x.menu && x.menu[id])].map(num).filter((n) => n > 0);
  return vals.length >= 3 ? medianOf(vals) : 0;
};
const priceFor = (w, craft, id) => {
  const sv = svcOf(craft, id); if (!sv) return 0;
  if (w && w.prices && num(w.prices[id]) > 0) return num(w.prices[id]);
  const pt = w && w.partnerId && !w.partnerRemoved ? (db().partners || {})[w.partnerId] : null;
  if (pt && pt.menu && num(pt.menu[id]) > 0) return num(pt.menu[id]);
  return marketPrice(craft, id) || sv.price;
};
const quoteFor = (r, w) => (r.services || []).reduce((a, id) => a + priceFor(w, r.craft, id), 0);
const svcCards = (r, w) => (r.services || []).map((id) => { const sv = svcOf(r.craft, id); return sv ? { id, icon: sv.icon, name: sv.name, price: priceFor(w, r.craft, id) } : null; }).filter(Boolean);
const ROLE_MAP_BOOT = { ops: 'owner', disputes: 'owner', quality: 'owner', support: 'area' };
const STARTED = Date.now();
const joinHits = {};
// الكفيل اختياري في المرحلة الأولى؛ REQUIRE_SPONSOR=1 يعيد اشتراطه لاحقاً
const sponsorRequired = () => process.env.REQUIRE_SPONSOR === '1';
const diagHits = {}; const clientErrHits = {}; const clientErrs = [];
// النسخة التجريبية وحدها ترسل ما يظهر على الشاشة، ليُقرأ عند ملاحظة المالك. الأرقام الطويلة والبريد تُحجب قبل الحفظ
const TEST_PKG = 'net.wardyat.dalleni.test';
const LANGS_ALL = { ar: 'العربية', ur: 'اردو', bn: 'বাংলা', hi: 'हिन्दी', en: 'English', fil: 'Filipino' };   // لغات المستخدم
const screenHits = {};
const shotHits = {}; const eyeDaily = {}; const recDaily = {};
const maskText = (x) => String(x).slice(0, 120).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '«بريد»').replace(/[0-9٠-٩][0-9٠-٩ ]{6,}/g, '«رقم»');

store.load();
const db = () => store.data();
// ترحيل الأدوار القديمة (مدير تشغيل/نزاعات/جودة ← مالك، خدمة عملاء/مسوّق ← مشرف منطقة)
{ let ch = false; for (const st of Object.values(db().staff || {})) { const r = ROLE_MAP_BOOT[st.role]; if (r) { st.role = r; ch = true; } } if (ch) store.save(); }
// ربط حساب بملف عامل من رابط دعوته (بلا رمز): يعيد true إن ارتبط أو كان مرتبطاً بنفس الحساب
function claimWorkerByToken(tok, u) {
  const d0 = db(); const tw = Object.values(d0.workers).find((x) => x.inviteToken === tok); if (!tw) return false;
  const mine = Object.values(d0.workers).find((x) => x.userId === u.id);
  if ((tw.claimed && tw.userId !== u.id) || (mine && mine.id !== tw.id)) return false;
  tw.claimed = true; tw.userId = u.id; u.role = 'worker'; u.name = u.name || tw.name; if (!u.phone) u.phone = tw.phone; return true;
}
// حسابا المراجعة (عميل + فني) كحسابات اختبار معزولة، يُنشآن عند الإقلاع إن ضُبط REVIEW_PHONES
function ensureReview() {
  const [pc, pw] = cfg.reviewPhones; if (!cfg.reviewCode || !pc) return; const d = db();
  const mk = (phone, role, name) => { let u = Object.values(d.users).find((x) => x.phone === phone); if (!u) { u = { id: store.id('u'), phone, role, name, createdAt: Date.now() }; d.users[u.id] = u; } Object.assign(u, { test: true, reviewer: true, role }); return u; };
  mk(pc, 'customer', 'حساب مراجعة (عميل)');
  if (pw) {
    const wu = mk(pw, 'worker', 'حساب مراجعة (فني)');
    let w = Object.values(d.workers).find((x) => x.userId === wu.id);
    if (!w) { w = { id: store.id('w'), userId: wu.id, phone: pw, name: 'فني المراجعة', craft: 'plumbing', slug: 'review-' + Date.now().toString(36), claimed: true, jobs: 0, rating: 0, ratingCount: 0, createdAt: Date.now() }; d.workers[w.id] = w; }
    Object.assign(w, { test: true, verified: true, online: true, lat: 21.5433, lng: 39.1728, lastSeen: Date.now(), sponsor: { name: 'كفيل المراجعة', phone: '966500009998' } });
  }
  store.save();
}
ensureReview();
const now = () => Date.now();
// حسابات داخلية (المالك والاختبار والمراجعة): طلباتها تجارب لا تدخل مقاييس التجربة الحقيقية
const internalPhones = () => new Set([...(process.env.INTERNAL_PHONES || '').split(','), ...cfg.reviewPhones].map((x) => String(x || '').trim()).filter(Boolean));
function isInternalRequest(r) {
  if (r.test) return true; const d = db(); const u = d.users[r.customerId];
  return !!(u && (u.test || u.reviewer || internalPhones().has(u.phone)));
}
const activeCrafts = () => String(process.env.ACTIVE_CRAFTS || '').split(',').map((x) => x.trim()).filter(Boolean);
// CLIENT_ACTIVE_ONLY=1: الحرف غير المفتوحة لا تنشئ طلباً بل تُسجَّل في قائمة الاهتمام (بدل مسار التوسع لـ72 ساعة)
const clientActiveOnly = () => process.env.CLIENT_ACTIVE_ONLY === '1' && activeCrafts().length > 0;
const CANCEL_REASONS = ['customer', 'price', 'too_slow', 'found_other', 'mistake', 'other'];
const CANCEL_AR = { customer: '', price: 'السعر', too_slow: 'تأخرتم', found_other: 'وجد غيركم', mistake: 'طلب بالخطأ', other: 'سبب آخر' };
const PUBLIC = path.join(__dirname, 'public');

const MIME = { '.mp4': 'video/mp4', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json' };

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const html = (res, code, s) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(s); };
const fail = (res, code, msg) => send(res, code, { error: msg });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    let over = false;
    req.on('data', (c) => { size += c.length; if (over) return; if (size > 3e6) { over = true; chunks.length = 0; const e = new Error('too large'); e.big = true; reject(e); } else chunks.push(c); });
    req.on('end', () => {
      if (over) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      const type = req.headers['content-type'] || '';
      try {
        if (type.includes('application/json')) resolve(raw ? JSON.parse(raw) : {});
        else if (type.includes('x-www-form-urlencoded')) resolve(Object.fromEntries(new URLSearchParams(raw)));
        else resolve({});
      } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const authUser = (req) => {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const uid = t && db().sessions[t];
  return uid ? db().users[uid] : null;
};
const sha = (k) => require('crypto').createHash('sha256').update(String(k)).digest('hex');
const satx = require('./lib/sat');
/** من نفّذ إجراء الإدارة: يُكتب في حدث الطلب فيظهر بطاقةً باسمه ودوره */
const adminBy = (req) => ({ side: req.admin && req.admin.role === 'area' ? 'a' : 'm', name: (req.admin && ((req.admin.name && req.admin.name !== ROLE_AR[req.admin.role] ? req.admin.name : req.admin.userName) || req.admin.name)) || 'الإدارة', role: ROLE_AR[req.admin && req.admin.role] || 'الإدارة' });
const ROLE_AR = { owner: 'المالك', area: 'مشرف منطقة', finance: 'المالية', ops: 'المالك', disputes: 'المالك', quality: 'المالك', support: 'مشرف منطقة', marketer: 'مسوّق' };
// الأدوار: مالك، مشرف منطقة، مالية. الأسماء القديمة تُحوَّل تلقائياً (التطبيق المنشور على المتاجر قد يرسلها)
const ROLE_MAP = { ops: 'owner', disputes: 'owner', quality: 'owner', support: 'area' };
const canonRole = (r) => ROLE_MAP[r] || r;
const STAFF_ROLES = ['area', 'marketer', 'finance'];
// صلاحيات الأدوار: [طريقة، نمط المسار]
const CONTROL_RE = /^\/control\/(shop|worker|est)\/[^/]+$/;   // المشرف: يرى ويطلب الإيقاف فقط (التحقق في usercontrol.js)
const PERMS = {
  // مشرف منطقة: أحياؤه فقط (التصفية في الخادم): الطلبات والفنيون والعملاء والبلاغات ورسائل العملاء، وتجنيد الميدان والترشيح. التعويض والمال للمالك
  area: [['GET', /^\/pgroups(\/[^/]+)?$/], ['POST', /^\/pgroups\/[^/]+\/(msg|act)$/], ['GET', /^\/decision-map$/], ['GET', /^\/team$/], ['POST', /^\/requests\/[^/]+\/(send|nudge|hold|transfer)$/], ['POST', /^\/workers\/[^/]+\/(release|keep|resend)$/], ['POST', /^\/tickets\/[^/]+\/(propose|handover)$/], ['POST', /^\/requests\/[^/]+\/revive$/], ['GET', /^\/tasks$/], ['POST', /^\/tasks\/(mark|followed)$/], ['GET', CONTROL_RE], ['POST', CONTROL_RE], ['POST', /^\/supervise\/[^/]+$/], ['POST', /^\/logout$/], ['GET', /^\/(me|today|actions|overview|requests|requests\/[^/]+\/detail|workers|customers|journeys|field|coverage|stage|stage\/qr\/[^/]+\/image|marketing|merchants|investors|districts|districts\/[^/]+\/candidates|support|tickets|invites|invites\/follow|journey|people\/(shop|worker|est)|areas|areas\/[\w-]+)$/], ['POST', /^\/people\/(shop|worker|est)\/[^/]+\/tasked$/], ['POST', /^\/(support\/[^/]+|coverage\/[^/]+\/contacted|stage\/qr|marketing\/(done|city)|investors|investors\/[^/]+\/(update|spend)|journeys|journeys\/[^/]+\/(next|back|nominate|later)|invites|invites\/[^/]+\/(sent|follow)|areas\/[\w-]+\/invite)$/]],
  // مسوّق: يرى كل المستهدفين آلياً (الميدان والتغطية والمرحلة) ويتابع المرشحين والمنشورات؛ بلا طلبات ولا بيانات فنيين وعملاء
  marketer: [['POST', /^\/logout$/], ['GET', /^\/(me|today|actions|overview|journeys|field|coverage|stage|stage\/qr\/[^/]+\/image|marketing|merchants|investors|districts)$/], ['POST', /^\/(coverage\/[^/]+\/contacted|stage\/qr|marketing\/(done|city)|investors|investors\/[^/]+\/(update|spend)|journeys|journeys\/[^/]+\/(next|back|nominate|later))$/]],
  finance: [['POST', /^\/logout$/], ['GET', /^\/(me|today|actions|finance|commissions|compensations|partners|journeys|supervisors\/money|payments\/[^/]+\/receipt)$/], ['POST', /^\/(payments\/[^/]+\/(confirm|reject)|commissions\/[^/]+\/settle|partners\/[^/]+\/settle|supervisors\/[a-f0-9]{10}\/settle|journeys\/[^/]+\/(next|back|later))$/]],
};

// تصنيف ألوان صفوف قروبات الطلبات: red مشكلة/تأخر/تقييم منخفض، orange بانتظار العميل، yellow عليك الدور، green أُنجز بتقييم عالٍ، purple زيارة ضمان، blue جارٍ بلا إجراء
function toneOf(root, c, v) {
  const cur = c.current || root, st = cur.status, now = Date.now(), H = 36e5;
  const rate = cur.review ? Number(cur.review.workerRating) || 0 : 0;
  const open = !!(v.header && v.header.complaint);
  const needs = (v.acts || []).some((a) => a.kind === 'primary');
  if (open) return { tone: 'red', why: 'شكوى مفتوحة' };
  if (['disputed', 'frozen'].includes(st)) return { tone: 'red', why: 'نزاع' };
  if (['searching', 'open', 'waiting'].includes(st) && !root.assignedWorkerId && now - root.createdAt > 2 * H) return { tone: 'red', why: 'تأخر: لا فني منذ ساعتين' };
  if ((cur.askWaiting || cur.awaitCustomer) && now - (cur.scheduledAt || cur.createdAt) > 0.5 * H) return { tone: 'red', why: 'لا رد من العميل' };
  if (st === 'done' && rate && rate <= 2) return { tone: 'red', why: 'تقييم منخفض ★' + rate };
  if (cur.askWaiting || cur.awaitCustomer) return { tone: 'orange', why: 'بانتظار العميل' };
  if (needs) return { tone: 'yellow', why: 'عليك الدور' };
  if (cur.warrantyOf && !['done', 'cancelled', 'expired'].includes(st)) return { tone: 'purple', why: 'زيارة ضمان' };
  if (st === 'done' && rate >= 4) return { tone: 'green', why: 'أُنجز بتقييم عالٍ ★' + rate };
  if (st === 'done') return { tone: 'green', why: 'أُنجز' };
  if (['cancelled', 'expired', 'rejected'].includes(st)) return { tone: 'grey', why: 'مُغلق' };
  return { tone: 'blue', why: 'جارٍ' };
}
const cleanDistricts = (a) => [...new Set((Array.isArray(a) ? a : []).map(String))].filter((i) => (db().districts || {})[i]);
// نطاق مشرف المناطق: يرى ما كان داخل أحيائه فقط (غيره بلا قيد)
const inScope = (admin, pt) => {
  if (!admin || admin.role !== 'area') return true;
  if (!pt || pt.lat == null || pt.lng == null) return false;
  const dd = districts.nearest(pt); if (dd && (admin.districts || []).includes(dd.id)) return true;
  if (pt.customerId && pt.craft) { const L = require('./lib/ladder'); return L.people(pt).supId === L.sidOf(admin); }   // يغطيه بالنيابة (cover.js)
  return false;
};
// محادثة دعم (عميل أو فني) ضمن نطاق مشرف المنطقة: له طلب أو موقع داخل أحيائه
const userInScope = (admin, uid) => {
  if (!admin || admin.role !== 'area') return true;
  const d0 = db();
  return Object.values(d0.requests).some((r) => r.customerId === uid && inScope(admin, r)) || Object.values(d0.workers).some((w) => w.userId === uid && inScope(admin, w));
};
const OWNER_EMAILS = () => [...new Set([...(process.env.ADMIN_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean), ...((db().ownerEmails) || [])])];
const staffByEmail = (em) => Object.values(db().staff || {}).find((x) => x.email && x.email === em && !x.suspended);
function identityFor(em) {
  if (OWNER_EMAILS().includes(em)) return { role: 'owner', name: 'المالك' };
  const st = staffByEmail(em); return st ? { role: canonRole(st.role), name: st.name, districts: st.districts || [], ...(st.lab ? { lab: true } : {}) } : null;   // lab: الجوالات الخمسة
}
function adminRole(req) {
  const k = req.headers['x-admin-key'];
  if (k) {
    if (cfg.adminKey && k === cfg.adminKey) return { role: 'owner', name: 'المالك' };
    const st = (db().staff || {})[sha(k)];
    return st && !st.suspended ? { role: canonRole(st.role), name: st.name, districts: st.districts || [] } : null;
  }
  const bh = req.headers.authorization || '';
  if (bh.startsWith('Bearer ')) {                                                    // داخل التطبيق: الموظف يدخل بحسابه نفسه
    const uid = db().sessions[bh.slice(7)]; const u = uid && db().users[uid];
    const em = u && u.emailVerified ? String(u.email || '').toLowerCase() : '';
    const who = em ? identityFor(em) : null;
    return who ? { ...who, via: 'app', email: em, userName: u.name || null, test: !!u.test } : null;
  }
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)dl_admin=([a-f0-9]{32})/);
  if (!m || req.headers['x-requested-with'] !== 'dalleni') return null;           // ترويسة مخصصة تمنع CSRF من مواقع أخرى
  const sess = (db().adminSessions || {})[sha(m[1])];
  if (!sess || sess.exp < now()) return null;
  const who = identityFor(sess.email); return who ? { ...who, via: 'google', email: sess.email } : null;   // يُلغى فوراً إن حُذف الموظف
}
const roleAllows = (role, method, p) => role === 'owner' || (PERMS[role] || []).some(([m, re]) => m === method && re.test(p));
const isAdmin = (req) => !!adminRole(req);
const craftOk = (c) => cfg.crafts.some((x) => x.id === c);
const AR_DIG = (t) => String(t).replace(/[٠-٩۰-۹]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.includes(c) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(c) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٫،,]/g, '.');
const num = (v) => (typeof v === 'string' ? numRaw(AR_DIG(v)) : numRaw(v));
const numRaw = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : null);
const { crypto6, slugify } = require('./lib/core');
const core = require('./lib/core');

// ---------- حالة العامل + سجلات المدير ----------
const errors = [];
const team = require('./lib/team'); team.init(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')));
const qa = require('./lib/qa'); const devdiag = require('./lib/devdiag'); devdiag.init(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json'))); qa.init(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')));
const logErr = (e) => { errors.push({ at: Date.now(), msg: String((e && e.message) || e).slice(0, 200) }); if (errors.length > 50) errors.shift(); try { problems.crash('عطل في الخادم', String((e && e.message) || e).slice(0, 200)); } catch (_) {} };
const audit = (what, extra) => { const a = (db().audit = db().audit || []); a.push({ at: now(), what, ...extra }); if (a.length > 1000) a.splice(0, 200); };
const ACTIVE = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];
const currentJob = (w) => Object.values(db().requests).find((r) => r.assignedWorkerId === w.id && ACTIVE.includes(r.status));
function workerState(w) {
  if (currentJob(w)) return 'busy';
  if (w.online && now() - (w.lastSeen || 0) < 3 * 60 * 1000) return 'free';
  return 'offline';
}

// ---------- عرض البيانات ----------
function workerPublic(w, exact) {
  const p = exact ? { lat: w.lat, lng: w.lng } : approx({ lat: w.lat, lng: w.lng }, w.id);
  return { id: w.id, name: w.name, craft: w.craft, rating: w.rating || 0, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0,
    lat: p.lat, lng: p.lng, slug: w.slug, shopName: w.nominatedBy ? (db().shops[w.nominatedBy] || {}).name : (w.partnerId && db().partners && db().partners[w.partnerId] ? db().partners[w.partnerId].name : null),
    photo: w.photo || null, verified: !!w.verified, state: workerState(w), lastSeen: w.lastSeen || null };
}

// الأفضل = أرخص وأسرع وأعلى تقييماً (أوزان 40/30/30). غير المقيَّم يُعامل 3.5 لا صفراً.
function rankOffers(list) {
  if (!list.length) return list;
  const minP = Math.min(...list.map((o) => o.price)); const minE = Math.min(...list.map((o) => o.etaMin));
  const free = list.filter((o) => o.free).sort((a, b) => a.etaMin - b.etaMin);       // الكشف المجاني أولاً، الأسرع منها أولاً
  list = list.filter((o) => !o.free);
  if (!list.length) { free.forEach((o) => { o.score = 100; }); if (free.length > 1) free[0].best = true; return free; }
  const scored = list.map((o) => {
    const rt = o.worker && o.worker.ratingCount ? o.worker.rating : 3.5;
    return { ...o, score: Math.round((0.4 * (minP / o.price) + 0.3 * (minE / o.etaMin) + 0.3 * (rt / 5)) * 100) };
  }).sort((a, b) => b.score - a.score);
  const all = [...free.map((o) => ({ ...o, score: 100 })), ...scored];
  if (all.length > 1) all[0].best = true;
  return all;
}

function requestView(r, cust = false) {
  const d = db();
  const offers = rankOffers((r.offers || []).map((o) => ({ ...o, worker: d.workers[o.workerId] ? workerPublic(d.workers[o.workerId], false) : null })));
  const nominated = r.referrals.map((id) => d.referrals[id]).filter((f) => f && f.status === 'nominated' && !f.rejected).map((f) => {
    const w = d.workers[f.workerId]; const s = d.shops[f.shopId];
    return { referralId: f.id, workerName: w ? w.name : '', photo: w ? w.photo || null : null, verified: !!(w && w.verified), jobs: w ? w.jobs || 0 : 0, rating: w ? w.rating || 0 : 0, ratingCount: w ? w.ratingCount || 0 : 0,
      etaMin: f.etaMin, shopName: s ? s.name : '', shopRating: s ? s.rating || 0 : 0 };
  });
  const refsAll = (r.referrals || []).map((id) => d.referrals[id]).filter(Boolean);
  const delivered = d.outbox.filter((o) => o.requestId === r.id && (o.live || o.manualSent || o.queued)).length;
  const progress = { contacted: refsAll.length, delivered: Math.min(refsAll.length, delivered), windowEndsAt: refsAll.filter((f) => f.status === 'sent').reduce((m, f) => Math.max(m, f.deadlineAt), 0) || null, declined: refsAll.filter((f) => f.status === 'declined').length };
  const tk = cust ? tickets.forRequest(r.id, 'customer') : null;
  const ask = cust && Object.values(tickets.all()).find((x) => x.requestId === r.id && x.reporter === 'worker' && x.category === 'unpaid' && tickets.OPEN.includes(x.status) && !x.customerAnswer);
  const out = { ...(tk ? { ticket: tickets.view(tk) } : {}), ...(ask ? { unpaidAsk: true } : {}), ...casefile.forRequest(r, cust), revisitAsk: (() => { if (!cust) return null; const j = Object.values(db().requests).find((x) => x.warrantyOf === r.id && x.status === 'scheduled' && (x.awaitCustomer || x.askWaiting)); return j ? { jobId: j.id, label: j.scheduledLabel, waiting: !!j.askWaiting, options: j.slotOptions || null } : null; })(), warrantyJob: !!r.warrantyJob, awaitCustomer: !!r.awaitCustomer, askWaiting: !!r.askWaiting, warrantyKind: r.warrantyKind || null, scheduledLabel: r.scheduledLabel || null, longWait: !!r.expansion, ...(cust ? {} : { expansion: !!r.expansion, expansionUntil: r.expansion ? r.expansionUntil : null }), progress, photos: (r.photos || []).length, video: !!r.video, id: r.id, craft: r.craft, desc: r.desc, lat: r.lat, lng: r.lng, path: cust && r.path === 'expansion' ? 'waiting' : r.path, status: r.status,
    createdAt: r.createdAt, deadline: r.deadline, offers, nominated, events: r.events.slice(-12), price: r.price || null,
    reviewed: !!r.review, searchingShops: r.referrals.length, satAsk: cust ? satx.askable(r) : false, satisfaction: r.satisfaction || null, closeNote: cust && r.closedBy && r.closedBy.side !== 'c' ? (r.closeNote || 'نعتذر منك، لم نجد فنياً متاحاً في وقته') : null,
    services: svcCards(r, null), bill: r.bill || null, billNote: r.billNote || null, paidAt: r.paidAt || null, paymentMethod: r.paymentMethod || null, paidAsk: !!(r.status === 'done' && r.paymentMethod === 'cash' && !r.paidAnswer && !r.review), arrivalCode: cust && ['assigned', 'enroute', 'arrived'].includes(r.status) ? (r.arrivalCode || null) : null, warrantyUntil: r.warrantyUntil || null, warrantyOpen: !!(control.fund().claims.find((c) => c.requestId === r.id && c.status === 'open')), freeInspection: !!(r.assignedWorkerId && r.offers.some((o) => o.workerId === r.assignedWorkerId && o.free)) };
  if (r.assignedWorkerId) {
    const w = d.workers[r.assignedWorkerId];
    if (w) {
      const wp = workerPublic(w, true);
      const dist = km(r, w);
      out.lat = r.lat; out.lng = r.lng;
      out.worker = { ...wp, phone: w.phone, lat: w.lat, lng: w.lng, distanceKm: Math.round(dist * 10) / 10, etaMin: Math.max(1, Math.round((dist / 30) * 60)),
        lastSeen: w.lastSeen };
    }
  }
  return out;
}

// ---------- فيديو المشكلة ----------
// العميل يرفع المقطع أولاً فيأخذ رمزاً، ثم يُنشئ الطلب بالرمز فيصل الفنيين مع الفيديو. المقاطع في مجلد خاص لا يُخدَّم علناً.
const VIDEO_MAX = 40e6; const VIDEO_SECRET = () => process.env.VIDEO_SECRET || process.env.ADMIN_KEY || 'dalleni';
const videoSig = (id, exp) => require('crypto').createHmac('sha256', VIDEO_SECRET()).update(`${id}:${exp}`).digest('hex').slice(0, 32);
function uploadVideo(req, res) {
  const user = authUser(req); if (!user) { req.resume(); return fail(res, 401, 'سجّل الدخول أولاً'); }
  if (Number(req.headers['content-length'] || 0) > VIDEO_MAX) { req.resume(); return fail(res, 413, 'الفيديو كبير، صوّر مقطعاً أقصر'); }
  const chunks = []; let size = 0; let over = false;
  req.on('data', (c) => { size += c.length; if (size > VIDEO_MAX) { over = true; chunks.length = 0; } else if (!over) chunks.push(c); });
  req.on('end', () => {
    if (over) return fail(res, 413, 'الفيديو كبير، صوّر مقطعاً أقصر');
    const buf = Buffer.concat(chunks);
    const kind = buf.length > 1000 && buf.slice(4, 8).toString('latin1') === 'ftyp' ? 'mp4' : (buf.length > 1000 && buf.slice(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) ? 'webm' : null);
    if (!kind) return fail(res, 400, 'ملف فيديو غير صالح');
    const dir = dataDir('videos');
    for (const f of fs.readdirSync(dir)) if (f.startsWith('up-')) { try { if (Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > 3600e3) fs.unlinkSync(path.join(dir, f)); } catch (_) {} }   // رفع لم يُربط بطلب
    const token = `${user.id}-${require('crypto').randomBytes(8).toString('hex')}`;
    fs.writeFileSync(path.join(dir, `up-${token}.${kind}`), buf);
    return send(res, 200, { token, size: buf.length });
  });
}
// ---------- تسجيل الشاشة (برضا المستخدم من نظام التشغيل) ----------
const SCREENREC_MAX = 80e6;
function uploadScreenRec(req, res) {
  const user = authUser(req); if (!user) { req.resume(); return fail(res, 401, 'سجّل الدخول أولاً'); }
  if (Number(req.headers['content-length'] || 0) > SCREENREC_MAX) { req.resume(); return fail(res, 413, 'الملف كبير جداً'); }
  const chunks = []; let size = 0; let over = false;
  req.on('data', (c) => { size += c.length; if (size > SCREENREC_MAX) { over = true; chunks.length = 0; } else if (!over) chunks.push(c); });
  req.on('end', () => {
    if (over) return fail(res, 413, 'الملف كبير جداً');
    const buf = Buffer.concat(chunks);
    if (buf.length < 1000 || buf.slice(4, 8).toString('latin1') !== 'ftyp') return fail(res, 400, 'ملف غير صالح');
    const dir = dataDir('screenrec');
    const mine = fs.readdirSync(dir).filter((f) => f.startsWith(user.id + '-')).sort();
    while (mine.length >= 5) { try { fs.unlinkSync(path.join(dir, mine.shift())); } catch (_) {} }   // يبقى آخر 5 تسجيلات لكل مستخدم فقط
    const name = `${user.id}-${Date.now()}.mp4`;
    fs.writeFileSync(path.join(dir, name), buf);
    audit('screenrec', { name: user.name || user.role, size: buf.length });
    return send(res, 200, { ok: true, size: buf.length });
  });
}
function attachVideo(r, user, token) {
  if (!/^[A-Za-z0-9_]+-[a-f0-9]{16}$/.test(String(token || '')) || !String(token).startsWith(user.id + '-')) return;
  const dir = dataDir('videos');
  for (const kind of ['mp4', 'webm']) {
    const src = path.join(dir, `up-${token}.${kind}`);
    if (!fs.existsSync(src)) continue;
    const file = `rv-${r.id}.${kind}`; fs.renameSync(src, path.join(dir, file));
    r.video = { file, kind, size: fs.statSync(path.join(dir, file)).size, at: now() }; return;
  }
}
// فيديو الفني بعد العمل (حتى 30 ثانية): يُحفظ مع تقرير الزيارة ويُقدَّم برابط موقّع منفصل
function attachReportVideo(r, user, token) {
  if (!r.report || !/^[A-Za-z0-9_]+-[a-f0-9]{16}$/.test(String(token || '')) || !String(token).startsWith(user.id + '-')) return;
  const dir = dataDir('videos');
  for (const kind of ['mp4', 'webm']) {
    const src = path.join(dir, `up-${token}.${kind}`);
    if (!fs.existsSync(src)) continue;
    const file = `rw-${r.id}-${r.report.at}.${kind}`; fs.renameSync(src, path.join(dir, file));
    r.report.video = { file, kind, size: fs.statSync(path.join(dir, file)).size, at: now() }; return;
  }
}
function streamVideo(req, res, url, id) {
  const exp = Number(url.searchParams.get('e')); const sig = String(url.searchParams.get('s') || '');
  const wk = url.searchParams.get('k') === 'w';
  const good = videoSig(wk ? id + 'w' : id, exp);
  const same = sig.length === good.length && require('crypto').timingSafeEqual(Buffer.from(sig), Buffer.from(good));
  if (!same || !(exp > Date.now())) { res.writeHead(403); return res.end(); }
  const r = db().requests[id]; const vd = r && (wk ? r.report && r.report.video : r.video); if (!vd) { res.writeHead(404); return res.end(); }
  const file = path.join(dataDir('videos'), path.basename(vd.file)); if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const total = fs.statSync(file).size; const type = vd.kind === 'webm' ? 'video/webm' : 'video/mp4';
  const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (rg && (rg[1] || rg[2])) {
    let a = rg[1] === '' ? total - Number(rg[2]) : Number(rg[1]); let b = rg[1] === '' || rg[2] === '' ? total - 1 : Number(rg[2]);
    a = Math.max(0, a); b = Math.min(total - 1, b);
    if (a > b) { res.writeHead(416, { 'content-range': `bytes */${total}` }); return res.end(); }
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${total}`, 'content-length': b - a + 1, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=600' });
    return fs.createReadStream(file, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'content-type': type, 'content-length': total, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=600' });
  fs.createReadStream(file).pipe(res);
}
// من يرى مرفقات الطلب: صاحبه، والفني المقبول، والفنيون الموثّقون من نفس الحرفة ما دام مفتوحاً
function canSeeRequestMedia(user, r) {
  const wk = Object.values(db().workers).find((x) => x.userId === user.id);
  if (!r) return false;
  if (r.customerId === user.id || !!(wk && wk.verified && (r.assignedWorkerId === wk.id || (r.craft === wk.craft && r.status === 'open')))) return true;
  const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
  return !!casefile.open(user, r.id, { who, inScope });   // المشاركون في ملف المشكلة: المحل والمشرف والإدارة وفنيو الزيارات
}

// ---------- مسارات API ----------
async function api(req, res, url) {
  const p = url.pathname; const m = req.method;
  {   // معاينة حساب حقيقي للمالك: قراءة فقط، ومدتها محدودة، وتُسجَّل في التدقيق عند الفتح
    const bh = req.headers.authorization || ''; const vk = bh.startsWith('Bearer ') ? bh.slice(7) : '';
    const vt = vk && (db().viewTokens || {})[vk];
    if (vt) {
      if (vt.exp < now()) { delete db().sessions[vk]; delete db().viewTokens[vk]; store.save(); return fail(res, 401, 'انتهت مدة المعاينة'); }
      if (m !== 'GET' && m !== 'HEAD') return fail(res, 403, 'وضع المعاينة: للقراءة فقط، ولا يُنفَّذ شيء باسم صاحب الحساب');
    }
  }
  if (p === '/api/upload/video' && m === 'POST') return uploadVideo(req, res);
  if (p === '/api/me/screenrec' && m === 'POST') return uploadScreenRec(req, res);
  { const vm = p.match(/^\/api\/v\/([^/]+)$/); if (vm && m === 'GET') return streamVideo(req, res, url, vm[1]); }
  let body = {};
  if (m === 'POST') { try { body = await readBody(req); } catch (e) { return fail(res, e.big ? 413 : 400, e.big ? 'الطلب كبير جداً' : 'bad body'); } }

  { const iq = p.match(/^\/api\/inv\/([a-f0-9]{32})$/);
    if (iq && m === 'GET') { const x = Object.values(investors.map()).find((i) => i.token === iq[1]); return x ? send(res, 200, investors.view(x)) : send(res, 404, { error: 'الرابط غير صالح' }); } }
  // ملاحقة الفني بالتصعيد: الرمز وحده يكفي (أزرار الإشعار الأصلية تضغط بلا جلسة)، والقائمة للمستخدم المسجّل
  if (p === '/api/chase/act' && m === 'POST') { const r0 = await chase.act(body.t, String(body.a || ''), body.arg, chaseFx); return r0.error ? send(res, r0.gone ? 410 : 400, r0) : send(res, 200, r0); }
  if (p === '/api/chase/mine' && m === 'GET') { const cu = authUser(req); if (!cu) return fail(res, 401, 'سجّل الدخول'); return send(res, 200, { items: chase.mine(cu.id, chaseFx) }); }
  if (p === '/api/learn/done' && m === 'POST') return send(res, 200, journeys.completeCourse(body.token, body.course, body.answers));
  if (p === '/api/screen-log' && m === 'POST') {
    const tu = authUser(req); const tm = team.member(tu); const trec = !!(tu && tu.recOk === true);   // تصوير شاشات معلم بموافقة صاحبها (قرار المالك 2026-12-11)
    if ((body.pkg !== TEST_PKG && !tm && !trec) || !Array.isArray(body.texts)) return fail(res, 400, 'للنسخة التجريبية فقط');
    if (tm) team.log(tm, tu, { k: 'screen', texts: body.texts.slice(0, 80).map(maskText) });
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const hits = (screenHits[ip] = (screenHits[ip] || []).filter((t) => now() - t < 3600e3));
    if (hits.length >= 600) return send(res, 200, { ok: true });
    hits.push(now());
    const u = authUser(req); const who = u && u.emailVerified && u.email ? identityFor(String(u.email).toLowerCase()) : null;
    const file = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, 'data', 'db.json')), 'screenlog.jsonl');
    try { if (fs.statSync(file).size > 3e6) fs.renameSync(file, file + '.old'); } catch (_) {}
    fs.appendFileSync(file, JSON.stringify({ at: now(), v: String(body.v || '').slice(0, 20), who: who ? who.role : u ? 'user' : 'guest', texts: body.texts.slice(0, 80).map(maskText) }) + '\n', { mode: 0o600 });
    return send(res, 200, { ok: true });
  }
  if (p === '/api/me/rec' && m === 'POST') {   // تصوير شاشات معلم (داخل التطبيق فقط) بموافقته، ويشمل لقطات الأعطال
    const u = authUser(req); if (!u) return fail(res, 401, 'سجّل الدخول أولاً');
    u.recOk = body.on === true; u.recAt = now(); if (u.recOk) u.eyeOk = true; store.save(); return send(res, 200, { ok: true, recOk: u.recOk });
  }
  if (p === '/api/me/eye' && m === 'POST') {   // عين معلم: موافقته أو رفضه، تبقى في حسابه
    const u = authUser(req); if (!u) return fail(res, 401, 'سجّل الدخول أولاً');
    u.eyeOk = body.on === true; u.eyeAt = now(); store.save(); return send(res, 200, { ok: true, eyeOk: u.eyeOk });
  }
  if (p === '/api/screen-shot' && m === 'POST') {   // لقطة شاشة من النسخة التجريبية وحدها (الشريط الأحمر يُعلم صاحبها)، تُحفظ 3 أيام لمراجعتها وحل المشاكل
    const pu = body.problem === true ? authUser(req) : null;   // عين معلم: لقطة مشكلة ممن وافق (قرار المالك 2026-12-11)
    if (body.problem === true && (!pu || pu.eyeOk !== true)) return fail(res, 403, 'لم يوافق صاحب الحساب على لقطات الأعطال');
    const ru = authUser(req); const rec = !!(ru && ru.recOk === true);
    if ((body.pkg !== TEST_PKG && !team.member(ru) && !pu && !rec) || typeof body.png !== 'string' || body.png.length > 600e3) return fail(res, 400, 'للنسخة التجريبية فقط');
    if (rec && !pu) { const day = new Date().toISOString().slice(0, 10); const c = (recDaily[ru.id] = recDaily[ru.id] && recDaily[ru.id].day === day ? recDaily[ru.id] : { day, n: 0 }); if (++c.n > 400) return send(res, 200, { ok: true }); }
    if (pu) {   // حد يومي 40 لقطة لكل مستخدم (في الذاكرة)
      const day = new Date().toISOString().slice(0, 10); const c = (eyeDaily[pu.id] = eyeDaily[pu.id] && eyeDaily[pu.id].day === day ? eyeDaily[pu.id] : { day, n: 0 });
      if (++c.n > 40) return send(res, 200, { ok: true });
    }
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const hits = (shotHits[ip] = (shotHits[ip] || []).filter((t) => now() - t < 3600e3));
    if (hits.length >= (rec ? 1200 : 400)) return send(res, 200, { ok: true });
    hits.push(now());
    const u = authUser(req); const who = u && u.emailVerified && u.email ? identityFor(String(u.email).toLowerCase()) : null;
    const dir = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, 'data', 'db.json')), 'screens');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const who8 = String((u && u.id) || 'guest').replace(/[^\w]/g, '').slice(0, 8);
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}_${who ? who.role : u ? 'user' : 'guest'}_${who8}.png`;
    fs.writeFileSync(path.join(dir, name), Buffer.from(body.png, 'base64'), { mode: 0o600 });
    fs.appendFileSync(path.join(dir, 'index.jsonl'), JSON.stringify({ at: now(), file: name, uid: u ? u.id : null, problem: !!pu, rec: !!(u && u.recOk === true), u: u ? String(u.name || '').slice(0, 30) : null, role: who ? who.role : null, v: String(body.v || '').slice(0, 20), why: String(body.why || '').slice(0, 60) }) + '\n', { mode: 0o600 });
    try { for (const f of fs.readdirSync(dir)) if (f.endsWith('.png') && now() - fs.statSync(path.join(dir, f)).mtimeMs > 3 * 864e5) fs.unlinkSync(path.join(dir, f)); } catch (_) {}
    return send(res, 200, { ok: true });
  }
  if (p === '/api/diag' && m === 'POST') {   // تشخيص الأجهزة: أحداث التطبيق لكل جهاز
    const ip0 = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const h0 = (diagHits[ip0] = (diagHits[ip0] || []).filter((t) => now() - t < 600e3)); if (h0.length >= 120) return send(res, 200, { ok: true }); h0.push(now());
    devdiag.ingest(body, authUser(req), req.headers['user-agent']); return send(res, 200, { ok: true });
  }
  if (p === '/api/eye' && m === 'POST') {   // العين: أحداث الشاشات والضغطات
    const ip1 = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const h1 = (eyeHits[ip1] = (eyeHits[ip1] || []).filter((t) => now() - t < 60e3)); if (h1.length >= 30) return send(res, 200, { ok: true }); h1.push(now());
    return send(res, 200, { ok: true, n: eye.ingest(body, authUser(req)) });
  }
  if (p === '/api/client-error' && m === 'POST') {
    // سجل أعطال التطبيق من أجهزة المستخدمين (لتشخيص ما لا نراه: اختفاء أزرار، فقدان سياق الرسم...). محدود لكل جهاز، ويُحفظ آخر 80 فقط
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const hits = (clientErrHits[ip] = (clientErrHits[ip] || []).filter((t) => now() - t < 3600e3));
    if (hits.length >= 20) return send(res, 200, { ok: true });
    hits.push(now());
    { const cu = authUser(req); const cm = team.member(cu); if (cm) team.log(cm, cu, { k: 'crash', text: String(body.text || '').slice(0, 300), stack: String(body.stack || '').slice(0, 400) }); }
    if (!/^(online-notif|notif-)/.test(String(body.kind || '')) && !/getLastKnownPosition is not supported/.test(String(body.text || ''))) { const pu = authUser(req); problems.crash('عطل في التطبيق', maskText(String(body.text || '').slice(0, 200)), pu ? pu.name || 'مستخدم' : 'زائر'); }
    team.action(authUser(req), { k: 'crash', text: maskText(String(body.text || '').slice(0, 300)), stack: String(body.stack || '').slice(0, 400) });
    clientErrs.push({ at: now(), kind: String(body.kind || '').slice(0, 20), text: String(body.text || '').slice(0, 300), stack: String(body.stack || '').slice(0, 400), page: String(body.page || '').slice(0, 80), ua: String(req.headers['user-agent'] || '').slice(0, 160) });
    if (clientErrs.length > 80) clientErrs.shift();
    return send(res, 200, { ok: true });
  }
  if (p === '/api/webpush/notices' && m === 'POST') { const n = shopnotify.notices(String(body.endpoint || '')); return n ? send(res, 200, n) : fail(res, 404, 'غير موجود'); }
  { const wp = p.match(/^\/api\/partner\/([a-f0-9]{32})\/(push|push-test)$/);
    if (wp && m === 'POST') {
      const pt = partners.byToken(wp[1]); if (!pt) return fail(res, 404, 'غير موجود');
      if (wp[2] === 'push') return shopnotify.subscribe(pt, String(body.endpoint || '')) ? send(res, 200, { ok: true }) : fail(res, 400, 'تعذّر تفعيل الإشعارات على هذا المتصفح');
      if (now() - (pt.pushTestAt || 0) < 20000) return fail(res, 429, 'انتظر قليلاً ثم أعد المحاولة');
      pt.pushTestAt = now(); return send(res, 200, { sent: await shopnotify.toShop(pt, 'تجربة الإشعار', 'إشعارات محلك تعمل') });
    } }
  if (p === '/api/shop-signup' && m === 'POST') {
    // حد لكل جهاز: يكفي مشرف منطقة يسجّل عدة محلات، ويمنع الإغراق
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const hits = (shopSignupHits[ip] = (shopSignupHits[ip] || []).filter((t) => now() - t < 3600e3));
    if (hits.length >= Number(process.env.SHOP_SIGNUP_LIMIT || 30)) return fail(res, 429, 'محاولات كثيرة، حاول بعد ساعة');
    hits.push(now());
    const owner = authUser(req);
    if (require('./lib/convert').isSupervisor({ phone: body.phone, email: owner && owner.emailVerified ? owner.email : null })) return fail(res, 409, 'المشرف لا يسجّل محلاً لنفسه: دوره الإشراف فقط');
    if (require('./lib/persons').banned(normPhone(body.phone))) return fail(res, 403, require('./lib/persons').BANNED_MSG);
    const r0 = shopSignup.submit(body, normPhone, owner ? owner.id : null); if (r0.ok) require('./lib/directory').announce('سجّل محل وينتظر اعتمادك', String(body.name || '').slice(0, 60)); return r0.ok ? send(res, 200, { ok: true }) : fail(res, r0.code, r0.error);
  }
  if (p === '/api/join/shop' && m === 'GET') {   // أي محل سيكون العامل تحته؟ (للمعاينة في صفحة التسجيل)
    const pl = partners.placeFor({ craft: url.searchParams.get('craft') || '', lat: num(url.searchParams.get('lat')), lng: num(url.searchParams.get('lng')) });
    return send(res, 200, { shop: pl ? { name: pl.name, km: pl.km, district: pl.district } : null });
  }
  if (p === '/api/join' && m === 'POST') {
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const hits = (joinHits[ip] = (joinHits[ip] || []).filter((t) => now() - t < 3600e3));
    if (hits.length >= Number(process.env.JOIN_LIMIT || 6)) return fail(res, 429, 'محاولات كثيرة، حاول بعد قليل');
    hits.push(now());
    const ph = normPhone(body.phone); const name = String(body.name || '').trim().slice(0, 60);
    const lat = num(body.lat); const lng = num(body.lng);
    if (!ph || !name || !craftOk(body.craft) || lat == null || lng == null) return fail(res, 400, 'تحقق من الاسم والجوال والحرفة والموقع');
    if (lat < 15 || lat > 33 || lng < 34 || lng > 56) return fail(res, 400, 'الموقع خارج نطاق الخدمة');
    if (require('./lib/persons').banned(ph)) return fail(res, 403, require('./lib/persons').BANNED_MSG);
    let w = Object.values(db().workers).find((x) => x.phone === ph);
    if (w && w.claimed) return fail(res, 409, 'هذا الرقم مسجّل بالفعل، افتح التطبيق وسجّل الدخول');
    if (!w) {
      w = { id: store.id('w'), phone: ph, name, craft: body.craft, slug: slugify(name), claimed: false, verified: false, online: false, jobs: 0, rating: 0, ratingCount: 0,
        inviteToken: store.token(), inviteCode: crypto6(), source: 'join', createdAt: now() };
      db().workers[w.id] = w;
    }
    const isNew = !w.welcomed;
    if (isNew) require('./lib/directory').announce('سجّل فني جديد', w.name);
    const pt = body.partner ? partners.byCode(body.partner) : null;
    if (!pt && !partners.hasSponsor(w) && (sponsorRequired() || body.sponsorName || body.sponsorPhone)) { const sr = partners.linkSponsor(w, body.sponsorName, body.sponsorPhone, normPhone); if (!sr.ok) return fail(res, 400, sr.error); }
    if (body.partner && (!pt || pt.status !== 'active')) return fail(res, 400, 'رمز الشريك غير صحيح');
    if (body.elderPhone && body.mediationConsent !== true) return fail(res, 400, 'أكّد موافقتك على تواصل معلم مع كبير جاليتك عند النزاع');
    if (body.mediationConsent === true && (body.elderPhone || body.sponsorPhone)) {   // سلطات العامل عند النزاع: بإقرار صريح فقط
      mediation.setAuthorities(w, { nationality: body.nationality, elderName: body.elderName, elderPhone: body.elderPhone, sponsorName: body.sponsorName, sponsorPhone: body.sponsorPhone }, normPhone); w.mediationConsentAt = now();
    } else if (body.nationality) w.nationality = mediation.NATIONS.includes(body.nationality) ? body.nationality : 'أخرى';
    if (pt && !w.partnerId) { w.partnerId = pt.id; w.partnerSince = now(); }
    let placed = null;
    if (!pt && !w.partnerId) { placed = partners.placeFor({ craft: body.craft, lat, lng }); if (placed) { w.partnerId = placed.partner.id; w.partnerSince = now(); w.autoPlaced = placed.how; } }
    Object.assign(w, { name, craft: body.craft, lat, lng, worksFor: String(body.worksFor || '').slice(0, 80) });
    if (!w.inviteCode) w.inviteCode = crypto6();
    w.welcomed = true; store.save();
    if (isNew) { try { agent.onJoin(w); } catch (e) { logErr(e); } }
    return send(res, 200, { ok: true, code: w.inviteCode, partner: pt ? pt.name : placed ? placed.name : null, shop: placed ? { name: placed.name, km: placed.km, phone: placed.phone, mapsUrl: placed.mapsUrl, district: placed.district } : null });
  }

  // المحل يضيف عماله مباشرة ويزيل من لا يعمل لديه
  // إضافة جماعية من جهات الاتصال: كل رقم يمر بنفس فحوص الإضافة الفردية (حد غير المقيَّمين يبقى ساري)
  const pbk = p.match(/^\/api\/partner\/([a-f0-9]{32})\/workers\/bulk$/);
  if (pbk && m === 'POST') {
    const pt = partners.byToken(pbk[1]); if (!pt) return fail(res, 404, 'غير موجود');
    const items = Array.isArray(body.items) ? body.items.slice(0, 60) : []; if (!items.length) return fail(res, 400, 'لا أسماء');
    let added = 0; const failed = []; const sent = [];
    for (const it of items) { const r = partners.addWorker(pt, { name: it.name, phone: it.phone, craft: body.craft }, normPhone); if (r.ok) { added++; sent.push({ id: r.worker.id, name: r.worker.name, wa: `https://wa.me/${r.worker.phone}?text=${encodeURIComponent(partners.inviteText(pt, r.worker))}` }); } else failed.push({ name: String(it.name || '').slice(0, 60), phone: String(it.phone || '').slice(0, 14), error: r.error }); }
    return send(res, 200, { ok: true, added, sent, failed });
  }
  let pw = p.match(/^\/api\/partner\/([a-f0-9]{32})\/workers(?:\/([^/]+)\/remove)?$/);
  if (pw && m === 'POST') {
    const pt = partners.byToken(pw[1]); if (!pt) return fail(res, 404, 'غير موجود');
    if (pw[2]) { const w = db().workers[pw[2]]; if (!w) return fail(res, 404, 'العامل غير موجود'); const r = partners.removeWorker(pt, w); return r.ok ? send(res, 200, { ok: true }) : fail(res, 400, r.error); }
    const r = partners.addWorker(pt, body, normPhone); if (!r.ok) return fail(res, 400, r.error);
    return send(res, 200, { ok: true, id: r.worker.id, inviteCode: r.worker.inviteCode, name: r.worker.name, wa: `https://wa.me/${r.worker.phone}?text=${encodeURIComponent(partners.inviteText(pt, r.worker))}` });
  }
  let pe = p.match(/^\/api\/partner\/([a-f0-9]{32})\/workers\/([^/]+)\/(edit|pause|resume|invited)$/);
  if (pe && m === 'POST') {
    const pt = partners.byToken(pe[1]); if (!pt) return fail(res, 404, 'غير موجود');
    const w = db().workers[pe[2]]; if (!w || w.partnerId !== pt.id) return fail(res, 404, 'العامل ليس في فريقك');
    if (pe[3] === 'invited') { w.invitedAt = now(); store.save(); return send(res, 200, { ok: true }); }
    if (pe[3] === 'pause' || pe[3] === 'resume') { w.paused = pe[3] === 'pause'; if (w.paused) w.online = false; store.save(); return send(res, 200, { ok: true, paused: w.paused }); }
    const nm = String(body.name || w.name).trim().slice(0, 60); const ph = body.phone ? normPhone(body.phone) : w.phone;
    if (!nm || !ph) return fail(res, 400, 'بيانات غير صحيحة');
    if (ph !== w.phone && Object.values(db().workers).some((x) => x.id !== w.id && x.phone === ph)) return fail(res, 409, 'هذا الرقم مسجّل لفني آخر');
    if (w.claimed && ph !== w.phone) return fail(res, 400, 'لا يمكن تغيير رقم فني فعّل حسابه');
    if (body.craft && !craftOk(body.craft)) return fail(res, 400, 'حرفة غير صحيحة');
    Object.assign(w, { name: nm, phone: ph, craft: body.craft || w.craft }); store.save(); return send(res, 200, { ok: true });
  }
  const pqr = p.match(/^\/api\/partner\/([a-f0-9]{32})\/qr$/);
  if (pqr && m === 'GET') {
    const pt = partners.byToken(pqr[1]); if (!pt) return fail(res, 404, 'غير موجود');
    const link = partners.qrLink(pt);
    return send(res, 200, { name: pt.name, code: pt.code, link, rows: require('./lib/qr').matrix(link) });
  }
  const prf = p.match(/^\/api\/partner\/([a-f0-9]{32})\/referrals\/([a-f0-9]{32})$/);
  if (prf && m === 'POST') {
    const pt = partners.byToken(prf[1]); if (!pt) return fail(res, 404, 'غير موجود');
    const d = db(); const ref = Object.values(d.referrals).find((f) => f.token === prf[2]);
    if (!ref || !pt.shopId || ref.shopId !== pt.shopId) return fail(res, 404, 'الطلب غير موجود');
    const r = d.requests[ref.requestId];
    if (!r || ref.status !== 'sent' || !['searching', 'open', 'waiting'].includes(r.status)) return fail(res, 409, 'انتهى هذا الطلب');
    const phone = normPhone(body.phone); const name = String(body.name || '').trim().slice(0, 60);
    if (!phone || !name) return fail(res, 400, 'تحقق من الاسم ورقم الجوال');
    const shop = d.shops[ref.shopId];
    const w = require('./lib/core').nominate({ ref, shop, req: r, name, phone, eta: body.eta });
    notifyNomination(r, shop, w, ref);
    return send(res, 200, { ok: true, name: w.name });
  }
  const md = p.match(/^\/api\/mediator\/([a-f0-9]{32})\/(cases|answer)$/);
  if (md) {
    const me = mediation.byToken(md[1]); if (!me || me.status === 'rejected') return fail(res, 404, 'غير موجود');
    if (md[2] === 'cases' && m === 'GET') return send(res, 200, { name: me.name, role: me.role, roleName: mediation.ROLE[me.role], status: me.status, outcomes: mediation.OUTCOMES, cases: me.status === 'active' ? mediation.casesFor(me) : [] });
    if (md[2] === 'answer' && m === 'POST') { const r0 = mediation.answer(me, String(body.id || ''), body); return r0.ok ? send(res, 200, { ok: true }) : fail(res, 400, r0.error); }
  }
  { const pfw = m === 'POST' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/followed$/);   // المحل سجّل متابعة رضا عميل فنيه (أول درجة في السلّم)
    if (pfw) { const pt = partners.byToken(pfw[1]); const r = pt && db().requests[String(body.request || '')]; const L = require('./lib/ladder'); if (!pt || !r || !(L.people(r).pt && L.people(r).pt.id === pt.id)) return fail(res, 404, 'غير موجود'); const o = require('./lib/tasks').followed(body, { name: pt.name }); audit('taskFollowed', { request: r.id, kind: body.kind, by: pt.name }); return send(res, 200, o); } }
  { const pa = m === 'POST' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/(?:requests\/([^/]+)\/(send|nudge|hold)|workers\/([^/]+)\/(release|keep|resend))$/);   // قرارات المحل بضغطة
    if (pa) {
      const pt = partners.byToken(pa[1]); if (!pt) return fail(res, 404, 'غير موجود');
      if (pa[2]) {
        const r = db().requests[pa[2]]; const w = db().workers[String(body.workerId || '')];
        if (!r || !w || w.partnerId !== pt.id) return fail(res, 404, 'غير موجود');
        const L = require('./lib/ladder'); const resp = L.people(r).pt;
        if (pa[3] !== 'hold' && !(resp && resp.id === pt.id)) return fail(res, 403, 'الطلب ليس عند محلك');
        if (pa[3] === 'hold' && !(r.dropped || []).some((x) => x.workerId === w.id)) return fail(res, 403, 'لم يُسحب منه هذا الطلب');
        const e = pa[3] === 'send' ? sendWorker(r, w, shopWho(pt)) : pa[3] === 'nudge' ? nudgeWorker(r, w, shopWho(pt)) : holdWorker(r, w, shopWho(pt));
        return e ? fail(res, 400, e) : send(res, 200, { ok: true });
      }
      const w = db().workers[pa[4]]; if (!w || w.partnerId !== pt.id) return fail(res, 404, 'غير موجود');
      const e = releaseWorker(w, pa[5] === 'resend' ? 'send' : pa[5] === 'keep' ? 'keep' : 'resume', shopWho(pt));
      return e ? fail(res, 400, e) : send(res, 200, { ok: true });
    } }
  { const ptk = m === 'GET' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/tasks$/);   // سكرتير المحل
    if (ptk) { const pt = partners.byToken(ptk[1]); if (!pt) return fail(res, 404, 'غير موجود'); const items = require('./lib/tasks').forShop(pt); return send(res, 200, { items, total: items.length }); } }
  { const pa = m === 'POST' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/tickets\/([^/]+)\/act$/);
    if (pa) {
      const pt = partners.byToken(pa[1]); if (!pt) return fail(res, 404, 'غير موجود');
      const r0 = tickets.shopAct(pt, pa[2], body); if (!r0.ok) return fail(res, 400, r0.error);
      const t = r0.ticket; const q = db().requests[t.requestId]; stagePush(t, pt.userId);
      const by = { side: 's', name: pt.name, role: 'المحل' };
      const txt = r0.up ? `${t.proposal.label}: رفعه ${pt.name} للتحقق` : r0.revisit ? `حدّد ${pt.name} موعد زيارة أخرى: ${r0.revisit.label} · الفني نفسه بلا أي كلفة عليك` : r0.amount ? `قرّر ${pt.name} تعويض العميل ${r0.amount} ريال` : r0.job ? (t.stoppedWorkerId ? `أرسل ${pt.name} فنياً جديداً يكمل العمل بلا كلفة، وأُوقف الفني الأول` : `أرسل ${pt.name} الفني نفسه لإصلاح المشكلة بلا كلفة`) : t.status === 'rejected' ? `أغلق ${pt.name} بلاغ الفني` : `قرّر ${pt.name} إصلاحاً مجانياً من الفني نفسه`;
      if (q) { engine.event(q, 'ticket', txt, by); store.save(); pushRequest(q); }
      if (q && t.reporter === 'customer') ping(q.customerId, { title: 'تم اتخاذ إجراء لبلاغك', body: r0.revisit ? (r0.revisit.pending ? 'اقترح المحل عدة مواعيد لزيارة ثانية بلا أي كلفة · افتح الطلب واختر الموعد الذي يناسبك' : `اقترح المحل زيارة أخرى ${r0.revisit.label} بلا أي كلفة · افتح الطلب ووافق على الموعد`) : r0.amount ? `تقرر تعويضك ${r0.amount} ريال وستتواصل معك الإدارة لصرفه` : r0.job ? (t.stoppedWorkerId ? 'فني جديد يكمل العمل بلا أي كلفة عليك' : 'الفني نفسه في طريقه إليك بلا أي كلفة') : r0.up ? 'رُفع بلاغك للتحقق، ونرد عليك قريباً' : 'سيصلح الفني المشكلة مجاناً ويتواصل معك', data: { type: 'request', id: q.id }, tag: 'tk-' + t.id });
      if (r0.job) { const w2 = db().workers[r0.job.assignedWorkerId]; pushRequest(r0.job); if (w2 && w2.userId) { rt.emit(w2.userId, 'assigned', { id: r0.job.id }); const sc = r0.job.status === 'scheduled'; ping(w2.userId, { title: sc ? 'زيارة ضمان بانتظار موافقة العميل' : 'عمل ضمان جديد', body: sc ? (r0.job.slotOptions ? 'اقترح المحل مواعيد للعميل بالتنسيق معك: اتفق مع المحل على ما يناسبك، والعميل هو من يختار. لا تتحرك قبل موعده' : `الموعد المقترح ${r0.job.scheduledLabel}: لا تتحرك قبل موافقة العميل`) : 'افتح الطلب وتوجّه للعميل', data: { type: 'request', id: r0.job.id }, tag: 'wj-' + r0.job.id }); } if (t.stoppedWorkerId) { const w3 = db().workers[t.stoppedWorkerId]; if (w3 && w3.userId) ping(w3.userId, { title: 'أُوقفت عن هذا الطلب', body: 'أُسند العمل لفني آخر ولا ضمان على عملك', data: { type: 'request', id: q.id }, tag: 'sp-' + q.id }); } }
      else if (t.reporter === 'customer' && !r0.amount && !r0.up) { const w1 = db().workers[t.workerId]; if (w1 && w1.userId) ping(w1.userId, { title: r0.revisit ? 'موعد زيارة أخرى' : 'إصلاح مجاني مطلوب', body: r0.revisit ? `عُد للعميل ${r0.revisit.label} وأصلح بلا كلفة` : 'تواصل مع العميل لإصلاح المشكلة بلا كلفة', data: { type: 'warranty', id: t.requestId }, tag: 'wr-' + t.requestId }); }
      return send(res, 200, { ok: true, ticket: tickets.row(t), jobId: r0.job ? r0.job.id : null });
    } }
  { const pv = m === 'POST' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/requests\/([^/]+)\/revive$/);
    if (pv) { const pt = partners.byToken(pv[1]); const r = pt && db().requests[pv[2]]; if (!r || require('./lib/ladder').people(r).pt?.id !== pt.id) return fail(res, 404, 'غير موجود'); const o = await reviveReq(r, { side: 's', name: pt.name, role: 'المحل' }); return o.ok ? send(res, 200, o) : fail(res, 400, o.error); } }
  { const pc = p.match(/^\/api\/partner\/([a-f0-9]{32})\/collect(?:\/([^/]+))?$/);
    if (pc) { const pt = partners.byToken(pc[1]); if (!pt) return fail(res, 404, 'غير موجود'); const SC = require('./lib/shopcollect');
      if (!pc[2] && m === 'GET') return send(res, 200, { waiting: SC.waiting(pt), owes: SC.owes(pt), remits: SC.remitsOf(pt.id) });
      if (pc[2] && m === 'POST') { const o = SC.collect(pt, pc[2]); if (!o.ok) return fail(res, 400, o.error); const q = db().requests[o.commission.requestId]; if (q) engine.event(q, 'money', `استلم ${pt.name} عمولة الطلب من الفني: ${o.commission.amount} ريال`, { side: 's', name: pt.name, role: 'المحل' }); const w0 = db().workers[o.commission.workerId]; if (w0 && w0.userId) ping(w0.userId, { title: 'سُجّل تسليمك العمولة ✓', body: `${o.commission.amount} ريال للمحل`, data: { type: 'payment' }, tag: 'pay-' + o.commission.id }); audit('shopCollect', { id: pc[2], by: pt.name }); return send(res, 200, { ok: true }); } } }
  { const pf = m === 'POST' && p.match(/^\/api\/partner\/([a-f0-9]{32})\/(commissions\/([^/]+)\/(void|keep)|workers\/([^/]+)\/cash|payout\/(got|missing))$/);
    if (pf) {
      const pt = partners.byToken(pf[1]); if (!pt) return fail(res, 404, 'غير موجود'); const inv = require('./lib/invoices'); const by = { side: 's', name: pt.name, role: 'المحل' };
      if (pf[3]) {
        const c = (db().commissions || []).find((x) => x.id === pf[3]); const w0 = c && db().workers[c.workerId];
        if (!c || !w0 || w0.partnerId !== pt.id || !inv.disputed(c) || inv.disputeStage(c) !== 'shop') return fail(res, 404, 'لم يعد الاعتراض بيدك');
        const o = inv.decide(c.id, pf[4] === 'void', pt.name); if (!o.ok) return fail(res, 400, o.error);
        const q = db().requests[c.requestId]; if (q) engine.event(q, 'money', pf[4] === 'void' ? 'حُذفت عمولة الطلب بعد اعتراض الفني' : 'العمولة ثابتة: رُدّ اعتراض الفني', by);
        if (w0.userId) ping(w0.userId, { title: pf[4] === 'void' ? 'قُبل اعتراضك وحُذفت العمولة' : 'رُدّ اعتراضك: العمولة ثابتة', body: c.dispute.label, data: { type: 'dues' }, tag: 'dsp-' + c.id });
        store.save(); return send(res, 200, { ok: true });
      }
      if (pf[5]) {   // «استلمت المبلغ منه نقداً وسأحوّله»: حوالة معلّقة يؤكدها المالك عند وصولها
        const w0 = db().workers[pf[5]]; if (!w0 || w0.partnerId !== pt.id) return fail(res, 404, 'ليس من فريقك');
        const s = collection.stageOf(w0); if (!s || s.covered) return fail(res, 400, 'لا مبلغ عليه');
        const o = finance.recordPayment(w0, { amount: Math.round((s.amount - s.pending) * 100) / 100, ref: `استلمه ${pt.name} نقداً` }, null, { uploadedBy: `المحل ${pt.name}` }); if (!o.ok) return fail(res, 400, o.error);
        audit('shopCash', { worker: w0.id, amount: o.payment.amount, by: pt.name }); return send(res, 200, { ok: true });
      }
      const mine = (db().ledger || []).filter((e) => e.partnerId === pt.id && e.status === 'paid' && !e.ack);
      if (!mine.length) return fail(res, 404, 'لا صرف ينتظر تأكيدك');
      for (const e of mine) e.ack = pf[6] === 'got' ? 'got' : 'missing';
      if (pf[6] === 'missing') for (const u of staffUsers().filter((u) => (identityFor(String(u.email).toLowerCase()) || {}).role === 'owner')) ping(u.id, { title: `${pt.name}: لم تصله حصته`, body: 'افتح السكرتير', data: { type: 'tasks' }, tag: 'ack-' + pt.id });
      audit('payoutAck', { partner: pt.name, ack: pf[6] }); store.save(); return send(res, 200, { ok: true });
    } }
  { const pgp = p.match(/^\/api\/partner\/([a-f0-9]{32})\/pgroups(\/.*)?$/); if (pgp) { const pt = partners.byToken(pgp[1]); if (!pt) return fail(res, 404, 'غير موجود'); return pgHandle(req, res, m, pgp[2] || '', { role: 'shop', id: pt.id, partnerId: pt.id }, body, () => { try { return require('./lib/tasks').forShop(pt); } catch (e) { return []; } }); } }
  let pk = p.match(/^\/api\/partner\/([a-f0-9]{32})\/tickets(?:\/([^/]+)\/resolve)?$/);
  if (pk) {
    const pt = partners.byToken(pk[1]); if (!pt) return fail(res, 404, 'غير موجود');
    if (m === 'GET' && !pk[2]) {
      const items = Object.values(tickets.all()).filter((t) => t.partnerId === pt.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 60).map((t) => ({ ...ticketRow(t), canResolve: t.status === 'open_supervisor' && t.reporter === 'customer' }));
      return send(res, 200, { items, team: partners.workersOf(pt).filter((x) => x.verified && x.claimed && !x.paused).map((x) => ({ id: x.id, name: x.name })), slaHours: tickets.SLA() });
    }
    if (m === 'POST' && pk[2]) {
      const r0 = tickets.supervisorResolve(pt, pk[2], body); if (!r0.ok) return fail(res, 400, r0.error);   // للنسخ القديمة من التطبيق؛ السكرتير يستعمل /act
      const t = r0.ticket; const q = db().requests[t.requestId]; stagePush(t, pt.userId); engine.event(q, 'ticket', r0.revisit ? `حُدّد موعد زيارة أخرى: ${r0.revisit.label} · الفني نفسه بلا أي كلفة عليك` : r0.amount ? `قرّر المحل تعويضك ${r0.amount} ريال، وستتواصل معك الإدارة لصرفه` : r0.job ? 'فني الضمان في طريقه إليك بلا كلفة' : 'سيصلحه الفني مجاناً'); store.save(); pushRequest(q);
      ping(q.customerId, { title: 'تم اتخاذ إجراء لبلاغك', body: r0.amount ? `تقرر تعويضك ${r0.amount} ريال وستتواصل معك الإدارة لصرفه` : r0.job ? (t.stoppedWorkerId ? 'فني جديد يكمل العمل بلا أي كلفة عليك' : 'الفني نفسه في طريقه إليك بلا أي كلفة') : 'سيصلح الفني المشكلة مجاناً', data: { type: 'request', id: q.id }, tag: 'tk-' + t.id });
      if (r0.job) { const w2 = db().workers[r0.job.assignedWorkerId]; pushRequest(r0.job); if (w2 && w2.userId) { rt.emit(w2.userId, 'assigned', { id: r0.job.id }); ping(w2.userId, { title: r0.job.status === 'scheduled' ? 'زيارة ضمان بانتظار موافقة العميل' : 'عمل ضمان جديد', body: r0.job.status === 'scheduled' ? (r0.job.slotOptions ? 'اقترح المحل مواعيد للعميل بالتنسيق معك: اتفق مع المحل، والعميل هو من يختار. لا تتحرك قبل موعده' : `الموعد المقترح ${r0.job.scheduledLabel}: لا تتحرك قبل موافقة العميل`) : 'افتح الطلب وتوجّه للعميل (بلا فاتورة)', data: { type: 'assigned', id: r0.job.id }, tag: 'req-' + r0.job.id, urgent: true }); } }
      else if (!r0.amount) { const w1 = db().workers[t.workerId]; if (w1 && w1.userId) ping(w1.userId, { title: r0.revisit ? 'موعد زيارة أخرى' : 'إصلاح مجاني مطلوب', body: r0.revisit ? `عُد للعميل ${r0.revisit.label} وأصلح بلا كلفة` : 'تواصل مع العميل لإصلاح المشكلة بلا كلفة', data: { type: 'warranty', id: q.id }, tag: 'wr-' + q.id }); }
      return send(res, 200, { ok: true, ticket: tickets.row(t), jobId: r0.job ? r0.job.id : null });
    }
  }
  let pm = p.match(/^\/api\/partner\/([a-f0-9]{32})\/(state|live|orders|statement|photo|menu|support|support\/[^/]+|workers\/([^/]+)\/(approve|reject))$/);
  if (pm) {
    const pt = partners.byToken(pm[1]); if (!pt) return fail(res, 404, 'غير موجود');
    if (pm[2] === 'support' && m === 'GET') {
      const l = Object.values(db().support || {}).filter((t) => t.partnerId === pt.id && t.messages.length).sort((a1, b1) => b1.at - a1.at).map((t) => ({ userId: t.userId, name: t.name, unread: t.unread || 0, at: t.at, messages: t.messages.slice(-50) }));
      return send(res, 200, { threads: l });
    }
    let ps = pm[2].match(/^support\/([^/]+)$/);
    if (ps && m === 'POST') {
      const t = (db().support || {})[ps[1]]; if (!t || t.partnerId !== pt.id) return fail(res, 404, 'غير موجود');
      const text = String(body.text || '').trim().slice(0, 500); if (!text) return fail(res, 400, 'الرسالة فارغة');
      t.messages.push({ id: store.id('s'), from: 'admin', text, at: now() }); t.unread = 0; t.at = now(); store.save();
      ping(t.userId, { title: 'رد من مشرف منطقتك', body: text.slice(0, 100), data: { type: 'support' }, tag: 'support', urgent: true });
      return send(res, 200, { ok: true });
    }
    // طلبات المحل كمحادثة: الطلبات التي وصلته فقط (أُحيلت إليه)، وسجل أحداث كل طلب (آخر 40)
    if (pm[2] === 'orders' && m === 'GET') {
      const seen = new Set(); const items = [];
      for (const f of Object.values(db().referrals)) {
        if (f.shopId !== pt.shopId || seen.has(f.requestId)) continue; seen.add(f.requestId);
        const r = db().requests[f.requestId]; if (!r) continue;
        items.push({ id: r.id, craft: r.craft, craftName: engine.craftName(r.craft), status: r.status, createdAt: r.createdAt, events: (r.events || []).slice(-40), desc: r.desc || '', price: r.price || null, district: r.district || '' });
      }
      // + طلبات فنييه وعملاء حيّه في مهنته: من تقع عليه المسؤولية في سلّم الملاحقة (ladder.people) هو هذا المحل
      { const L = require('./lib/ladder');
        for (const r of Object.values(db().requests)) {
          if (seen.has(r.id) || (r.internal && !pt.test) || !!r.test !== !!pt.test) continue;
          let who = null; try { who = L.people(r).pt; } catch (_) {}
          if (!who || who.id !== pt.id) continue; seen.add(r.id);
          items.push({ id: r.id, craft: r.craft, craftName: engine.craftName(r.craft), status: r.status, createdAt: r.createdAt, events: (r.events || []).slice(-40), mine: true, desc: r.desc || '', price: r.price || null, district: r.district || '' });
        } }
      { const tk = require('./lib/tickets'); for (const it of items) { const t = tk.forRequest(it.id); if (t && tk.OPEN.includes(t.status)) it.complaint = true; } }
      items.sort((a, b) => (b.complaint ? 1 : 0) - (a.complaint ? 1 : 0) || b.createdAt - a.createdAt);
      return send(res, 200, { items: items.slice(0, 200) });
    }
    if (pm[2] === 'statement' && m === 'GET') return send(res, 200, finance.partnerStatement(pt));
    if (pm[2] === 'photo' && m === 'GET') {
      const sh = pt.shopId && db().shops[pt.shopId]; if (!sh) return fail(res, 404, 'لا صورة');
      try { await places.details(sh); const ph = await places.photo(sh); if (!ph) return fail(res, 404, 'لا صورة'); res.writeHead(200, { 'content-type': ph.type, 'cache-control': 'private, max-age=3600' }); return res.end(ph.buf); } catch (e) { logErr(e); return fail(res, 404, 'لا صورة'); }
    }
    if (pm[2] === 'state' && m === 'GET') { const st = partners.state(pt); const c = cfg.crafts.find((x) => x.id === st.supervisor.craft); st.supervisor.craftName = c ? c.name : null; st.supportUnread = Object.values(db().support || {}).filter((t) => t.partnerId === pt.id && t.unread > 0).length; return send(res, 200, st); }
    if (pm[2] === 'menu' && m === 'GET') {
      const crafts = [...new Set([(partners.state(pt).supervisor || {}).craft, ...partners.workersOf(pt).map((w) => w.craft)].filter(Boolean))];
      return send(res, 200, { menu: pt.menu || {}, crafts: crafts.map((c) => ({ id: c, name: (cfg.crafts.find((x) => x.id === c) || {}).name, services: (catalog[c] || []).map((x) => ({ id: x.id, icon: x.icon, name: x.name, price: (pt.menu || {})[x.id] || null, market: marketPrice(c, x.id) || null, base: x.price })) })) });
    }
    if (pm[2] === 'menu' && m === 'POST' && body.suggest) { const cr = String(body.craft || ''); if (!craftOk(cr)) return fail(res, 400, 'اختر الحرفة'); const r0 = suggestService(cr, body.suggest, { type: 'partner', id: pt.id, name: pt.name }); return r0.ok ? send(res, 200, r0) : fail(res, r0.code, r0.error); }
    if (pm[2] === 'menu' && m === 'POST') {
      // قائمة المحل: تُعمَّم على عماله ما لم يضع العامل سعره الخاص
      pt.menu = pt.menu || {};
      const before = { ...pt.menu }; const allSvc = Object.values(catalogAll()).flat();
      for (const [id, v] of Object.entries(body.prices || {})) { const n = num(v); if (allSvc.some((x) => x.id === id)) { if (n === 0 || n === null) delete pt.menu[id]; else if (n >= 5 && n <= 5000) pt.menu[id] = Math.round(n); } }
      // ما تغيّر فعلاً فقط: بند جديد أو سعر معدّل أو محذوف. يصل عمال المحل والمالك (2026-12-10: ريموش أضافت بنداً ولم يصل المالك شيء)
      const svcName = (id) => (allSvc.find((x) => x.id === id) || {}).name || id;
      const diff = [...new Set([...Object.keys(before), ...Object.keys(pt.menu)])].filter((id) => before[id] !== pt.menu[id])
        .map((id) => before[id] == null ? `أضاف ${svcName(id)} ${pt.menu[id]} ريال` : pt.menu[id] == null ? `حذف ${svcName(id)}` : `${svcName(id)} ${before[id]}←${pt.menu[id]} ريال`);
      if (diff.length) {
        for (const w of partners.workersOf(pt)) if (w.userId) ping(w.userId, { title: 'قائمة أسعار المحل', body: 'حدّث محلك قائمة الأسعار، راجعها في أسعاري' });
        require('./lib/directory').announce(`${pt.name || 'محل'} عدّل قائمة أسعاره`, diff.slice(0, 3).join(' · ') + (diff.length > 3 ? ` و${diff.length - 3} غيرها` : ''));
        audit('menuChange', { name: pt.name, partnerId: pt.id, diff });
      }
      store.save(); return send(res, 200, { ok: true, menu: pt.menu });
    }
    if (pm[2] === 'live' && m === 'GET') return send(res, 200, { workers: control.live(pt, partners.workersOf), claims: control.claimsOf(pt, partners.workersOf), arrivalM: control.arrivalM() });
    if (m === 'POST' && pm[3]) {
      const w = db().workers[pm[3]]; if (!w) return fail(res, 404, 'العامل غير موجود');
      if (pm[4] === 'approve') { const was = w.verified; const r = partners.approve(pt, w); if (r.ok && !was && w.verified) ping(w.userId, { title: 'قبِلك المحل ✓', body: `صرت ضمن فريق ${pt.name}، ويمكنك استقبال الطلبات`, data: { type: 'approved' }, tag: 'approved' }); return r.ok ? send(res, 200, { ok: true }) : fail(res, 400, r.error); }
      if (w.partnerId === pt.id && !w.verified) { w.partnerId = null; delete w.autoPlaced; w.rejectedBy = [...new Set([...(w.rejectedBy || []), pt.id])]; store.save(); return send(res, 200, { ok: true }); }
      return fail(res, 400, 'لا يمكن رفض عامل موثّق');
    }
  }

  if (p === '/api/stream' && m === 'GET') {
    if (!rt.connect(url.searchParams.get('t'), res)) return fail(res, 401, 'تذكرة غير صالحة');
    return;   // الاتصال مفتوح
  }

  if (p === '/api/config' && m === 'GET') return send(res, 200, { crafts: cfg.crafts.map(({ id, name, icon }) => ({ id, name, icon })), cities: cfg.cities });

  { const pk = p.match(/^\/api\/link\/peek\/([a-f0-9]{32})$/); if (pk && m === 'GET') { const r = network.peek(pk[1]); return r ? send(res, 200, r) : fail(res, 404, 'غير موجود'); } }
  if (p === '/api/app/config' && m === 'GET') return send(res, 200, { minUi: Number(process.env.MIN_UI || 0), androidUrl: 'https://play.google.com/store/apps/details?id=net.wardyat.dalleni', iosUrl: 'https://apps.apple.com/sa/app/id6822828381' });   // حدّ أدنى لنسخة الواجهة المضمّنة: 0 ما لم يقرر المالك
  if (p === '/api/auth/providers' && m === 'GET') return send(res, 200, { providers: oauth.enabled(), googleNative: process.env.GOOGLE_NATIVE === '1', appleNative: process.env.APPLE_NATIVE === '1', dev: cfg.devOtp, review: !!(cfg.reviewCode && cfg.reviewPhones.length) });

  if (p === '/api/auth/start' && m === 'POST') {
    if (!oauth.enabled().includes(body.provider)) return fail(res, 400, 'مزوّد غير مفعّل');
    const h = store.token();
    db().handoff = db().handoff || {};
    for (const [k, v] of Object.entries(db().handoff)) if (now() - v.at > 20 * 60 * 1000) delete db().handoff[k];
    db().handoff[h] = { at: now(), done: false, ...(body.sheet === true ? { sheet: true } : {}), ...(/^\/l\/[a-f0-9]{32}$/.test(String(body.invite || '')) ? { lk: String(body.invite).slice(3) } : {}), ...(body.pkg === TEST_PKG ? { pkg: TEST_PKG } : {}) };   // sheet: نافذة دخول داخل التطبيق تُغلق نفسها
    store.save(); devdiag.rec(req, 'auth_start', body.provider + (body.sheet ? ' sheet' : ''));
    return send(res, 200, { url: oauth.authUrl(body.provider, h), handoff: h });
  }

  if (p === '/api/auth/poll' && m === 'GET') {
    const h = url.searchParams.get('h'); const e = h && (db().handoff || {})[h];
    if (!e) return send(res, 200, { status: 'unknown' });
    if (!e.done) return send(res, 200, { status: 'pending' });
    // يبقى قابلاً للقراءة 10 دقائق بعد الإتمام: صفحة «تم الدخول» والتطبيق قد يقرآنه معاً (نفس الحساب)
    if (now() - (e.doneAt || 0) > 10 * 60 * 1000) { delete db().handoff[h]; store.save(); return send(res, 200, { status: 'unknown' }); }
    devdiag.rec(req, 'auth_poll_ok', ''); return send(res, 200, { status: 'ok', token: e.token, ...(e.bound ? { bound: e.bound } : {}) });
  }

  const isReviewPhone = (ph) => !!(cfg.reviewCode && ph && cfg.reviewPhones.includes(ph));
  if ((p === '/api/auth/otp' || p === '/api/auth/verify') && !cfg.devOtp && !(m === 'POST' && isReviewPhone(normPhone(body && body.phone)))) return fail(res, 404, 'غير متاح');

  if (p === '/api/auth/otp' && m === 'POST') {
    const phone = normPhone(body.phone);
    if (!phone) return fail(res, 400, 'رقم الجوال غير صحيح');
    const o = db().otps[phone] || { sent: [] };
    o.sent = o.sent.filter((t) => now() - t < 10 * 60 * 1000);
    if (o.sent.length >= 3) return fail(res, 429, 'محاولات كثيرة، حاول بعد قليل');
    o.sent.push(now()); o.code = isReviewPhone(phone) ? cfg.reviewCode : String(Math.floor(1000 + Math.random() * 9000)); o.exp = now() + 5 * 60 * 1000; o.tries = 0;
    db().otps[phone] = o; store.save();
    // لا يوجد مزوّد SMS بعد: الرمز يظهر فقط في وضع التطوير DEV_OTP=1
    return send(res, 200, { ok: true, ...(cfg.devOtp && !isReviewPhone(phone) ? { devCode: o.code } : {}) });
  }

  if (p === '/api/auth/verify' && m === 'POST') {
    const phone = normPhone(body.phone); const o = phone && db().otps[phone];
    if (!o || now() > o.exp) return fail(res, 400, 'انتهت صلاحية الرمز');
    if (++o.tries > 5) return fail(res, 429, 'محاولات كثيرة');
    if (String(body.code) !== o.code) { store.save(); return fail(res, 400, 'الرمز غير صحيح'); }
    delete db().otps[phone];
    let u = Object.values(db().users).find((x) => x.phone === phone);
    const role = body.role === 'worker' ? 'worker' : 'customer';
    if (!u) { u = { id: store.id('u'), phone, role, name: String(body.name || '').slice(0, 60), createdAt: now() }; db().users[u.id] = u; require('./lib/persons').joined(u, role); require('./lib/directory').announce('سجّل مستخدم جديد', u.name); }
    if (role === 'worker') u.role = 'worker';
    if (role === 'worker') {
      const w = Object.values(db().workers).find((x) => x.phone === phone);
      if (w && !w.claimed) { w.claimed = true; w.userId = u.id; if (!u.name) u.name = w.name; }
      else if (w && !w.userId) { w.userId = u.id; }
    }
    const t = store.token(); db().sessions[t] = u.id; store.save();
    return send(res, 200, { token: t, user: { id: u.id, phone, role: u.role, name: u.name } });
  }

  if (p === '/api/crafts' && m === 'GET') {
    // كل الحرف تُعرض دائماً؛ ما لا تغطية له يدخل مسار «جاري البحث» (توسع بالطلب)
    const act = activeCrafts();   // active: هل الحرفة مفتوحة للتشغيل الحقيقي؛ لا يمنع العرض ما لم يُفعَّل CLIENT_ACTIVE_ONLY
    return send(res, 200, { crafts: cfg.crafts.map((c) => ({ id: c.id, name: c.name, active: !act.length || act.includes(c.id) })), hidden: 0, activeOnly: clientActiveOnly() });
  }
  // مسار القيادة بين نقطتين للتتبع (OSRM العام، مخزَّن 60ث). عند الفشل يرجع بلا نقاط فيرسم التطبيق خطاً مستقيماً متقطعاً
  if (p === '/api/route' && m === 'GET') {
    if (!authUser(req)) return fail(res, 401, 'سجّل الدخول');
    const pt = (v) => { const a = String(v || '').split(',').map(Number); return a.length === 2 && a.every(Number.isFinite) && Math.abs(a[0]) <= 90 && Math.abs(a[1]) <= 180 ? a : null; };
    const A = pt(url.searchParams.get('a')), B = pt(url.searchParams.get('b'));
    if (!A || !B) return fail(res, 400, 'a/b');
    const key = [...A, ...B].map((x) => x.toFixed(4)).join(',');
    global.__routeCache = global.__routeCache || new Map();
    const hit = global.__routeCache.get(key);
    if (hit && Date.now() - hit.at < 60000) return send(res, 200, hit.v);
    let v = { points: null, km: null, min: null };
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${A[1]},${A[0]};${B[1]},${B[0]}?overview=full&geometries=geojson`, { signal: ctl.signal, headers: { 'user-agent': 'dalleni/1 (wardyat.net)' } });
      clearTimeout(to);
      const j = await r.json(); const rt = j && j.routes && j.routes[0];
      if (rt) {
        let c = rt.geometry.coordinates; const step = Math.max(1, Math.ceil(c.length / 250));
        c = c.filter((_, i) => i % step === 0 || i === c.length - 1);
        v = { points: c.map(([ln, la]) => [Math.round(la * 1e5) / 1e5, Math.round(ln * 1e5) / 1e5]), km: Math.round(rt.distance / 100) / 10, min: Math.max(1, Math.round(rt.duration / 60)) };
      }
    } catch (e) {}
    if (global.__routeCache.size > 500) global.__routeCache.clear();
    if (v.points) global.__routeCache.set(key, { at: Date.now(), v });
    return send(res, 200, v);
  }
  if (p === '/api/hubs' && m === 'GET') {
    const lat = num(url.searchParams.get('lat')); const lng = num(url.searchParams.get('lng')); const R = Math.min(60, num(url.searchParams.get('r')) || 25);
    if (lat == null || lng == null) return fail(res, 400, 'lat/lng');
    const cell = {}; const keyOf = (la, ln) => { const dd = districts.nearest({ lat: la, lng: ln }, 3); return dd ? { k: dd.id, lat: dd.lat, lng: dd.lng } : { k: `c${Math.round(la / 0.02)}:${Math.round(ln / 0.02)}`, lat: Math.round(la / 0.02) * 0.02, lng: Math.round(ln / 0.02) * 0.02 }; };
    const jit = (id, v) => { const h = parseInt(sha(id + v).slice(0, 6), 16) / 0xffffff; return (h - 0.5) * 0.004; };   // ±200م تقريباً، ثابت
    const CR = cfg.crafts.filter((c) => c.id !== 'other').map((c) => c.id);
    // مراكز حيّة: محل معتمد أو فني موثّق (موقع مُزاح قليلاً)
    const liveAt = {};
    // المركز الحيّ لا يوضع على موقع صاحبه الحقيقي (خصوصية، ولئلا يلتصق بموقع الفني نفسه): حول مركز الحيّ في حلقة صغيرة، لكل حرفة زاويتها
    const ring = (g, craft) => { const i = Math.max(0, cfg.crafts.findIndex((c) => c.id === craft)); const a = (i / cfg.crafts.length) * 2 * Math.PI; return { lat: g.lat + 0.0032 * Math.sin(a), lng: g.lng + 0.0032 * Math.cos(a) / Math.cos(g.lat * Math.PI / 180) }; };
    const mark = (craft, la, ln) => { const g = keyOf(la, ln); liveAt[`${g.k}|${craft}`] = true; const q = ring(g, craft); cell[`L|${g.k}|${craft}`] = { craft, lat: q.lat, lng: q.lng, live: true }; };
    for (const sh of Object.values(db().shops)) if (['registered', 'responsible'].includes(sh.status) && sh.craft && sh.craft !== 'other' && !sh.optedOut && sh.status !== 'suspended' && !sh.test && sh.lat != null && km({ lat, lng }, sh) <= R) mark(sh.craft, sh.lat, sh.lng);
    for (const x of Object.values(db().workers)) if (!x.test && x.verified && x.craft && x.craft !== 'other' && x.lat != null && km({ lat, lng }, x) <= R) mark(x.craft, x.lat, x.lng);
    // مراكز محتملة آلياً: حيّ/خلية فيها محل معروف لحرفة ما (من أي مصدر)، توضع حول مركز الحي لا فوق المحل، ولا تُكشف بيانات أي محل
    // نحفظ «الحي فيه محل لهذه الحرفة» دون أي بيانات محل، فتبقى المراكز بعد حذف بيانات Places (30 يوماً) بلا إعادة جلب
    const areas = (db().hubAreas = db().hubAreas || {}); let dirty = false;
    for (const sh of Object.values(db().shops)) {
      if (!CR.includes(sh.craft) || require('./lib/relevance').unfit(sh.name) || sh.optedOut || sh.status === 'suspended' || sh.test || sh.lat == null) continue;
      const g = keyOf(sh.lat, sh.lng); const key = `${g.k}|${sh.craft}`;
      // الأيقونة تُوضع على موقع أفضل محل (تقييماً وحجماً) في الحي، بلا اسمه
      const score = (sh.rating || 0) * Math.log(2 + (sh.ratingCount || 0)) + (sh.phone ? 0.5 : 0);
      if (!areas[key] || score > (areas[key].score || 0) + 1e-9) { areas[key] = { craft: sh.craft, lat: sh.lat, lng: sh.lng, score, at: now() }; dirty = true; }
    }
    if (dirty) store.save();
    for (const [key, ar] of Object.entries(areas)) if (!liveAt[key] && km({ lat, lng }, ar) <= R) cell[`P|${key}`] = { craft: ar.craft, lat: ar.lat, lng: ar.lng, live: false };
    return send(res, 200, { hubs: Object.values(cell).slice(0, 400).map((h) => ({ craft: h.craft, lat: Math.round(h.lat * 1e5) / 1e5, lng: Math.round(h.lng * 1e5) / 1e5, live: h.live })) });
  }
  if (p === '/api/coverage' && m === 'GET') {
    const lat = num(url.searchParams.get('lat')); const lng = num(url.searchParams.get('lng')); const craft = url.searchParams.get('craft') || 'ac';
    if (lat == null || lng == null) return fail(res, 400, 'lat/lng');
    const near = Object.values(db().workers).filter((w) => !w.test && w.verified && (craft === 'all' || w.craft === craft) && w.lat != null).map((w) => ({ w, d: km({ lat, lng }, w) }))
      .filter((x) => x.d <= (x.w.radiusKm || cfg.directRadiusKm) && (workerState(x.w) !== 'offline' || now() - (x.w.lastSeen || x.w.createdAt || 0) < 7 * 24 * 3600 * 1000))
      .sort((a, b) => a.d - b.d).slice(0, 60).map((x) => ({ ...workerPublic(x.w, false), distanceKm: Math.round(x.d * 10) / 10 }));
    const shops = Object.values(db().shops).filter((s) => s.craft === craft && ['registered', 'responsible'].includes(s.status) && km({ lat, lng }, s) <= cfg.shopRadiusKm).length;
    const known = Object.values(db().shops).filter((s) => s.craft === craft && s.phone && !s.optedOut && km({ lat, lng }, s) <= cfg.scrapedRadiusKm).length;
    return send(res, 200, { technicians: near, registeredShops: shops, reachableShops: known, free: near.filter((x) => x.state === 'free').length, busy: near.filter((x) => x.state === 'busy').length, covered: near.some((x) => x.state === 'free'),
      district: (() => { const dd = districts.nearest({ lat, lng }, 2); if (!dd) return null; const done = Object.values(db().requests).filter((r) => !r.test && r.status === 'done' && now() - (r.doneAt || r.createdAt) < 30 * 24 * 3600e3 && km(r, dd) <= 2.5).length; return { name: dd.name, done }; })(),
      areaOpen: cfg.cities.some((c) => km({ lat, lng }, c) <= c.radiusKm),
      serviceable: cfg.cities.some((c) => km({ lat, lng }, c) <= c.radiusKm) || near.some((x) => x.state === 'free') || shops > 0,
      activity: { requestsToday: Object.values(db().requests).filter((r) => now() - r.createdAt < 24 * 3600 * 1000).length, workers: near.length, shops: known },
      interested: Object.values(db().waitlist || {}).filter((x) => km({ lat, lng }, x) <= 25).length });
  }

  if (await netpages.api(req, res, p, m, body, { send, fail, normPhone, ping })) return;

  // ----- أدمن -----
  if (p === '/api/admin-auth/start' && m === 'POST') {
    if (!oauth.enabled().includes('google')) return fail(res, 400, 'دخول Google غير مفعّل');
    const h = store.token(); db().handoff = db().handoff || {}; db().handoff[h] = { at: now(), done: false, purpose: 'admin', next: body.next === '/team' ? '/team' : null };
    store.save(); return send(res, 200, { url: oauth.authUrl('google', h) });
  }

  if (p.startsWith('/api/admin/')) {
    const who = adminRole(req);
    if (!who) return fail(res, 401, 'unauthorized');
    if (!roleAllows(who.role, m, p.replace('/api/admin', ''))) return fail(res, 403, 'صلاحيتك لا تسمح بهذا الإجراء');
    req.admin = who;
    {   // حذف مشرف من زر «احذفه» العام يمر بمسار الإزالة نفسه: محلاته تنتقل تلقائياً ويُحذف حسابه (شكوى المالك 2026-12-14)
      const cdm = m === 'POST' && body && body.action === 'delete' && p.match(/^\/api\/admin\/control\/supervisor\/([^/]+)$/);
      const hit = cdm && Object.keys(db().staff || {}).find((h) => h.startsWith(cdm[1]));
      if (hit) { const u2 = new URL(url.href); u2.pathname = `/api/admin/staff/${hit.slice(0, 10)}/remove`; return admin(req, res, u2, { deleteAccount: true, transferTo: 'auto', viaControl: true }); }
    }
    if (netpages.admin(req, res, p.replace('/api/admin', ''), m, body, { send, fail, normPhone, identityFor })) return;
    return admin(req, res, url, body);
  }

  // ----- بقية المسارات تتطلب تسجيل دخول -----
  const user = authUser(req);
  if (!user) return fail(res, 401, 'سجّل الدخول أولاً');
  if (now() - (user.seenAt || 0) > 120e3) { user.seenAt = now(); store.save(); }   // آخر ظهور: يلوّن شجرة المالك

  { const sf = p.match(/^\/api\/support\/file\/([\w.-]+)$/);   // صورة في محادثة «راسلنا»: لصاحب المحادثة فقط
    if (sf && m === 'GET') { const th0 = (db().support || {})[user.id]; if (!th0 || !th0.messages.some((x) => x.photo === sf[1])) return fail(res, 404, 'غير موجود'); const f = casefile.fileAny(sf[1]); if (!f) return fail(res, 404, 'غير موجود'); res.writeHead(200, { 'content-type': f.type, 'content-length': fs.statSync(f.path).size, 'cache-control': 'private, max-age=86400' }); fs.createReadStream(f.path).pipe(res); return; } }
  if (p === '/api/support') {
    db().support = db().support || {}; const th = db().support[user.id] = db().support[user.id] || { userId: user.id, name: user.name || user.phone || 'عميل', messages: [], unread: 0, at: 0 };
    if (m === 'GET') return send(res, 200, { messages: th.messages.slice(-100), to: th.partnerId ? 'supervisor' : 'admin' });
    if (m === 'POST') {
      const text = String(body.text || '').trim().slice(0, 500); const att = body.photo ? casefile.attachments('sp-' + String(user.id).replace(/[^a-z0-9]/gi, '').slice(-10), { photo: body.photo }) : {};
      if (att.error) return fail(res, 400, att.error); if (!text && !att.photo) return fail(res, 400, 'الرسالة فارغة');
      const last = th.messages[th.messages.length - 1]; if (last && last.from === 'user' && now() - last.at < 700) return fail(res, 429, 'مهلاً قليلاً');
      // التوجيه: مشرف منطقة العميل (حسب حرفته وموقعه) إن وُجد، وإلا الإدارة
      const ar = Object.values(db().requests).filter((x) => x.customerId === user.id).sort((a1, b1) => b1.createdAt - a1.createdAt)[0];
      const lat = num(body.lat) != null ? num(body.lat) : ar && ar.lat; const lng = num(body.lng) != null ? num(body.lng) : ar && ar.lng; const craft = String(body.craft || (ar && ar.craft) || '');
      let pt = null; if (lat != null && lng != null && craft) { const hit = districts.forRequest({ lat, lng, craft }); pt = hit && hit.shop ? partners.byShop(hit.shop.id) : null; }
      th.partnerId = pt ? pt.id : null;
      th.messages.push({ id: store.id('s'), from: 'user', text, ...(att.photo ? { photo: att.photo } : {}), at: now() }); if (th.messages.length > 200) th.messages.shift(); th.unread = (th.unread || 0) + 1; th.at = now(); th.name = user.name || th.name; store.save();
      return send(res, 200, { ok: true, to: pt ? 'supervisor' : 'admin' });
    }
  }
  // صور المشكلة وفيديوها: لمن يحق له (canSeeRequestMedia)
  const ph = m === 'GET' && p.match(/^\/api\/requests\/([^/]+)\/photo\/([0-2])$/);
  if (ph) {
    const r = db().requests[ph[1]]; const src = r && canSeeRequestMedia(user, r) && (r.photos || [])[Number(ph[2])];
    const mt = src && String(src).match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
    if (!mt) return fail(res, 404, 'غير موجودة');
    res.writeHead(200, { 'content-type': mt[1], 'cache-control': 'private, max-age=3600' }); return res.end(Buffer.from(mt[2], 'base64'));
  }
  const vu = m === 'GET' && p.match(/^\/api\/requests\/([^/]+)\/video-url$/);
  if (vu) {
    const r = db().requests[vu[1]];
    const wk = url.searchParams.get('k') === 'w';
    if (!r || !(wk ? r.report && r.report.video : r.video) || !canSeeRequestMedia(user, r)) return fail(res, 404, 'غير موجود');
    const exp = now() + 15 * 60e3; return send(res, 200, { url: `${cfg.baseUrl}/api/v/${r.id}?e=${exp}&s=${videoSig(wk ? r.id + 'w' : r.id, exp)}${wk ? '&k=w' : ''}` });
  }
  const cp = m === 'GET' && p.match(/^\/api\/requests\/([^/]+)\/chat-photo\/([\w.-]+)$/);
  if (cp) {
    const r = db().requests[cp[1]]; const wk = Object.values(db().workers).find((x) => x.userId === user.id);
    if (!r || !(r.customerId === user.id || (wk && r.assignedWorkerId === wk.id))) { res.writeHead(404); return res.end(); }
    return serveChatPhoto(res, r, cp[2]);
  }
  if (p === '/api/me/delete' && m === 'POST') {
    if (body.confirm !== true) return fail(res, 400, 'أكّد الحذف');
    const bl = account.blockers(user); if (bl.length) return fail(res, 409, bl.join('. '));
    const uid0 = user.id; account.remove(user); network.release((x) => x.userId === uid0);   // دعوته المربوطة تعود قابلة للربط، لا تبقى مربوطة بحساب محذوف
    return send(res, 200, { ok: true });
  }
  // «مرشدك» يلحّ: فريق بلا متصل (المحل/المشرف) ويوم التحصيل (كل الأدوار). الواجهة تلحّ ولا تهدأ حتى يزول السبب
  if (p === '/api/me/guide-nag' && m === 'GET') { const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; return send(res, 200, require('./lib/guidenag').forUser(user, who)); }
  if (p === '/api/me/notices' && m === 'GET') { const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; const out = require('./lib/notices').forUser(user, Date.now(), { owner: !!who && who.role === 'owner', area: !!who && who.role === 'area' });
    // الموظف يرى في الجرس ما في «اليوم» أيضاً، وكل سطر يفتح موضعه
    if (who) { const cards = require('./lib/actions').compute(who, { inScope, userInScope }).cards; out.items = [...cards.filter((c) => c.count > 0).map((c) => ({ kind: 'action', title: `${c.title} (${c.count})`, sub: (c.tops || []).join(' · '), go: c.go, urgent: c.sev === 'critical' })), ...out.items].sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0)).slice(0, 30); }
    return send(res, 200, out); }
  // التحصيل: المحل والمشرف يلاحقان الإيصال، والمدير يرى الكل. كلٌّ في نطاقه
  const col = p.match(/^\/api\/me\/collections(?:\/([\w-]+)\/(receipt|contact|lang))?$/);
  if (col || (p === '/api/me/collections-enforce' && m === 'POST')) {
    const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
    if (!col) { if (!who || who.role !== 'owner') return fail(res, 403, 'للمدير فقط'); db().settings = db().settings || {}; db().settings.collectionEnforce = !!body.on; collection.since(); audit('collectionEnforce', { on: !!body.on, by: who.name }); store.save(); return send(res, 200, { enforce: collection.enforced() }); }
    if (!col[1] && m === 'GET') return send(res, 200, collection.listFor(user, who));
    if (col[1] && m === 'POST') {
      const own = db().workers[col[1]];
      if (col[2] === 'lang' && own && own.userId === user.id) { if (!collection.LANGS[body.lang]) return fail(res, 400, 'لغة غير معروفة'); own.lang = body.lang; store.save(); return send(res, 200, { ok: true }); }
      const a = collection.allowed(user, who, col[1]); if (!a) return fail(res, 404, 'ليس ضمن من تتابعهم');
      const by = `${collection.AS_AR[a.as]} ${user.name || ''}`.trim();
      if (col[2] === 'lang') { if (!collection.LANGS[body.lang]) return fail(res, 400, 'لغة غير معروفة'); a.w.lang = body.lang; store.save(); return send(res, 200, { ok: true }); }
      if (col[2] === 'contact') { collection.contact(a.w, by, body.how); return send(res, 200, { ok: true }); }
      const im = body.image ? imgData(body.image, 1500 * 1024) : null;
      if (body.image && !im) return fail(res, 400, 'صورة غير صالحة'); if (im && im.big) return fail(res, 413, 'الصورة كبيرة، صغّرها');
      const file = im ? `${a.w.id}-pay-${Date.now().toString(36)}.${im.ext}` : null;
      const x = finance.recordPayment(a.w, body, file, { uploadedBy: by, by0: user.id, ...(im ? { hash: require('crypto').createHash('sha256').update(im.buf).digest('hex') } : {}) });
      if (!x.ok) return fail(res, 400, x.error);
      if (file) fs.writeFileSync(path.join(dataDir('private'), file), im.buf, { mode: 0o600 });
      return send(res, 200, { ok: true, id: x.payment.id, duplicate: !!x.payment.duplicate });
    }
  }
  if (p === '/api/me/network' && m === 'GET') {
    const me = network.whoAmI(user, identityFor);
    if (me.supervisor) me.supervisor.income = partners.supervisorTotals(me.supervisor.id);
    return send(res, 200, me);
  }
  if (p === '/api/me/invite-claim' && m === 'POST') {   // «جاءتني دعوة»: طلب ربط برقمي، يوافق عليه المالك
    const ph = normPhone(body.phone); if (!ph) return fail(res, 400, 'اكتب رقم جوال صحيح');
    const r = network.claimByPhone(user, ph); if (r.error) return fail(res, 429, r.error);
    return send(res, 200, r);
  }
  if (p === '/api/me/photo' && m === 'POST') {   // صورة الشخص لأي دور (من ليس له ملف فني)
    if (body.remove === true) { user.photo = null; store.save(); return send(res, 200, { photo: null }); }
    const mt = String(body.image || '').match(/^data:image\/(jpeg|png);base64,(.+)$/);
    if (!mt) return fail(res, 400, 'صورة غير صالحة');
    const buf = Buffer.from(mt[2], 'base64'); if (buf.length > 600 * 1024) return fail(res, 413, 'الصورة كبيرة');
    const dir = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'photos'); fs.mkdirSync(dir, { recursive: true });
    const name = `${user.id}-${Date.now().toString(36)}.${mt[1] === 'png' ? 'png' : 'jpg'}`; fs.writeFileSync(path.join(dir, name), buf);
    user.photo = `/photos/${name}`; (user.uploads = user.uploads || []).push({ kind: 'photo', bytes: buf.length, at: now(), file: name }); store.save(); return send(res, 200, { photo: user.photo, bytes: buf.length });
  }
  if (p === '/api/me/profile' && m === 'POST') {   // اسمي ونبذتي: يعدّلهما صاحبهما بقلم ✏️ من ملفه
    if (body.name !== undefined) { const nm = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 40); if (nm.length < 2) return fail(res, 400, 'اكتب اسماً من حرفين فأكثر'); user.name = nm; const wk = Object.values(db().workers).find((x) => x.userId === user.id); if (wk) wk.name = nm; }
    if (body.bio !== undefined) user.bio = String(body.bio || '').trim().replace(/\s+/g, ' ').slice(0, 140);
    store.save(); return send(res, 200, { ok: true, name: user.name, bio: user.bio || '' });
  }
  if (p === '/api/me/identity' && m === 'POST') {   // هوية أي شخص ليس له ملف فني (مشرف، محل…): ملف خاص لا يراه غير صاحبه والإدارة
    const im = imgData(body.image, 1500 * 1024); if (!im) return fail(res, 400, 'صورة غير صالحة'); if (im.big) return fail(res, 413, 'الصورة كبيرة، صغّرها');
    const f = `u-${user.id}.${im.ext}`; fs.writeFileSync(path.join(dataDir('ids'), f), im.buf, { mode: 0o600 });
    user.idFile = f; user.idStatus = 'pending'; user.idAt = now(); (user.uploads = user.uploads || []).push({ kind: 'id', bytes: im.buf.length, at: now(), file: f }); store.save();
    return send(res, 200, { ok: true, idStatus: 'pending', bytes: im.buf.length });
  }
  if (p === '/api/me/vehicle' && m === 'POST') {
    const type = String(body.type || '').trim().slice(0, 30); const plate = String(body.plate || '').trim().slice(0, 12); const color = String(body.color || '').trim().slice(0, 16);
    if (!type) return fail(res, 400, 'اكتب نوع السيارة');
    const old = user.vehicle || {}; let image = old.image || null; let bytes = 0;
    if (body.image) { const im = imgData(body.image, 700 * 1024); if (!im) return fail(res, 400, 'صورة غير صالحة'); if (im.big) return fail(res, 413, 'الصورة كبيرة'); rmFile('private', old.image); image = `u-${user.id}-car-${Date.now().toString(36)}.${im.ext}`; fs.writeFileSync(path.join(dataDir('private'), image), im.buf, { mode: 0o600 }); bytes = im.buf.length; }
    if (!image) return fail(res, 400, 'أضف صورة للسيارة');
    user.vehicle = { type, color, plate, image, status: 'pending', at: now() }; (user.uploads = user.uploads || []).push({ kind: 'vehicle', bytes, at: now(), file: image }); store.save();
    return send(res, 200, { ok: true, vehicle: user.vehicle, bytes });
  }
  { const tc = p.match(/^\/api\/me\/team\/(roster|tree|managers|worker\/([\w-]+)\/(pause|resume|remind)|shop\/([\w-]+)\/(pause|resume|move)|dm\/(worker|shop|sup|self)(?:\/([\w-]+))?)$/);
    if (tc) {   // تحكم المدير بفريقه: قائمة، إيقاف/تشغيل، تذكير تحصيل، نقل عمال، ومراسلة خاصة
      const TC = require('./lib/teamctl'); const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
      const out = (r) => (r.ok === false ? fail(res, 400, r.error) : send(res, 200, r));
      if (tc[1] === 'roster' && m === 'GET') return send(res, 200, TC.roster(user, who));
      if (tc[1] === 'tree' && m === 'GET') return send(res, 200, TC.tree(user, who));
      if (tc[1] === 'managers' && m === 'GET') return send(res, 200, TC.managers(user));
      if (m === 'POST' && tc[2]) return out(tc[3] === 'remind' ? TC.remind(user, who, tc[2]) : TC.pause(user, who, tc[2], tc[3] === 'pause'));
      if (m === 'POST' && tc[4]) return out(tc[5] === 'move' ? TC.move(user, who, tc[4], String(body.to || '')) : TC.shopPause(user, who, tc[4], tc[5] === 'pause'));
    } }
  { const pr = p.match(/^\/api\/me\/team\/person\/([\w-]+)(?:\/(file\/(id|car)|approve|reject))?$/);
    if (pr) {   // ملف الشخص للإدارة: الهوية والسيارة وطلباته (المالك ومن يدير الشخص)
      const TC = require('./lib/teamctl'); const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
      if (!pr[2] && m === 'GET') { const r = TC.person(user, who, pr[1]); return r.ok ? send(res, 200, r) : fail(res, 403, r.error); }
      if (pr[3] && m === 'GET') { const f = TC.personFile(user, who, pr[1], pr[3]); if (!f) return fail(res, 404, 'غير موجود'); res.writeHead(200, { 'content-type': f.type, 'content-length': fs.statSync(f.path).size, 'cache-control': 'no-store' }); return fs.createReadStream(f.path).pipe(res); }
      if ((pr[2] === 'approve' || pr[2] === 'reject') && m === 'POST') { const r = TC.decide(user, who, pr[1], String(body.what || ''), pr[2] === 'approve', body.note); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
    } }
  // المحادثة الخاصة الموحّدة: واحدة لكل شخصين، تجمع رسائل الفريق وكل طلب جمعهما
  { const ch = p.match(/^\/api\/me\/chat(?:\/([\w-]+)(?:\/file\/([\w.-]+))?)?$/);
    if (ch) {
      const CX = require('./lib/chatx'); const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
      if (!db().chatsBackfilled || db().chatsBackfilled < 2) { CX.backfill((u) => ({ who: u.emailVerified && u.email ? identityFor(String(u.email).toLowerCase()) : null, inScope }), () => ownerUsers().map((u) => u.id)); db().chatsBackfilled = 2; store.save(); }
      if (!ch[1] && m === 'GET') return send(res, 200, { items: CX.rows(user, who) });
      const other = ch[1];
      if (ch[2] && m === 'GET') { if (!CX.fileOk(user, who, other, ch[2])) return fail(res, 404, 'غير موجود'); const f = casefile.fileAny(ch[2]); if (!f) return fail(res, 404, 'غير موجود'); res.writeHead(200, { 'content-type': f.type, 'content-length': fs.statSync(f.path).size, 'cache-control': 'private, max-age=3600' }); return fs.createReadStream(f.path).pipe(res); }
      if (m === 'GET') { const oq = url.searchParams.get('order'); const v = CX.view(user, who, other, { allowEmpty: !!(oq && casefile.open(user, oq, { who, inScope })) }); return v.ok ? send(res, 200, v) : fail(res, 404, v.error); }
      if (m === 'POST') {
        const team = CX.teamUids(user, who).has(other);
        if (team) { const o = CX.sendTeam(user, other, body); if (!o.ok) return fail(res, 400, o.error); try { ping(other, { title: `${user.name || 'رسالة'} · رسالة خاصة`, body: o.msg.text ? o.msg.text.slice(0, 100) : o.msg.voice ? 'تسجيل صوتي' : 'صورة', data: { type: 'team' }, tag: 'chat-' + user.id }); rt.emit(other, 'chat', { dm: true }); } catch (e) { /* التنبيه لا يوقف الإرسال */ } return send(res, 200, CX.view(user, who, other)); }
        // خارج الفريق: من داخل طلب جمعهما (له قفل 7 أيام)
        let oid = String(body.order || ''); if (!oid) { const ths = CX.orderThreads(user.id, other).sort((x, y) => (y[1].at || 0) - (x[1].at || 0)); if (ths.length) oid = ths[0][0].split('|')[0]; }   // رد من «الرسائل»: يذهب إلى آخر طلب جمعهما
        const c = oid && casefile.open(user, oid, { who, inScope });
        if (!c) return fail(res, 400, 'ليس بينكما فريق مشترك. ابدأ الرسالة من الطلب الذي يجمعكما');
        const party = dmx.people(c).find((q) => (dmx.usersOf(c, q, () => ownerUsers().map((u) => u.id)).filter(Boolean)[0]) === other);
        if (!party) return fail(res, 403, 'ليس مشاركاً في هذا الطلب');
        const o = dmx.send(c, party, body, (b) => casefile.attachments(c.root.id, { photo: b.photo, voice: b.voice, sec: b.sec })); if (!o.ok) return fail(res, 400, o.error);
        CX.stamp(c, party, () => ownerUsers().map((u) => u.id));
        casePush([other], { title: `${user.name || 'رسالة'} · رسالة خاصة`, body: o.msg.text ? o.msg.text.slice(0, 100) : o.msg.voice ? 'تسجيل صوتي' : 'صورة' }, c.root.id); rt.emit(other, 'chat', { id: c.root.id, dm: true });
        return send(res, 200, CX.view(user, who, other));
      }
    } }
  if (p === '/api/me/lang' && m === 'POST') {   // لغة المستخدم: يختارها بنفسه، فتصله رسائله وفيديوهاته بها
    const L = String(body.lang || ''); if (!LANGS_ALL[L]) return fail(res, 400, 'لغة غير معروفة');
    user.lang = L; const wk = Object.values(db().workers).find((x) => x.userId === user.id); if (wk && collection.LANGS[L]) wk.lang = L;
    store.save(); return send(res, 200, { ok: true, lang: L });
  }
  { const pgc = p.match(/^\/api\/me\/pgroups(\/.*)?$/); if (pgc) return pgHandle(req, res, m, pgc[1] || '', { role: 'customer', id: user.id, customerId: user.id }, body, null); }
  if (p === '/api/me/tasks' && m === 'GET') { const items = require('./lib/tasks').forCustomer(user); return send(res, 200, { items, total: items.length }); }   // سكرتير العميل
  if (p === '/api/me/file' && m === 'GET') {   // «حسابي»: من أنا، أين أتبع، حالتي وسببها وفعلها، وسجلي كما يراه النظام (نقد 2026-12-10)
    const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
    const w = Object.values(db().workers).find((x) => x.userId === user.id); const pt = Object.values(db().partners || {}).find((x) => x.userId === user.id);
    const cover = require('./lib/cover'); const out = { lines: [], status: null, record: null, signIn: [...new Set((user.identities || []).map((i) => ({ google: 'Google', apple: 'Apple' })[i.provider] || i.provider))] };
    const supLine = (sh) => { const c = sh && cover.supOfShop(sh); if (!c) return 'لا مشرف لحيّك بعد'; const s = Object.entries(db().staff || {}).find(([h]) => h.startsWith(c.sid)); return `مشرفك: ${(s && s[1].name) || c.name || 'مشرف'}${c.acting ? ' (بالنيابة)' : ''}`; };
    if (w) {
      const wp = w.partnerId && (db().partners || {})[w.partnerId]; const sh = wp && wp.shopId && (db().shops || {})[wp.shopId];
      out.lines.push(`فني ${engine.craftName(w.craft)}${wp ? ` في محل ${wp.name}` : ' بلا محل بعد'}`); if (wp) out.lines.push(supLine(sh));
      const od = collection.overdue(w);
      out.status = w.suspendedAt ? { tone: 'bad', text: 'حسابك موقوف من الإدارة' }
        : w.hold ? { tone: 'bad', text: w.hold.justified ? 'كتبت سببك، وننتظر قرار من جمّدك' : 'استقبالك مجمّد حتى تكتب سبب تأخرك', go: 'tasks', label: 'اكتب السبب' }
          : od ? { tone: 'bad', text: 'استقبالك متوقف: مضى موعد فاتورتك', go: 'collect', label: 'سدّد الفاتورة' }
            : !w.verified ? { tone: 'warn', text: 'لم يُعتمد حسابك بعد' }
              : !w.online ? { tone: 'warn', text: 'الاستقبال مطفأ', go: 'online', label: 'شغّل الاستقبال' } : { tone: 'ok', text: 'تستقبل الطلبات الآن' };
      const reqs = Object.values(db().requests).filter((r) => !r.test);
      out.record = { jobs: w.jobs || 0, rating: w.ratingCount ? Math.round(w.rating * 10) / 10 : null, late: reqs.filter((r) => (r.dropped || []).some((y) => y.workerId === w.id)).length, red: reqs.filter((r) => r.assignedWorkerId === w.id && r.status === 'done' && satx.of(r).level === 'red').length };
    } else if (pt) {
      const sh = pt.shopId && (db().shops || {})[pt.shopId]; const team = Object.values(db().workers).filter((x) => x.partnerId === pt.id && !x.partnerRemoved && !x.test);
      out.lines.push(`صاحب محل ${pt.name}`, `فريقك: ${team.length} فني`, supLine(sh));
      out.status = pt.status === 'active' ? { tone: 'ok', text: 'محلك يستقبل الطلبات' } : { tone: 'bad', text: 'محلك موقوف من الإدارة' };
    } else if (who) {
      out.lines.push(who.role === 'owner' ? 'مالك التطبيق' : `مشرف${(who.districts || []).length ? ` على ${(who.districts || []).length} حي` : ''}`); out.status = { tone: 'ok', text: 'حسابك فعّال' };
    } else {
      const mine = Object.values(db().requests).filter((r) => r.customerId === user.id && !r.test);
      out.lines.push(`عميل · ${mine.length} طلب`);
      out.status = user.unpaidHold ? { tone: 'bad', text: 'طلباتك موقوفة حتى تسدد أجرة طلب سابق' } : user.suspended ? { tone: 'bad', text: 'حسابك موقوف' } : { tone: 'ok', text: 'حسابك فعّال' };
    }
    return send(res, 200, out);
  }
  if (p === '/api/me' && m === 'GET') {
    const w = Object.values(db().workers).find((x) => x.userId === user.id);
    const em = user.emailVerified ? String(user.email || '').toLowerCase() : ''; const who = em ? identityFor(em) : null;
    return send(res, 200, { user: { id: user.id, photo: user.photo || null, vehicle: user.vehicle ? { type: user.vehicle.type, color: user.vehicle.color, plate: user.vehicle.plate, status: user.vehicle.status, hasImage: !!user.vehicle.image } : null, idStatus: user.idStatus || null, phone: user.phone || null, role: user.role, name: user.name, bio: user.bio || '', since: user.createdAt || null, lang: user.lang || null, hasPhone: !!user.phone, record: !!team.member(user) || user.recOk === true, recOk: user.recOk === undefined ? null : !!user.recOk, eyeOk: user.eyeOk === undefined ? null : !!user.eyeOk, pendingLink: network.pendingFor(user.id), invited: Object.values(db().invites || {}).some((i) => i.userId === user.id && i.boundAt), staff: who ? { role: who.role, roleName: ROLE_AR[who.role], hasMarketer: Object.values(db().staff || {}).some((x) => x.role === 'marketer' && !x.test) } : null }, worker: w ? { ...workerSelf(w), craftName: engine.craftName(w.craft), since: w.createdAt || null, reviews: reviewsOf(w, 30), dist: [5, 4, 3, 2, 1].map((n) => reviewsOf(w, 200).filter((x) => Math.round(x.rating) === n).length) } : null });
  }

  const wpm = p.match(/^\/api\/workers\/([^/]+)\/profile$/);
  if (wpm && m === 'GET') { const w = db().workers[wpm[1]]; if (!w || (!w.verified && !w.test)) return fail(res, 404, 'غير موجود'); return send(res, 200, publicProfile(w)); }
  if (p === '/api/catalog' && m === 'GET') return send(res, 200, { catalog: catalogAll() });
  if (p === '/api/prices' && m === 'GET') {
    // تصفح الأسعار للعميل: لكل خدمة سعر المنصة التقريبي، وإن وُجد ثلاثة فنيين موثّقين فأكثر قرب موقعه يظهر «من … إلى …» من أسعارهم الفعلية. بلا أسماء
    const craft = String(url.searchParams.get('craft') || ''); const lat = num(url.searchParams.get('lat')); const lng = num(url.searchParams.get('lng'));
    if (!catalog[craft]) return fail(res, 400, 'حرفة غير معروفة');
    const near = Object.values(db().workers).filter((x) => !x.test && x.verified && !x.suspended && x.craft === craft && (lat == null || lng == null || x.lat == null || km({ lat, lng }, x) <= 30));
    // السعر المعلن فعلاً للفني: سعره الخاص أو قائمة محله (لا الافتراضي). النطاق يقلّم الأطراف الشاذة (أقل من نصف الوسيط أو أكثر من ضعفه) لئلا يهدمه سعر واحد
    const stated = (x, id) => { const own = x.prices && num(x.prices[id]); if (own > 0) return own; const pt = x.partnerId && !x.partnerRemoved ? (db().partners || {})[x.partnerId] : null; const m = pt && pt.menu && num(pt.menu[id]); return m > 0 ? m : 0; };
    const out = (catalogAll()[craft] || []).map((sv) => {
      const all = near.map((x) => stated(x, sv.id)).filter((n) => n > 0); const med = medianOf(all);
      const vals = all.filter((n) => n >= med * 0.5 && n <= med * 2);
      const real = vals.length >= 3;
      return { id: sv.id, icon: sv.icon, name: sv.name, price: real ? medianOf(vals) : (marketPrice(craft, sv.id) || sv.price), ...(real ? { from: Math.min(...vals), to: Math.max(...vals), n: vals.length } : {}) };
    });
    return send(res, 200, { craft, items: out, nearby: near.length });
  }
  if (p === '/api/me/diag' && m === 'POST') { push.diag(user, body); return send(res, 200, { ok: true }); }
  if (p === '/api/me/shopcode' && m === 'POST') {   // ربط العميل بمحل برمزه (من ملصق/باركود المحل)
    const r = partners.attribute(user, body.code, 'code'); if (!r.ok) return fail(res, 400, r.error);
    return send(res, 200, { ok: true, shop: r.name || null });
  }
  if (p === '/api/me/device' && m === 'POST') {
    if (body.remove) { push.unregister(user, body.token); return send(res, 200, { ok: true }); }
    return push.register(user, body.token, body.platform) ? send(res, 200, { ok: true }) : fail(res, 400, 'رمز الجهاز غير صالح');
  }
  if (p === '/api/stream/ticket' && m === 'POST') {
    const em = user.emailVerified ? String(user.email || '').toLowerCase() : '';
    return send(res, 200, { ticket: rt.issueTicket(user.id, !!(em && identityFor(em))) });
  }
  if (p === '/api/me/phone' && m === 'POST') {
    const ph = normPhone(body.phone);
    if (!ph) return fail(res, 400, 'رقم الجوال غير صحيح');
    user.phone = ph; const w0 = Object.values(db().workers).find((x) => x.userId === user.id); if (w0) w0.phone = ph;
    store.save(); return send(res, 200, { ok: true, phone: ph });
  }
  if (p === '/api/me/role' && m === 'POST') {
    user.role = body.role === 'worker' ? 'worker' : 'customer'; store.save();
    return send(res, 200, { ok: true, role: user.role });
  }

  if (p === '/api/waitlist' && m === 'POST') {
    const lat = num(body.lat); const lng = num(body.lng);
    if (!craftOk(body.craft) || lat == null || lng == null) return fail(res, 400, 'بيانات ناقصة');
    if (lat < 15 || lat > 33 || lng < 34 || lng > 56) return fail(res, 400, 'الموقع خارج نطاق الخدمة');
    if (!user.phone) { const ph = normPhone(body.phone); if (!ph) return send(res, 400, { error: 'أضف رقم جوالك لنخبرك عند الافتتاح', needsPhone: true }); user.phone = ph; }
    db().waitlist = db().waitlist || {};
    db().waitlist[`${user.id}:${body.craft}`] = { id: `${user.id}:${body.craft}`, userId: user.id, craft: body.craft, lat, lng, at: now() };
    store.save();
    return send(res, 200, { ok: true, interested: Object.keys(db().waitlist).length });
  }

  // ----- العميل -----
  if (p === '/api/requests' && m === 'POST') {
    const lat = num(body.lat); const lng = num(body.lng);
    if (!craftOk(body.craft) || lat == null || lng == null) return fail(res, 400, 'بيانات الطلب ناقصة');
    if (lat < 15 || lat > 33 || lng < 34 || lng > 56) return fail(res, 400, 'الموقع خارج نطاق الخدمة');
    if (user.unpaidHold) return fail(res, 403, 'طلباتك موقوفة حتى تسدد أجرة طلب سابق. تواصل مع الإدارة');
    if (!user.phone) {
      const ph = normPhone(body.phone);
      if (!ph) return send(res, 400, { error: 'أضف رقم جوالك ليتواصل معك الفني', needsPhone: true });
      user.phone = ph;
    }
    if (require('./lib/persons').banned(user)) return fail(res, 403, require('./lib/persons').BANNED_MSG);
    if (user.suspended) return fail(res, 403, 'حسابك موقوف مؤقتاً من إدارة معلم. للمراجعة تواصل مع الدعم');
    if (clientActiveOnly() && !user.test && !activeCrafts().includes(body.craft)) {
      db().waitlist = db().waitlist || {}; db().waitlist[`${user.id}:${body.craft}`] = { id: `${user.id}:${body.craft}`, userId: user.id, craft: body.craft, lat, lng, at: now() }; store.save();
      return send(res, 409, { error: 'هذه الخدمة لم تُفتح بعد في منطقتك، سجّلنا اهتمامك ونخبرك فور توفرها', waitlisted: true });
    }
    const open = Object.values(db().requests).filter((r) => r.customerId === user.id && !['done', 'cancelled'].includes(r.status));
    if (open.length >= 3) return fail(res, 429, 'لديك طلبات مفتوحة كثيرة');
    const r = { id: store.id('q'), customerId: user.id, craft: body.craft, lat, lng, desc: String(body.desc || '').slice(0, 500),
      photos: (Array.isArray(body.photos) ? body.photos : []).slice(0, 3).filter((x) => typeof x === 'string' && x.length < 1.5e6),
      services: (Array.isArray(body.services) ? body.services : []).filter((x, i, a) => typeof x === 'string' && svcOf(body.craft, x) && a.indexOf(x) === i).slice(0, 8),
      path: null, status: 'searching', createdAt: now(), deadline: now() + cfg.requestMinutes * 60 * 1000,
      offers: [], referrals: [], events: [{ at: now(), type: 'created', text: 'استُلم الطلب' }], round: 0 };
    if (user.test) r.test = true;
    if (isInternalRequest(r)) r.internal = true;   // حساب فريق/مراجعة: يُستثنى من مقاييس الطلبات الحقيقية دون تغيير مسار المعالجة
    if (body.videoToken) attachVideo(r, user, body.videoToken);
    if (body.shopCode && !user.refPartnerId) partners.attribute(user, body.shopCode, 'code');   // رمز المحل المكتوب عند الطلب
    if (user.refPartnerId && now() - (user.refAt || 0) < 30 * 86400e3) r.refPartnerId = user.refPartnerId;
    db().requests[r.id] = r; await engine.dispatch(r); store.save();
    pushRequest(r); notifyWorkers(r);
    return send(res, 200, requestView(r, true));
  }
  if (p === '/api/requests' && m === 'GET') {
    const items = Object.values(db().requests).filter((x) => x.customerId === user.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 40).map((x) => {
      const w = x.assignedWorkerId && db().workers[x.assignedWorkerId];
      return { id: x.id, craft: x.craft, status: x.status, createdAt: x.createdAt, price: x.price || null, workerName: w ? w.name : null, reviewed: !!x.review, offers: x.status === 'open' ? (x.offers || []).length : 0, warranty: !!(x.warrantyUntil && x.warrantyUntil > now()) };
    });
    return send(res, 200, { items });
  }
  if (p === '/api/requests/active' && m === 'GET') {
    const r = Object.values(db().requests).filter((x) => x.customerId === user.id && !(x.status === 'cancelled' || (x.status === 'done' && x.review)))
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    return send(res, 200, { request: r ? requestView(r, true) : null });
  }
  let mm = p.match(/^\/api\/requests\/([^/]+)(?:\/(\w+))?$/);
  if (mm) {
    const r = db().requests[mm[1]];
    if (!r || r.customerId !== user.id) return fail(res, 404, 'غير موجود');
    if (m === 'GET' && !mm[2]) return send(res, 200, requestView(r, true));
    if (mm[2] === 'bill' && m === 'POST') {
      if (r.status !== 'quoted' || !r.bill) return fail(res, 400, 'لا فاتورة بانتظار موافقتك');
      const wk = db().workers[r.assignedWorkerId];
      if (body.approve === true) {
        r.bill.status = 'approved'; r.bill.approvedAt = now(); r.status = 'working'; r.workingAt = now(); engine.event(r, 'working', 'وافق العميل على الفاتورة، بدأ العمل'); store.save(); pushRequest(r);
        if (wk && wk.userId) { rt.emit(wk.userId, 'assigned', { id: r.id }); ping(wk.userId, { title: 'وافق العميل على الفاتورة', body: `ابدأ العمل (${r.bill.total} ريال)`, data: { type: 'bill', id: r.id }, tag: 'bill-' + r.id, urgent: true }); }
      } else {
        r.bill.status = 'rejected'; r.billNote = String(body.note || '').slice(0, 200); r.status = 'inspecting'; engine.event(r, 'bill-rejected', 'رفض العميل الفاتورة وطلب تعديلها'); store.save(); pushRequest(r);
        if (wk && wk.userId) { rt.emit(wk.userId, 'assigned', { id: r.id }); ping(wk.userId, { title: 'رفض العميل الفاتورة', body: r.billNote || 'عدّلها وأعد إرسالها', data: { type: 'bill', id: r.id }, tag: 'bill-' + r.id, urgent: true }); }
      }
      return send(res, 200, requestView(r, true));
    }
    if (mm[2] === 'chat') return m === 'GET' ? send(res, 200, { messages: chatList(r) }) : chatPost(r, 'customer', body, res);
    if (m === 'POST' && mm[2] === 'accept') {
      if (!['open', 'searching', 'waiting'].includes(r.status)) return fail(res, 400, 'لا يمكن القبول الآن');
      let w = null;
      if (body.offerId) { const o = r.offers.find((x) => x.id === body.offerId); if (!o) return fail(res, 404, 'العرض غير موجود'); w = db().workers[o.workerId]; r.price = o.price; }
      else if (body.referralId) {
        const f = db().referrals[body.referralId];
        if (!f || f.requestId !== r.id || f.status !== 'nominated') return fail(res, 404, 'الترشيح غير موجود');
        w = db().workers[f.workerId]; f.accepted = true;
      }
      if (!w) return fail(res, 400, 'حدد عرضاً أو ترشيحاً');
      r.assignedWorkerId = w.id; r.status = 'assigned'; r.assignedAt = now(); r.arrivalCode = String(1000 + require('crypto').randomInt(9000));
      r.etaMin = body.offerId ? (r.offers.find((x) => x.id === body.offerId) || {}).etaMin : (db().referrals[body.referralId] || {}).etaMin;
      const f = r.referrals.map((id) => db().referrals[id]).find((x) => x.workerId === w.id);
      if (f) r.assignedShopId = f.shopId;
      r.referrals.forEach((id) => { const x = db().referrals[id]; if (x.status === 'sent') x.status = 'expired'; });
      engine.event(r, 'assigned', `قُبل ${w.name}`); store.save();
      pushRequest(r); if (w.userId) { rt.emit(w.userId, 'assigned', { id: r.id }); ping(w.userId, { title: 'تم اختيارك!', body: 'العميل قبل عرضك. افتح الطلب وتوجّه إليه', data: { type: 'assigned', id: r.id }, tag: 'req-' + r.id, urgent: true }); } closeForWorkers(r, w.id);
      return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'reject') {
      const f = db().referrals[body.referralId];
      if (f && f.requestId === r.id) { f.rejected = true; engine.event(r, 'rejected', 'رُفض الترشيح؛ نواصل البحث'); r.status = 'searching'; r.deadline = Math.max(r.deadline, now() + 20 * 60000); store.save(); pushRequest(r); }
      return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'cancel') { if (['working', 'awaiting_payment'].includes(r.status)) return fail(res, 400, 'بدأ العمل؛ افتح بلاغاً إن كان لديك مشكلة'); if (r.status !== 'done') { r.status = 'cancelled'; r.cancelReason = isInternalRequest(r) ? 'test' : (CANCEL_REASONS.includes(body.reason) ? body.reason : 'customer'); r.cancelledAt = now(); const cu = db().users[r.customerId] || {}; const why = CANCEL_AR[r.cancelReason]; engine.event(r, 'cancelled', `ألغى العميل الطلب${why ? `: ${why}` : ''}`, { side: 'c', name: cu.name || 'العميل', role: 'العميل' }); store.save(); pushRequest(r); closeForWorkers(r); } return send(res, 200, requestView(r, true)); }
    if (m === 'POST' && mm[2] === 'review') {
      if (r.status !== 'done' || r.review) return fail(res, 400, 'لا يمكن التقييم');
      const wr = Math.min(5, Math.max(1, Number(body.workerRating) || 5));
      const sr = body.shopRating ? Math.min(5, Math.max(1, Number(body.shopRating))) : null;
      r.review = { workerRating: wr, shopRating: sr, comment: String(body.comment || '').slice(0, 300), at: now() };
      const w = db().workers[r.assignedWorkerId];
      if (w) {
        w.rating = ((w.rating || 0) * (w.ratingCount || 0) + wr) / ((w.ratingCount || 0) + 1); w.ratingCount = (w.ratingCount || 0) + 1; w.jobs = (w.jobs || 0) + 1;
        if (w.nominatedBy && wr >= 4 && !w.verified && shoprule.shopOk(w)) { w.verified = true; w.autoVerified = true; }
      }
      const s = db().shops[r.assignedShopId];
      if (s && sr) { s.rating = ((s.rating || 0) * (s.ratingCount || 0) + sr) / ((s.ratingCount || 0) + 1); s.ratingCount = (s.ratingCount || 0) + 1; }
      store.save(); pushRequest(r); return send(res, 200, requestView(r, true));
    }
    if (m === 'GET' && mm[2] === 'receipt') {
      if (r.status !== 'done' || !(r.price > 0)) return fail(res, 400, 'لا إيصال لهذا الطلب');
      const w = db().workers[r.assignedWorkerId]; const c = cfg.crafts.find((x) => x.id === r.craft);
      return send(res, 200, { number: r.id.toUpperCase(), at: r.paidAt || r.doneAt || r.createdAt, craft: c ? c.name : r.craft, worker: w ? w.name : '', items: (r.bill && r.bill.items) || [], total: r.price, method: r.paymentMethod === 'cash' ? 'كاش' : (r.paymentMethod || ''), warrantyUntil: r.warrantyUntil || null });
    }
    if (m === 'POST' && mm[2] === 'paid') {
      if (r.status !== 'done' || r.paymentMethod !== 'cash' || r.paidAnswer) return fail(res, 400, 'لا يمكن');
      const yes = body.paid === true; r.paidAnswer = { paid: yes, at: now() };
      if (!yes) { r.payMismatch = true; r.disputes = r.disputes || []; r.disputes.push({ id: store.id('d'), text: 'العميل يفيد أنه لم يدفع المبلغ الذي أكّده الفني', at: now(), resolved: false, auto: true }); engine.event(r, 'dispute', 'العميل ينفي دفع المبلغ'); }
      store.save(); pushRequest(r); return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'unpaid') {   // «الفني يقول لم يصله حقه»: العميل يجيب بضغطة
      const t = Object.values(tickets.all()).find((x) => x.requestId === r.id && x.reporter === 'worker' && x.category === 'unpaid' && tickets.OPEN.includes(x.status));
      if (!t) return fail(res, 404, 'لا سؤال مفتوح'); const A = { cash: 'دفعت كاش', transfer: 'دفعت تحويل', not: 'لم أدفع بعد' }; if (!A[body.answer]) return fail(res, 400, 'اختر جواباً');
      if (body.answer === 'transfer' && body.photo) { const c0 = casefile.open(user, r.id, {}); if (c0) casefile.post(c0, { text: 'إيصال التحويل', photo: body.photo }); }
      const o = tickets.answer(t, 'c', A[body.answer]); if (!o.ok) return fail(res, 400, o.error);
      engine.event(r, 'ticket', `أجاب العميل: ${A[body.answer]}`, { side: 'c', name: user.name || 'العميل', role: 'العميل' }); store.save(); stagePush(t, user.id); pushRequest(r);
      return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && (mm[2] === 'warranty' || mm[2] === 'complain') && body.category === 'damage' && !(Array.isArray(body.photos) && body.photos.length)) return fail(res, 400, 'أرفق صورة للضرر');
    if (m === 'POST' && (mm[2] === 'warranty' || mm[2] === 'complain')) {
      const o = tickets.open({ requestId: r.id, reporter: 'customer', category: body.category || (mm[2] === 'warranty' ? 'quality' : 'other'), text: body.text, otherWorker: body.otherWorker === true });
      if (!o.ok) return fail(res, 400, o.error);
      const t = o.ticket; const w = db().workers[r.assignedWorkerId]; const pt = w && w.partnerId && (db().partners || {})[w.partnerId];
      if (Array.isArray(body.photos) && body.photos.length) { const c0 = casefile.open(user, r.id, {}); let n = 0; for (const ph of body.photos.slice(0, 4)) if (c0 && casefile.post(c0, { text: n ? '' : `صورة البلاغ: ${tickets.CATS.customer[t.category] || ''}`, photo: ph }).ok) n++; t.photos = n; }
      engine.event(r, 'ticket', 'وصل بلاغك إلى فريق معلم'); store.save(); pushRequest(r); stagePush(t);
      if (w && w.userId) ping(w.userId, { title: 'بلاغ على عمل', body: 'افتح السكرتير واختر ردّك', data: { type: 'warranty', id: r.id }, tag: 'wr-' + r.id });
      return send(res, 200, { ...requestView(r, true), ok: true, ticketId: t.id, claimId: t.claimId || null, partner: pt ? pt.name : null });
    }
    if (m === 'POST' && mm[2] === 'problemphoto') {   // العميل يصوّر المشكلة بطلب المحل: من قروب الطلب
      if (r.customerId !== user.id) return fail(res, 403, 'هذا ليس طلبك');
      const root0 = casefile.rootOf(r); const t = Object.values(db().tickets || {}).filter((x) => x.requestId === root0.id && x.photoAsk && !(x.photoSent || []).length).slice(-1)[0];
      if (!t) return fail(res, 400, 'لم يُطلب منك صور');
      const img = String(body.image || ''); if (!/^data:image\/(jpeg|png);base64,/.test(img) || img.length > 1.5e6) return fail(res, 400, 'الصورة غير صالحة');
      const c0 = casefile.open(user, root0.id, {}); if (c0) casefile.post(c0, { text: 'صورة المشكلة', photo: img });
      t.photoSent = [{ at: Date.now() }]; t.photos = (t.photos || 0) + 1; t.log = t.log || []; t.log.push({ at: Date.now(), by: 'customer', text: 'أرسل العميل صورة المشكلة' });
      store.save(); const pt = (db().partners || {})[t.partnerId]; if (pt && pt.userId) ping(pt.userId, { title: 'وصلتك صورة المشكلة', body: 'افتح الشكوى وقرّر', data: { type: 'warranty', id: t.requestId }, tag: 'ph-' + t.id });
      return send(res, 200, { ok: true });
    }
    if (m === 'POST' && mm[2] === 'revisit') {   // دورة الضمان: موافقة العميل على موعد الزيارة الثانية
      if (r.customerId !== user.id) return fail(res, 403, 'هذا ليس طلبك');
      if (body.waiting === true) {
        const w0 = tickets.customerWaiting(r); if (!w0.ok) return fail(res, 400, w0.error);
        const org0 = db().requests[r.warrantyOf] || r; pushRequest(r); pushRequest(org0);
        if (w0.worker && w0.worker.userId) { rt.emit(w0.worker.userId, 'assigned', { id: r.id }); ping(w0.worker.userId, { title: 'العميل بانتظارك', body: 'توجّه للعميل الآن', data: { type: 'assigned', id: r.id }, tag: 'req-' + r.id, urgent: true, fullScreen: true }); }
        return send(res, 200, { ok: true, waiting: true });
      }
      const o = tickets.customerRevisit(r, body.approve === true, body.pick); if (!o.ok) return fail(res, 400, o.error);
      const org = db().requests[r.warrantyOf] || r; const pt0 = o.worker && o.worker.partnerId && (db().partners || {})[o.worker.partnerId];
      pushRequest(r); pushRequest(org);
      if (o.approved) { if (o.worker && o.worker.userId) ping(o.worker.userId, { title: 'العميل وافق على الموعد', body: `الموعد الذي اختاره العميل: ${r.scheduledLabel}. عُد إليه وأصلح بلا كلفة`, data: { type: 'request', id: r.id }, tag: 'wv-' + r.id }); }
      else if (pt0 && pt0.userId) ping(pt0.userId, { title: 'العميل لم يناسبه الموعد', body: 'اقترح موعداً آخر', data: { type: 'warranty', id: org.id }, tag: 'rv-' + r.id });
      return send(res, 200, { ok: true, approved: o.approved });
    }
    if (m === 'POST' && mm[2] === 'satisfaction') {   // «هل أنت راضٍ عن إنهاء طلبك؟» بعد إغلاق لم يُقيَّم (sat.js)
      if (!['cancelled', 'expired', 'done'].includes(r.status)) return fail(res, 400, 'الطلب لم ينتهِ بعد');
      if (r.satisfaction) return fail(res, 400, 'سجّلنا جوابك من قبل');
      const ok = body.ok === true; const note = String(body.note || '').trim().slice(0, 300);
      const u = db().users[r.customerId] || {};
      r.satisfaction = { ok, note: note || null, at: now() };
      engine.event(r, 'sat', ok ? 'قال العميل: راضٍ عن طريقة إنهاء طلبه' : `قال العميل: غير راضٍ${note ? `: «${note}»` : ''}`, { side: 'c', name: u.name || 'العميل', role: 'العميل' });
      audit('satisfaction', { request: r.id, ok }); store.save(); pushRequest(r); return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'solved') {
      const o = casefile.solved(r, body); if (!o.ok) return fail(res, 400, o.error);
      if (body.solved === true && r.warrantyJob) engine.event(r, 'done', 'وافق العميل على العمل: انحلت المشكلة وانتهت دورة الضمان');
      if (o.ticket) { engine.event(r, 'ticket', 'قال العميل: ما انحلت'); caseNotSolved(r, o); stagePush(o.ticket); } store.save(); pushRequest(r); return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'ticket') {
      const t = tickets.forRequest(r.id, 'customer'); if (!t) return fail(res, 404, 'لا بلاغ');
      const e = tickets.escalate(t.id, 'customer', body.text); if (!e.ok) return fail(res, 400, e.error);
      engine.event(r, 'ticket', 'أعاد العميل فتح البلاغ'); store.save(); pushRequest(r); stagePush(e.ticket); return send(res, 200, requestView(r, true));
    }
    if (m === 'POST' && mm[2] === 'dispute') {
      r.disputes = r.disputes || []; r.disputes.push({ id: store.id('d'), text: String(body.text || '').slice(0, 500), at: now(), resolved: false });
      engine.event(r, 'dispute', 'فُتح نزاع'); store.save(); return send(res, 200, requestView(r, true));
    }
  }

  // ----- الفني -----
  if (p === '/api/link/claim' && m === 'POST') {   // الربط المؤجّل: مطابقة جهاز بدعوة زار صفحتها قبل دقائق، ثم تأكيد المستخدم لاسمه
    const ipm = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const r = network.claim(body.mid, ipm);
    if (r.error) return fail(res, r.error === 'محاولات كثيرة' ? 429 : 404, r.error);
    return send(res, 200, r);
  }
  if (p === '/api/link/bind' && m === 'POST') {   // رابط شخصي فتح التطبيق: يربط الحساب الحالي (/j/ مرشَّح، /i/ فني) بلا رموز
    const mq = String(body.path || '').match(/^\/q\/([A-Za-z0-9]{4,8})$/);
    if (mq) {   // باركود المحل فتح التطبيق: يُنسب العميل إلى المحل (أول ربط يبقى)
      const r = partners.attribute(user, mq[1], 'link');
      if (!r.ok) return fail(res, 409, r.error);
      return send(res, 200, { ok: true, message: `رُبطت بمحل ${r.name}` });
    }
    const ml = String(body.path || '').match(/^\/l\/([a-f0-9]{32})$/);
    if (ml) {   // دعوة من واتساب فتحت التطبيق: يُربط الحساب الحالي بمن أضافه
      const ua = req.headers['user-agent'] || '';
      const did0 = String(req.headers['x-dl-did'] || ''); const ip0 = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); const o = network.open(ml[1], ua, { k: 'app_open', did: did0, ip: ip0 }); devdiag.rec(req, o.error ? 'link_fail' : 'link_open', o.error || (ml[1].length > 8 ? '#' : ml[1]), user); if (o.error) return fail(res, 404, o.error);
      const r = network.bind(ml[1], user, { email: user.email, email_verified: user.emailVerified }, { identityFor, ua, did: did0, ip: ip0, app: true }); devdiag.rec(req, r.error ? 'link_bind_fail' : 'link_bind_ok', r.error || (r.inv && r.inv.type) || '', user);
      if (r.error) return fail(res, 409, r.error);
      const inv = r.inv;
      return send(res, 200, network.reply(inv));
    }
    const mt = String(body.path || '').match(/^\/([ij])\/([a-f0-9]{32})$/); if (!mt) return fail(res, 400, 'رابط غير صالح');
    if (mt[1] === 'j') { const r = journeys.bind(mt[2], user); if (!r.ok) return fail(res, 404, 'الرابط غير صالح أو منتهٍ'); return send(res, 200, { ok: true, message: 'تم ربط حسابك، وسنكمل معك الخطوات' }); }
    if (!claimWorkerByToken(mt[2], user)) return fail(res, 409, 'تعذّر ربط حسابك بهذه الدعوة');
    store.save(); return send(res, 200, { ok: true, message: 'تم ربط حسابك بملفك، أكمل بياناتك وفعّل «متصل»' });
  }
  if (p === '/api/me/directory' && m === 'GET') {   // «مشرف حيّك»: مشرف الحي الذي فيه آخر طلب للعميل (لا موقع محفوظ للعميل، فلا طلب = لا صف)
    const last = Object.values(db().requests || {}).filter((r) => r.customerId === user.id && typeof r.lat === 'number' && typeof r.lng === 'number').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    const dd = last ? districts.nearest({ lat: last.lat, lng: last.lng }) : null;
    const sup = dd ? Object.values(db().staff || {}).find((st) => st.role === 'area' && !st.test && !st.suspended && (st.districts || []).includes(dd.id)) : null;
    const leads = dd ? cfg.crafts.map((c) => { const sh = districts.responsibleShop(dd.id, c.id); return sh ? { craft: c.id, craftName: c.name, shop: sh.name } : null; }).filter(Boolean) : [];   // «مسؤول الحرفة» = المحل المسؤول في الحي
    return send(res, 200, { sup: sup ? { name: sup.name, district: dd.name } : null, leads });
  }
  {   // ملف مدعو (فني) كما يراه من دعاه: التقييمات وآراء العملاء والأوسمة والاتصال (قرار المالك 2026-12-21)
    const pm = p.match(/^\/api\/me\/person\/([\w-]+)(?:\/(badge))?$/);
    if (pm) {
      const inv = network.invites()[pm[1]]; if (!inv) return fail(res, 404, 'غير موجود');
      const adm = adminRole(req); const myW = Object.values(db().workers).find((x) => x.userId === user.id); const myP = Object.values(db().partners || {}).find((x) => x.userId === user.id);
      const mine = (myW && inv.by.type === 'worker' && inv.by.id === myW.id) || (myP && ['partner', 'shop'].includes(inv.by.type) && inv.by.id === myP.id);
      const w = inv.userId ? Object.values(db().workers).find((x) => x.userId === inv.userId) : Object.values(db().workers).find((x) => x.phone === inv.phone && x.claimed);
      const shopOwns = !!(w && myP && w.partnerId === myP.id);
      if (!adm && !mine && !shopOwns) return fail(res, 403, 'ليس من فريقك');
      const BADGES = ['ملتزم بمواعيده', 'نظيف في عمله', 'أمين', 'سريع الاستجابة', 'متقن'];
      if (pm[2] === 'badge' && m === 'POST') {
        if (!w) return fail(res, 400, 'لم يسجّل بعد'); if (!(shopOwns || (adm && adm.role === 'owner'))) return fail(res, 403, 'الأوسمة من محله أو المالك');
        const b = String(body.label || ''); if (!BADGES.includes(b)) return fail(res, 400, 'وسام غير معروف');
        w.badges = w.badges || []; const i = w.badges.findIndex((x) => x.label === b);
        if (i >= 0) w.badges.splice(i, 1); else w.badges.push({ label: b, by: (myP && myP.name) || 'المالك', at: now() });
        store.save(); return send(res, 200, { badges: w.badges });
      }
      if (m !== 'GET') return fail(res, 405, 'غير مسموح');
      const pt = w && w.partnerId && (db().partners || {})[w.partnerId];
      return send(res, 200, { invite: { id: inv.id, name: inv.name, phone: inv.phone }, registered: !!w, canBadge: !!(w && (shopOwns || (adm && adm.role === 'owner'))), allBadges: BADGES,
        worker: w ? { id: w.id, name: w.name, phone: w.phone, craft: engine.craftName(w.craft), rating: w.ratingCount > 0 ? Math.round(w.rating * 10) / 10 : null, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0, online: !!w.online, lastSeen: w.lastSeen || null, shop: pt ? pt.name : null, verified: !!w.verified, badges: w.badges || [], reviews: reviewsOf(w, 20) } : null });
    }
  }
  if (p === '/api/me/groups' && m === 'GET') {   // قائمة «الطلبات» كقروبات واتساب: صف لكل طلب بآخر حدث وما عليك الآن
    const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; const out = [];
    const roots = Object.values(db().requests).filter((r) => !r.warrantyOf).sort((x, y) => y.createdAt - x.createdAt).slice(0, 160);
    for (const root of roots) {
      let c = null; try { c = casefile.open(user, root.id, { who, inScope }); } catch (_) {} if (!c) continue;
      if (c.role === 'm' && root.test && !user.lab) { /* اختبارات المختبر تظهر لحساب المالك التجريبي فقط */ }
      let v; try { v = casefile.view(c); } catch (_) { continue; }
      const last = (v.items || []).filter((i) => i.type !== 'note' || ['s', 'a', 'm'].includes(c.role)).slice(-1)[0] || {};
      if (!last.text && ['searching', 'open', 'waiting'].includes((c.current || root).status) && !root.assignedWorkerId) last.text = `ينتظر ${v.craft || 'فنياً'} · نبحث له عن فني`;
      const cust = (db().users[root.customerId] || {}).name || 'عميل';
      out.push({ id: root.id, title: `${v.craft} · ${c.role === 'c' ? ((v.team && v.team.slice(-1)[0] && v.team.slice(-1)[0].name) || 'طلبك') : cust}`, last: String(last.text || (last.type === 'offer' ? `عرض ${last.price} ريال` : '') || '').slice(0, 70), at: last.at || root.createdAt,
        status: (c.current || root).status, turn: v.turn || null, needs: (v.acts || []).some((a) => a.kind === 'primary'), complaint: !!(v.header && v.header.complaint), grp: !!c.ticket, role: c.role, ...toneOf(root, c, v) });
    }
    out.sort((x, y) => (y.needs ? 1 : 0) - (x.needs ? 1 : 0) || y.at - x.at);
    return send(res, 200, { items: out.slice(0, 100) });
  }
  if (p === '/api/me/inbox' && m === 'GET') { const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; { const ib = require('./lib/inbox').list(user, { who, inScope }); const CXi = require('./lib/chatx'); if (!db().chatsBackfilled || db().chatsBackfilled < 2) { CXi.backfill((u) => ({ who: u.emailVerified && u.email ? identityFor(String(u.email).toLowerCase()) : null, inScope }), () => ownerUsers().map((u) => u.id)); db().chatsBackfilled = 2; store.save(); }
    ib.items.forEach((x) => { if (x.dms) x.dms = []; }); const per = CXi.rows(user, who); ib.persons = per.map((x) => ({ key: 'p:' + x.uid, kind: 'person', uid: x.uid, title: x.title, tag: x.role, sub: x.sub, at: x.at, unread: x.unread })); ib.counts.unread = ib.items.reduce((a2, x) => a2 + (x.unread ? 1 : 0), 0) + per.reduce((a2, x) => a2 + (x.unread ? 1 : 0), 0); return send(res, 200, ib); } }
  if (p === '/api/me/inbox/seen' && m === 'POST') return require('./lib/inbox').markSeen(user, body.key) ? send(res, 200, { ok: true }) : fail(res, 400, 'مفتاح غير صالح');
  if (p === '/api/me/af' && m === 'GET') { const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; return send(res, 200, require('./lib/afile').inbox(user, { who, inScope })); }
  const af = p.match(/^\/api\/me\/af\/([^/]+)$/);
  if (af && m === 'GET') {   // «ملف الإجراء»: نموذج قراءة جديد فوق ملف المشكلة والتذاكر
    const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
    const c0 = casefile.open(user, af[1], { who, inScope }); if (!c0) return fail(res, 404, 'غير موجود');
    return send(res, 200, require('./lib/afile').fileView(c0));
  }
  const cs = p.match(/^\/api\/me\/case\/([^/]+)(?:\/(msg|money|file|propose|sponsor|dm)(?:\/([\w.~-]+))?)?$/);
  if (cs) {
    const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null;
    const load = () => casefile.open(user, cs[1], { who, inScope });
    const c = load(); if (!c) return fail(res, 404, 'غير موجود');
    if (m === 'GET' && !cs[2]) return send(res, 200, casefile.view(c));
    if (m === 'GET' && cs[2] === 'file' && cs[3]) {
      const f = casefile.file(c, cs[3]) || (dmx.canFile(c, cs[3]) ? casefile.fileAny(cs[3]) : null); if (!f) return fail(res, 404, 'غير موجود');
      res.writeHead(200, { 'content-type': f.type, 'content-length': fs.statSync(f.path).size, 'cache-control': 'private, max-age=3600' }); return fs.createReadStream(f.path).pipe(res);
    }
    // المراسلة الخاصة داخل الطلب: قائمة المشاركين، وفتح محادثة، وإرسال
    if (cs[2] === 'dm') {
      if (m === 'GET' && !cs[3]) { const L0 = dmx.list(c); L0.people.forEach((x) => { x.uid = (dmx.usersOf(c, x.party, () => ownerUsers().map((u) => u.id)).filter(Boolean)[0]) || null; }); return send(res, 200, L0); }
      if (m === 'GET') { const v = dmx.view(c, cs[3]); if (!v.error) require('./lib/chatx').stamp(c, cs[3], () => ownerUsers().map((u) => u.id)); return v.error ? fail(res, v.code || 400, v.error) : send(res, 200, v); }
      if (m === 'POST' && cs[3]) {
        const o = dmx.send(c, cs[3], body, (b) => casefile.attachments(c.root.id, b)); if (!o.ok) return fail(res, 400, o.error);
        require('./lib/chatx').stamp(c, cs[3], () => ownerUsers().map((u) => u.id));
        const to = dmx.usersOf(c, o.to, () => ownerUsers().map((u) => u.id)).filter((id) => id && id !== user.id);
        const fromName = c.role === 'm' ? 'إدارة معلم' : user.name || 'رسالة';
        casePush(to, { title: `${fromName} · رسالة خاصة`, body: o.msg.text ? o.msg.text.slice(0, 100) : o.msg.voice ? 'تسجيل صوتي' : 'صورة' }, c.root.id);
        for (const id of new Set(to)) rt.emit(id, 'chat', { id: c.root.id, dm: true });
        return send(res, 200, dmx.view(c, cs[3]));
      }
    }
    if (m === 'POST' && cs[2] === 'msg') {
      const o = casefile.post(c, body, c.role === 'a' ? (who && who.name) || user.name : null); if (!o.ok) return fail(res, 400, o.error);
      caseNotify(c, o, user.id); return send(res, 200, casefile.view(load()));
    }
    if (m === 'POST' && cs[2] === 'propose') {
      if (c.role !== 'a' || !c.ticket) return fail(res, 403, 'الاقتراح لمشرف الحي');
      const o = tickets.propose(c.ticket.id, body, (who && who.name) || user.name); if (!o.ok) return fail(res, 400, o.error);
      engine.event(c.current, 'ticket', 'رُفع بلاغك إلى الإدارة مع اقتراح مشرف الحي'); store.save(); stagePush(o.ticket, user.id);
      return send(res, 200, casefile.view(load()));
    }
    if (m === 'POST' && cs[2] === 'sponsor') {
      if (c.role !== 'm' || !c.sponsor) return fail(res, 403, 'للمالك وحده');
      c.sponsor.canWrite = body.allow === true; audit('sponsorWrite', { name: c.sponsor.name, allow: c.sponsor.canWrite }); store.save();
      return send(res, 200, casefile.view(load()));
    }
    if (m === 'POST' && cs[2] === 'money') {
      const o = cs[3] ? casefile.confirmMoney(c, cs[3]) : casefile.addMoney(c, body); if (!o.ok) return fail(res, 400, o.error);
      if (!cs[3]) {
        const to = o.money.kind === 'refund' ? [c.root.customerId] : o.money.kind === 'paid_worker' ? [(db().workers[o.money.workerId] || {}).userId] : [c.shop && c.shop.userId, ...(c.ticket && c.ticket.status === 'open_admin' ? ownerUsers().map((u) => u.id) : [])];
        casePush(to.filter((id) => id !== user.id), { title: ['refund', 'paid_worker'].includes(o.money.kind) ? 'أكّد استلام مبلغ' : 'مطالبة مالية في ملف', body: `${o.money.amount} ريال` }, c.root.id);
      }
      return send(res, 200, casefile.view(load()));
    }
    return fail(res, 404, 'not found');
  }
  if (p === '/api/me/threads' && m === 'GET') { const who = user.emailVerified && user.email ? identityFor(String(user.email).toLowerCase()) : null; return send(res, 200, { items: casefile.threads(user, { who, inScope }) }); }
  if (p.startsWith('/api/worker/')) return worker(req, res, url, body, user);
  return fail(res, 404, 'not found');
}

// رسالة دعوة محل باسمه إلى أن يصير كفيلاً ومسؤولاً عن حي: تشرح العمولة والمسؤولية ورابط التطبيق
function shopInvite(shop) {
  const dd = districts.nearest(shop); const craft = engine.craftName(shop.craft); const sp = partners.sponsorFlat();
  const wa = (text) => ({ text, app: `whatsapp://send?phone=${shop.phone}&text=${encodeURIComponent(text)}`, wa: `https://wa.me/${shop.phone}?text=${encodeURIComponent(text)}` });
  // المرحلة 1: التعريف والمنافع فقط، بنبرة ودّية ورموز، بلا أرقام ثقيلة ولا شروط
  const s1 = `السلام عليكم ورحمة الله 🌟\nأهلاً بكم في ${shop.name} 🤝\n\nيسعدنا أن نرشّحكم ${dd ? `لتكونوا *مشرفي منطقة ${craft}* في حي ${dd.name}` : `لتكونوا *مشرفي منطقة ${craft}*`} ضمن تطبيق *معلم* لصيانة المنازل في جدة 🏠🛠️\n\n✨ ماذا يعني لكم؟\n• أول طلب يصل من عملاء حيّكم يُعرض على فريقكم أنتم أولاً (التطبيق ما زال في مرحلة التجربة ولا نَعِد بعدد طلبات الآن)\n• عمولة ثابتة ${sp} ريال عن كل طلب ينجزه أي فني من فريقكم 💰\n• لوحة تحكم خاصة بمحلكم تتابعون منها فريقكم لحظة بلحظة 📲\n• اسم محلكم ومكانتكم تظهر للعملاء كمرجع موثوق في المنطقة 🏅\n\nإن أعجبتكم الفكرة يسعدنا أن نعرض عليكم التفاصيل 🙏\nحمّلوا التطبيق وتعرّفوا عليه:\n${cfg.baseUrl}/`;
  // المرحلة 2 (بعد تفاعلهم): كيف يعمل النظام والأرقام
  const s2 = `شكراً لتفاعلكم 🌹\nإليكم باختصار كيف نعمل في *معلم*:\n\n1️⃣ العميل يطلب الخدمة من التطبيق وتصل الطلبات القريبة إلى فريقكم\n2️⃣ الفني يقدّم عرضه والعميل يوافق على الفاتورة قبل البدء ✅\n3️⃣ يتم الدفع كاشاً بعد الإنجاز، ويصل العميل ضمان ${7} أيام على العمل 🛡️\n4️⃣ تُحتسب لكم ${sp} ريال عن كل طلب مكتمل، ويظهر لكم كشف حساب واضح بكل طلب 📊\n\nأنتم مرجع الجودة في منطقتكم، ونتطلع أن ننمو معاً مع نمو فريقكم 🚀\nإن أحببتم نكمل التسجيل أرسلوا لنا «موافق» ✍️`;
  return { district: dd ? dd.name : null, ...wa(s1), stage2: wa(s2) };
}
// دعوة محل لطلب توسع: المرحلة 1 بنبرة ودّية، تذكر العملاء المنتظرين وتقييم المحل وعمولة المشرف، بلا بيانات العميل
function expansionInvite(shop, g, rating) {
  const craft = engine.craftName(shop.craft); const sp = partners.sponsorFlat(); const n = g.requests.length;
  const where = g.area ? `في حي ${g.area}` : 'قرب موقعكم';
  const who = n === 1 ? 'عميلاً ينتظر' : `${n} عملاء ينتظرون`;
  const text = `السلام عليكم ورحمة الله 🌟\nأهلاً بكم في ${shop.name} 🤝\n\nلدينا في تطبيق *معلم* لصيانة المنازل ${who} خدمة ${craft} ${where} 📍\nورشّحناكم لأنكم الأنسب لسمعتكم${rating > 0 ? ` وتقييمكم ⭐ ${Number(rating).toFixed(1)}` : ''} 🌹\n\nنود أن تكونوا *مشرفي منطقة ${craft}*${g.area ? ` في حي ${g.area}` : ''}: ينضم إلى فريقكم الفنيون، وتصلكم الطلبات القريبة مباشرة، ويدخل لكم ${sp} ريال عن كل طلب مدفوع من فريقكم 💰\n\nيسعدنا أن نرسل لكم رابط لوحتكم لتروا الطلب. هل يناسبكم؟`;
  return { text, app: `whatsapp://send?phone=${shop.phone}&text=${encodeURIComponent(text)}`, wa: `https://wa.me/${shop.phone}?text=${encodeURIComponent(text)}` };
}
// رسالة اعتماد المحل شريكاً: لوحته (إضافة العمال وإدارة الطلبات). app = رابط يفتح واتساب مباشرة بالنص جاهزاً
function partnerInvite(x) {
  const panel = `${cfg.baseUrl}/p/${x.token}`;
  const text = x.type === 'shop'
    ? `أهلاً بكم في معلم 🎉\nتم اعتماد *${x.name}* مشرف منطقة، ولوحتكم جاهزة وبياناتكم مسجّلة فيها 📲\n\n👇 لوحتكم الخاصة (احتفظوا بالرابط):\n${panel}\n\nمن اللوحة تستطيعون:\n• إضافة فنيي فريقكم ومتابعتهم لحظة بلحظة 👷\n• متابعة طلباتهم وتقييماتهم ⭐\n• الاطلاع على عمولتكم ${partners.sponsorFlat()} ريال عن كل طلب 💰\n• دعوة الفنيين بضغطة عبر واتساب\n\nيسعدنا خدمتكم، وللمساعدة نحن معكم 🤝\nالتطبيق: ${cfg.baseUrl}/`
    : `أهلاً ${x.name} 🌟\nأنت الآن شريك منطقة في معلم. رابط انضمام الفنيين: ${cfg.baseUrl}/join?p=${x.code}\nلوحتك: ${panel}`;
  return { shopId: x.shopId || null, panel, wa: `https://wa.me/${x.phone}?text=${encodeURIComponent(text)}`, app: `whatsapp://send?phone=${x.phone}&text=${encodeURIComponent(text)}` };
}
function notifyNomination(r, shop, w, ref) { try { require('./lib/agent').onNomination(r, shop, w, ref); pushRequest(r); } catch (e) { logErr(e); } }

// ---------- الدفع اللحظي ----------
const lastView = new Map();   // requestId -> JSON آخر عرض دُفع للعميل
function pushRequest(r) {
  const v = requestView(r, true); const js = JSON.stringify(v);
  if (lastView.get(r.id) === js) return;
  lastView.set(r.id, js); rt.emit(r.customerId, 'request', v);
}
function openCard(r, w) {
  const a = approx(r, r.id);
  return { id: r.id, craft: r.craft, desc: r.desc, photos: (r.photos || []).length, video: !!r.video, lat: a.lat, lng: a.lng, distanceKm: Math.round(km(r, w) * 10) / 10, createdAt: r.createdAt, expiresAt: r.deadline, offers: r.offers.length, myOffer: (r.offers.find((o) => o.workerId === w.id) || null),
    services: svcCards(r, w), quote: quoteFor(r, w), canFree: vehicleOk(w), freeTaken: r.offers.filter((o) => o.free).length };
}
// دردشة الطلب: بين العميل والفني المقبول فقط، من القبول حتى ما بعد الانتهاء
const CHAT_EV = ['scheduled', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment', 'done', 'bill-rejected', 'dispute', 'resolved', 'ticket'];
// «ملف الطلب» كمحادثة طويلة: شرح العميل بصوره وفيديوه، ثم أحداث الحالة، ثم رسائل من يشارك (العميل والفني والإدارة)
function chatList(r) {
  const out = [{ id: 'open', from: 'customer', kind: 'open', text: r.desc || '', at: r.createdAt, photos: (r.photos || []).length, video: !!r.video }];
  for (const e of r.events || []) if (CHAT_EV.includes(e.type)) out.push({ id: 'e' + e.at + e.type, from: 'system', text: e.text, at: e.at });
  for (const c of (r.chat || []).slice(-200)) out.push(c);
  return out.sort((a, b) => a.at - b.at);
}
function chatPost(r, from, body, res, who) {
  if (!r.assignedWorkerId) return fail(res, 400, 'تبدأ الدردشة بعد قبول فني');
  const text = String((body && body.text) || '').trim().slice(0, 500);
  let photo = null;
  if (body && body.photo) {
    const mt = String(body.photo).match(/^data:image\/(jpeg|png);base64,(.+)$/); if (!mt) return fail(res, 400, 'صورة غير صالحة');
    const buf = Buffer.from(mt[2], 'base64'); if (buf.length > 900 * 1024) return fail(res, 413, 'الصورة كبيرة');
    photo = `cp-${r.id}-${Date.now().toString(36)}.${mt[1] === 'png' ? 'png' : 'jpg'}`; fs.writeFileSync(path.join(dataDir('chat'), photo), buf);
  }
  if (!text && !photo) return fail(res, 400, 'الرسالة فارغة');
  r.chat = r.chat || []; const last = r.chat[r.chat.length - 1];
  if (last && last.from === from && Date.now() - last.at < 700) return fail(res, 429, 'مهلاً قليلاً');
  const msg = { id: store.id('m'), from, text, at: Date.now(), ...(photo ? { photo } : {}), ...(who ? { by: String(who).slice(0, 40) } : {}) }; r.chat.push(msg); if (r.chat.length > 300) r.chat.shift(); store.save();
  const w = db().workers[r.assignedWorkerId];
  const payload = { requestId: r.id, msg };
  rt.emit(r.customerId, 'chat', payload); if (w && w.userId) rt.emit(w.userId, 'chat', payload);
  const note = text ? text.slice(0, 100) : 'أرسل صورة';
  const to = from === 'admin' ? [[r.customerId, 'رسالة من الإدارة'], [w && w.userId, 'رسالة من الإدارة']] : from === 'customer' ? [[w && w.userId, 'رسالة من العميل']] : [[r.customerId, `رسالة من ${w ? w.name : 'الفني'}`]];
  for (const [uid, title] of to) if (uid) ping(uid, { title, body: note, data: { type: 'chat', id: r.id }, tag: 'chat-' + r.id, urgent: true });
  return send(res, 200, { ok: true, msg });
}
// ---------- ملف المشكلة ----------
const dmx = require('./lib/dm');
const ownerUsers = () => staffUsers().filter((u) => (identityFor(String(u.email).toLowerCase()) || {}).role === 'owner');
const casePush = (uids, msg, rid) => { for (const id of new Set(uids.filter(Boolean))) ping(id, { ...msg, data: { type: 'case', id: rid }, tag: 'case-' + rid }); };
const ticketRow = (t) => { const q = db().requests[t.requestId]; return { ...tickets.row(t), visits: q ? casefile.chainOf(casefile.rootOf(q)).filter((x) => x.assignedWorkerId).length : 0, escalatedAt: t.escalatedAt || null }; };
// عند كل انتقال: من بيده الملف يُنبَّه ليتصرف، والبقية ليعلموا
const STAGE_AR = { open_supervisor: 'عند المحل', open_area: 'عند مشرف الحي', open_admin: 'عند الإدارة', resolved: 'اتُّخذ إجراء', upheld: 'ثبت البلاغ', rejected: 'لم يثبت' };
function stagePush(t, byId) {
  const r = db().requests[t.requestId]; if (!r) return;
  const w = db().workers[t.workerId] || {}; const pt = t.partnerId && (db().partners || {})[t.partnerId];
  const est = w.estId && (db().establishments || {})[w.estId];
  const to = [pt && pt.userId, est && est.userId, ...casefile.areaUsers(pt).map((u) => u.id), ...(['open_admin', 'upheld', 'rejected'].includes(t.status) ? ownerUsers().map((u) => u.id) : [])];
  casePush(to.filter((id) => id !== byId), { title: `شكوى: ${STAGE_AR[t.status] || ''}`, body: `${w.name || 'فني'} · افتح الملف واقرأ المحادثة`, urgent: tickets.OPEN.includes(t.status) }, casefile.rootOf(r).id);
}
// تأخر الدور 15 دقيقة: تذكير لصاحبه وتنبيه لمن فوقه (بلا نقل تلقائي)
function turnNudges() {
  for (const n of require('./lib/nudge').due()) {
    const t = n.ticket; const r = db().requests[t.requestId]; if (!r) continue;
    const pt = t.partnerId && (db().partners || {})[t.partnerId]; const w = db().workers[t.workerId] || {}; const est = w.estId && (db().establishments || {})[w.estId];
    const users = (who) => who === 'shop' ? [pt && pt.userId, est && est.userId] : who === 'area' ? casefile.areaUsers(pt).map((u) => u.id) : ownerUsers().map((u) => u.id);
    const rid = casefile.rootOf(r).id;
    casePush(users(n.holder), { title: 'شكوى تنتظر إجراءك', body: `مرّت ${n.mins} دقيقة وعليك الدور. افتح الملف واختر الحل`, urgent: true }, rid);
    if (n.above && n.above !== n.holder) casePush(users(n.above).filter((id) => !users(n.holder).includes(id)), { title: 'تأخر في شكوى', body: `${STAGE_AR[n.status]} منذ ${n.mins} دقيقة بلا إجراء`, urgent: false }, rid);
  }
}
function caseNotify(c, o, authorId) {
  const t = c.ticket; const w = db().workers[c.current.assignedWorkerId];
  const to = [c.shop && c.shop.userId, ...(t && t.status === 'open_admin' ? ownerUsers().map((u) => u.id) : [])];
  if (!o.note) to.push(c.root.customerId, w && w.userId);
  casePush(to.filter((id) => id !== authorId), { title: o.note ? 'ملاحظة داخلية في ملف' : 'رسالة في ملف المشكلة', body: o.msg.text ? o.msg.text.slice(0, 100) : o.msg.voice ? 'تسجيل صوتي' : 'صورة' }, c.root.id);
  if (!o.note) { const payload = { requestId: o.requestId, msg: o.msg }; rt.emit(c.root.customerId, 'chat', payload); if (w && w.userId) rt.emit(w.userId, 'chat', payload); }
}
function caseReported(r, w, report) {
  const name = casefile.RESULT[report.result];
  ping(r.customerId, { title: 'تقرير الفني جاهز', body: `${w.name}: ${name}. هل انحلت المشكلة؟`, data: { type: 'status', id: r.id }, tag: 'rep-' + r.id, urgent: true });
  if (report.result === 'done') return;
  const chain = casefile.chainOf(casefile.rootOf(r)); const pt = w.partnerId && (db().partners || {})[w.partnerId];
  const to = pt && pt.userId ? [pt.userId] : ownerUsers().map((u) => u.id);
  casePush(to, { title: `تقرير فني: ${name}`, body: `${w.name} · الملف ما زال مفتوحاً` }, chain[0].id);
}
function caseNotSolved(r, o) {
  const t = o.ticket; const w = db().workers[r.assignedWorkerId]; const pt = t.partnerId && (db().partners || {})[t.partnerId];
  const to = [pt && pt.userId, ...(t.status === 'open_admin' ? ownerUsers().map((u) => u.id) : [])];
  casePush(to, { title: 'العميل: ما انحلت', body: `${w ? w.name : 'فني'} · افتح الملف`, urgent: true }, casefile.rootOf(r).id);
  if (w && w.userId) ping(w.userId, { title: 'بلاغ على عمل', body: 'العميل يقول إن المشكلة لم تنحل', data: { type: 'warranty', id: r.id }, tag: 'wr-' + r.id });
}
function serveChatPhoto(res, r, name) {
  if (!r || !(r.chat || []).some((c) => c.photo === name)) { res.writeHead(404); return res.end(); }
  const file = path.join(dataDir('chat'), path.basename(name)); if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': file.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'private, max-age=3600' }); fs.createReadStream(file).pipe(res);
}
// عمولة المنصة: ثابتة لكل طلب مكتمل بمبلغ (COMMISSION_FLAT، الافتراضي 5 ريال). الدفع كاش فتُسجَّل مستحقة على الفني وتُسوّى يدوياً
const COMMISSION_FLAT = () => Number(process.env.COMMISSION_FLAT || 5);
const DUES_LIMIT = () => Number(process.env.DUES_LIMIT || Infinity);   // ملغى منذ 2026-12-10: الإيقاف بعد استحقاق الفاتورة فقط
const duesOf = (w) => (db().commissions || []).filter((c) => c.workerId === w.id && c.status === 'due').reduce((a, c) => a + c.amount, 0);
const duesMsg = (w) => `عليك مستحقات ${duesOf(w)} ريال عمولة${duesOf(w) >= DUES_LIMIT() ? ` (الحد ${DUES_LIMIT()})` : ' مضى موعد فاتورتها'}. حوّلها للإدارة وارفع الإيصال لتعود لاستقبال الطلبات`;
function chargeCommission(r, w) {
  if (!(r.price > 0)) return null;
  const c = (db().commissions = db().commissions || []);
  if (c.some((x) => x.requestId === r.id && x.kind !== 'compensation')) return null;
  const pay = partners.payee(r, w); const pt = pay && pay.p;   // عمولة المحل: صاحب الباركود أو محل العامل (واحد فقط)
  const platform = COMMISSION_FLAT(); const sponsor = pt ? partners.sponsorFlat() : 0;
  const dz = districts.nearest(r); const iv = dz ? investors.forDistrict(dz.id) : null; const investor = iv ? investors.flat() : 0;   // مستثمر الحي إن وُجد
  const e = { id: store.id('c'), at: now(), requestId: r.id, workerId: w.id, price: r.price, platform, sponsor, sponsorId: sponsor ? pt.id : null, investor, investorId: investor ? iv.id : null, amount: platform + sponsor + investor, status: 'due' };
  if (pt && pt.status === 'active') { e.viaShop = pt.id; e.dueAt = e.at + 30 * 86400e3; }   // قرار 2026-12-24: المحل يحصّل بعد كل طلب ويحوّل للمالك شهرياً؛ قرار 2026-12-27: مهلة الفني شهر قبل أن يوقَف استقباله
  c.push(e); if (e.viaShop && pt.userId) ping(pt.userId, { title: `عمولة طلب ${e.amount} ريال تنتظر استلامك`, body: (w.name || 'فنيك') + ' · سجّل استلامها منه بعد أن يسلّمك', data: { type: 'tasks' }, tag: 'cm-' + e.id }); return e;
}

// ───── قروب المشكلة (قانون ٩): مسار واحد لكل الأدوار
function pgOwnerUsers() { return staffUsers().filter((u) => (identityFor(String(u.email).toLowerCase()) || {}).role === 'owner'); }
function pgNotify(g, level, what) {
  try { const n = require('./lib/pgroups').notifyUsers(g, level); const t = require('./lib/pgroups').titleOf(g); const U = n.users.map((id) => db().users[id]).filter(Boolean).concat(n.owner ? pgOwnerUsers() : []); for (const u of U) push.send(u, { title: what, body: t, data: { type: 'pgroup', id: g.id }, tag: 'pg' + g.id }).catch((e) => logErr(e)); } catch (e) { logErr(e); }
}
function pgHandle(req, res, m, sub, v, body, cards) {
  const PG = require('./lib/pgroups'); let mm;
  if (!sub && m === 'GET') return send(res, 200, { items: PG.list(v), types: PG.TYPES[v.role] || null });
  if (!sub && m === 'POST') {
    if (!['worker', 'shop'].includes(v.role)) return fail(res, 403, 'غير مسموح');
    const r = PG.create({ reporter: v.role, reporterId: v.id, partnerId: v.partnerId || (db().workers[v.workerId] || {}).partnerId, workerId: v.workerId || null, requestId: body.requestId || null, type: body.type, text: body.text });
    if (!r.ok) return fail(res, 400, r.error); pgNotify(r.group, r.group.level, 'مشكلة جديدة تحتاج قرارك'); return send(res, 200, { ok: true, id: r.group.id });
  }
  mm = sub && sub.match(/^\/([^/]+)(?:\/(msg|act|photo))?$/); if (!mm) return fail(res, 404, 'غير موجود');
  PG.ensureLinked(); const g = PG.all()[mm[1]]; if (!g || !PG.canSee(g, v)) return fail(res, 404, 'غير موجود');
  if (!mm[2] && m === 'GET') return send(res, 200, PG.view(g, v, cards ? cards() : []));
  if (mm[2] === 'photo' && m === 'POST') {
    console.log('pgphoto', v.role, g.kind, String(body.image || '').length);
    if (v.role !== 'customer' || g.kind !== 'ticket') return fail(res, 403, 'غير مسموح');
    const t = (db().tickets || {})[g.ref]; if (!t || !t.photoAsk) return fail(res, 400, 'لم يُطلب منك صور');
    const img = String(body.image || ''); if (!/^data:image\/(jpeg|png);base64,/.test(img) || img.length > 1.5e6) return fail(res, 400, 'الصورة غير صالحة');
    const cu = db().users[v.id]; const c0 = cu && casefile.open(cu, t.requestId, {}); if (c0) casefile.post(c0, { text: 'صورة المشكلة', photo: img });
    t.photoSent = (t.photoSent || []).concat([{ at: Date.now() }]); t.photos = (t.photos || 0) + 1; t.log = t.log || []; t.log.push({ at: Date.now(), by: 'customer', text: 'أرسل العميل صورة المشكلة' });
    store.save(); const pt = (db().partners || {})[t.partnerId]; if (pt && pt.userId) ping(pt.userId, { title: 'وصلتك صورة المشكلة', body: 'افتح الشكوى وقرّر', data: { type: 'warranty', id: t.requestId }, tag: 'ph-' + t.id });
    return send(res, 200, { ok: true });
  }
  if (mm[2] === 'msg' && m === 'POST') { const r = PG.post(g, v, body.text); if (!r.ok) return fail(res, 400, r.error); if (v.role !== 'customer') { if (g.customerId && g.reporter === 'customer') { const cu = db().users[g.customerId]; if (cu) push.send(cu, { title: 'ردّ على بلاغك', body: PG.titleOf(g), data: { type: 'pgroup', id: g.id }, tag: 'pg' + g.id }).catch((e) => logErr(e)); } } else pgNotify(g, PG.levelOf(g) === 'closed' ? 'owner' : PG.levelOf(g), 'رسالة العميل في بلاغه'); if (v.role !== 'customer' && !(g.customerId && g.reporter === 'customer')) pgNotify(g, PG.levelOf(g) === 'closed' ? 'owner' : PG.levelOf(g), 'رسالة في مشكلة'); return send(res, 200, { ok: true }); }
  if (mm[2] === 'act' && m === 'POST') { const r = PG.act(g, v, body.act, body.text); if (!r.ok) return fail(res, 400, r.error); if (r.next) pgNotify(g, r.next, 'صُعِّدت إليك مشكلة'); audit('pgAct', { id: g.id, act: body.act, by: v.role }); return send(res, 200, { ok: true }); }
  return fail(res, 404, 'غير موجود');
}
function ping(userId, msg) { const u = userId && db().users[userId]; if (u) push.send(u, msg).catch((e) => logErr(e)); }
const problems = require('./lib/problems');
const eye = require('./lib/eye'); const eyeHits = {};
problems.init(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), (msg) => {
  for (const u of staffUsers()) { const w = identityFor(String(u.email).toLowerCase()); if (w && w.role === 'owner') ping(u.id, { ...msg, data: { type: 'alerts' }, tag: 'problem', urgent: true }); }
});
devdiag.onEvent(problems.event);
eye.init(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), (u, r) => { if (u && u.emailVerified && OWNER_EMAILS().includes(String(u.email || '').toLowerCase())) return; problems.crash('ضغطات متكررة بلا استجابة', `${(u && u.name) || 'زائر'}: زر «${r.n}» في شاشة «${r.s || '؟'}» ضُغط ٣ مرات في ١٠ ثوانٍ`, 'العين'); });
try { require('./lib/outbox').clearHeld(); } catch (e) { console.error('clearHeld', e.message); }
try { network.settle(); } catch (e) { console.error('settle', e.message); }
// المحل لم يعترض 3 أيام بعد تسجيل الصرف: تُعتبر وصلت (قرار المالك 2026-12-12)؛ «لم تصلني» تبقى متاحة قبلها
setInterval(() => { try { if (require('./lib/invoices').autoAck()) store.save(); } catch (e) { logErr(e); } }, 10 * 60e3).unref();
setInterval(() => { try { require('./lib/convert').tidyInvites(); } catch (e) { console.error('tidy', e.message); } }, 10 * 60e3).unref();   // بعد كل اعتماد: لا دعوات متبقية ولا رحلة ثانية
setInterval(() => { try { if (problems.stalled(Object.values(db().invites || {}))) store.save(); } catch (e) { logErr(e); } }, 60e3).unref();
const chase = require('./lib/chase');
const userByEmail = (em) => { em = String(em || '').toLowerCase(); return em ? Object.values(db().users).find((u) => u.emailVerified && String(u.email || '').toLowerCase() === em) || null : null; };
// نقل مسؤولية مشرف (أو أكثر) إلى آخر في كل الطلبات: محلاته التي أضافها، ودعواته المعلّقة، وأحياؤه
function replaceSupervisors(oldUids, toId, by) {
  const d = db(); const toEntry = Object.entries(d.staff || {}).find(([h, x]) => h.startsWith(toId) && x.role === 'area' && !x.test); if (!toEntry) return null;
  const olds = Object.entries(d.staff || {}).filter(([h, x]) => ['area', 'support'].includes(x.role) && !h.startsWith(toId) && oldUids.some((uid) => { const u = d.users[uid]; return u && String(u.email || '').toLowerCase() === String(x.email || '').toLowerCase(); }));
  let shops = 0; let invs = 0; let dists = 0;
  for (const [h, x] of olds) {
    const id = h.slice(0, 10);
    for (const sh of Object.values(d.shops || {})) if (sh.supervisorId === id) { sh.supervisorId = toId; shops++; }
    for (const i of Object.values(d.invites || {})) if (i.by && i.by.type === 'supervisor' && i.by.id === id) { i.by = { ...i.by, id: toId, name: toEntry[1].name }; invs++; }
    for (const z of x.districts || []) if (!(toEntry[1].districts || []).includes(z)) { toEntry[1].districts = [...(toEntry[1].districts || []), z]; dists++; }
    x.districts = [];
  }
  audit('replaceSupervisor', { from: olds.map(([, x]) => x.name), to: toEntry[1].name, shops, invites: invs, districts: dists, by: 'المالك (ملاحقة)' }); store.save();
  return { shops, invites: invs, districts: dists };
}
const chaseFx = {
  send: (uid, msg) => { rt.emit(uid, 'chase', { id: msg.data.id }); ping(uid, msg); },
  dismiss: (uid, id) => rt.emit(uid, 'chaseEnd', { id }),
  owners: () => staffUsers().filter((u) => { const w = identityFor(String(u.email).toLowerCase()); return w && w.role === 'owner'; }),
  userByEmail,
  shopWeb: (pt, title, body) => { shopnotify.toShop(pt, title, body).catch(() => {}); },
  event: (r, type, text, by) => { engine.event(r, type, text, by); pushRequest(r); },
  customer: (r, title, body) => ping(r.customerId, { title, body, data: { type: 'status', id: r.id }, tag: 'st-' + r.id }),
  setStatus: (r, to) => {
    if (to !== 'enroute' || r.status !== 'assigned') return r.status === 'enroute' ? null : 'حالة الطلب تغيّرت';
    const w = db().workers[r.assignedWorkerId] || {};
    r.status = 'enroute'; r.enrouteAt = now(); engine.event(r, 'enroute', 'الفني في الطريق'); store.save(); pushRequest(r);
    ping(r.customerId, { title: 'الفني في الطريق إليك', body: w.name || '', data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
    if (w.userId) rt.emit(w.userId, 'assigned', { id: r.id });
    return null;
  },
  subs: (r) => engine.nearbyWorkers(r.craft, r, cfg.directRadiusKm, r.test).filter((x) => !(x.d > Number(process.env.SUB_KM || 30))).map((x) => x.w)   // البديل يصل فعلاً (قرار 2026-12-10)
    .filter((x) => x.id !== r.assignedWorkerId && x.userId && !(r.dropped || []).some((y) => y.workerId === x.id) && !isBusy(x)).slice(0, 5).map((x) => x.id),
  assignTo: (r, nw, by) => {
    if (!['assigned', 'enroute'].includes(r.status)) return 'الطلب لم يعد بانتظار فني';
    const old = db().workers[r.assignedWorkerId];
    r.dropped = [...(r.dropped || []), { workerId: r.assignedWorkerId, at: now(), by }];
    r.assignedWorkerId = nw.id; r.status = 'assigned'; r.assignedAt = now(); r.promiseAt = now() + (r.etaMin || 30) * 60000; delete r.chaseQuietUntil;
    engine.event(r, 'assigned', `أرسل ${by} ${nw.name} بدل ${old ? old.name : 'الفني'}`); store.save(); pushRequest(r);
    if (old && old.userId) { rt.emit(old.userId, 'requestClosed', { id: r.id }); ping(old.userId, { title: 'سُحب منك الطلب', body: 'تأخرت عن العميل فأُرسل فني آخر', data: { type: 'request', id: r.id }, tag: 'req-' + r.id }); }
    if (nw.userId) { rt.emit(nw.userId, 'assigned', { id: r.id }); ping(nw.userId, { title: 'تم اختيارك!', body: /^النظام/.test(by) ? 'قبلت الطلب البديل. افتحه وتوجّه للعميل الآن' : 'محلك أرسلك لعميل ينتظر. افتح الطلب وتوجّه إليه', data: { type: 'assigned', id: r.id }, tag: 'req-' + r.id, urgent: true }); }
    ping(r.customerId, { title: 'أرسلنا لك فنياً آخر', body: `${nw.name} في طريقه إليك`, data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
    return null;
  },
  closeReq: (r, by, who) => {
    if (['done', 'cancelled'].includes(r.status)) return;
    const w = db().workers[r.assignedWorkerId];
    r.status = 'cancelled'; r.cancelReason = 'chase'; r.cancelledAt = now(); r.closedBy = who || { side: /مشرف/.test(by) ? 'a' : /محل/.test(by) ? 's' : 'm', name: by, role: by }; engine.event(r, 'cancelled', `أغلق ${by} الطلب لتعذّر وصول فني`, r.closedBy); audit('requestClose', { request: r.id, by }); store.save(); pushRequest(r);
    if (w && w.userId) rt.emit(w.userId, 'requestClosed', { id: r.id });
    ping(r.customerId, { title: 'نعتذر منك', body: 'تعذّر وصول فني هذه المرة. يمكنك إعادة الطلب في أي وقت', data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
  },
  replaceSupervisors,
};
setInterval(() => { try { chase.tick(chaseFx); } catch (e) { logErr(e); } }, 30e3).unref();
// دورة طلب الضمان: عند حلول موعد الزيارة المحجوزة يصل الفني التنبيه وتبدأ الملاحقة، ويرى العميل التتبع
setInterval(() => { try { tickets.dueScheduled().forEach((j) => { pushRequest(j); ping(j.customerId, { title: 'حان موعد الزيارة الثانية', body: 'هل أنت بالانتظار؟ افتح الطلب وأكّد ليتحرك الفني', data: { type: 'request', id: j.id }, tag: 'wv-' + j.id, urgent: true, fullScreen: true }); const org = db().requests[j.warrantyOf]; const pt = (db().workers[j.assignedWorkerId] || {}).partnerId; const pp = pt && (db().partners || {})[pt]; if (pp && pp.userId) ping(pp.userId, { title: 'حان موعد الضمان', body: 'بانتظار تأكيد العميل أنه بالانتظار', data: { type: 'warranty', id: (org || j).id }, tag: 'wd-' + j.id }); }); } catch (e) { logErr(e); } }, 5e3).unref();
// «السكرتير» يلاحق كل صاحب دور بأهم مهمة عنده حتى يؤديها: الإدارة (التذكير فقط، فأول إشعار من actionsTick) والمحل والفني
function secretaryRecipients() {
  const T = require('./lib/tasks'); const out = [];
  for (const u of staffUsers()) {
    const who = identityFor(String(u.email).toLowerCase()); if (!who || !['owner', 'area'].includes(who.role)) continue;
    out.push({ key: `ru:${u.id}`, userId: u.id, type: 'actions', items: () => T.recruitFor({ ...who }) });   // ملاحقة التوظيف: إشعار عن أهم فجوة توظيف مهما كانت مهامه الأخرى
    out.push({ key: `u:${u.id}`, userId: u.id, type: 'actions', silentFirst: true, items: () => T.list({ ...who, cap: 2 }, { inScope, userInScope }, { can: (mt, pt) => roleAllows(who.role, mt, pt), expansionInvite }).items });
  }
  for (const pt of Object.values(db().partners || {})) if (!pt.test && pt.status === 'active' && pt.userId) out.push({ key: `rp:${pt.id}`, userId: pt.userId, type: 'secretary', items: () => T.recruitShop(pt) });
  for (const pt of Object.values(db().partners || {})) if (!pt.test && pt.status === 'active' && pt.userId) out.push({ key: `p:${pt.id}`, userId: pt.userId, type: 'secretary', items: () => T.forShop(pt) });
  for (const w of Object.values(db().workers)) if (!w.test && w.userId && !w.suspendedAt) out.push({ key: `w:${w.id}`, userId: w.userId, type: 'secretary', items: () => T.forWorker(w) });
  return out;
}
if (process.env.SECRETARY !== '0') setInterval(() => { try { require('./lib/secretary').tick(secretaryRecipients(), ping); } catch (e) { logErr(e); } }, 5 * 60e3).unref();
const staffUsers = () => Object.values(db().users).filter((u) => u.emailVerified && u.email && identityFor(String(u.email).toLowerCase()));
const CRAFT_AR = { ac: 'مكيفات', plumbing: 'سباكة', electric: 'كهرباء', paint: 'دهان', carpentry: 'نجارة', other: 'أخرى' };
function notifyWorkers(r) {
  for (const id of r.notified || []) {
    const w = db().workers[id]; if (!w || !w.userId) continue;
    const c = openCard(r, w); rt.emit(w.userId, 'newRequest', c);
    ping(w.userId, { title: `طلب جديد: ${CRAFT_AR[r.craft] || r.craft}`, body: `على بعد ${c.distanceKm} كم${r.desc ? ' — ' + String(r.desc).slice(0, 60) : ''}`, data: { type: 'newRequest', id: r.id }, tag: 'req-' + r.id, urgent: true });
  }
}
// ── القرار بضغطة من السكرتير (أمر المالك 2026-12-10: الأفعال قبل الأقوال، والاتصال بعد الحل)
const ACTIVE_ST = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working'];
const isBusy = (w) => Object.values(db().requests).some((x) => x.assignedWorkerId === w.id && ACTIVE_ST.includes(x.status));
/** يُسند طلباً ينتظر إلى فني متاح بالسعر المتفق عليه، ويُبلَّغ العميل بالاعتذار والاسم (الفعل أولاً ثم الإبلاغ آلياً) */
function sendWorker(r, w, who) {
  if (!['open', 'searching', 'waiting'].includes(r.status) || r.assignedWorkerId) return 'الطلب لم يعد ينتظر فنياً';
  if (!(Number(r.price) > 0)) return 'لا سعر متفق عليه بعد: نبّه الفني ليقدّم عرضه';
  if (!w || !w.verified || w.suspendedAt || w.hold || w.craft !== r.craft) return 'الفني غير متاح';
  if (isBusy(w)) return `${w.name} في طلب آخر الآن`;
  r.assignedWorkerId = w.id; r.status = 'assigned'; r.assignedAt = now(); r.promiseAt = now() + (r.etaMin || 30) * 60000; delete r.chaseQuietUntil; delete r.chase;
  r.arrivalCode = r.arrivalCode || String(1000 + require('crypto').randomInt(9000));
  (r.referrals || []).forEach((id) => { const x = db().referrals[id]; if (x && x.status === 'sent') x.status = 'expired'; });
  engine.event(r, 'assigned', `أرسل ${who.name} (${who.role}) ${w.name} للعميل بالسعر المتفق عليه ${r.price} ريال`, who); store.save(); pushRequest(r);
  if (w.userId) { rt.emit(w.userId, 'assigned', { id: r.id }); ping(w.userId, { title: 'أُرسلت لعميل ينتظر', body: `${who.role} أرسلك. افتح الطلب وتوجّه إليه الآن`, data: { type: 'assigned', id: r.id }, tag: 'req-' + r.id, urgent: true }); }
  closeForWorkers(r, w.id);
  ping(r.customerId, { title: 'نعتذر عن التأخير، أرسلنا لك فنياً', body: `${w.name} في طريقه إليك`, data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
  return null;
}
/** ينبّه فنياً ليقدّم عرضه لطلب ينتظر بلا سعر متفق عليه */
function nudgeWorker(r, w, who) {
  if (!['open', 'searching', 'waiting'].includes(r.status) || r.assignedWorkerId) return 'الطلب لم يعد ينتظر فنياً';
  if (!w || !w.verified || w.suspendedAt || w.hold || w.craft !== r.craft || !w.userId) return 'الفني غير متاح';
  r.notified = [...new Set([...(r.notified || []), w.id])];
  if (r.status !== 'open') { r.status = 'open'; r.path = 'direct'; r.deadline = Math.max(r.deadline || 0, now() + cfg.requestMinutes * 60000); }
  engine.event(r, 'direct', `نبّه ${who.name} (${who.role}) ${w.name} ليقدّم عرضه`, who); store.save(); pushRequest(r);
  const c = openCard(r, w); rt.emit(w.userId, 'newRequest', c);
  ping(w.userId, { title: `عميل ينتظر ${CRAFT_AR[r.craft] || r.craft}`, body: `${who.role} يطلب عرضك الآن · على ${c.distanceKm} كم`, data: { type: 'newRequest', id: r.id }, tag: 'req-' + r.id, urgent: true });
  return null;
}
/** «جمّد حتى يبرر»: يتوقف استقباله للطلبات (لا إيقاف حساب) حتى يكتب سببه ويقرّر من جمّده */
function holdWorker(r, w, who) {
  if (!w) return 'الفني غير موجود';
  if (w.hold && !w.hold.released) return `${w.name} مجمّد من قبل`;
  w.hold = { request: r.id, by: who, at: now() }; w.online = false;
  engine.event(r, 'frozen', `جمّد ${who.name} (${who.role}) ${w.name} حتى يبرر تأخره`, who); store.save(); pushRequest(r);
  if (w.userId) ping(w.userId, { title: 'توقف استقبالك للطلبات', body: 'اكتب سبب تأخرك من سكرتيرك ليُعاد تشغيلك', data: { type: 'secretary' }, tag: 'hold-' + w.id, urgent: true });
  return null;
}
/** قرار من جمّد بعد المبرر: resume يعيده، keep يبقيه، send يعيده ويرسله للطلب */
function releaseWorker(w, how, who) {
  if (!w || !w.hold) return 'الفني غير مجمّد';
  const r = db().requests[w.hold.request];
  if (how === 'keep') { w.hold.kept = { at: now(), by: who }; if (r) engine.event(r, 'frozen', `أبقى ${who.name} (${who.role}) ${w.name} مجمّداً بعد مبرره`, who); store.save(); return null; }
  delete w.hold;
  if (r) engine.event(r, 'frozen', `أعاد ${who.name} (${who.role}) ${w.name} للعمل بعد مبرره`, who);
  if (w.userId) ping(w.userId, { title: 'عاد استقبالك للطلبات', body: 'قُبل مبررك؛ شغّل الاستقبال', data: { type: 'secretary' }, tag: 'hold-' + w.id });
  store.save();
  if (how === 'send' && r) return sendWorker(r, w, who);
  return null;
}
const adminWho = (req) => adminBy(req);
const shopWho = (pt) => ({ side: 's', name: pt.name || 'المحل', role: 'المحل' });

/** «أعد طلبه بأولوية»: الطلب الملغى بسببنا يعود للبحث، وأول ما يُعرض عليه أقرب الفنيين، ويُبلَّغ العميل */
async function reviveReq(r, who) {
  if (!['cancelled', 'expired'].includes(r.status)) return { ok: false, error: 'الطلب ليس ملغى' };
  if (r.cancelReason === 'customer') return { ok: false, error: 'ألغاه العميل بنفسه' };
  Object.assign(r, { status: 'searching', priority: true, revivedAt: now(), deadline: now() + 60 * 60000, assignedWorkerId: null, offers: [] });
  delete r.cancelReason; delete r.cancelledAt; delete r.closedBy; delete r.closeNote; delete r.followed;
  engine.event(r, 'revived', `أعاد ${who.name} الطلب للبحث بأولوية`, who);
  await engine.dispatch(r); store.save(); pushRequest(r);
  ping(r.customerId, { title: 'أعدنا طلبك بأولوية', body: 'نعتذر عن التأخير. نبحث لك الآن عن أقرب فني', data: { type: 'request', id: r.id }, tag: 'req-' + r.id });
  return { ok: true, status: r.status };
}

function closeForWorkers(r, exceptWorkerId) {
  for (const id of r.notified || []) { const w = db().workers[id]; if (w && w.userId && id !== exceptWorkerId) rt.emit(w.userId, 'requestClosed', { id: r.id }); }
}
let lastStaff = '';
function staffTick() {
  const sUsers = staffUsers().filter((u) => (u.devices || []).length);
  if (!rt.counts().staff && !sUsers.length) return;
  const alertPinged = new Set();
  const a = alerts.compute().filter((x) => x.sev !== 'info');
  const manual = db().outbox.filter((o) => o.manual && !o.manualSent && db().requests[o.requestId] && ['searching', 'open'].includes(db().requests[o.requestId].status) && !db().requests[o.requestId].test).length;
  const quiet = alerts.compute().filter((x) => x.sev === 'info' && x.kind === 'recruit');   // تغطية جزئية: دفع هادئ لا عاجل
  const js = JSON.stringify({ n: a.map((x) => x.key), manual, q: quiet.map((x) => x.key) });
  if (js !== lastStaff) {
    const first = !lastStaff; const prev = lastStaff ? JSON.parse(lastStaff) : { n: [], manual: 0, q: [] }; lastStaff = js;
    const fresh = a.filter((x) => !prev.n.includes(x.key)).map((x) => ({ title: x.title, sev: x.sev }));
    rt.emitStaff('alerts', { alerts: a.length, manualPending: manual, fresh });
    if (!first) {
      const msg = fresh.length ? fresh[0].title : (manual > prev.manual ? `${manual} رسالة واتساب بانتظار إرسالك` : null);
      if (msg) for (const u of sUsers) { alertPinged.add(u.id); ping(u.id, { title: 'تنبيه من معلم', body: msg, data: { type: 'alerts' }, tag: 'staff', urgent: true, badge: actTotal(u) }); }
      const freshQ = quiet.filter((x) => !(prev.q || []).includes(x.key));
      if (!msg && freshQ.length) for (const u of sUsers) ping(u.id, { title: 'طلب في منطقة بتغطية جزئية', body: freshQ[0].title, data: { type: 'alerts' }, tag: 'staff-recruit', urgent: false });
    }
  }
  actionsTick(sUsers, alertPinged);
  supervisorTick(sUsers);
}
function supervisorTick(sUsers) {
  const owners = sUsers.filter((u) => { const w = identityFor(String(u.email).toLowerCase()); return w && w.role === 'owner'; });
  let changed = false;
  for (const x of network.supervisorSteps()) {
    const k = x.linked ? 'linked' : x.late ? 'late' : x.opened ? 'open' : null; if (!k) continue;
    x.inv.pushed = x.inv.pushed || {}; if (x.inv.pushed[k]) continue;
    x.inv.pushed[k] = now(); changed = true;
    const title = { linked: 'ارتبط المشرف ✓', late: 'مشرف تأخر يومين', open: 'مشرف فتح رابطه' }[k];
    for (const u of owners) ping(u.id, { title, body: [x.inv.name, x.where].filter(Boolean).join(' · '), data: { type: 'alerts' }, tag: `sup-${x.inv.id}` });
  }
  if (changed) store.save();
}
// «اليوم» تدفع للموظف بهدوء: إجراء جديد ← إشعار واحد (لا أكثر من مرة كل 10 دقائق إلا للحرج)، ورقم الأيقونة = مجموع ما ينتظره.
// ما نُفّذ ينقص الرقم بصمت. لا واتساب ولا رسائل لأحد غير الموظف نفسه.
const actSeen = new Map();
// بطاقات سطورها أسماء أشخاص/بنود ثابتة، فظهور اسم جديد = بند جديد (لا تُدخل بطاقات سطورها دقائق أو أعداد)
const NAMED_CARDS = new Set(['services', 'identities', 'newworker', 'workers', 'noshop', 'est_wait', 'vehicles', 'shops', 'sup_wait', 'nominees', 'support', 'tickets', 'orphans']);
const actTotal = (u) => { const who = identityFor(String(u.email).toLowerCase()); return who ? actions.compute(who, { inScope, userInScope }).total : 0; };
function actionsTick(sUsers, alertPinged) {
  // «السكرتير» (2026-12-10): الإشعار يتبع مهام السكرتير لا بطاقات «اليوم»، فلا يصل المالكَ ما لم يصعد إليه في السلّم بعد.
  // الجديد = مهمة لم تكن؛ أول قراءة بعد الإقلاع بلا إزعاج؛ غير العاجل لا يتكرر قبل 10 دقائق، والمعلّق لا يضيع.
  for (const u of sUsers) {
    const who = identityFor(String(u.email).toLowerCase()); if (!who) continue;
    let items = [];
    try { items = ['owner', 'area'].includes(who.role) ? require('./lib/tasks').list({ ...who, cap: 2 }, { inScope, userInScope }, { can: (mt, pt) => roleAllows(who.role, mt, pt), expansionInvite }).items : []; } catch (e) { logErr(e); continue; }
    const ids = items.map((t) => t.id);
    const prev = actSeen.get(u.id);
    const rec = { total: items.length, ids, pushedAt: prev ? prev.pushedAt : 0, pend: new Set(prev ? prev.pend : []) };
    actSeen.set(u.id, rec);
    if (!prev) continue;
    for (const id of ids) if (!prev.ids.includes(id)) rec.pend.add(id);
    for (const id of [...rec.pend]) if (!ids.includes(id)) rec.pend.delete(id);
    const fresh = items.filter((t) => rec.pend.has(t.id));
    const critical = fresh.some((t) => t.sev === 'critical');
    let notified = alertPinged.has(u.id);
    if (notified) rec.pend.clear();
    if (fresh.length && !notified && (critical || now() - prev.pushedAt > 10 * 60e3)) {
      rec.pushedAt = now(); notified = true; rec.pend.clear();
      const top = fresh[0];
      ping(u.id, { title: `السكرتير: ${top.what}`.slice(0, 110), body: String(top.todo || '').slice(0, 180), data: { type: 'actions' }, tag: 'actions', urgent: critical, badge: items.length });
    }
    if (!notified && items.length !== prev.total) ping(u.id, { badgeOnly: true, badge: items.length, title: '', body: '', data: { type: 'badge' }, tag: 'badge' });
  }
}
function rtSweep() {
  for (const r of Object.values(db().requests)) if (['searching', 'waiting', 'open', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)) pushRequest(r);
  staffTick();
  shopnotify.run(ping).catch(logErr);
  try { turnNudges(); } catch (e) { logErr(e); }
  try {   // سؤال الرضا آلياً مرة واحدة بدل بطاقة «اتصل واسأل» (نقد 2026-12-10)
    for (const r of Object.values(db().requests)) {
      if (r.test || r.satPinged || r.satisfaction || r.review) continue;
      const unrated = r.status === 'done' && r.doneAt && now() - r.doneAt > 24 * 3600e3 && now() - r.doneAt < 7 * 24 * 3600e3;
      if (!unrated && !satx.askable(r)) continue;
      r.satPinged = now(); ping(r.customerId, { title: unrated ? 'كيف كان الفني؟' : 'هل أنت راضٍ عن إنهاء طلبك؟', body: 'ضغطة واحدة تساعدنا نخدمك أفضل', data: { type: 'request', id: r.id }, tag: 'sat-' + r.id });
    }
  } catch (e) { logErr(e); }
  try {   // طمأنة العميل المنتظر بلا فني بعد ساعتين، مرة واحدة (نقد السكرتير 2026-12-11)
    for (const r of Object.values(db().requests)) {
      if (r.test || r.internal || r.reassuredAt || r.assignedWorkerId || !['searching', 'open', 'waiting'].includes(r.status) || now() - (r.createdAt || now()) < 2 * 3600e3) continue;
      r.reassuredAt = now(); ping(r.customerId, { title: 'ما زلنا نبحث لك عن فني', body: 'وسّعنا البحث لمحلات أكثر، ونخبرك فور قبول فني لطلبك', data: { type: 'request', id: r.id }, tag: 'wait-' + r.id });
    }
  } catch (e) { logErr(e); }
  try { for (const r of Object.values(db().requests)) if (r.test && ['searching', 'open', 'waiting'].includes(r.status) && now() - (r.createdAt || 0) > 24 * 3600e3) { r.status = 'cancelled'; r.cancelReason = 'test_expired'; r.cancelledAt = now(); } } catch (e) { logErr(e); }
  try { collection.tick(ping, () => staffUsers().filter((u) => (identityFor(String(u.email).toLowerCase()) || {}).role === 'owner')); } catch (e) { logErr(e); }
  network.sweep(); network.restore();
  for (const r of casefile.due()) ping(r.customerId, { title: 'هل انحلت المشكلة؟', body: 'جوابك يغلق الملف أو يفتح شكوى', data: { type: 'status', id: r.id }, tag: 'rep-' + r.id });
}

// الكشف المجاني بالسيارة: من عنده سيارة بلا سجل (قديم) يبقى، ومن سجّل سيارته تلزمه موافقة الإدارة
const vehicleOk = (w) => !!w.hasCar && (!w.vehicle || w.vehicle.status === 'verified');
const imgData = (v, max) => { const mt = String(v || '').match(/^data:image\/(jpeg|png);base64,(.+)$/); if (!mt) return null; const buf = Buffer.from(mt[2], 'base64'); return buf.length > max ? { big: true } : { ext: mt[1] === 'png' ? 'png' : 'jpg', buf }; };
const rmFile = (sub, name) => { try { if (name) fs.unlinkSync(path.join(dataDir(sub), path.basename(String(name)))); } catch (_) {} };
const dataDir = (sub) => { const d = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), sub); fs.mkdirSync(d, { recursive: true }); return d; };
// تقييمات الفني الظاهرة للجميع: آخر 30، باسم العميل الأول فقط، مع رد الفني إن وُجد
function reviewsOf(w, limit = 30) {
  return Object.values(db().requests).filter((r) => r.assignedWorkerId === w.id && r.review && !!r.test === !!w.test)
    .sort((x, y) => y.review.at - x.review.at).slice(0, limit).map((r) => {
      const c = db().users[r.customerId]; const nm = String((c && c.name) || '').trim().split(/\s+/)[0] || 'عميل';
      return { id: r.id, rating: r.review.workerRating, comment: r.review.comment || '', at: r.review.at, craft: engine.craftName(r.craft), services: ((r.bill && r.bill.items) || []).map((i) => i.name).slice(0, 4), customer: nm, reply: r.review.reply || null };
    });
}
function publicProfile(w) {
  const rs = reviewsOf(w);
  return { id: w.id, name: w.name, craft: w.craft, craftName: engine.craftName(w.craft), photo: w.photo || null, verified: !!w.verified, rating: w.rating || 0, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0,
    since: w.createdAt, shopName: w.nominatedBy ? (db().shops[w.nominatedBy] || {}).name || null : null, freeInspection: !!vehicleOk(w), gallery: w.gallery || [], reviews: rs,
    dist: [5, 4, 3, 2, 1].map((n) => rs.filter((x) => Math.round(x.rating) === n).length), pageUrl: `${cfg.baseUrl}/w/${w.slug}` };
}
function workerSelf(w) {
  const _sp = w.partnerId && (db().partners || {})[w.partnerId];
  return { idStatus: w.idStatus || 'none', idNote: w.idNote || null, disabledServices: w.disabledServices || [], paused: !!w.paused, duesLimit: Number.isFinite(DUES_LIMIT()) ? DUES_LIMIT() : null, lang: w.lang || 'ar', collection: collection.stageOf(w), commissionDue: ((db().commissions || []).filter((c) => c.workerId === w.id && c.status === 'due').reduce((a, c) => a + c.amount, 0)), needsSponsor: sponsorRequired() && !partners.hasSponsor(w), estName: w.estId && network.ests()[w.estId] ? network.ests()[w.estId].name : null, paymentPending: require('./lib/finance').pendingOf(w.id), sponsorName: _sp ? _sp.name : (w.sponsor ? w.sponsor.name : null), sponsorLinked: !!_sp, hasCar: !!w.hasCar, prices: w.prices || {}, lat: w.lat ?? null, lng: w.lng ?? null, id: w.id, name: w.name, craft: w.craft, online: !!w.online, verified: !!w.verified, suspended: !!w.suspendedAt, claimed: !!w.claimed, slug: w.slug,
    rating: w.rating || 0, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0, photo: w.photo || null, shopName: w.nominatedBy ? (db().shops[w.nominatedBy] || {}).name : null,
    pageUrl: `${cfg.baseUrl}/w/${w.slug}`, lat: w.lat, lng: w.lng, shop: partners.shopCard(w), shopRejected: !!((w.rejectedBy || []).length && !w.partnerId && !w.verified),
    myServices: w.myServices || [], serviceOrder: w.serviceOrder || [], radiusKm: w.radiusKm || null, gallery: w.gallery || [],
    vehicle: w.vehicle ? { type: w.vehicle.type, color: w.vehicle.color, plate: w.vehicle.plate, status: w.vehicle.status, note: w.vehicle.note || null, hasImage: !!w.vehicle.image } : null, hasCarOk: vehicleOk(w) };
}

async function worker(req, res, url, body, user) {
  const p = url.pathname; const m = req.method;
  let w = Object.values(db().workers).find((x) => x.userId === user.id);

  if (p === '/api/worker/identity' && m === 'POST') {
    if (!w) return fail(res, 404, 'أكمل ملفك أولاً');
    const mt = String(body.image || '').match(/^data:image\/(jpeg|png);base64,(.+)$/); if (!mt) return fail(res, 400, 'صورة غير صالحة');
    const buf = Buffer.from(mt[2], 'base64'); if (buf.length > 1500 * 1024) return fail(res, 413, 'الصورة كبيرة، صغّرها');
    const dir = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'ids'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(dir, `${w.id}.${mt[1] === 'png' ? 'png' : 'jpg'}`), buf, { mode: 0o600 });
    w.idFile = `${w.id}.${mt[1] === 'png' ? 'png' : 'jpg'}`; w.idStatus = 'pending'; w.idAt = now(); w.idNote = null; (user.uploads = user.uploads || []).push({ kind: 'id', bytes: buf.length, at: now(), file: w.idFile }); store.save();
    return send(res, 200, { ok: true, idStatus: 'pending' });
  }
  if (p === '/api/worker/services' && m === 'POST') {
    if (!w) return fail(res, 404, 'أكمل ملفك أولاً');
    const off = Array.isArray(body.disabled) ? body.disabled.map(String).filter((id) => svcOf(w.craft, id)) : [];
    w.disabledServices = [...new Set(off)]; store.save(); return send(res, 200, { ok: true, disabled: w.disabledServices });
  }
  if (p === '/api/worker/photo' && m === 'POST') {
    if (!w) return fail(res, 404, 'أكمل ملفك أولاً');
    if (body.remove === true) { w.photo = null; if (user.photo) user.photo = null; store.save(); return send(res, 200, { photo: null }); }
    const mt = String(body.image || '').match(/^data:image\/(jpeg|png);base64,(.+)$/);
    if (!mt) return fail(res, 400, 'صورة غير صالحة');
    const buf = Buffer.from(mt[2], 'base64');
    if (buf.length > 600 * 1024) return fail(res, 413, 'الصورة كبيرة');
    const dir = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'photos');
    fs.mkdirSync(dir, { recursive: true });
    const name = `${w.id}-${Date.now().toString(36)}.${mt[1] === 'png' ? 'png' : 'jpg'}`;
    fs.writeFileSync(path.join(dir, name), buf);
    w.photo = `/photos/${name}`; (user.uploads = user.uploads || []).push({ kind: 'photo', bytes: buf.length, at: now(), file: name }); store.save();
    return send(res, 200, { photo: w.photo, bytes: buf.length });
  }
  if (p === '/api/worker/claim' && m === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const target = code && Object.values(db().workers).find((x) => x.inviteCode === code && !x.claimed);
    if (!target) return fail(res, 404, 'رمز الدعوة غير صحيح أو مستخدم');
    if (w && w.id !== target.id) return fail(res, 400, 'لديك ملف فني بالفعل');
    target.claimed = true; target.userId = user.id; user.role = 'worker'; user.name = user.name || target.name;
    if (!user.phone) user.phone = target.phone;
    store.save(); return send(res, 200, { worker: workerSelf(target) });
  }
  if (p === '/api/worker/profile' && m === 'POST') {
    if (!craftOk(body.craft) || !String(body.name || '').trim()) return fail(res, 400, 'الاسم والحرفة مطلوبان');
    if (!user.phone) {
      const ph = normPhone(body.phone);
      if (!ph) return send(res, 400, { error: 'أضف رقم جوالك', needsPhone: true });
      user.phone = ph;
    }
    let isNewWorker = false;
    if (!w) {   // شخص واحد لا يقدّم طلبين معلّقين معاً (محل وفني): نصحّح النية بدل أن نكرّره (نقد المالك 2026-12-06)
      const pendShop = Object.values(db().shops).find((x) => x.status === 'pending' && x.source === 'signup' && ((x.userId && x.userId === user.id) || (x.phone && x.phone === user.phone)));
      if (pendShop) return fail(res, 409, `طلب تسجيل محلك «${pendShop.name}» ما زال بانتظار اعتماد الإدارة. بعد اعتماده تواصل معها إن أردت أن تعمل فنياً فيه أيضاً`);
    }
    if (!w) {
      isNewWorker = true;
      w = { id: store.id('w'), userId: user.id, phone: user.phone, slug: slugify(body.name), claimed: true, verified: false, online: false, jobs: 0, rating: 0, ratingCount: 0, createdAt: now() };
      db().workers[w.id] = w;
    }
    if ((sponsorRequired() && !partners.hasSponsor(w)) || body.sponsorName || body.sponsorPhone) {
      // كل فني يحتاج كفيلاً (محل معتمد) يتحمل مسؤولية عمله: إكمال بياناته شرط الظهور وتلقي الطلبات
      const r = partners.linkSponsor(w, body.sponsorName, body.sponsorPhone, normPhone);
      if (!r.ok && !partners.hasSponsor(w)) { if (isNewWorker) delete db().workers[w.id]; return fail(res, 400, r.error); }
    }
    w.name = String(body.name).trim().slice(0, 60); w.craft = body.craft; user.role = 'worker'; user.name = w.name;
    const lat = num(body.lat); const lng = num(body.lng); if (lat != null && lng != null) { w.lat = lat; w.lng = lng; }
    try { partners.autoPlace(w); } catch (e) { logErr(e); }
    store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (!w) return fail(res, 404, 'أكمل ملفك أولاً');

  // «ابنِ فريقك»: الفني يدعو زملاءه إلى محله (قرار المالك 2026-12-14). كل دعوة بيده، ولا إرسال آلي
  if (p.startsWith('/api/worker/team')) {
    if (!w) return fail(res, 404, 'لا ملف فني');
    const by = { type: 'worker', id: w.id, name: w.name };
    const pt = w.partnerId && (db().partners || {})[w.partnerId];
    const ready = !!(pt && pt.status === 'active' && w.verified && !w.partnerRemoved);
    if (p === '/api/worker/team' && m === 'GET') {
      const items = network.listBy(by).filter((i) => i.type === 'worker');
      const t = partners.recruiterTotals(w.id);
      return send(res, 200, { ready, shop: pt ? pt.name : null, items, stats: { invited: items.filter((i) => i.status !== 'new').length, registered: items.filter((i) => i.status === 'linked').length, orders: t.orders, earned: t.total, due: t.due, paid: t.paid }, perOrder: t.perOrder, shopKeeps: partners.sponsorFlat() - t.perOrder });
    }
    if (p === '/api/worker/team/invites' && m === 'GET') return send(res, 200, { items: network.listBy(by).filter((i) => i.type === 'worker') });
    if (p === '/api/worker/team/invites' && m === 'POST') {
      if (!ready) return fail(res, 409, 'تدعو زملاءك بعد أن يقبلك محلك');
      return send(res, 200, network.add('worker', body.items, by, { shopPartnerId: pt.id, recruitedBy: w.id }, normPhone));
    }
    const sm = p.match(/^\/api\/worker\/team\/invites\/([^/]+)\/sent$/);
    if (sm && m === 'POST') return network.sent(sm[1], by, body && body.kind) ? send(res, 200, { ok: true }) : fail(res, 404, 'غير موجود');
  }
  if (p === '/api/worker/service' && m === 'POST') { const r0 = suggestService(w.craft, body, { type: 'worker', id: w.id, name: w.name }); return r0.ok ? send(res, 200, r0) : fail(res, r0.code, r0.error); }
  if (p === '/api/worker/prices' && m === 'POST') {
    // { hasCar?: bool, prices?: {serviceId: number} } — الخدمات من قائمة حرفته فقط، وسعر 5..5000
    if (typeof body.hasCar === 'boolean') w.hasCar = body.hasCar;
    if (Array.isArray(body.disabled)) w.disabledServices = [...new Set(body.disabled.map(String).filter((id) => svcOf(w.craft, id)))];
    if (body.prices && typeof body.prices === 'object') {
      w.prices = w.prices || {};
      for (const [id, v] of Object.entries(body.prices)) { const n = num(v); if (svcOf(w.craft, id) && n != null && n >= 5 && n <= 5000) w.prices[id] = Math.round(n); }
    }
    store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/myservice' && m === 'POST') {
    // خدمات الفني الخاصة: تظهر فوراً في فاتورته بوسم «خدمة خاصة»، بلا انتظار اعتماد (حتى 12)
    w.myServices = w.myServices || [];
    if (body.remove) { w.myServices = w.myServices.filter((x) => x.id !== body.remove); store.save(); return send(res, 200, { worker: workerSelf(w) }); }
    const name = String(body.name || '').trim().slice(0, 24); const price = num(body.price);
    if (name.length < 2) return fail(res, 400, 'اكتب اسم الخدمة');
    if (price == null || price < 5 || price > 5000) return fail(res, 400, 'السعر بين 5 و5000');
    if (price > 1500) return fail(res, 400, 'أعلى سعر لخدمة خاصة 1500 ريال');
    if (/\d{4,}|[@]|https?:|www\.|\.com/i.test(name.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) || /[٠-٩]{4,}/.test(name)) return fail(res, 400, 'اسم الخدمة لا يحوي أرقاماً أو روابط');
    const icon = String(body.icon || '🛠️').slice(0, 4);
    if (body.id) { const x = w.myServices.find((y) => y.id === body.id); if (!x) return fail(res, 404, 'الخدمة غير موجودة'); Object.assign(x, { name, price: Math.round(price), icon }); }
    else {
      if (w.myServices.length >= 12) return fail(res, 400, 'بلغتَ 12 خدمة خاصة');
      if ([...w.myServices, ...(catalogAll()[w.craft] || [])].some((x) => normName(x.name) === normName(name))) return fail(res, 409, 'الخدمة موجودة بالفعل');
      w.myServices.push({ id: 'm_' + store.id('s').slice(-6), icon, name, price: Math.round(price), at: now() });
    }
    store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/settings' && m === 'POST') {
    // نصف قطر العمل وترتيب قائمته (الاتصال وعدمه يضبطه الفني بزر «متصل»)
    if (body.radiusKm != null) { const n = num(body.radiusKm); if (n == null || n < 5 || n > 25) return fail(res, 400, 'نصف القطر بين 5 و25 كم'); w.radiusKm = Math.round(n); }
    if (Array.isArray(body.order)) { const ids = body.order.map(String).slice(0, 40); w.serviceOrder = [...ids, ...(w.serviceOrder || []).filter((x) => !ids.includes(x))].slice(0, 60); if (w.myServices) w.myServices.sort((a, b) => { const ia = w.serviceOrder.indexOf(a.id); const ib = w.serviceOrder.indexOf(b.id); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); }); }
    store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/vehicle' && m === 'POST') {
    // سيارة الفني: بيانات وصورة، وتعتمدها الإدارة قبل منح شارة الكشف المجاني
    const type = String(body.type || '').trim().slice(0, 30); const plate = String(body.plate || '').trim().slice(0, 12); const color = String(body.color || '').trim().slice(0, 16);
    if (!type) return fail(res, 400, 'اكتب نوع السيارة');
    const old = w.vehicle || {}; let image = old.image || null;
    if (body.image) { const im = imgData(body.image, 700 * 1024); if (!im) return fail(res, 400, 'صورة غير صالحة'); if (im.big) return fail(res, 413, 'الصورة كبيرة'); rmFile('private', old.image); image = `${w.id}-car-${Date.now().toString(36)}.${im.ext}`; fs.writeFileSync(path.join(dataDir('private'), image), im.buf); }
    if (!image) return fail(res, 400, 'أضف صورة للسيارة');
    w.vehicle = { type, color, plate, image, status: 'pending', at: now() }; w.hasCar = true; (user.uploads = user.uploads || []).push({ kind: 'vehicle', bytes: body.image ? (imgData(body.image, 1e9) || { buf: [] }).buf.length : 0, at: now(), file: image }); store.save();
    return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/vehicle' && m === 'DELETE') { if (w.vehicle) rmFile('private', w.vehicle.image); delete w.vehicle; w.hasCar = false; store.save(); return send(res, 200, { worker: workerSelf(w) }); }
  if (p === '/api/worker/gallery' && m === 'POST') {
    // معرض أعماله (حتى 6 صور) يظهر في صفحته العامة
    w.gallery = w.gallery || [];
    if (body.remove) { if (w.gallery.includes(body.remove)) rmFile('photos', body.remove); w.gallery = w.gallery.filter((x) => x !== body.remove); store.save(); return send(res, 200, { worker: workerSelf(w) }); }
    if (w.gallery.length >= 6) return fail(res, 400, 'المعرض يتسع لـ6 صور');
    const im = imgData(body.image, 600 * 1024); if (!im) return fail(res, 400, 'صورة غير صالحة'); if (im.big) return fail(res, 413, 'الصورة كبيرة');
    const name = `${w.id}-g${Date.now().toString(36)}.${im.ext}`; fs.writeFileSync(path.join(dataDir('photos'), name), im.buf);
    w.gallery.push(`/photos/${name}`); store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/statement' && m === 'GET') return send(res, 200, { ...finance.workerStatement(w), payTo: finance.payTo() });
  { const pgw = p.match(/^\/api\/worker\/pgroups(\/.*)?$/); if (pgw) return pgHandle(req, res, m, pgw[1] || '', { role: 'worker', id: w.id, workerId: w.id }, body, null); }
  { const dz = m === 'POST' && p.match(/^\/api\/worker\/commissions\/([^/]+)\/dispute$/);
    if (dz) {
      const o = require('./lib/invoices').dispute(w, dz[1], body); if (!o.ok) return fail(res, 400, o.error);
      const c = o.commission; const q = db().requests[c.requestId];
      if (q) { engine.event(q, 'money', `اعترض الفني على عمولة الطلب: ${c.dispute.label}${c.dispute.text ? ` «${c.dispute.text}»` : ''}`, { side: 't', name: w.name || 'الفني', role: 'الفني' }); store.save(); }
      const pt = w.partnerId && (db().partners || {})[w.partnerId]; if (pt && pt.userId) ping(pt.userId, { title: `${w.name || 'فنيك'} يعترض على عمولة`, body: c.dispute.label, data: { type: 'tasks' }, tag: 'dsp-' + c.id });
      audit('commissionDispute', { id: c.id, reason: c.dispute.reason }); return send(res, 200, { ...finance.workerStatement(w), payTo: finance.payTo() });
    } }
  if (p === '/api/worker/payments' && m === 'POST') {
    let file = null; let im = null;
    if (body.image) { im = imgData(body.image, 1500 * 1024); if (!im) return fail(res, 400, 'صورة غير صالحة'); if (im.big) return fail(res, 413, 'الصورة كبيرة، صغّرها'); file = `${w.id}-pay-${Date.now().toString(36)}.${im.ext}`; }
    const x = finance.recordPayment(w, body, file); if (!x.ok) return fail(res, 400, x.error);
    if (file) fs.writeFileSync(path.join(dataDir('private'), file), im.buf, { mode: 0o600 });
    return send(res, 200, x);
  }
  if (p === '/api/worker/me' && m === 'GET') return send(res, 200, { worker: workerSelf(w) });
  if (p === '/api/worker/tasks' && m === 'GET') { const items = require('./lib/tasks').forWorker(w); return send(res, 200, { items, total: items.length }); }   // سكرتير الفني
  if (p === '/api/worker/est' && m === 'POST') {   // مؤسسة صاحب الإقامة: أُجّلت من التسجيل
    if (w.estId && network.ests()[w.estId]) return fail(res, 409, 'مؤسستك مسجّلة');
    const name = String(body.name || '').trim().slice(0, 60); const phone = normPhone(body.phone);
    if (!name || !phone) return fail(res, 400, 'اكتب اسم المؤسسة ورقم جوالها');
    if (phone === w.phone) return fail(res, 400, 'رقم المؤسسة لا يكون رقمك');
    w.estId = network.findOrCreateEst(name, phone).id; store.save();
    return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/est' && m === 'GET') return send(res, 200, { item: network.estCard(w), reasons: network.REASONS });   // بطاقة متابعة مؤسسته
  if ((p === '/api/worker/est/sent' || p === '/api/worker/est/follow' || p === '/api/worker/est/remove' || p === '/api/worker/est/lang') && m === 'POST') {
    const c = network.estCard(w); if (!c) return fail(res, 404, 'لا مؤسسة مسجّلة');
    const inv = network.invites()[c.inviteId];
    if (p.endsWith('/lang')) { const r = network.setLang(inv.id, null, String(body.lang || '')); return r.error ? fail(res, 400, r.error) : send(res, 200, r); }
    if (p.endsWith('/sent')) { network.sent(inv.id, inv.by); return send(res, 200, { ok: true }); }
    if (p.endsWith('/follow')) { const r = network.followUp(inv.id, inv.by, body); return r.error ? fail(res, 400, r.error) : send(res, 200, { ok: true }); }
    if (c.state === 'linked' || inv.boundAt) return fail(res, 409, 'ارتبطت المؤسسة بالفعل');
    delete network.invites()[inv.id]; delete w.estId; store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/nearer' && m === 'POST') {   // المحل الأقرب: ينتقل (وينتظر قبوله) أو يبقى
    const n = w.nearer; if (!n || !(db().partners || {})[n.partnerId]) return fail(res, 404, 'لا عرض قائم');
    if (body.move === true) {
      if (Object.values(db().requests).some((r) => r.assignedWorkerId === w.id && !['done', 'cancelled'].includes(r.status))) return fail(res, 409, 'أنهِ طلبك الجاري أولاً');
      Object.assign(w, { partnerId: n.partnerId, partnerSince: now(), autoPlaced: 'nearest', verified: false, online: false });
      delete w.vouchedBy; delete w.approvedAt; delete w.heldForShop; delete w.shopNotified;
    } else w.nearerNo = n.partnerId;
    delete w.nearer; store.save(); return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/online' && m === 'POST') {
    const lat = num(body.lat); const lng = num(body.lng);
    if (lat != null && lng != null) { w.lat = lat; w.lng = lng; try { partners.autoPlace(w); } catch (e) { logErr(e); } }
    if (body.online === true && w.paused) return fail(res, 403, 'أوقف مشرفك حسابك مؤقتاً. تواصل معه');
    if (body.online === true && process.env.REQUIRE_ID === '1' && w.idStatus !== 'approved') return fail(res, 403, 'وثّق هويتك أولاً من حسابي لتستقبل الطلبات');
    if (body.online === true && (duesOf(w) >= DUES_LIMIT() || collection.overdue(w))) return fail(res, 402, duesMsg(w));
    if (body.online === true && sponsorRequired() && !partners.hasSponsor(w)) return fail(res, 400, 'أكمل بيانات الكفيل أولاً (من حسابي ← تعديل ملفي)');
    if (body.online === true && !shoprule.shopOk(w)) return fail(res, 403, w.partnerId && w.autoPlaced ? 'طلبك عند أقرب محل، تستقبل الطلبات بعد أن يقبلك' : 'لا تستقبل الطلبات قبل أن تنضم لمحل: اطلب من محلك أن يضيفك برقم جوالك');
    if (typeof body.online === 'boolean') w.online = body.online;
    w.lastSeen = now(); store.save();
    if (lat != null) {   // أثناء المهمة: يصل العميل موقع الفني ووقت الوصول لحظة بلحظة
      const job = Object.values(db().requests).find((r) => r.assignedWorkerId === w.id && ['assigned', 'enroute'].includes(r.status));
      if (job) { const dist = km(job, w); rt.emit(job.customerId, 'workerLocation', { requestId: job.id, lat: w.lat, lng: w.lng, distanceKm: Math.round(dist * 10) / 10, etaMin: Math.max(1, Math.round((dist / 30) * 60)) }); }
      if (job) {   // «في الطريق» و«وصل» تلقائياً من الموقع (الأزرار اليدوية احتياط)
        try { if (require('./lib/lab5').autoOk(job)) for (const st of require('./lib/autostep').decide(job, w)) autoStep(job, w, st); } catch (e) { logErr(e); }
      }
    }
    return send(res, 200, { worker: workerSelf(w) });
  }
  if (p === '/api/worker/requests' && m === 'GET') {
    const mine = Object.values(db().requests).filter((r) => r.assignedWorkerId === w.id && !['cancelled'].includes(r.status) && !(r.status === 'done' && r.review))
      .map((r) => ({ ...requestView(r), customerPhone: (db().users[r.customerId] || {}).phone }));
    const open = w.verified && w.lat != null ? Object.values(db().requests).filter((r) => r.path === 'direct' && r.status === 'open' && r.craft === w.craft && !!r.test === !!w.test && km(r, w) <= (w.radiusKm || cfg.directRadiusKm)).map((r) => openCard(r, w)) : [];
    open.sort((a, b) => (a.distanceKm - b.distanceKm));
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const doneToday = Object.values(db().requests).filter((r) => r.assignedWorkerId === w.id && r.status === 'done' && (r.doneAt || 0) >= day0.getTime());
    const cells = {};
    Object.values(db().requests).filter((r) => ['open', 'searching', 'waiting'].includes(r.status) && r.craft === w.craft).forEach((r) => {
      const k = `${Math.round(r.lat * 50) / 50},${Math.round(r.lng * 50) / 50}`; cells[k] = (cells[k] || 0) + 1; });
    const hot = Object.entries(cells).map(([k, n]) => { const [la, ln] = k.split(',').map(Number); return { lat: la, lng: ln, n }; });
    return send(res, 200, { assigned: mine, open, today: { jobs: doneToday.length, earned: doneToday.reduce((a, r) => a + (r.price || 0), 0) }, hot, expiresInMin: Math.round(cfg.requestMinutes) });
  }
  let mm = p.match(/^\/api\/worker\/reviews\/([^/]+)\/reply$/);
  if (mm && m === 'POST') {
    const r = db().requests[mm[1]]; if (!r || r.assignedWorkerId !== w.id || !r.review) return fail(res, 404, 'غير موجود');
    const t = String(body.text || '').trim().slice(0, 300); if (!t) return fail(res, 400, 'اكتب ردك');
    r.review.reply = { text: t, at: now() }; store.save(); return send(res, 200, { ok: true, reply: r.review.reply });
  }
  mm = p.match(/^\/api\/worker\/requests\/([^/]+)\/chat$/);
  if (mm) {
    const r = db().requests[mm[1]]; if (!r || r.assignedWorkerId !== w.id) return fail(res, 404, 'غير موجود');
    return m === 'GET' ? send(res, 200, { messages: chatList(r) }) : chatPost(r, 'worker', body, res);
  }
  mm = p.match(/^\/api\/worker\/requests\/([^/]+)\/(\w+)$/);
  if (mm && m === 'POST') {
    const r = db().requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود');
    if (mm[2] === 'justify') {   // سُحب منه الطلب أو جُمّد: يكتب سببه (اختيار جاهز أو «أخرى»)
      const mine = (r.dropped || []).some((x) => x.workerId === w.id) || (w.hold && w.hold.request === r.id);
      if (!mine) return fail(res, 403, 'غير مسموح');
      const t = String(body.text || '').trim().slice(0, 300); if (!t) return fail(res, 400, 'اختر السبب أو اكتبه');
      r.justify = { ...(r.justify || {}), [w.id]: { text: t, at: now() } };
      if (w.hold && w.hold.request === r.id) w.hold.justified = { text: t, at: now() };
      engine.event(r, 'justified', `مبرر ${w.name || 'الفني'}: «${t}»`, { side: 't', name: w.name || 'الفني', role: 'الفني' }); store.save(); pushRequest(r);
      return send(res, 200, { ok: true });
    }
    if (mm[2] === 'offer') {
      if (w.hold && !w.hold.released) return fail(res, 403, 'استقبالك موقوف حتى تكتب سبب تأخرك من سكرتيرك');
      if (!w.verified || r.status !== 'open') return fail(res, 400, 'لا يمكن تقديم عرض');
      if (duesOf(w) >= DUES_LIMIT() || collection.overdue(w)) return fail(res, 402, duesMsg(w));
      const eta = num(body.etaMin); const free = body.free === true;
      if (free && !vehicleOk(w)) return fail(res, 400, w.hasCar ? 'سيارتك بانتظار اعتماد الإدارة' : 'الكشف المجاني لمن لديه سيارة');
      const checkSvc = (catalogAll()[r.craft] || []).find((x) => x.name === 'كشف');   // طلب بلا خدمات (الواجهة الجديدة): العرض = سعر «كشف» عند الفني
      const price = free ? 0 : (body.price != null ? num(body.price) : ((r.services || []).length || !checkSvc ? quoteFor(r, w) : priceFor(w, r.craft, checkSvc.id)));        // بلا سعر = سعر قائمتي للخدمات المختارة
      if (price == null || (!free && price <= 0) || eta == null || eta <= 0) return fail(res, 400, 'السعر والوقت مطلوبان');
      const ex = r.offers.find((o) => o.workerId === w.id);
      if (ex) { ex.price = price; ex.etaMin = eta; ex.free = free; } else r.offers.push({ id: store.id('b'), workerId: w.id, price, etaMin: eta, free, at: now() });
      engine.event(r, 'offer', 'وصل عرض جديد'); store.save(); pushRequest(r); ping(r.customerId, { title: free ? 'وصلك كشف مجاني 🚗' : 'وصلك عرض جديد', body: `${w.name} · ${free ? 'مجاني' : price + ' ريال'} · خلال ${eta} د`, data: { type: 'offer', id: r.id }, tag: 'offer-' + r.id, urgent: true }); return send(res, 200, { ok: true });
    }
    if (mm[2] === 'closing') {
      const o = casefile.closing(r, w, body); if (!o.ok) return fail(res, 400, o.error);
      if (body.videoToken) { attachReportVideo(r, user, body.videoToken); store.save(); }
      pushRequest(r); caseReported(r, w, o.report); return send(res, 200, requestView(r));
    }
    if (mm[2] === 'treply' && m === 'POST') {   // ردّ الفني على بلاغ العميل بضغطة من سكرتيره
      const t = tickets.forRequest(r.id, 'customer'); if (!t || t.workerId !== w.id || !tickets.OPEN.includes(t.status)) return fail(res, 404, 'لا بلاغ مفتوح عليك');
      const o = tickets.answer(t, 't', body.text); if (!o.ok) return fail(res, 400, o.error);
      engine.event(r, 'ticket', `ردّ الفني على البلاغ: ${t.workerReply.text}`, { side: 't', name: w.name || 'الفني', role: 'الفني' }); store.save(); stagePush(t, user.id); pushRequest(r);
      return send(res, 200, { ok: true });
    }
    if (mm[2] === 'report' && m === 'POST') {
      if (r.assignedWorkerId !== w.id) return fail(res, 403, 'غير مسموح');
      const o = tickets.open({ requestId: r.id, reporter: 'worker', category: body.category, text: body.text }); if (!o.ok) return fail(res, 400, o.error);
      const cat = tickets.CATS.worker[o.ticket.category] || 'أخرى'; const txt = String(body.text || '').trim().slice(0, 200);
      engine.event(r, 'ticket', `بلاغ من الفني: ${cat}${txt ? ` · «${txt}»` : ''}`, { side: 't', name: w.name || 'الفني', role: 'الفني' }); store.save(); stagePush(o.ticket, user.id); pushRequest(r); return send(res, 200, { ok: true, ticketId: o.ticket.id });
    }
    if (mm[2] === 'bill') {
      // الفني يسجّل الفاتورة بعد المعاينة ويرسلها للعميل. السعر يحسبه الخادم من أسعار الفني؛ فارغة = كشف مجاني بلا عمل فيُنهى الطلب
      if (r.assignedWorkerId !== w.id) return fail(res, 403, 'غير مسموح');
      if (r.status !== 'inspecting') return fail(res, 400, 'الفاتورة بعد المعاينة فقط');
      const seen = new Set(); const items = [];
      for (const b of (Array.isArray(body.bill) ? body.bill : []).slice(0, 12)) {
        const own = (w.myServices || []).find((x) => x.id === (b && b.id));   // خدمة خاصة بالفني
        const sv = own || svcOf(r.craft, b && b.id); const q = Math.round(num(b && b.qty) || 0);
        if (sv && !own && (w.disabledServices || []).includes(sv.id)) return fail(res, 400, `أوقفتَ خدمة «${sv.name}» من قائمتك`);
        if (!sv || seen.has(sv.id) || q < 1 || q > 9) return fail(res, 400, 'فاتورة غير صحيحة');
        seen.add(sv.id); items.push({ id: sv.id, icon: sv.icon, name: sv.name, price: own ? own.price : priceFor(w, r.craft, sv.id), qty: q, ...(own ? { own: true } : {}) });
      }
      const total = r.warrantyJob ? 0 : items.reduce((a, x) => a + x.price * x.qty, 0);   // عمل الضمان بلا كلفة على العميل
      r.bill = { items, total, status: total === 0 ? 'approved' : 'pending', version: ((r.bill && r.bill.version) || 0) + 1, at: now() }; r.price = total;
      if (total === 0) { r.status = 'done'; r.doneAt = now(); r.paymentMethod = 'none'; engine.event(r, 'done', 'انتهى الكشف المجاني بلا عمل'); store.save(); pushRequest(r); ping(r.customerId, { title: 'انتهى الكشف المجاني', body: 'قيّم الخدمة', data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true }); return send(res, 200, requestView(r)); }
      r.status = 'quoted'; r.quotedAt = now(); r.billNote = null; engine.event(r, 'quoted', `أرسل الفني فاتورة بقيمة ${total} ريال`); store.save(); pushRequest(r);
      ping(r.customerId, { title: 'فاتورة بانتظار موافقتك', body: `${w.name} · ${total} ريال`, data: { type: 'bill', id: r.id }, tag: 'bill-' + r.id, urgent: true });
      return send(res, 200, requestView(r));
    }
    if (mm[2] === 'status') {
      if (r.assignedWorkerId !== w.id) return fail(res, 403, 'غير مسموح');
      // مراحل العمل: قُبل ← في الطريق ← وصل ← يعاين ← (فاتورة بموافقة العميل) ← يعمل ← أُنجز بانتظار الدفع ← تم الدفع كاش ← تقييم
      const NEXT = { assigned: 'enroute', enroute: 'arrived', arrived: 'inspecting', working: 'awaiting_payment', awaiting_payment: 'done' };
      const to = body.status;
      if (r.warrantyJob && r.warrantyKind) {   // زيارة الضمان: بلا فاتورة ولا دفع؛ تنتهي بتقرير الفني ثم موافقة العميل على العمل
        if (r.status === 'inspecting' && to === 'working') { r.status = 'working'; r.workingAt = now(); engine.event(r, 'working', 'بدأ الفني إصلاح الضمان'); store.save(); pushRequest(r); return send(res, 200, requestView(r)); }
        if (r.status === 'working' && to === 'done') {
          if (!(r.report && r.report.photo)) return fail(res, 400, 'صوّر بعد العمل أولاً: لا تُقفل الزيارة بلا صورة');
          r.status = 'done'; r.doneAt = now(); r.paymentMethod = 'none'; r.price = 0; engine.event(r, 'done', 'أنهى الفني زيارة الضمان · بانتظار موافقتك على العمل'); store.save(); pushRequest(r);
          ping(r.customerId, { title: 'أنهى الفني الإصلاح', body: 'افتح الطلب ووافق على العمل', data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
          return send(res, 200, requestView(r));
        }
      }
      if (to === 'inspecting' && r.status === 'inspecting') return send(res, 200, requestView(r));   // صار يبدأ الكشف تلقائياً عند الوصول
      if (NEXT[r.status] !== to) return fail(res, 400, r.status === 'inspecting' ? 'أرسل الفاتورة للعميل أولاً' : 'حالة غير صحيحة');
      if (to === 'awaiting_payment' && !(r.report && r.report.photo)) return fail(res, 400, 'صوّر بعد العمل أولاً: لا تُقفل الزيارة بلا صورة');
      if (to === 'arrived') { const ar = control.checkArrival(r, w, body); if (!ar.ok) { store.save(); return fail(res, 400, ar.error); } r.arrivalProof = { distM: ar.distM, by: ar.by || 'gps', at: now() }; }
      if (to === 'done') {
        if (body.cashReceived !== true) return fail(res, 400, 'أكّد استلام المبلغ كاشاً');
        r.paidAt = now(); r.paymentMethod = 'cash'; r.price = r.bill ? r.bill.total : r.price;
        try { partners.accrue(r); } catch (e) { logErr(e); }
        const before = duesOf(w); chargeCommission(r, w); if (before < DUES_LIMIT() && duesOf(w) >= DUES_LIMIT()) ping(w.userId, { title: 'توقف استقبال الطلبات', body: duesMsg(w), data: { type: 'dues' }, tag: 'dues', urgent: true }); control.onDone(r);
      }
      r.status = to; r[`${to}At`] = now();
      const TXT = { enroute: 'الفني في الطريق', arrived: 'وصل الفني', inspecting: 'بدأ الكشف', awaiting_payment: 'أُنجز العمل، بانتظار الدفع كاشاً', done: 'تم الدفع كاشاً وانتهت الخدمة' };
      engine.event(r, to, TXT[to]); if (to === 'arrived') { r.status = 'inspecting'; r.inspectingAt = now(); engine.event(r, 'inspecting', TXT.inspecting); }   // وصل = بدأ الكشف: خطوة أقل (طلب المالك 2026-12-21)
      store.save(); pushRequest(r);
      const PT = { enroute: ['الفني في الطريق إليك', w.name], arrived: ['وصل الفني', w.name], awaiting_payment: ['أُنجز العمل', `ادفع ${r.bill ? r.bill.total : ''} ريال كاشاً للفني`], done: ['تمّت الخدمة', 'قيّمها لمساعدة غيرك'] }[to];
      if (PT) ping(r.customerId, { title: PT[0], body: PT[1], data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
      return send(res, 200, requestView(r));
    }
  }
  return fail(res, 404, 'not found');
}

// ---------- الإدارة ----------
// انتقال تلقائي من موقع الفني: نفس أثر الزر اليدوي (حدث + إشعار العميل) ويُوسَم r.autoStep لمعرفة أنه لم يضغط
function autoStep(r, w, st) {
  if (NEXT_OK[r.status] !== st.to) return;
  if (st.to === 'arrived') r.arrivalProof = { distM: st.distM, by: 'auto', at: now() };
  r.status = st.to; r[`${st.to}At`] = now(); r.autoStep = { ...(r.autoStep || {}), [st.to]: now() };
  engine.event(r, st.to, st.to === 'enroute' ? 'الفني في الطريق' : 'وصل الفني');
  if (st.to === 'arrived') { r.status = 'inspecting'; r.inspectingAt = now(); engine.event(r, 'inspecting', 'بدأ الكشف'); }
  store.save(); pushRequest(r);
  const PT = { enroute: ['الفني في الطريق إليك', w.name], arrived: ['وصل الفني', w.name] }[st.to];
  ping(r.customerId, { title: PT[0], body: PT[1], data: { type: 'status', id: r.id }, tag: 'st-' + r.id, urgent: true });
}
const NEXT_OK = { assigned: 'enroute', enroute: 'arrived' };

async function admin(req, res, url, body) {
  const p = url.pathname.replace('/api/admin', ''); const m = req.method; const d = db();
  let mm;
  mm = p.match(/^\/requests\/([^/]+)\/chat(?:-photo\/([\w.-]+))?$/);
  if (mm) {
    const r = d.requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود');
    if (mm[2]) return serveChatPhoto(res, r, mm[2]);
    return m === 'GET' ? send(res, 200, { messages: chatList(r) }) : chatPost(r, 'admin', body, res, (req.admin && req.admin.name) || 'الإدارة');
  }
  mm = m === 'GET' && p.match(/^\/requests\/([^/]+)\/(?:photo\/([0-2])|(video-url))$/);
  if (mm) {
    const r = d.requests[mm[1]];
    if (mm[3]) { if (!r || !r.video) return fail(res, 404, 'غير موجود'); const exp = now() + 15 * 60e3; return send(res, 200, { url: `${cfg.baseUrl}/api/v/${r.id}?e=${exp}&s=${videoSig(r.id, exp)}` }); }
    const mt = r && (r.photos || [])[Number(mm[2])] && String(r.photos[Number(mm[2])]).match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
    if (!mt) return fail(res, 404, 'غير موجودة');
    res.writeHead(200, { 'content-type': mt[1], 'cache-control': 'private, max-age=3600' }); return res.end(Buffer.from(mt[2], 'base64'));
  }
  if (p === '/overview') {
    const rs = Object.values(d.requests).filter((r) => !r.test && !r.internal);
    const by = (f) => rs.filter(f).length;
    const done = rs.filter((r) => r.status === 'done');
    return send(res, 200, { requests: rs.length, active: by((r) => ['open', 'searching', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)),
      waiting: by((r) => r.status === 'waiting'), done: done.length, workers: Object.values(d.workers).filter((w) => !w.test && !w.internal).length, verified: Object.values(d.workers).filter((w) => !w.test && !w.internal && w.verified).length,
      online: Object.values(d.workers).filter((w) => w.online).length, shops: Object.keys(d.shops).length,
      shopsRegistered: Object.values(d.shops).filter((s) => ['registered', 'responsible'].includes(s.status)).length,
      shopsContacted: Object.values(d.shops).filter((s) => s.sent).length, outbox: d.outbox.length,
      disputes: rs.reduce((n, r) => n + (r.disputes || []).filter((x) => !x.resolved).length, 0),
      byPath: ['direct', 'shop', 'whatsapp', 'waiting'].reduce((o, k) => ({ ...o, [k]: by((r) => r.path === k) }), {}),
      uncoveredByCraft: rs.filter((r) => r.status === 'waiting').reduce((o, r) => ({ ...o, [r.craft]: (o[r.craft] || 0) + 1 }), {}),
      whatsappLive: cfg.whatsappLive, devOtp: cfg.devOtp,
      free: Object.values(d.workers).filter((w) => workerState(w) === 'free').length, busy: Object.values(d.workers).filter((w) => workerState(w) === 'busy').length,
      alerts: alerts.compute().filter((a) => a.sev !== 'info').length, live: Object.values(d.requests).filter((r) => !r.test && !r.internal && !['done', 'cancelled'].includes(r.status)).length, waitlist: Object.keys(d.waitlist || {}).length, tickets: Object.values(tickets.all()).filter((t) => t.status === 'open_admin').length, expansion: Object.values(d.requests).filter((r) => r.expansion && ['waiting', 'searching', 'open'].includes(r.status)).length, manualPending: d.outbox.filter((o) => o.manual && !o.manualSent && d.requests[o.requestId] && ['searching', 'open'].includes(d.requests[o.requestId].status)).length, pendingWorkers: Object.values(d.workers).filter((w) => !w.verified && w.source === 'join').length, joinUrl: `${cfg.baseUrl}/join`, messagingPaused: !!(d.settings || {}).messagingPaused });
  }
  if (p === '/map') {
    return send(res, 200, {
      requests: Object.values(d.requests).filter((r) => !r.test && !r.internal && !['done', 'cancelled'].includes(r.status)).map((r) => ({ id: r.id, craft: r.craft, lat: r.lat, lng: r.lng, status: r.status, path: r.path })),
      workers: Object.values(d.workers).filter((w) => !w.test && w.lat != null).map((w) => { const j = currentJob(w); return { id: w.id, name: w.name, phone: w.phone, craft: w.craft, lat: w.lat, lng: w.lng, online: !!w.online, verified: !!w.verified, state: workerState(w), lastSeen: w.lastSeen || null, jobId: j ? j.id : null, photo: w.photo || null, rating: w.rating || 0, ratingCount: w.ratingCount || 0 }; }),
      shops: Object.values(d.shops).filter((s) => s.lat != null).slice(0, 800).map((s) => ({ id: s.id, name: s.name, craft: s.craft, lat: s.lat, lng: s.lng, status: s.status, hasPhone: !!s.phone })) });
  }
  // المواد الإعلانية: نصوص واتساب وتيك توك وقطع الصور (جاهزة متى رُفعت في مصنع الصور)
  if (p === '/ads' && m === 'GET') {
    const img = ads.images().map((i) => { const f = path.join(ADS_DIR(), i.file); const ok = fs.existsSync(f); return { ...i, ready: ok, url: ok ? `${cfg.baseUrl}/api/ads/img/${i.file}?v=${Math.floor(fs.statSync(f).mtimeMs / 1000)}` : null }; });
    return send(res, 200, { whatsapp: ads.whatsapp(), tiktok: ads.tiktok(), images: img, factory: 'https://strategy.wardyat.net/upload/art' });
  }
  // انشر اليوم (المالك فقط): خطة المحتوى وحالة النشر؛ لا نشر آلي، يُنسخ النص وتُنشر المادة يدوياً ثم يُعلَّم «تم النشر»
  if (p === '/marketing' && m === 'GET') return send(res, 200, marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl }));
  if (p === '/marketing/start' && m === 'POST') { marketing.start(); return send(res, 200, marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl })); }
  if (p === '/marketing/city' && m === 'POST') { marketing.setCity(body.city); return send(res, 200, marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl })); }
  if (p === '/marketing/done' && m === 'POST') { if (!marketing.mark(body.key, !!body.undo, Date.now(), (req.admin && (req.admin.name || req.admin.roleName)) || 'المدير')) return fail(res, 400, 'منشور غير معروف'); return send(res, 200, marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl })); }
  // العملاء حسب المنطقة: الحي من آخر طلب لكل عميل (أقرب مركز حي)، ومشرف المناطق يرى أحياءه فقط
  if (p === '/customers' && m === 'GET') {
    const items = require('./lib/directory').customers(req.admin.role === 'owner' ? null : (r) => inScope(req.admin, r));
    const sum = {}; items.forEach((i) => { const k = i.districtId || '-'; sum[k] = sum[k] || { id: i.districtId, name: i.district, count: 0 }; sum[k].count++; });
    const f = url.searchParams.get('district') || '';
    return send(res, 200, { total: items.length, districts: Object.values(sum).sort((a, b) => b.count - a.count), items: (f ? items.filter((i) => (i.districtId || '-') === f) : items).slice(0, 300) });
  }
  if (p === '/reconcile' && m === 'GET') { if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط'); return send(res, 200, require('./lib/directory').reconcile()); }
  if (p === '/decision-map' && m === 'GET') return send(res, 200, require('./lib/decisionmap').view());   // خريطة القرارات: دليل كل دور
  if (p === '/requests') return send(res, 200, { items: Object.values(d.requests).filter((r) => (req.admin.test ? !!r.test : (!r.test || (url.searchParams.get('tests') === '1' && req.admin.role === 'owner'))) && inScope(req.admin, r)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200).map((r) => ({ ...requestView(r), sat: satx.of(r), closedBy: r.closedBy || null, internal: !!r.internal, disputes: r.disputes || [], customerPhone: (d.users[r.customerId] || {}).phone, customerName: (d.users[r.customerId] || {}).name || null, district: (districts.nearest(r) || {}).name || null, districtId: (districts.nearest(r) || {}).id || null, lastAt: ((r.events || []).slice(-1)[0] || {}).at || r.createdAt, recruit: expansion.supply(r), test: !!r.test })) });
  if (p === '/workers' && m === 'GET') return send(res, 200, { items: Object.values(d.workers).filter((w) => !w.test && inScope(req.admin, w)).sort((a, b) => b.createdAt - a.createdAt).map((w) => { const own = Object.values(d.partners || {}).find((x) => x.status === 'active' && ((w.userId && x.userId === w.userId) || (w.phone && x.phone === w.phone))); const base = workerSelf(w); return { ...base, ...(own ? { name: `🏪 صاحب محل «${own.name}» وفني · ${base.name}` } : {}), phone: w.phone, autoVerified: !!w.autoVerified, source: w.source || null, worksFor: w.worksFor || null, noShop: !shoprule.shopOk(w) }; }) });
  if (p === '/shop-signup' && m === 'GET') return send(res, 200, { open: shopSignup.isOpen(), link: `${cfg.baseUrl}/shop`,
    supervisors: Object.entries(d.staff || {}).filter(([, s]) => s.role === 'area' && !s.test).map(([h, s]) => ({ name: s.name, link: `${cfg.baseUrl}/shop?s=${h.slice(0, 10)}` })) });
  if (p === '/shop-signup' && m === 'POST') { const open = shopSignup.setOpen(body.open === true); audit('shopSignup', { open, by: req.admin && req.admin.name }); return send(res, 200, { open }); }
  // المنتظرون الاعتماد أولاً حتى لا يسقطوا خارج أول 400
  if (p === '/shops') {
    // الوسم: من أين جاء المحل وهل سجّل فعلاً؟ (طلب المالك 2026-12-06). الوسم يُضاف لاسم العرض فقط، لا يُحفظ في البيانات
    const invs = Object.values(d.invites || {}).filter((x) => x.type === 'shop' && x.boundAt);
    const ptOf = (sh) => Object.values(d.partners || {}).find((x) => x.shopId === sh.id && x.status === 'active');
    const originOf = (sh) => {
      if (sh.test) return { k: 'test', rank: 5, tag: '🧪 تجربة' };
      const viaInv = invs.some((x) => (x.userId && x.userId === sh.userId) || (x.phone && x.phone === sh.phone));
      if (sh.source === 'signup' && !sh.userId) return { k: 'self', rank: sh.status === 'pending' ? 0 : 1, tag: sh.supervisorId ? '🟢 سجّله مشرف المنطقة' : '🟢 سجّل بنموذج التسجيل' };
      if (sh.userId && sh.source === 'signup') return { k: 'self', rank: sh.status === 'pending' ? 0 : 1, tag: viaInv ? '🟢 سجّل بدعوة وبنفسه' : '🟢 سجّل بنفسه' };
      if (sh.userId || viaInv) return { k: 'invite', rank: 1, tag: '🟢 سجّل بدعوة' };
      if (sh.status === 'responsible') return { k: 'appointed', rank: 2, tag: '🟠 عيّنتَه ولم يسجّل بنفسه' };
      if (sh.status === 'contacted') return { k: 'contacted', rank: 3, tag: '📞 تواصلنا ولم يسجّل' };
      return { k: 'imported', rank: 9, tag: '' };
    };
    const all = Object.values(d.shops).map((sh) => ({ sh, o: originOf(sh) }));
    const cnt = { total: all.length }; for (const x of all) cnt[x.o.k] = (cnt[x.o.k] || 0) + 1;
    const real = (cnt.self || 0) + (cnt.invite || 0);
    const items = all.sort((a, b) => a.o.rank - b.o.rank || (b.sh.sent || 0) - (a.sh.sent || 0)).slice(0, 400).map(({ sh: s, o }) => ({ id: s.id, name: o.tag ? `${o.tag} · ${s.name}` : s.name, phone: s.phone || null, craft: s.craft, city: s.city, status: s.status, sent: s.sent || 0, responses: s.responses || 0, optedOut: !!s.optedOut, origin: o.k, ...(s.phone ? { invite: shopInvite(s) } : {}), partner: !!ptOf(s), rating: s.rating || 0, ratingCount: s.ratingCount || 0 }));
    items.unshift({ id: '_summary', name: `📊 سجّل فعلاً ${real} من ${cnt.total} · ${cnt.appointed || 0} عيّنتَهم · ${cnt.contacted || 0} تواصلنا · ${cnt.imported || 0} مستورد من الخريطة · ${cnt.test || 0} تجربة`, phone: null, craft: 'other', city: '', status: 'info', sent: 0, responses: 0, optedOut: false, origin: 'summary', partner: false, rating: 0, ratingCount: 0 });
    return send(res, 200, { items, total: cnt.total, counts: { ...cnt, registered: real } });
  }
  if (p === '/outbox') return send(res, 200, { items: d.outbox.slice(-200).reverse() });
  mm = p.match(/^\/workers\/([^/]+)$/);
  if (mm && m === 'GET') {
    const w = d.workers[mm[1]]; if (!w) return fail(res, 404, 'غير موجود'); const pt = w.partnerId && d.partners ? d.partners[w.partnerId] : null;
    const jobs = Object.values(d.requests).filter((r) => r.assignedWorkerId === w.id).sort((x, y) => y.createdAt - x.createdAt).slice(0, 12).map((r) => ({ id: r.id, status: r.status, craft: engine.craftName(r.craft), price: r.price || null, at: r.createdAt, rating: r.review ? r.review.workerRating : null, disputes: (r.disputes || []).length }));
    return send(res, 200, { ...publicProfile(w), phone: w.phone, online: !!w.online, lastSeen: w.lastSeen || null, createdAt: w.createdAt, source: w.source || null, idStatus: w.idStatus || null, idNote: w.idNote || null, idAt: w.idAt || null,
      idImage: w.idFile ? `/api/admin/identities/${w.id}/image` : null, vehicle: w.vehicle ? { type: w.vehicle.type, color: w.vehicle.color, plate: w.vehicle.plate, approved: w.vehicle.status === 'verified' } : null,
      partner: pt ? pt.name : null, sponsor: w.sponsorName || null, paused: !!w.paused, partnerRemoved: !!w.partnerRemoved, jobsList: jobs, lat: w.lat, lng: w.lng });
  }
  mm = p.match(/^\/workers\/([^/]+)\/(verify|suspend)$/);
  if (mm && m === 'POST') { const w = d.workers[mm[1]]; if (!w) return fail(res, 404, 'غير موجود'); if (mm[2] === 'verify' && require('./lib/persons').banned(w.phone)) return fail(res, 403, 'محظور: ارفع الحظر أولاً'); if (mm[2] === 'verify' && !shoprule.shopOk(w)) return fail(res, 400, 'لا يوثَّق فني بلا محل يقبله'); w.verified = mm[2] === 'verify'; require('./lib/persons').note(w.phone, 'worker', w.verified ? 'approve' : 'suspend', null, req.admin.name); if (w.verified) delete w.suspendedAt; else { w.online = false; w.suspendedAt = now(); } audit(mm[2], { worker: w.name }); store.save(); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/shops\/([^/]+)\/status$/);
  if (mm && m === 'POST') { const s = d.shops[mm[1]]; if (!s || !['unreached', 'contacted', 'registered', 'responsible', 'suspended'].includes(body.status)) return fail(res, 400, 'bad'); s.status = body.status; audit('shopStatus', { shop: s.name, to: body.status }); store.save(); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/requests\/([^/]+)\/resolve$/);
  if (mm && m === 'POST') { const r = d.requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود'); (r.disputes || []).forEach((x) => { x.resolved = true; x.note = String(body.note || '').slice(0, 300); }); engine.event(r, 'resolved', 'حُلّ النزاع'); audit('resolve', { request: r.id, note: body.note }); store.save(); return send(res, 200, { ok: true }); }
  if (p === '/workers' && m === 'POST') {
    const ph = normPhone(body.phone); const name = String(body.name || '').trim().slice(0, 60);
    if (!ph || !name || !craftOk(body.craft)) return fail(res, 400, 'الاسم والجوال والحرفة مطلوبة');
    if (Object.values(d.workers).some((x) => x.phone === ph)) return fail(res, 409, 'هذا الرقم مسجّل');
    const w = { id: store.id('w'), phone: ph, name, craft: body.craft, slug: slugify(name), claimed: false, verified: true, online: false, jobs: 0, rating: 0, ratingCount: 0,
      inviteToken: store.token(), inviteCode: crypto6(), source: 'admin', createdAt: now() };
    d.workers[w.id] = w; audit('addWorker', { worker: name }); store.save();
    const link = `${cfg.baseUrl}/i/${w.inviteToken}`;
    const text = `أهلاً ${name} 👋\nسجّلنا لك ملفاً في «معلم»: تصلك طلبات صيانة قريبة منك وتستلم أجرك من العميل مباشرة.\n\nافتح هذا الرابط واتبع الخطوات (دقيقتان):\n${link}`;
    return send(res, 200, { id: w.id, code: w.inviteCode, link, wa: `https://wa.me/${ph}?text=${encodeURIComponent(text)}`, text });
  }
  if (p === '/waitlist' && m === 'GET') {
    const cells = {};
    Object.values(d.waitlist || {}).forEach((x) => { const k = `${x.craft}|${Math.round(x.lat * 25) / 25}|${Math.round(x.lng * 25) / 25}`; cells[k] = (cells[k] || 0) + 1; });
    return send(res, 200, { total: Object.keys(d.waitlist || {}).length, cells: Object.entries(cells).map(([k, n]) => { const [c, la, ln] = k.split('|'); return { craft: c, lat: Number(la), lng: Number(ln), n }; }).sort((a, b) => b.n - a.n) });
  }
  if (p === '/me' && m === 'GET') return send(res, 200, { role: req.admin.role, roleName: ROLE_AR[req.admin.role], name: req.admin.name, email: req.admin.email || null, via: req.admin.via || 'key' });
  // المسجلون في التطبيق: يراهم المالك ويرقّي صاحب حساب Google موثَّق إلى دور (فيدخل بحسابه دون مفتاح)
  if (p === '/users' && m === 'GET') {
    const jc = Object.values(journeys.contacts());
    const ovs = require('./lib/districts').overview().districts;
    const supOf = (u) => {
      const shs = Object.values(d.shops).filter((s) => s.source === 'manual' && (s.userId === u.id || (!s.userId && s.name && s.name === u.name)));
      for (const sh of shs) for (const dd of ovs) for (const [cr, sl] of Object.entries(dd.slots)) if (sl && sl.shopId === sh.id) { const pt = partners.byShop(sh.id); return { district: dd.name, craft: (cfg.crafts.find((c) => c.id === cr) || {}).name || cr, panel: pt ? partnerInvite(pt).panel : null }; }
      return null;
    };
    const aliasOf = (u) => { if (u.ownerAlias) return { alias: u.ownerAlias, src: 'owner' }; const iv = Object.values(network.invites()).find((x) => x.userId === u.id && x.boundAt && x.name); return iv ? { alias: iv.name, src: 'invite' } : null; };
    const items = Object.values(d.users).filter((u) => !!u.test === !!(req.admin && req.admin.lab)).map((u) => {   // عالم التجربة يرى حساباته التجريبية فقط
      const al = aliasOf(u); const ivp = Object.values(network.invites()).find((x) => x.userId === u.id && x.boundAt); const pf = ivp ? network.proof(ivp) : null; const em = u.emailVerified ? String(u.email || '').toLowerCase() : ''; const who = em ? identityFor(em) : null; const j = jc.find((c) => c.phone === u.phone);
      return { ownsShop: Object.values(d.partners || {}).filter((x) => x.userId === u.id).map((x) => x.name).join('، ') || null, id: u.id, name: al ? `${al.alias} ✔${pf && pf.code === 'diff' ? ' ⚠' : ''} · ${u.name || ''}`.trim() : (u.name || ''), alias: al ? al.alias : null, aliasSrc: al ? al.src : null, proof: pf ? pf.text : null, proofCode: pf ? pf.code : null, aliasOnly: u.ownerAlias || null, rawName: u.name || '', via: ivp ? `دعوة ${({ supervisor: 'مشرف', shop: 'محل', worker: 'فني', est: 'مؤسسة' })[ivp.type] || ivp.type} باسم «${ivp.name}»` : null, phone: u.phone || null, appRole: u.role || 'customer', kind: require('./lib/directory').roleOf(u), email: em || null, canPromote: !!em && !who, staffRole: who ? ROLE_AR[who.role] : null, createdAt: u.createdAt || 0, supervisor: supOf(u), journey: j ? { role: j.role, roleName: journeys.ROLE_NAMES[j.role], step: j.step } : null };
    }).sort((a, b) => b.createdAt - a.createdAt);
    return send(res, 200, { items, roles: STAFF_ROLES.filter((r) => r !== 'area').map((r) => ({ role: r, name: ROLE_AR[r] })) });
  }
  mm = p.match(/^\/users\/([^/]+)\/delete$/);
  if (mm && m === 'POST') {   // المالك يحذف حساباً: يُمسح ما يعرّف به وتبقى السجلات المالية مجهولة. لا رجعة
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    if (body.confirm !== true) return fail(res, 400, 'أكّد الحذف');
    const u = d.users[mm[1]]; if (!u) return fail(res, 404, 'الحساب غير موجود');
    const em = u.emailVerified ? String(u.email || '').toLowerCase() : '';
    if (em && identityFor(em)) return fail(res, 409, 'هذا الحساب في الفريق. احذفه من «الفريق والأدوار» أولاً');
    const bl = account.blockers(u); if (bl.length) return fail(res, 409, bl.join('. ').replace(/لديك/g, 'لديه').replace(/عليك/g, 'عليه').replace(/أنهِ[^.]*|سدّدها أولاً/g, '').trim());
    const uid0 = u.id; account.remove(u, { by: req.admin.name }); network.release((x) => x.userId === uid0); audit('userDeleted', { by: req.admin.name }); store.save();
    return send(res, 200, { ok: true });
  }
  mm = p.match(/^\/users\/([^/]+)\/alias$/);   // اسمه عند المالك: يقين لأن المالك هو من ربطه
  if (mm && m === 'POST') {
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const u = d.users[mm[1]]; if (!u) return fail(res, 404, 'الحساب غير موجود');
    const al = String(body.alias || '').trim().slice(0, 40); if (al) u.ownerAlias = al; else delete u.ownerAlias;
    audit('userAlias', { by: req.admin.name, user: u.id }); store.save(); return send(res, 200, { ok: true, alias: al || null });
  }
  // ترقية مسجَّل إلى مشرف حيّ لحرفة: يُنشأ له «محل» يدوي بجواله في الحي ثم يُعتمد بخطوة واحدة (شريك + خانة + لوحة)
  mm = p.match(/^\/users\/([^/]+)\/supervisor$/);
  if (mm && m === 'POST') {
    const u = d.users[mm[1]]; if (!u) return fail(res, 404, 'غير موجود');
    const dd = (d.districts || {})[String(body.districtId || '')]; if (!dd) return fail(res, 400, 'اختر الحي');
    const cr = String(body.craft || ''); if (!craftOk(cr) || cr === 'other') return fail(res, 400, 'اختر الحرفة');
    const ph = normPhone(body.phone || u.phone); if (!ph) return fail(res, 400, 'اكتب جواله (05xxxxxxxx)');
    if ((db().districts && (require('./lib/districts').overview().districts.find((x) => x.id === dd.id) || { slots: {} }).slots[cr])) return fail(res, 409, 'لهذه الحرفة مشرف في هذا الحي بالفعل');
    const nm = String(body.name || u.name || (u.email || '').split('@')[0] || 'مشرف').trim().slice(0, 60);
    const sh = { id: store.id('s'), name: nm, phone: ph, lat: dd.lat, lng: dd.lng, craft: cr, city: 'manual', status: 'unreached', source: 'manual', userId: u.id, createdAt: now() };
    d.shops[sh.id] = sh; audit('userSupervisor', { user: u.email || u.id, district: dd.name, craft: cr, by: req.admin && req.admin.name });
    const x = await appointShop(dd.id, sh.id); if (x.error) { delete d.shops[sh.id]; store.save(); return fail(res, x.code, x.error); }
    return send(res, 200, { ok: true, panel: x.panel, district: dd.name, craft: (cfg.crafts.find((c) => c.id === cr) || {}).name || cr, note: 'افتح لوحتك من هذا الرابط (يعمل على الجوال دون كلمة مرور)' });
  }
  mm = p.match(/^\/users\/([^/]+)\/promote$/);
  if (mm && m === 'POST') {
    const u = d.users[mm[1]]; if (!u) return fail(res, 404, 'غير موجود');
    const em = u.emailVerified ? String(u.email || '').toLowerCase() : ''; if (!em) return fail(res, 400, 'لا بريد Google موثّق لهذا الحساب؛ أنشئ له مفتاحاً من «الأدوار»');
    if (!STAFF_ROLES.includes(body.role) || body.role === 'area') return fail(res, 400, 'دور غير صحيح (مشرف المناطق يحتاج أحياء من «الأدوار»)');
    if (identityFor(em)) return fail(res, 409, 'هو موظف بالفعل');
    d.staff = d.staff || {}; d.staff[sha('email:' + em)] = { name: (u.name || em.split('@')[0]).slice(0, 40), role: body.role, email: em, at: now() };
    audit('promote', { name: u.name, role: body.role, by: req.admin && req.admin.name }); store.save();
    return send(res, 200, { ok: true, roleName: ROLE_AR[body.role], note: `يدخل ${u.name || em} بحساب Google نفسه من ${cfg.baseUrl}/admin، أو من التطبيق بعد التحديث` });
  }
  // «مهمة مهمة»: بنود «اليوم» مفكوكة، لكل واحدة الحل الأفضل بضغطة (طلب المالك 2026-12-10)
  if (p === '/tasks' && m === 'GET') {   // سجل تشخيص: متى طُلب السكرتير وكم استغرق وكم مهمة (اختفى عند المالك 2026-12-11)
    const t0 = Date.now(); const out = require('./lib/tasks').list({ ...req.admin, cap: 2 }, { inScope, userInScope }, { can: (mt, pt) => roleAllows(req.admin.role, mt, pt), expansionInvite });
    try { fs.appendFileSync(path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, 'data', 'db.json')), 'tasklog.jsonl'), JSON.stringify({ at: t0, role: req.admin.role, did: String(req.headers['x-dl-did'] || '').slice(0, 40), ms: Date.now() - t0, n: out.items.length }) + '\n'); } catch (e) {}
    return send(res, 200, out);
  }
  if (p === '/tasks/followed' && m === 'POST') { const r = require('./lib/tasks').followed(body, req.admin); if (!r.error) audit('taskFollowed', { request: body.request, kind: body.kind, by: req.admin && req.admin.name }); return r.error ? fail(res, 404, r.error) : send(res, 200, r); }
  if (p === '/tasks/mark' && m === 'POST') { const r = require('./lib/tasks').mark(body, req.admin); audit('taskMark', { invite: body.invite, how: body.how, by: req.admin && req.admin.name }); return r.error ? fail(res, 404, r.error) : send(res, 200, r); }
  if (p === '/actions' && m === 'GET') return send(res, 200, actions.compute({ ...req.admin, cap: Number(url.searchParams.get('cap')) || 0 }, { inScope, userInScope }, url.searchParams.get('v') === '2'));   // cap=2: الواجهة تفهم رحلة المشرف وإضافة المحل (النسخ الأقدم لا تعرفهما فلا نرسلهما لها)
  // صفحة «اليوم»: هدف واحد وما يحتاجك الآن فقط، بحسب الدور
  if (p === '/today' && m === 'GET') {
    const role = req.admin.role; const own = (c) => role === 'owner' || role === 'marketer' || (c.by && c.by.role === role && c.by.name === (req.admin.name || ''));
    const rabigh = Object.values(d.districts || {}).find((x) => /رابغ/.test(x.name));
    const doneAll = Object.values(d.requests).filter((r) => !r.test && !r.internal && r.status === 'done');
    const doneHere = rabigh ? doneAll.filter((r) => (districts.nearest(r) || {}).id === rabigh.id).length : doneAll.length;
    const out = { role, goal: { target: 10, done: doneHere, label: rabigh ? 'طلبات مكتملة في ' + rabigh.name : 'طلبات مكتملة' } };
    if (role === 'marketer') { const mk = marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl }); if (mk.started) out.post = { pending: mk.pending, late: mk.late, tops: mk.tops }; }
    const jc = Object.values(journeys.contacts()).filter(own).map((c) => ({ ...journeys.view(c), registered: !!(c.phone && Object.values(d.users).some((u) => !u.test && u.phone === c.phone)) })).filter((c) => !c.done && c.script).sort((a, b) => b.step - a.step || a.createdAt - b.createdAt);
    if (role === 'owner' || role === 'marketer') {
      // الفعل الآن: خطوة إرسال/ترشيح. ما ينتظر ردّ الشخص (تأكيد/ترشيح قيد الاعتماد) يذهب لقائمة «ينتظرون»
      const snz = (c) => (journeys.contacts()[c.id] || {}).snoozeUntil > now();
      const act = jc.filter((c) => c.current && c.current.kind !== 'confirm' && !(c.current.kind === 'nominate' && c.nominated) && !snz(c));
      const t0 = new Date(); t0.setHours(0, 0, 0, 0);
      const mine = Object.values(journeys.contacts()).filter(own);
      out.queue = { count: act.length, next: act[0] || null, waiting: jc.filter((c) => !act.includes(c)).map((c) => ({ name: c.name, what: c.current.awaits, registered: c.registered })), doneToday: mine.reduce((n, c) => n + (c.history || []).filter((h) => h.at >= t0.getTime() && h.to > h.from).length, 0) };
    }
    if (role === 'owner') {
      out.decisions = [];
      for (const c of Object.values(journeys.contacts())) if (c.nominated && !c.nominated.approvedAt) out.decisions.push({ kind: 'approve', id: c.id, text: `${c.name} رُشّح لاستلام ${c.craft || ''} ${c.area || ''}`, by: c.nominated.by });
      const pp = finance.report().pendingPayments || []; if (pp.length) out.decisions.push({ kind: 'payments', text: `${pp.length} تحويل بانتظار تأكيدك`, tab: 'money' });
      { const mk = marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl }); if (mk.started ? mk.pending > 0 : mk.items.some((i) => i.ready)) out.decisions.push({ kind: 'post', text: mk.started ? `${mk.pending} منشور ينتظر نشرك اليوم` : 'خطة المحتوى جاهزة، ابدأها', tab: 'post' }); }
      { const mk = marketing.view({ adsDir: ADS_DIR(), baseUrl: cfg.baseUrl }); if (mk.started && mk.late > 0) out.decisions.push({ kind: 'postlate', text: `المسوّق لم ينشر (${mk.late}): ${mk.lateTops.join('، ')}`, tab: 'post' }); }
      const al = alerts.compute().filter((a) => a.sev === 'critical'); if (al.length) out.decisions.push({ kind: 'alerts', text: `${al.length} تنبيه حرج: ${al[0].title}`, tab: 'home' });
      const rs = Object.values(d.requests).filter((r) => !r.test && !r.internal);
      out.tiles = { live: rs.filter((r) => ['open', 'searching', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)).length, online: Object.values(d.workers).filter((w) => w.online && !w.test).length, newUsers: Object.values(d.users).filter((u) => !u.test && now() - (u.createdAt || 0) < 7 * 24 * 3600e3).length, done: doneAll.length };
    }
    if (role === 'finance') { const f = finance.report(); out.decisions = [{ kind: 'payments', text: `${(f.pendingPayments || []).length} تحويل بانتظار تأكيدك`, tab: 'money' }, { kind: 'due', text: `${f.dueFromWorkers} ريال عمولات مستحقة على الفنيين`, tab: 'money' }]; }
    return send(res, 200, out);
  }
  if (p === '/compensations' && m === 'GET') return send(res, 200, { items: Object.values(tickets.all()).filter((t) => t.compensation && t.compensation.status === 'owed').map((t) => { const q = db().requests[t.requestId] || {}; const u = db().users[q.customerId] || {}; const pt = (db().partners || {})[t.partnerId] || {}; return { ticketId: t.id, amount: t.compensation.amount, customer: u.name || '', phone: u.phone || null, partner: pt.name || '', at: t.compensation.at, split: t.compensation.split || null }; }) });
  mm = p.match(/^\/compensations\/([^/]+)\/paid$/);
  if (mm && m === 'POST') { const t = tickets.all()[mm[1]]; if (!t || !t.compensation || t.compensation.status !== 'owed') return fail(res, 404, 'غير موجود أو مصروف'); t.compensation.status = 'paid'; t.compensation.paidAt = now(); t.compensation.paidBy = req.admin && req.admin.name; const sp0 = require('./lib/compsplit').apply(t, req.admin && req.admin.name); { const q0 = db().requests[t.requestId]; if (q0) { engine.event(q0, 'ticket', `صُرف تعويضك ${t.compensation.amount} ريال: حوّلته لك الإدارة`, { side: 'o', name: 'المالك', role: 'المالك' }); pushRequest(q0); ping(q0.customerId, { title: 'صُرف تعويضك', body: `${t.compensation.amount} ريال حُوّلت لك`, data: { type: 'request', id: q0.id }, tag: 'cp-' + t.id }); } } audit('compensationPaid', { ticket: t.id, amount: t.compensation.amount, split: sp0, by: req.admin && req.admin.name }); store.save(); return send(res, 200, { ok: true, split: sp0 }); }
  const supInfo = (sid) => ({
    shops: Object.values(d.shops || {}).filter((x) => x.supervisorId === sid).length,
    due: (d.ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0),
  });
  if (p === '/staff' && m === 'GET') return send(res, 200, { items: Object.entries(d.staff || {}).map(([h, x]) => ({ id: h.slice(0, 10), name: x.name, role: x.role, roleName: ROLE_AR[x.role], at: x.at, email: x.email || null, districts: x.districts || [], districtNames: (x.districts || []).map((i) => (db().districts[i] || {}).name).filter(Boolean), ...(x.role === 'area' ? supInfo(h.slice(0, 10)) : {}) })) });
  if (p === '/staff' && m === 'POST') {
    if (!STAFF_ROLES.includes(body.role) || !String(body.name || '').trim()) return fail(res, 400, 'الاسم والدور مطلوبان');
    const dist = cleanDistricts(body.districts);
    if (body.role === 'area' && !dist.length) return fail(res, 400, 'اختر حياً واحداً على الأقل لمشرف المناطق');
    d.staff = d.staff || {};
    const email = String(body.email || '').trim().toLowerCase();
    if (email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'بريد غير صحيح');
      if (staffByEmail(email) || OWNER_EMAILS().includes(email)) return fail(res, 409, 'هذا البريد مضاف بالفعل');
      d.staff[sha('email:' + email)] = { name: String(body.name).trim().slice(0, 40), role: body.role, email, at: now(), ...(body.role === 'area' ? { districts: dist } : {}) };
      audit('addStaff', { name: body.name, role: body.role, google: true }); store.save();
      return send(res, 200, { email, roleName: ROLE_AR[body.role], note: `يدخل ${body.name} من ${cfg.baseUrl}/admin بزر «الدخول بحساب Google» بهذا البريد` });
    }
    const key = 'st_' + store.token();
    d.staff[sha(key)] = { name: String(body.name).trim().slice(0, 40), role: body.role, at: now(), ...(body.role === 'area' ? { districts: dist } : {}) };
    audit('addStaff', { name: body.name, role: body.role }); store.save();
    return send(res, 200, { key, roleName: ROLE_AR[body.role], note: 'احفظ المفتاح الآن، لا يظهر مرة أخرى' });
  }
  if (p === '/auth/bind-start' && m === 'POST') {
    if (!oauth.enabled().includes('google')) return fail(res, 400, 'Google غير مفعّل');
    const h = store.token(); d.handoff = d.handoff || {}; d.handoff[h] = { at: now(), done: false, purpose: 'bind', by: req.admin.name };
    store.save(); return send(res, 200, { url: oauth.authUrl('google', h) });
  }
  if (p === '/logout' && m === 'POST') {
    const mc = (req.headers.cookie || '').match(/(?:^|;\s*)dl_admin=([a-f0-9]{32})/);
    if (mc && d.adminSessions) delete d.adminSessions[sha(mc[1])];
    res.setHeader('set-cookie', 'dl_admin=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'); store.save();
    return send(res, 200, { ok: true });
  }
  if (p === '/owner-emails' && m === 'GET') return send(res, 200, { items: OWNER_EMAILS() });
  mm = p.match(/^\/staff\/([a-f0-9]{10})\/role$/);
  if (mm && m === 'POST') {
    if (!STAFF_ROLES.includes(body.role)) return fail(res, 400, 'دور غير صحيح');
    const h = Object.keys(d.staff || {}).find((x) => x.startsWith(mm[1])); if (!h) return fail(res, 404, 'غير موجود');
    const st = d.staff[h]; const old = st.role;
    if (body.role === 'area') {
      const dist = body.districts !== undefined ? cleanDistricts(body.districts) : (st.districts || []);
      if (!dist.length) return fail(res, 400, 'اختر حياً واحداً على الأقل لمشرف المناطق');
      st.districts = dist;
    } else delete st.districts;
    st.role = body.role; audit('staffRole', { name: st.name, from: old, to: body.role }); store.save();
    return send(res, 200, { ok: true, roleName: ROLE_AR[body.role] });
  }
  mm = p.match(/^\/staff\/([a-f0-9]{10})\/districts$/);
  if (mm && m === 'POST') {
    const h = Object.keys(d.staff || {}).find((x) => x.startsWith(mm[1])); if (!h) return fail(res, 404, 'غير موجود');
    if (d.staff[h].role !== 'area') return fail(res, 400, 'الأحياء لمشرف المناطق فقط');
    const dist = cleanDistricts(body.districts); if (!dist.length) return fail(res, 400, 'اختر حياً واحداً على الأقل');
    d.staff[h].districts = dist; audit('staffDistricts', { name: d.staff[h].name, n: dist.length }); store.save();
    return send(res, 200, { ok: true });
  }
  // من يمكن ترقيته: مستخدمو التطبيق ببريد موثّق وليسوا موظفين ولا مالكين
  if (p === '/users-promotable' && m === 'GET') {
    const owners = OWNER_EMAILS();
    const items = Object.values(d.users).filter((u) => !u.test && u.emailVerified && u.email && !owners.includes(String(u.email).toLowerCase()) && !staffByEmail(String(u.email).toLowerCase()))
      .map((u) => ({ id: u.id, name: u.name || '', email: String(u.email).toLowerCase(), phone: u.phone || null })).slice(0, 200);
    return send(res, 200, { items });
  }
  mm = p.match(/^\/staff\/([a-f0-9]{10})\/delete$/);
  if (mm && m === 'POST') { const h = Object.keys(d.staff || {}).find((x) => x.startsWith(mm[1])); if (!h) return fail(res, 404, 'غير موجود'); const nm = d.staff[h].name; const em0 = String(d.staff[h].email || '').toLowerCase(); d.formerStaff = d.formerStaff || {}; d.formerStaff[h.slice(0, 10)] = { name: nm, email: em0, phone: d.staff[h].phone || null, role: d.staff[h].role, at: now() }; delete d.staff[h]; const freed = network.release((x) => x.staffId === h.slice(0, 10) || (em0 && String(x.email || '').toLowerCase() === em0)); audit('removeStaff', { name: nm, invitesFreed: freed }); store.save(); return send(res, 200, { ok: true, invitesFreed: freed }); }

  mm = p.match(/^\/staff\/([a-f0-9]{10})\/detail$/);
  if (mm && m === 'GET') {   // شاشة المشرف الواحدة: بياناته ومحلاته ومستحقاته وما يمكن فعله به
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const h = Object.keys(d.staff || {}).find((x) => x.startsWith(mm[1])); if (!h) return fail(res, 404, 'غير موجود');
    const sup = d.staff[h]; const sid = mm[1];
    const shops = Object.values(d.shops || {}).filter((x) => x.supervisorId === sid).map((x) => ({ id: x.id, name: x.name || 'محل' }));
    const t = partners.supervisorTotals(sid);
    const others = Object.entries(d.staff).filter(([k, x]) => k !== h && x.role === 'area' && !x.test).map(([k, x]) => ({ id: k.slice(0, 10), name: x.name, districtNames: (x.districts || []).map((i) => (db().districts[i] || {}).name).filter(Boolean) }));
    return send(res, 200, { id: sid, name: sup.name, role: sup.role, roleName: ROLE_AR[sup.role], email: sup.email || null, phone: sup.phone || null, districtNames: (sup.districts || []).map((i) => (db().districts[i] || {}).name).filter(Boolean),
      shopsCount: shops.length, shops: shops.slice(0, 30), due: (d.ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0), paid: t.paid, orders: t.orders, others });
  }
  mm = p.match(/^\/staff\/([a-f0-9]{10})\/remove$/);
  if (mm && m === 'POST') {   // إزالة مشرف بخطوة واحدة: ينقل محلاته تلقائياً لمشرف حيّها، ويسحب صلاحيته ويحرّر دعوته، وبطلبه يحذف حسابه
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const h = Object.keys(d.staff || {}).find((x) => x.startsWith(mm[1])); if (!h) return fail(res, 404, 'غير موجود');
    const sup = d.staff[h]; const sid = mm[1]; const dsts = require('./lib/districts');
    const others = Object.entries(d.staff).filter(([k, x]) => k !== h && x.role === 'area' && !x.test);
    const mine = Object.values(d.shops || {}).filter((x) => x.supervisorId === sid);
    const plan = mine.map((sh) => { const dd = sh.lat != null ? dsts.nearest(sh) : null; const to = dd && others.find(([, x]) => (x.districts || []).includes(dd.id)); return { sh, to: to ? to[0].slice(0, 10) : null, toName: to ? to[1].name : null }; });
    const due = (d.ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0);
    const summary = { name: sup.name, shops: mine.length, movable: plan.filter((x) => x.to).length, due, targets: [...new Set(plan.filter((x) => x.to).map((x) => x.toName))] };
    if (body.dryRun) return send(res, 200, summary);
    const tt = String(body.transferTo || 'auto');
    if (/^[a-f0-9]{10}$/.test(tt) && tt !== sid) {   // نقل الكل إلى مشرف يختاره المدير
      const dest = others.find(([k]) => k.startsWith(tt)); if (!dest) return fail(res, 400, 'اختر مشرف مناطق قائماً');
      for (const x of plan) x.to = tt; summary.movable = plan.length; summary.targets = [dest[1].name];
      for (const i of Object.values(d.invites || {})) if (i.by && i.by.type === 'supervisor' && i.by.id === sid) i.by = { ...i.by, id: tt, name: dest[1].name };
    } else if (tt === 'none') { for (const x of plan) x.to = null; summary.movable = 0; summary.targets = []; }
    else if (tt === 'delete') { for (const x of plan) x.to = null; summary.movable = 0; summary.targets = []; }
    for (const x of plan) if (x.to) x.sh.supervisorId = x.to;
    let shopsDeleted = 0;
    if (tt === 'delete') {   // حذف محلاته نهائياً: تُغلق إحالاتها المفتوحة، وتبقى العمولات المكتسبة في السجل
      for (const x of plan) { for (const f of Object.values(d.referrals || {})) if (f.shopId === x.sh.id && ['pending', 'sent', 'new'].includes(f.status)) f.status = 'declined'; delete d.shops[x.sh.id]; shopsDeleted++; }
    }
    const em0 = String(sup.email || '').toLowerCase(); d.formerStaff = d.formerStaff || {}; d.formerStaff[sid] = { name: sup.name, email: em0, phone: sup.phone || null, role: sup.role, at: now() }; delete d.staff[h];
    const isMine = (x) => x.staffId === sid || (em0 && String(x.email || '').toLowerCase() === em0);
    const mineInv = Object.values(d.invites || {}).filter(isMine).map((x) => x.id);
    const freed = network.release(isMine);
    for (const id of mineInv) delete d.invites[id];   // يختفي من القائمة فعلاً: لا دعوة معاد تفعيلها تُبقي بطاقته (شكوى المالك 2026-12-09)
    let deleted = false; let blocked = null;
    if (body.deleteAccount === true && em0) {
      const u = Object.values(d.users).find((x) => x.emailVerified && String(x.email || '').toLowerCase() === em0);
      if (u) { const bl = account.blockers(u); if (bl.length) blocked = bl.join('. ').replace(/لديك/g, 'لديه').replace(/عليك/g, 'عليه'); else { const uid0 = u.id; account.remove(u, { by: req.admin.name }); network.release((x) => x.userId === uid0); deleted = true; for (const id of mineInv) delete d.invites[id]; } }
    }
    audit('removeSupervisor', { name: sup.name, moved: summary.movable, left: summary.shops - summary.movable, shopsDeleted, deleted, by: req.admin.name }); store.save();
    return send(res, 200, { ok: true, ...summary, left: summary.shops - summary.movable - shopsDeleted, shopsDeleted, invitesFreed: freed, deleted, blocked, ...(body.viaControl ? { gone: true } : {}) });
  }
  mm = p.match(/^\/staff\/([a-f0-9]{10})\/transfer$/);
  if (mm && m === 'POST') {   // نقل محلات مشرف (ودعواته المعلّقة) إلى مشرف آخر. العمولات المكتسبة تبقى لمن اكتسبها
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const to = String(body.toId || ''); const toEntry = Object.entries(d.staff || {}).find(([h, x]) => h.startsWith(to) && x.role === 'area' && !x.test);
    if (!/^[a-f0-9]{10}$/.test(to) || !toEntry) return fail(res, 400, 'اختر مشرف مناطق قائماً');
    if (to === mm[1]) return fail(res, 400, 'هذا هو المشرف نفسه');
    let shops = 0; let invs = 0;
    for (const x of Object.values(d.shops || {})) if (x.supervisorId === mm[1]) { x.supervisorId = to; shops++; }
    for (const i of Object.values(d.invites || {})) if (i.by && i.by.type === 'supervisor' && i.by.id === mm[1]) { i.by = { ...i.by, id: to, name: toEntry[1].name }; invs++; }
    audit('transferShops', { from: mm[1], to, shops, invites: invs, by: req.admin.name }); store.save();
    return send(res, 200, { ok: true, shops, invites: invs });
  }

  // ───── غرفة العمليات: طلب واحد بكل تفاصيله ومحلاته، وتسجيل ردودهم بدل الوكيل الآلي
  mm = p.match(/^\/requests\/([^/]+)\/detail$/);
  if (mm && m === 'GET') {
    const r = d.requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود');
    if (!inScope(req.admin, r)) return fail(res, 403, 'خارج نطاق أحيائك');
    const shops = r.referrals.map((id) => d.referrals[id]).filter(Boolean).map((f) => {
      const shop = d.shops[f.shopId]; if (!shop) return null;
      const link = `${cfg.baseUrl}/r/${f.token}`;
      const text = `${agent.openingForShop(shop, r, link)}\nأو افتحوا للإيقاف: ${link}/stop`;
      const o = d.outbox.find((x) => x.requestId === r.id && x.shopId === shop.id);
      const w = f.workerId ? d.workers[f.workerId] : null;
      return { refId: f.id, outboxId: o ? o.id : null, shop: shop.name, phone: shop.phone, km: Math.round(km(r, shop) * 10) / 10, status: f.status, sent: !!(o && (o.manualSent || o.live)), sentAt: o ? (o.manualSent || o.at || null) : null,
        text, wa: `https://wa.me/${shop.phone}?text=${encodeURIComponent(text)}`, app: `whatsapp://send?phone=${shop.phone}&text=${encodeURIComponent(text)}`, nominated: w ? { name: w.name, phone: w.phone, eta: f.etaMin } : null };
    }).filter(Boolean).sort((a, b) => a.km - b.km);
    const u = d.users[r.customerId] || {};
    return send(res, 200, { ...requestView(r), customerPhone: u.phone || null, customerName: u.name || '', shops, round: r.round || 0, maxRounds: cfg.maxRounds, recruit: expansion.supply(r) });
  }
  mm = p.match(/^\/referrals\/([^/]+)\/(nominate|decline)$/);
  if (mm && m === 'POST') {
    const f = d.referrals[mm[1]]; if (!f) return fail(res, 404, 'غير موجود');
    const r = d.requests[f.requestId]; const shop = d.shops[f.shopId]; if (!r || !shop) return fail(res, 404, 'غير موجود');
    if (['cancelled', 'done', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)) return fail(res, 400, 'الطلب لم يعد مفتوحاً');
    if (mm[2] === 'decline') { f.status = 'declined'; audit('referralDecline', { ref: f.id, shop: shop.name , by: req.admin && req.admin.name}); store.save(); return send(res, 200, { ok: true }); }
    const phone = normPhone(body.phone); const name = String(body.name || '').trim().slice(0, 60);
    if (!phone || !name) return fail(res, 400, 'الاسم ورقم الجوال مطلوبان');
    const w = core.nominate({ ref: f, shop, req: r, name, phone, eta: body.eta });
    audit('referralNominate', { ref: f.id, shop: shop.name, worker: name , by: req.admin && req.admin.name});
    notifyNomination(r, shop, w, f);
    return send(res, 200, { ok: true });
  }
  mm = p.match(/^\/linklog\/([^/]+)\/resolve$/);
  if (mm && m === 'POST') { if (!network.resolve(mm[1])) return fail(res, 404, 'غير موجود'); audit('linkResolve', { id: mm[1], by: req.admin && req.admin.name }); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/requests\/([^/]+)\/(send|nudge|hold|transfer)$/);   // القرار بضغطة من السكرتير
  if (mm && m === 'POST') {
    const r = d.requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود');
    if (!inScope(req.admin, r)) return fail(res, 403, 'خارج نطاقك');
    if (mm[2] === 'transfer') {   // المحل المسؤول بلا فني: يُحوَّل الطلب لمحل له فني (يصير مسؤوله)
      const np = (d.partners || {})[String(body.partnerId || '')]; if (!np || np.status !== 'active' || !np.userId) return fail(res, 400, 'اختر محلاً له حساب');
      r.cover = { ...(r.cover || {}), pt: np.id, forced: true, ptKm: null };
      engine.event(r, 'reassigned', `حوّل ${adminBy(req).name} الطلب إلى محل ${np.name} ليرسل فنياً`, adminWho(req)); store.save(); pushRequest(r);
      if (np.userId) ping(np.userId, { title: 'وصلك طلب ينتظر', body: `حوّله ${adminWho(req).role} إلى محلك: أرسل فنياً`, data: { type: 'secretary' }, tag: 'tr-' + r.id, urgent: true });
      return send(res, 200, { ok: true });
    }
    const w = d.workers[String(body.workerId || '')]; if (!w) return fail(res, 404, 'الفني غير موجود');
    const e = mm[2] === 'send' ? sendWorker(r, w, adminWho(req)) : mm[2] === 'nudge' ? nudgeWorker(r, w, adminWho(req)) : holdWorker(r, w, adminWho(req));
    if (!e) audit('request' + mm[2], { id: r.id, worker: w.name, by: adminBy(req).name });
    return e ? fail(res, 400, e) : send(res, 200, { ok: true });
  }
  mm = p.match(/^\/workers\/([^/]+)\/(release|keep|resend)$/);
  if (mm && m === 'POST') {
    const w = d.workers[mm[1]]; if (!w || !w.hold) return fail(res, 404, 'غير موجود');
    const r0 = d.requests[w.hold.request]; if (r0 && !inScope(req.admin, r0)) return fail(res, 403, 'خارج نطاقك');
    const e = releaseWorker(w, mm[2] === 'resend' ? 'send' : mm[2] === 'keep' ? 'keep' : 'resume', adminWho(req));
    return e ? fail(res, 400, e) : send(res, 200, { ok: true });
  }
  mm = p.match(/^\/requests\/([^/]+)\/revive$/);
  if (mm && m === 'POST') { const r = d.requests[mm[1]]; if (!r || !inScope(req.admin, r)) return fail(res, 404, 'غير موجود'); const o = await reviveReq(r, adminBy(req)); return o.ok ? send(res, 200, o) : fail(res, 400, o.error); }
  mm = p.match(/^\/requests\/([^/]+)\/(expand|close|reassign)$/);
  if (mm && m === 'POST') {
    const r = d.requests[mm[1]]; if (!r) return fail(res, 404, 'غير موجود');
    if (mm[2] === 'reassign') {   // الفني المقبول اختفى أو تأخر: يُسحب منه الطلب ويعود للبحث عن غيره، ويُبلَّغ الطرفان
      if (!['assigned', 'enroute'].includes(r.status) || !r.assignedWorkerId) return fail(res, 400, 'الطلب ليس عند فني لم يصل بعد');
      const old = d.workers[r.assignedWorkerId];
      r.dropped = [...(r.dropped || []), { workerId: r.assignedWorkerId, at: now(), by: req.admin && req.admin.name }];
      r.assignedWorkerId = null; delete r.assignedShopId; delete r.arrivalCode; r.offers = (r.offers || []).filter((o) => !old || o.workerId !== old.id);
      r.deadline = now() + 60 * 60000;
      engine.event(r, 'reassigned', `سحب ${adminBy(req).name} الطلب من ${old ? old.name : 'الفني'} لتأخره، ونبحث عن فني آخر`, adminBy(req));
      await engine.dispatch(r);
      if (old) r.notified = (r.notified || []).filter((id) => id !== old.id);
      audit('requestReassign', { request: r.id, from: old && old.name, by: req.admin && req.admin.name }); store.save(); pushRequest(r);
      if (old && old.userId) { rt.emit(old.userId, 'requestClosed', { id: r.id }); ping(old.userId, { title: 'سُحب منك الطلب', body: 'تأخرت عن موعد العميل فحُوِّل لفني آخر', data: { type: 'request', id: r.id }, tag: 'req-' + r.id }); }
      ping(r.customerId, { title: 'نبحث لك عن فني آخر', body: 'تأخر الفني السابق، فأعدنا طلبك للبحث', data: { type: 'request', id: r.id }, tag: 'req-' + r.id });
      return send(res, 200, { ok: true, status: r.status });
    }
    if (mm[2] === 'close') {
      if (['done', 'cancelled'].includes(r.status)) return fail(res, 400, 'الطلب منتهٍ');
      const why = String(body.reason || '').trim().slice(0, 200);
      r.status = 'cancelled'; r.cancelReason = 'admin'; r.cancelledAt = now(); r.closedBy = adminBy(req); if (why) r.closeNote = why;
      engine.event(r, 'cancelled', `أغلق الطلب ${r.closedBy.name} (${r.closedBy.role})${why ? `: ${why}` : (r.assignedWorkerId ? '' : ' لأنه لم يجد فنياً')}`, r.closedBy); audit('requestClose', { request: r.id , by: req.admin && req.admin.name}); store.save(); pushRequest(r); return send(res, 200, { ok: true });
    }
    if (!['searching', 'waiting', 'open'].includes(r.status)) return fail(res, 400, 'الطلب لم يعد في البحث');
    r.expandedAt = now();
    const n = await engine.expand(r, Math.min(20, Number(body.n) || 10)); audit('requestExpand', { request: r.id, added: n , by: req.admin && req.admin.name}); store.save(); pushRequest(r);
    return send(res, 200, { added: n });
  }
  if (p === '/dispatch-queue' && m === 'GET') {
    const groups = {};
    for (const o of d.outbox) {
      if (!o.manual) continue;
      const r = d.requests[o.requestId]; const shop = d.shops[o.shopId];
      if (!r || !shop) continue;
      const g = (groups[r.id] = groups[r.id] || { requestId: r.id, services: svcCards(r, null), craft: r.craft, status: r.status, createdAt: r.createdAt, desc: r.desc, items: [] });
      const ref = Object.values(d.referrals).find((f) => f.requestId === r.id && f.shopId === shop.id);
      const link = ref ? `${cfg.baseUrl}/r/${ref.token}` : '';
      const text = `${agent.openingForShop(shop, r, link)}\nأو افتحوا للإيقاف: ${link}/stop`;
      g.items.push({ id: o.id, shop: shop.name, phone: shop.phone, km: Math.round(km(r, shop) * 10) / 10, sent: !!o.manualSent, wa: `https://wa.me/${shop.phone}?text=${encodeURIComponent(text)}`, app: `whatsapp://send?phone=${shop.phone}&text=${encodeURIComponent(text)}` });
    }
    const list = Object.values(groups).filter((g) => ['searching', 'open', 'waiting'].includes(g.status) || g.items.some((x) => !x.sent)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
    list.forEach((g) => g.items.sort((a, b) => a.km - b.km));
    return send(res, 200, { items: list, pending: list.reduce((n, g) => n + g.items.filter((x) => !x.sent).length, 0) });
  }
  mm = p.match(/^\/outbox\/([^/]+)\/mark$/);
  if (mm && m === 'POST') { const o = d.outbox.find((x) => x.id === mm[1]); if (!o) return fail(res, 404, 'غير موجود'); o.manualSent = body.sent === false ? null : now(); o.manualBy = req.admin.name; { const sh = d.shops[o.shopId]; if (sh && o.manualSent && sh.status === 'unreached') sh.status = 'contacted'; } store.save(); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/outbox\/mark-request$/);
  if (mm && m === 'POST') { let n = 0; for (const o of d.outbox) if (o.manual && o.requestId === body.requestId && !o.manualSent) { o.manualSent = now(); o.manualBy = req.admin.name; n++; const sh = d.shops[o.shopId]; if (sh && sh.status === 'unreached') sh.status = 'contacted'; } audit('markAllSent', { request: body.requestId, n }); store.save(); return send(res, 200, { marked: n }); }

  if (p === '/popup-test' && m === 'POST') {
    // اختبار النافذة المنبثقة: بطاقة «طلب جديد» تجريبية تُدفع لجلسات الموظفين المتصلة فقط (لا طلب حقيقي)
    let n = 0;
    for (const u of staffUsers()) {
      if (!rt.isOnline(u.id)) continue;
      const w = Object.values(db().workers).find((x) => x.userId === u.id); const craft = (w && w.craft) || 'plumbing';
      const services = (catalog[craft] || []).slice(0, 2).map((x) => ({ id: x.id, icon: x.icon, name: x.name, price: x.price }));
      rt.emit(u.id, 'newRequest', { id: 'popup-test', craft, desc: 'اختبار النافذة', lat: 0, lng: 0, distanceKm: 0.5, createdAt: Date.now(), expiresAt: Date.now() + 600000, offers: 0, myOffer: null, services, quote: services.reduce((a2, x) => a2 + x.price, 0), canFree: false, freeTaken: 0 });
      n++;
    }
    return send(res, 200, { sentTo: n });
  }
  if (p === '/districts' && m === 'GET') return send(res, 200, districts.overview());
  if (p === '/districts' && m === 'POST') { const r = districts.upsert(body); audit('districtUpsert', { name: body.name, by: req.admin && req.admin.name }); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  mm = p.match(/^\/workers\/([^/]+)\/shops$/);
  if (mm && m === 'GET') { const w = d.workers[mm[1]]; const cur = w && w.autoPlaced && (d.partners || {})[w.partnerId]; return w ? send(res, 200, { items: partners.suggestFor(w), pending: cur ? { partnerId: cur.id, name: cur.name } : null }) : fail(res, 404, 'غير موجود'); }
  mm = p.match(/^\/workers\/([^/]+)\/sponsor$/);
  if (mm && m === 'POST') {
    const w = d.workers[mm[1]]; const pt = (d.partners || {})[body.partnerId]; if (!w || !pt) return fail(res, 404, 'غير موجود');
    const by = req.admin && req.admin.name;
    if (body.suggest && !partners.hasAccount(pt)) return fail(res, 409, 'هذا المحل لم يسجّل في التطبيق بعد، فلا يستطيع القبول');
    if (body.suggest) delete w.shopNotified;   // إعادة الإرسال لنفس المحل تذكير له بإشعار جديد
    partners.linkTo(w, pt, !body.suggest, by); audit(body.suggest ? 'suggestShop' : 'linkSponsor', { worker: w.id, partner: pt.name, by });
    const own = d.users[pt.userId];
    return send(res, 200, { ok: true, pending: !!body.suggest, shop: pt.name, notify: !!(own && (own.devices || []).length) });
  }
  if (p === '/districts/discover' && m === 'POST') {
    // يكمّل الحرف الناقصة في الأحياء: بحث Google Places واحد لكل (حي × حرفة)، ضمن السقف الشهري، ويُخزَّن 30 يوماً فقط
    const crafts = (Array.isArray(body.crafts) && body.crafts.length ? body.crafts : cfg.crafts.filter((c) => c.id !== 'other').map((c) => c.id)); const max = Math.min(60, Number(body.max) || 40);
    const out = { calls: 0, added: 0, withPhone: 0, skipped: {}, errors: 0 };
    outer: for (const dd of districts.list()) for (const c of crafts) {
      if (out.calls >= max) break outer;
      try { const r = await places.discover({ craft: c, lat: dd.lat, lng: dd.lng }); if (r.skipped) { out.skipped[r.skipped] = (out.skipped[r.skipped] || 0) + 1; if (r.skipped === 'monthly cap') break outer; continue; } out.calls++; out.added += r.added || 0; out.withPhone += r.withPhone || 0; }
      catch (e) { out.errors++; logErr(e); }
    }
    audit('districtsDiscover', { ...out, by: req.admin && req.admin.name }); store.save();
    return send(res, 200, { ...out, usage: places.usage()[places.monthKey()] || 0, cap: places.cap() });
  }
  if (p === '/control' && m === 'GET') {
    const f = control.fund(); const ws = Object.values(d.workers).filter((w) => !w.test).map((w) => ({ id: w.id, name: w.name, craft: w.craft, partner: w.partnerId && d.partners && d.partners[w.partnerId] ? d.partners[w.partnerId].name : null, ...control.suspicion(w) })).filter((x) => x.level !== 'ok').sort((a, b) => b.score - a.score);
    return send(res, 200, { fund: { in: f.in, out: f.out, balance: f.in - f.out }, claims: f.claims.slice(-50).reverse(), suspects: ws, arrivalM: control.arrivalM(), warrantyDays: control.warrantyDays() });
  }
  if (p === '/rollout' && m === 'GET') {
    const crafts = cfg.crafts.filter((c) => c.id !== 'other'); const ov = districts.overview(); const active = String(process.env.ACTIVE_CRAFTS || '').split(',').filter(Boolean);
    const W = { none: 0, shop: 33, team: 66, live: 100 };
    const statusOf = (dId, craft) => {
      const sid = (d.responsibles || {})[dId] && d.responsibles[dId][craft]; if (!sid) return 'none';
      const pt = partners.byShop(sid); if (!pt) return 'shop';
      const ws = partners.workersOf(pt).filter((w) => w.craft === craft && w.verified);
      if (!ws.length) return 'shop';
      return ws.some((w) => (w.jobs || 0) > 0 || Object.values(d.requests).some((r) => r.assignedWorkerId === w.id && r.status === 'done')) ? 'live' : 'team';
    };
    const grid = ov.districts.map((dd) => ({ id: dd.id, name: dd.name, slots: Object.fromEntries(crafts.map((c) => [c.id, statusOf(dd.id, c.id)])) }));
    const pct = (cells) => cells.length ? Math.round(cells.reduce((a, st) => a + W[st], 0) / cells.length) : 0;
    const craftRows = crafts.map((c) => { const cells = grid.map((g) => g.slots[c.id]); return { id: c.id, name: c.name, active: active.includes(c.id), pct: pct(cells), none: cells.filter((x) => x === 'none').length, shop: cells.filter((x) => x === 'shop').length, team: cells.filter((x) => x === 'team').length, live: cells.filter((x) => x === 'live').length }; });
    const phase = (id, title, goal, pairs) => { const cells = pairs.map(([di, cr]) => (grid[di] ? grid[di].slots[cr] : 'none')); return { id, title, goal, pct: pct(cells), done: cells.length > 0 && cells.every((x) => x === 'live') }; };
    const all = (crs) => grid.flatMap((g, i) => crs.map((c) => [i, c]));
    const phases = [
      phase(1, 'تجربة حي واحد', 'مشرف واحد وعماله وعشرة طلبات للمكيفات في أول حي', [[0, 'ac']]),
      phase(2, 'المكيفات في كل جدة', 'مشرف نشط لكل حي في حرفة المكيفات', all(['ac'])),
      phase(3, 'السباكة والكهرباء', 'نفس التغطية للحرفتين', all(['plumbing', 'electric'])),
      phase(4, 'الدهان والنجارة', 'الحرفتان المتبقيتان', all(['paint', 'carpentry'])),
      phase(5, 'جدة بكل حرفها', 'كل الأحياء بكل الحرف', all(crafts.map((c) => c.id))),
    ];
    return send(res, 200, { overall: pct(grid.flatMap((g) => Object.values(g.slots))), crafts: craftRows, phases, districts: grid, total: grid.length * crafts.length });
  }
  if (p === '/identities' && m === 'GET') {
    const items = Object.values(d.workers).filter((x) => x.idStatus === 'pending').sort((a, b) => a.idAt - b.idAt).map((x) => ({ id: x.id, name: x.name, phone: x.phone, craft: x.craft, at: x.idAt, partner: x.partnerId && d.partners && d.partners[x.partnerId] ? d.partners[x.partnerId].name : null }));
    return send(res, 200, { items, required: process.env.REQUIRE_ID === '1' });
  }
  mm = p.match(/^\/identities\/([^/]+)\/image$/);
  if (mm && m === 'GET') {
    const x = d.workers[mm[1]]; if (!x || !x.idFile) return fail(res, 404, 'لا صورة');
    const f = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'ids', path.basename(x.idFile));
    if (!fs.existsSync(f)) return fail(res, 404, 'لا صورة');
    res.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(f));
  }
  mm = p.match(/^\/identities\/([^/]+)\/(approve|reject)$/);
  if (mm && m === 'POST') {
    const x = d.workers[mm[1]]; if (!x || x.idStatus !== 'pending') return fail(res, 400, 'غير موجود أو محسوم');
    x.idStatus = mm[2] === 'approve' ? 'approved' : 'rejected'; x.idNote = mm[2] === 'reject' ? String(body.note || 'الصورة غير واضحة، أعد رفعها').slice(0, 200) : null; x.idReviewedAt = now();
    if (mm[2] === 'approve') x.verified = true;
    audit('identity-' + mm[2], { worker: x.id }); store.save();
    if (x.userId) ping(x.userId, { title: mm[2] === 'approve' ? 'تم توثيق هويتك' : 'هويتك تحتاج إعادة رفع', body: mm[2] === 'approve' ? 'يمكنك الآن استقبال الطلبات' : x.idNote, data: { type: 'identity' }, tag: 'id-' + x.id });
    return send(res, 200, { ok: true, idStatus: x.idStatus });
  }
  if (p === '/backups' && m === 'GET') return send(res, 200, require('./lib/backup').status());
  { const pga = p.match(/^\/pgroups(\/.*)?$/); if (pga) { if (!['owner', 'area'].includes(req.admin.role)) return fail(res, 403, 'غير مسموح'); return pgHandle(req, res, m, pga[1] || '', { role: req.admin.role, id: req.admin.name || req.admin.role, admin: req.admin, inScope }, body, () => { try { return require('./lib/tasks').list({ ...req.admin, cap: 2 }, { inScope, userInScope }, { can: (mt, pt) => roleAllows(req.admin.role, mt, pt), expansionInvite }).items; } catch (e) { return []; } }); } }
  if (p === '/finance' && m === 'GET') return send(res, 200, { ...finance.report(), payTo: finance.payTo() });
  if (p === '/finance/payto' && m === 'POST') {
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const r = finance.setPayTo(body); if (!r.ok) return fail(res, 400, r.error);
    audit('payTo', { by: req.admin.name, set: !!r.payTo }); store.save();
    return send(res, 200, r);
  }
  if (p === '/recruiters/money' && m === 'GET') {   // فنيون جلبوا فنيين: مستحقاتهم (من حصة المحل)
    const ids = [...new Set((d.ledger || []).filter((e) => e.kind === 'recruiter' && e.status !== 'void').map((e) => e.recruiterId))];
    const items = ids.map((id) => { const w = d.workers[id]; const t = partners.recruiterTotals(id); return { id, name: w ? w.name : 'فني', phone: w ? w.phone : null, orders: t.orders, total: t.total, paid: t.paid, due: t.due }; }).sort((a, b) => b.due - a.due);
    return send(res, 200, { items, perOrder: partners.recruitFlat() });
  }
  mm = p.match(/^\/recruiters\/([^/]+)\/settle$/);
  if (mm && m === 'POST') {
    let n = 0; let sum = 0;
    for (const e of d.ledger || []) if (e.kind === 'recruiter' && e.recruiterId === mm[1] && e.status === 'accrued' && !(body.before && e.at >= body.before)) { e.status = 'paid'; e.paidAt = now(); e.paidBy = req.admin && req.admin.name; n++; sum += e.share; }
    if (!n) return fail(res, 404, 'لا مبلغ مستحق له');
    audit('recruiterPaid', { worker: mm[1], sum, by: req.admin && req.admin.name }); store.save();
    const w = d.workers[mm[1]]; if (w && w.userId) ping(w.userId, { title: 'حُوّلت لك حصتك من فريقك', body: `${sum} ريال`, data: { type: 'earnings' }, tag: 'recruitmoney' });
    return send(res, 200, { ok: true, entries: n, sum });
  }
  if (p === '/supervisors/money' && m === 'GET') {
    const items = Object.entries(d.staff || {}).filter(([, x]) => x.role === 'area' && !x.test).map(([h, x]) => {
      const t = partners.supervisorTotals(h.slice(0, 10));
      const due = (d.ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === h.slice(0, 10) && e.status === 'accrued' && !collection.isHeld(e)).reduce((a, e) => a + e.share, 0);
      return { id: h.slice(0, 10), name: x.name, phone: x.phone || null, orders: t.orders, total: t.total, paid: t.paid, due };
    });
    const known = new Set(items.map((x) => x.id));
    for (const sid of new Set((d.ledger || []).filter((e) => e.kind === 'supervisor' && e.status === 'accrued' && !known.has(e.staffId)).map((e) => e.staffId))) {   // مشرف سُحبت صلاحيته وله مستحقات: لا تضيع
      const t = partners.supervisorTotals(sid); const f = (d.formerStaff || {})[sid] || {};
      const due = (d.ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued' && !collection.isHeld(e)).reduce((a, e) => a + e.share, 0);
      items.push({ id: sid, name: f.name || 'مشرف سابق', phone: f.phone || null, orders: t.orders, total: t.total, paid: t.paid, due, former: true });
    }
    items.sort((a, b) => b.due - a.due || b.total - a.total);
    return send(res, 200, { items });
  }
  mm = p.match(/^\/commissions\/([^/]+)\/(void|keep)$/);
  if (mm && m === 'POST') {
    const inv = require('./lib/invoices'); const c = (d.commissions || []).find((x) => x.id === mm[1]); const q = c && d.requests[c.requestId];
    if (!c || !inv.disputed(c)) return fail(res, 404, 'لا اعتراض مفتوح');
    if (req.admin.role !== 'owner' && !(q && inScope(req.admin, q) && inv.disputeStage(c) === 'supervisor')) return fail(res, 403, 'ليس بيدك');
    const o = inv.decide(c.id, mm[2] === 'void', req.admin.name); if (!o.ok) return fail(res, 400, o.error);
    if (q) engine.event(q, 'money', mm[2] === 'void' ? 'حُذفت عمولة الطلب بعد اعتراض الفني' : 'العمولة ثابتة: رُدّ اعتراض الفني', adminBy(req));
    const w0 = d.workers[c.workerId]; if (w0 && w0.userId) ping(w0.userId, { title: mm[2] === 'void' ? 'قُبل اعتراضك وحُذفت العمولة' : 'رُدّ اعتراضك: العمولة ثابتة', body: c.dispute.label, data: { type: 'dues' }, tag: 'dsp-' + c.id });
    audit('commissionDecide', { id: c.id, ok: mm[2] }); store.save(); return send(res, 200, { ok: true });
  }
  mm = p.match(/^\/partners\/([^/]+)\/payout-(resolved|reopen)$/);
  if (mm && m === 'POST') {
    let n = 0; for (const e of d.ledger || []) if (e.partnerId === mm[1] && e.ack === 'missing') { if (mm[2] === 'reopen') { e.status = 'accrued'; delete e.paidAt; } delete e.ack; n++; }
    if (!n) return fail(res, 404, 'لا بلاغ صرف'); audit('payoutIssue', { partner: mm[1], how: mm[2] }); store.save(); return send(res, 200, { ok: true });
  }
  if (p === '/shop-owes' && m === 'GET') return send(res, 200, { items: require('./lib/shopcollect').allOwes() });
  mm = p.match(/^\/partners\/([^/]+)\/remit$/);
  if (mm && m === 'POST') { const o = require('./lib/shopcollect').remit(mm[1], req.admin && req.admin.name); if (!o.ok) return fail(res, 400, o.error); audit('shopRemit', { partner: mm[1], amount: o.amount, by: req.admin && req.admin.name }); const pt = (d.partners || {})[mm[1]]; if (pt && pt.userId) ping(pt.userId, { title: 'سُجّل استلام حوالتك الشهرية ✓', body: `${o.amount} ريال عن ${o.orders} طلب`, data: { type: 'payment' }, tag: 'remit' }); return send(res, 200, o); }
  if (p === '/payouts/settle' && m === 'POST') {   // «صرف الشهر»: حصص كل المحلات والمشرفين في تسجيل واحد (المالك يحوّل من بنكه أولاً)
    const lab = !!(req.admin && req.admin.lab); let n = 0; let sum = 0; const who = [];
    for (const x of require('./lib/invoices').payouts(now(), lab)) {
      const mine = (d.ledger || []).filter((e) => e.status === 'accrued' && !collection.isHeld(e) && e.kind !== 'compensation' && e.at < x.before && (x.kind === 'shop' ? e.kind !== 'supervisor' && e.partnerId === x.id : e.kind === 'supervisor' && e.staffId === x.id));
      for (const e of mine) { e.status = 'paid'; e.paidAt = now(); e.paidBy = req.admin && req.admin.name; if (x.kind === 'shop') delete e.ack; n++; sum += e.share; }
      if (!mine.length) continue; who.push(x.name);
      const uid = x.kind === 'shop' ? ((d.partners || {})[x.id] || {}).userId : null;
      if (uid) { rt.emit(uid, 'money', {}); ping(uid, { title: 'صُرفت لك حصتك', body: `${x.amount} ريال · هل وصلت؟`, data: { type: 'payout' }, tag: 'payout' }); }
      if (x.kind === 'sup') { const se = Object.entries(d.staff || {}).find(([h]) => h.startsWith(x.id)); if (se) for (const u of Object.values(d.users).filter((u) => u.emailVerified && String(u.email || '').toLowerCase() === se[1].email)) { rt.emit(u.id, 'money', {}); ping(u.id, { title: 'حُوّلت لك عمولتك', body: `${x.amount} ريال`, data: { type: 'supmoney' }, tag: 'supmoney' }); } }
    }
    if (!n) return fail(res, 404, 'لا حصص تنتظر الصرف');
    audit('payoutsAll', { n, sum, who, by: req.admin && req.admin.name }); store.save(); return send(res, 200, { ok: true, entries: n, sum, who });
  }
  mm = p.match(/^\/supervisors\/([a-f0-9]{10})\/settle$/);
  if (mm && m === 'POST') {   // «حوّلتُ له»: تسجيل أن المبلغ حُوّل خارج التطبيق
    let n = 0; let sum = 0;
    for (const e of d.ledger || []) if (e.kind === 'supervisor' && e.staffId === mm[1] && e.status === 'accrued' && !collection.isHeld(e) && !(body.before && e.at >= body.before)) { e.status = 'paid'; e.paidAt = now(); e.paidBy = req.admin && req.admin.name; n++; sum += e.share; }
    if (!n) return fail(res, 404, 'لا مبلغ مستحق له');
    audit('supervisorPaid', { staff: mm[1], sum, by: req.admin && req.admin.name }); store.save();
    const se = Object.entries(d.staff || {}).find(([h]) => h.startsWith(mm[1]));
    if (se) for (const u of Object.values(d.users).filter((u) => u.emailVerified && String(u.email || '').toLowerCase() === se[1].email)) ping(u.id, { title: 'حُوّلت لك عمولتك', body: `${sum} ريال`, data: { type: 'supmoney' }, tag: 'supmoney' });
    return send(res, 200, { ok: true, entries: n, sum });
  }
  mm = p.match(/^\/payments\/([^/]+)\/receipt$/);
  if (mm && m === 'GET') {
    const y = (d.payments || []).find((x) => x.id === mm[1]); const f = y && y.receipt && path.join(dataDir('private'), path.basename(y.receipt));
    if (!f || !fs.existsSync(f)) return fail(res, 404, 'لا صورة');
    return send(res, 200, { image: `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}` });
  }
  mm = p.match(/^\/payments\/([^/]+)\/(confirm|reject)$/);
  if (mm && m === 'POST') { const x = mm[2] === 'confirm' ? finance.confirmPayment(mm[1], req.admin && req.admin.name) : finance.rejectPayment(mm[1], body.note); if (!x.ok) return fail(res, 400, x.error); audit('payment-' + mm[2], { id: mm[1] });
    if (x.payment.by0) ping(x.payment.by0, mm[2] === 'confirm' ? { title: 'تأكد الإيصال الذي رفعته ✓', body: `${(d.workers[x.payment.workerId] || {}).name || ''} · ${x.payment.amount} ريال`, data: { type: 'collect' }, tag: 'col-up' } : { title: 'إيصال رفعته لم يصل مبلغه', body: (d.workers[x.payment.workerId] || {}).name || '', data: { type: 'collect' }, tag: 'col-up', urgent: true });
    const pw0 = d.workers[x.payment.workerId]; if (pw0 && pw0.userId) rt.emit(pw0.userId, 'money', {}); if (pw0) ping(pw0.userId, mm[2] === 'confirm' ? { title: 'وصل مبلغك ✓', body: `${x.payment.amount} ريال`, data: { type: 'payment' }, tag: 'pay' } : { title: 'إيصالك لم يتأكد', body: x.payment.note || 'ارفع إيصالاً صحيحاً', data: { type: 'payment' }, tag: 'pay', urgent: true });
    return send(res, 200, x); }
  mm = p.match(/^\/coverage\/([^/]+)\/contacted$/);
  if (mm && m === 'POST') { if (!require('./lib/coverage').mark(mm[1], !!body.undo)) return fail(res, 404, 'غير موجود'); return send(res, 200, { ok: true }); }
  if (p === '/coverage' && m === 'GET') return send(res, 200, require('./lib/coverage').report());
  // المرحلة: حي واحد مفتوح حتى تكتمل حرفه الخمس بمحل منضم وصورة باركود، والمالك وحده يقفله
  const stage = require('./lib/stage'); const stageDir = () => dataDir('private');
  const stageInvite = (s, g, craft, rating) => { if (g && g.requests) { const i = expansionInvite(s, g, rating); return { text: i.text, wa: i.wa }; } const t = require('./lib/coverage').inviteText(s, [g.name]); return { text: t, wa: `https://wa.me/${String(s.phone).replace(/\D/g, '')}?text=${encodeURIComponent(t)}` }; };
  if (p === '/stage' && m === 'GET') return send(res, 200, stage.view({ invite: stageInvite }));
  if (p === '/stage/qr' && m === 'POST') { const r = stage.savePhoto(String(body.shopId || ''), body.image, req.admin && req.admin.name, stageDir()); if (!r.ok) return fail(res, r.code, r.error); audit('stageQr', { shop: body.shopId, by: req.admin && req.admin.name }); return send(res, 200, { ok: true }); }
  if (p === '/stage/qr/remove' && m === 'POST') { if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط'); if (!stage.removePhoto(String(body.shopId || ''), stageDir())) return fail(res, 404, 'لا صورة'); audit('stageQrRemove', { shop: body.shopId, by: req.admin.name }); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/stage\/qr\/([^/]+)\/image$/);
  if (mm && m === 'GET') { const fl = stage.photoFile(mm[1]); const f = fl && path.join(stageDir(), path.basename(fl)); if (!f || !fs.existsSync(f)) return fail(res, 404, 'لا صورة'); res.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(f)); }
  if (p === '/stage/close' && m === 'POST') { if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط'); const r = stage.close(req.admin.name); if (!r.ok) return fail(res, 400, r.error); audit('stageClose', { district: r.closed, by: req.admin.name }); store.save(); return send(res, 200, r); }
  if (p === '/stage/focus' && m === 'POST') { if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط'); if (!stage.focus(String(body.districtId || ''))) return fail(res, 404, 'الحي غير موجود'); return send(res, 200, { ok: true }); }
  if (p === '/mediation' && m === 'GET') return send(res, 200, mediation.adminView());
  mm = p.match(/^\/mediation\/([^/]+)\/approve$/);
  if (mm && m === 'POST') { if (!mediation.approve(mm[1], body.yes !== false)) return fail(res, 404, 'غير موجود'); audit('mediatorApprove', { id: mm[1], yes: body.yes !== false }); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/tickets\/([^/]+)\/invite$/);
  if (mm && m === 'POST') { const t = tickets.all()[mm[1]]; if (!t) return fail(res, 404, 'غير موجود'); const r0 = mediation.invite(t, body.role); return r0.ok ? send(res, 200, r0) : fail(res, 400, r0.error); }
  mm = p.match(/^\/workers\/([^/]+)\/authorities$/);
  if (mm && m === 'POST') { const w = d.workers[mm[1]]; if (!w) return fail(res, 404, 'غير موجود'); mediation.setAuthorities(w, body, normPhone); audit('workerAuthorities', { id: w.id }); return send(res, 200, { ok: true, chain: mediation.chain(w) }); }
  if (p === '/tickets' && m === 'GET') {
    const st = url.searchParams.get('status') || 'open';
    const items = Object.values(tickets.all()).filter((t) => inScope(req.admin, d.requests[t.requestId]) && (st === 'all' || (st === 'open' ? ['open_admin', 'open_area', 'open_supervisor'].includes(t.status) : t.status === st))).sort((a, b) => b.createdAt - a.createdAt).slice(0, 80).map(ticketRow);
    const f = control.fund(); return send(res, 200, { items, fund: { balance: f.in - f.out }, cap: Number(process.env.CLAIM_CAP || 200), slaHours: tickets.SLA() });
  }
  mm = p.match(/^\/tickets\/([^/]+)\/resolve$/);
  if (mm && m === 'POST') {
    const r0 = tickets.adminResolve(mm[1], body, req.admin && req.admin.name); if (!r0.ok) return fail(res, 400, r0.error);
    const t = r0.ticket; const q = d.requests[t.requestId]; stagePush(t); audit('ticketResolve', { id: t.id, outcome: body.outcome, paid: r0.paid, by: req.admin && req.admin.name });
    if (q && t.reporter === 'worker') {
      const wk = d.workers[t.workerId]; const cat = tickets.CATS.worker[t.category] || 'بلاغ';
      engine.event(q, 'ticket', t.status === 'upheld' ? `ثبت بلاغ الفني (${cat})${t.category === 'unpaid' ? ': أُوقفت طلبات العميل حتى يسدد، وسقطت عمولة الطلب عن الفني' : ''}` : `رُفض بلاغ الفني (${cat})${body.note ? `: ${String(body.note).slice(0, 120)}` : ''}`, adminBy(req));
      store.save(); pushRequest(q);
      if (wk && wk.userId) ping(wk.userId, { title: t.status === 'upheld' ? 'ثبت بلاغك' : 'رُدّ بلاغك', body: cat, data: { type: 'request', id: q.id }, tag: 'wt-' + t.id });
    }
    if (q && t.reporter === 'customer') { engine.event(q, 'ticket', t.status === 'upheld' ? 'تم قبول بلاغك' : 'درسنا بلاغك'); store.save(); pushRequest(q); ping(q.customerId, { title: t.status === 'upheld' ? 'تم قبول بلاغك' : 'ردّ على بلاغك', body: t.status === 'upheld' ? (r0.paid ? `عُوّضت بمبلغ ${r0.paid} ريال` : 'نتابع معك') : 'درسنا بلاغك ولم يثبت', data: { type: 'request', id: q.id }, tag: 'tk-' + t.id }); }
    store.save(); return send(res, 200, { ok: true, ticket: tickets.row(t), paid: r0.paid });
  }
  mm = p.match(/^\/tickets\/([^/]+)\/handover$/);
  if (mm && m === 'POST') {
    const t0 = tickets.all()[mm[1]]; if (!t0 || !inScope(req.admin, d.requests[t0.requestId])) return fail(res, 404, 'غير موجود');
    const o = tickets.handover(mm[1], String(body.inv || ''), req.admin && req.admin.name); if (!o.ok) return fail(res, 400, o.error);
    const q = d.requests[o.ticket.requestId]; if (q) { engine.event(q, 'ticket', o.ticket.log[o.ticket.log.length - 1].text, adminBy(req)); pushRequest(q); }
    store.save(); return send(res, 200, { ok: true });
  }
  mm = p.match(/^\/tickets\/([^/]+)\/propose$/);
  if (mm && m === 'POST') {
    const t0 = tickets.all()[mm[1]]; if (!t0 || !inScope(req.admin, d.requests[t0.requestId])) return fail(res, 404, 'غير موجود');
    const o = tickets.propose(mm[1], body, req.admin && req.admin.name); if (!o.ok) return fail(res, 400, o.error);
    const q = d.requests[o.ticket.requestId]; if (q) { engine.event(q, 'ticket', `اقترح المشرف: ${o.ticket.proposal.label}، ورُفع للمالك`, adminBy(req)); pushRequest(q); }
    stagePush(o.ticket); store.save(); return send(res, 200, { ok: true, ticket: tickets.row(o.ticket) });
  }
  mm = p.match(/^\/tickets\/([^/]+)\/unhold$/);
  if (mm && m === 'POST') { const t = tickets.all()[mm[1]]; const q = t && d.requests[t.requestId]; const u = q && d.users[q.customerId]; if (!u || !u.unpaidHold) return fail(res, 404, 'لا إيقاف على هذا العميل'); delete u.unpaidHold; audit('unpaidUnhold', { id: t.id }); store.save(); return send(res, 200, { ok: true }); }
  mm = p.match(/^\/claims\/([^/]+)\/resolve$/);
  if (mm && m === 'POST') { const r = control.resolveClaim(mm[1], body); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  mm = p.match(/^\/districts\/([^/]+)\/candidates$/);
  if (mm && m === 'GET') {
    const craft = String(url.searchParams.get('craft') || ''); const list = districts.candidates(mm[1], craft, 8); if (!list) return fail(res, 404, 'الحي غير موجود');
    return send(res, 200, { items: list.map((c) => ({ ...c, invite: shopInvite(d.shops[c.id]) })) });
  }
  async function appointShop(districtId, shopId) {
    // تعيين محل مسؤولاً بخطوة واحدة: يُعتمد شريكاً إن لم يكن، ثم يُسند للخانة، وتُحرَّر طلبات التوسع المنتظرة نحوه
    const shop = d.shops[shopId]; const dd = (d.districts || {})[districtId]; if (!shop || !dd) return { code: 404, error: 'غير موجود' };
    let pt = partners.byShop(shop.id);
    if (!pt) { if (!shop.phone) return { code: 400, error: 'لا جوال لهذا المحل' }; pt = partners.create({ name: shop.name, phone: shop.phone, type: 'shop', shopId: shop.id, area: dd.name }); }
    const r = districts.assign(districtId, shop.craft, shop.id); if (!r.ok) return { code: 400, error: r.error };
    try { await places.details(shop); } catch (e) { logErr(e); }
    audit('districtAppoint', { district: dd.name, craft: shop.craft, shop: shop.name, by: req.admin && req.admin.name });
    const released = await engine.release(districtId, shop.craft); released.forEach((q) => { pushRequest(q); ping(q.customerId, { title: 'وجدنا لك فنياً مناسباً', body: 'طلبك يصله الآن', data: { type: 'request', id: q.id }, tag: 'exp-' + q.id }); });
    store.save();
    return { ok: true, released: released.length, ...partnerInvite(pt), overview: districts.overview() };
  }
  mm = p.match(/^\/districts\/([^/]+)\/appoint$/);
  if (mm && m === 'POST') { const x = await appointShop(mm[1], body.shopId); return x.error ? fail(res, x.code, x.error) : send(res, 200, x); }
  if (p === '/hubs' && m === 'GET') return send(res, 200, { items: Object.values(d.shops).filter((x) => x.source === 'manual').map((x) => ({ id: x.id, name: x.name, craft: x.craft, lat: x.lat, lng: x.lng, phone: x.phone || null, status: x.status })) });
  if (p === '/hubs' && m === 'POST') {
    const lat = num(body.lat); const lng = num(body.lng); const cr = String(body.craft || '');
    if (lat == null || lng == null || lat < 15 || lat > 33 || lng < 34 || lng > 56) return fail(res, 400, 'حدّد الموقع على الخريطة');
    if (!craftOk(cr) || cr === 'other') return fail(res, 400, 'اختر الحرفة');
    const ph = body.phone ? normPhone(body.phone) : null; if (body.phone && !ph) return fail(res, 400, 'رقم الجوال غير صحيح');
    const nm = String(body.name || '').trim().slice(0, 60) || `مركز ${(cfg.crafts.find((c) => c.id === cr) || {}).name}`;
    const sh = { id: store.id('s'), name: nm, phone: ph, lat, lng, craft: cr, city: 'manual', status: 'unreached', source: 'manual', createdAt: now() };
    d.shops[sh.id] = sh; audit('hubAdd', { craft: cr, name: nm }); store.save(); return send(res, 200, { ok: true, id: sh.id });
  }
  let hb = p.match(/^\/hubs\/([^/]+)\/delete$/);
  if (hb && m === 'POST') { const x = d.shops[hb[1]]; if (!x || x.source !== 'manual') return fail(res, 404, 'غير موجود'); delete d.shops[x.id]; audit('hubDel', { name: x.name }); store.save(); return send(res, 200, { ok: true }); }
  if (p === '/support' && m === 'GET') {
    const l = Object.values(db().support || {}).filter((t) => t.messages.length && userInScope(req.admin, t.userId)).sort((a1, b1) => b1.at - a1.at).map((t) => ({ userId: t.userId, name: t.name, unread: t.unread || 0, at: t.at, to: t.partnerId ? 'مشرف المنطقة' : 'الإدارة', phone: (db().users[t.userId] || {}).phone || null, requestId: ((Object.values(db().requests).filter((r) => r.customerId === t.userId && !r.test).sort((x, y) => y.createdAt - x.createdAt)[0]) || {}).id || null, messages: t.messages.slice(-50) }));
    return send(res, 200, { threads: l });
  }
  { const sf = p.match(/^\/support\/([^/]+)\/file\/([\w.-]+)$/);
    if (sf && m === 'GET') { const t = (db().support || {})[sf[1]]; if (!t || !userInScope(req.admin, t.userId) || !t.messages.some((x) => x.photo === sf[2])) return fail(res, 404, 'غير موجود'); const f = casefile.fileAny(sf[2]); if (!f) return fail(res, 404, 'غير موجود'); res.writeHead(200, { 'content-type': f.type, 'content-length': fs.statSync(f.path).size, 'cache-control': 'private, max-age=86400' }); fs.createReadStream(f.path).pipe(res); return; } }
  let sp = p.match(/^\/support\/([^/]+)$/);
  if (sp && m === 'GET') {   // محادثة عميل واحد كاملة (مثل واتساب)، وفتحها يجعلها مقروءة
    const t = (db().support || {})[sp[1]]; if (!t || !userInScope(req.admin, t.userId)) return fail(res, 404, 'غير موجود');
    t.unread = 0; store.save();
    const rq = Object.values(db().requests).filter((r) => r.customerId === t.userId && !r.test).sort((x, y) => y.createdAt - x.createdAt)[0];
    return send(res, 200, { userId: t.userId, name: t.name, phone: (db().users[t.userId] || {}).phone || null, requestId: rq ? rq.id : null, to: t.partnerId ? 'مشرف المنطقة' : 'الإدارة', messages: t.messages.slice(-200) });
  }
  if (sp && m === 'POST') {
    const t = (db().support || {})[sp[1]]; if (!t || !userInScope(req.admin, t.userId)) return fail(res, 404, 'غير موجود');
    const text = String(body.text || '').trim().slice(0, 500); const att = body.photo ? casefile.attachments('sp-' + String(t.userId).replace(/[^a-z0-9]/gi, '').slice(-10), { photo: body.photo }) : {};
    if (att.error) return fail(res, 400, att.error); if (!text && !att.photo) return fail(res, 400, 'الرسالة فارغة');
    t.messages.push({ id: store.id('s'), from: 'admin', text, ...(att.photo ? { photo: att.photo } : {}), at: now() }); t.unread = 0; t.at = now(); audit('support', { to: t.name }); store.save();
    ping(t.userId, { title: 'رد من إدارة معلم', body: text ? text.slice(0, 100) : 'صورة', data: { type: 'support' }, tag: 'support', urgent: true });
    return send(res, 200, { ok: true });
  }
  if (p === '/services' && m === 'GET') {
    const out = []; for (const [c, l] of Object.entries(db().catalogExtra || {})) for (const x of l) if (x.status === (url.searchParams.get('status') || 'pending')) out.push({ ...x, craft: c, craftName: (cfg.crafts.find((k) => k.id === c) || {}).name });
    return send(res, 200, { items: out.sort((a1, b1) => b1.at - a1.at) });
  }
  let sv = p.match(/^\/services\/([^/]+)\/(approve|reject)$/);
  if (sv && m === 'POST') {
    let it = null; for (const l of Object.values(db().catalogExtra || {})) it = it || l.find((x) => x.id === sv[1]); if (!it) return fail(res, 404, 'غير موجود');
    if (sv[2] === 'approve') { if (body.name) it.name = String(body.name).slice(0, 24); const pr = num(body.price); if (pr != null && pr >= 5 && pr <= 5000) it.price = Math.round(pr); it.status = 'approved'; } else it.status = 'rejected';
    audit('service', { name: it.name, to: it.status }); store.save(); return send(res, 200, { ok: true, item: it });
  }
  // مراكز الخريطة: لا اسم ولا موقع دقيق؛ «حيّ» = مركز نشط فعلاً، «محتمل» = محل معروف من OpenStreetMap فقط (لا بيانات Google)
  if (p === '/places/discover' && m === 'POST') {
    // جلب محلات منطقة لكل الحرف (استدعاء واحد لكل حرفة، ويخضع للسقفين اليومي والشهري وللتخزين المؤقت)
    const lat = num(body.lat); const lng = num(body.lng); const city = String(body.city || 'rabigh');
    if (lat == null || lng == null) return fail(res, 400, 'lat/lng');
    const out = [];
    for (const c of cfg.crafts.filter((x) => x.id !== 'other')) { try { out.push({ craft: c.id, ...(await places.discover({ craft: c.id, lat, lng }, city)) }); } catch (e) { logErr(e); out.push({ craft: c.id, error: String(e.message || e).slice(0, 80) }); } }
    audit('placesDiscover', { city }); return send(res, 200, { results: out, used: places.usage()[places.monthKey()] || 0 });
  }
  if (p === '/expansion' && m === 'GET') {
    // غرفة التوسع: الطلبات التي لا مشرف لها مجمّعة بحي × حرفة، وتحت كل مجموعة أفضل المحلات بدرجاتها ورسالة جاهزة
    const items = [];
    for (const g of expansion.groups()) {
      try { await aisort.run(Object.values(store.data().shops).filter((s) => s.craft === g.craft && s.phone && !s.optedOut)); } catch (e) { logErr(e); }   // فرز ذكي لمرة واحدة لكل اسم (يُخزَّن)
      const top = expansion.ranked(g, 5);
      for (const x of top.slice(0, 3)) { try { if (x.s.reviewsAt == null) await places.reviews(x.s); } catch (e) { logErr(e); } }
      const again = expansion.ranked(g, 5);
      items.push({ ...g, wide: !!(store.data().expansionWiden || {})[g.key], craftName: engine.craftName(g.craft), count: g.requests.length, excluded: expansion.excluded(g).map((x) => ({ shopId: x.s.id, name: x.s.name, why: x.why, km: x.km, hasMobile: expansion.mobile(x.s.phone), mapUrl: require('./lib/relevance').mapUrl(x.s) })), candidates: again.map((x) => ({ shopId: x.s.id, name: x.s.name, phone: x.s.phone, score: x.score, km: x.km, rating: x.rating, ratingCount: x.ratingCount, reasons: x.reasons, mapUrl: require('./lib/relevance').mapUrl(x.s),
        contactedAt: x.s.expansionContactedAt || null, stub: !!x.stub, invite: x.stub ? null : expansionInvite(x.s, g, x.rating) })) });
    }
    return send(res, 200, { items, total: items.reduce((n, g) => n + g.count, 0), hours: expansion.WAIT_HOURS() });
  }
  let rf = p.match(/^\/shops\/([^/]+)\/refresh$/);
  if (rf && m === 'POST') {
    const shop = d.shops[rf[1]]; if (!shop) return fail(res, 404, 'غير موجود');
    try { const r0 = await places.refresh(shop); if (!r0.ok) return fail(res, 400, r0.error); audit('shopRefresh', { shop: shop.name }); return send(res, 200, { ok: true, name: shop.name }); } catch (e) { logErr(e); return fail(res, 502, 'تعذّر الجلب'); }
  }
  if (p === '/clienterrors' && m === 'GET') return send(res, 200, { items: clientErrs.slice().reverse().slice(0, 40) });
  if (p === '/vehicles' && m === 'GET') {
    const items = Object.values(store.data().workers).filter((x) => x.vehicle).map((x) => ({ workerId: x.id, name: x.name, craft: x.craft, phone: x.phone, type: x.vehicle.type, color: x.vehicle.color, plate: x.vehicle.plate, status: x.vehicle.status, note: x.vehicle.note || null }))
      .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
    return send(res, 200, { items });
  }
  mm = p.match(/^\/vehicles\/([^/]+)\/image$/);
  if (mm && m === 'GET') {
    const x = store.data().workers[mm[1]]; if (!x || !x.vehicle || !x.vehicle.image) return fail(res, 404, 'لا صورة');
    const f = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'private', path.basename(x.vehicle.image));
    if (!fs.existsSync(f)) return fail(res, 404, 'لا صورة');
    res.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'private, max-age=60' }); return fs.createReadStream(f).pipe(res);
  }
  mm = p.match(/^\/vehicles\/([^/]+)\/(approve|reject)$/);
  if (mm && m === 'POST') {
    const x = store.data().workers[mm[1]]; if (!x || !x.vehicle) return fail(res, 404, 'لا سيارة');
    x.vehicle.status = mm[2] === 'approve' ? 'verified' : 'rejected'; x.vehicle.note = mm[2] === 'reject' ? String(body.note || 'الصورة غير واضحة').slice(0, 80) : null;
    audit('vehicle' + mm[2], { worker: x.name, by: req.admin && req.admin.name }); store.save();
    ping(x.userId, mm[2] === 'approve' ? { title: 'اعتُمدت سيارتك', body: 'صارت شارة «كشف مجاني بسيارتي» فعّالة', data: { type: 'vehicle' }, tag: 'vehicle' } : { title: 'رُفضت صورة سيارتك', body: x.vehicle.note || 'أعد رفع صورة أوضح', data: { type: 'vehicle' }, tag: 'vehicle' });
    return send(res, 200, { ok: true });
  }
  if (p === '/expansion/individuals' && m === 'GET') {
    // فنيون أفراد للتجنيد: من صنّفهم الذكاء الاصطناعي أفراداً (لا يصلحون مشرفين لكنهم فنيون محتملون)
    // نخدم المدن المعرَّفة فقط (جدة ورابغ): فرد من مدينة أخرى (مثل المدينة المنورة) لا يظهر للتجنيد
    const cityOf = (s) => { let best = null; for (const c of cfg.cities) { const dk = km(s, c); if (dk <= c.radiusKm + 10 && (!best || dk < best.dk)) best = { id: c.id, name: c.name, dk }; } return best; };
    const items = Object.values(store.data().shops).filter((s) => s.ai && s.ai.cls === 'individual' && s.phone && s.lat != null && !s.optedOut && !s.stub && cityOf(s))
      .map((s) => ({ shopId: s.id, city: cityOf(s).name, name: s.name, phone: s.phone, craft: s.craft, craftName: engine.craftName(s.craft), fit: s.ai.fit, why: s.ai.why, mapUrl: require('./lib/relevance').mapUrl(s), contactedAt: s.expansionContactedAt || null }))
      .sort((a, b) => b.fit - a.fit);
    return send(res, 200, { items, total: items.length });
  }
  if (p === '/expansion/widen' && m === 'POST') {
    // توسعة بحث مجموعة: يسحب محلات جديدة حول موقع الطلب (يُحتسب من سقف Places) ويفرزها بالذكاء الاصطناعي، ويخفض حد الملاءمة ويوسّع المدى
    const g = expansion.groups().find((x) => x.key === body.key); if (!g) return fail(res, 404, 'المجموعة غير موجودة');
    const d2 = store.data(); d2.expansionWiden = d2.expansionWiden || {}; d2.expansionWiden[g.key] = true;
    let found = { skipped: 'no key' };
    found = { added: 0, calls: 0, skipped: {} };
    for (const [dy, dx] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {   // حول الموقع ثم أربع جهات (~13 كم)؛ المخزَّن مؤقتاً لا يُحتسب
      try { const r = await places.discover({ craft: g.craft, lat: g.lat + dy, lng: g.lng + dx }, g.lat > 22.3 ? 'rabigh' : 'jeddah'); if (r.skipped) { found.skipped[r.skipped] = (found.skipped[r.skipped] || 0) + 1; if (/cap/.test(r.skipped)) break; } else { found.calls++; found.added += r.added || 0; } } catch (e) { logErr(e); }
    }
    try { await aisort.run(Object.values(d2.shops).filter((x) => x.craft === g.craft && x.phone && !x.optedOut)); } catch (e) { logErr(e); }
    audit('expansionWiden', { key: g.key, found }); store.save();
    return send(res, 200, { ok: true, found, candidates: expansion.ranked(g, 5).length });
  }
  if (p === '/expansion/restore' && m === 'POST') {
    // إعادة محل مستبعد إلى الترشيح بقرار المدير (يبقى استبعاد الجوال غير السعودي لأن الدعوة بواتساب)
    const s = store.data().shops[body.shopId]; if (!s) return fail(res, 404, 'المحل غير موجود');
    s.ai = { ...(s.ai || {}), cls: 'company', fit: Math.max((s.ai && s.ai.fit) || 0, 6), why: 'أعاده المدير للترشيح', name: s.name, v: 3, manual: true, was: (s.ai && s.ai.cls) || null, at: Date.now() };
    audit('expansionRestore', { shop: s.name, by: req.admin && req.admin.name }); store.save(); return send(res, 200, { ok: true });
  }
  if (p === '/expansion/sort' && m === 'POST') {
    // فرز ذكي لكل المحلات غير المصنَّفة، ثم ملخص بالأصناف
    const r = await aisort.run(Object.values(store.data().shops).filter((s) => s.phone && !s.optedOut));
    const cnt = {}; const trades = {}; for (const s of Object.values(store.data().shops)) if (s.ai) { cnt[s.ai.cls] = (cnt[s.ai.cls] || 0) + 1; const t = s.ai.trade || '?'; trades[t] = (trades[t] || 0) + 1; }
    audit('aiSort', r); return send(res, 200, { ...r, counts: cnt, trades });
  }
  if (p === '/expansion/contact' && m === 'POST') {
    const shop = d.shops[body.shopId]; if (!shop) return fail(res, 404, 'غير موجود');
    shop.expansionContactedAt = body.sent === false ? null : now(); if (shop.status === 'unreached') shop.status = 'contacted'; shop.lastContacted = now(); audit('expansionContact', { shop: shop.name, by: req.admin && req.admin.name }); store.save(); return send(res, 200, { ok: true });
  }
  if (p === '/expansion/appoint' && m === 'POST') {
    // محل لحيّ غير معرَّف بعد: يُنشأ الحي باسم تكتبه الإدارة عند أول تعيين
    const g = expansion.groups().find((x) => x.key === body.key); if (!g) return fail(res, 404, 'المجموعة غير موجودة');
    let did = g.districtId;
    if (!did) { const u = districts.upsert({ name: body.areaName, lat: g.lat, lng: g.lng }); if (!u.ok) return fail(res, 400, u.error); did = u.id; }
    const x = await appointShop(did, body.shopId); return x.error ? fail(res, x.code, x.error) : send(res, 200, x);
  }
  mm = p.match(/^\/districts\/([^/]+)\/assign$/);
  if (mm && m === 'POST') { const r = districts.assign(mm[1], String(body.craft || ''), body.shopId || null); audit('districtAssign', { district: mm[1], craft: body.craft, shop: body.shopId || null, by: req.admin && req.admin.name }); return r.ok ? send(res, 200, districts.overview()) : fail(res, 400, r.error); }
  if (p === '/commissions' && m === 'GET') {
    // العمولات المستحقة للمنصة على الفنيين (الدفع كاش): تُسوّى يدوياً
    const by = {};
    for (const c of d.commissions || []) { if (c.status !== 'due' || c.viaShop) continue; const w = d.workers[c.workerId]; const e = (by[c.workerId] = by[c.workerId] || { workerId: c.workerId, name: w ? w.name : '', phone: w ? w.phone : null, due: 0, count: 0 }); e.due += c.amount; e.count++; }
    const items = Object.values(by).sort((a, b) => b.due - a.due);
    return send(res, 200, { items, total: items.reduce((a, x) => a + x.due, 0), flat: COMMISSION_FLAT() });
  }
  mm = p.match(/^\/commissions\/([^/]+)\/settle$/);
  if (mm && m === 'POST') { let n = 0; for (const c of d.commissions || []) if (c.workerId === mm[1] && c.status === 'due') { c.status = 'paid'; c.paidAt = now(); c.paidBy = req.admin && req.admin.name; n++; } audit('commissionSettle', { worker: mm[1], n, by: req.admin && req.admin.name }); const got = n ? finance.received(mm[1], (d.commissions || []).filter((c) => c.workerId === mm[1] && c.paidAt && now() - c.paidAt < 2000).reduce((a, c) => a + c.amount, 0), req.admin && req.admin.name) : null; store.save(); if (n && d.workers[mm[1]]) ping(d.workers[mm[1]].userId, { title: 'سُجّل استلام عمولتك ✓', body: 'لا يتوقف استقبال طلباتك', data: { type: 'payment' }, tag: 'pay' }); return send(res, 200, { settled: n, number: got ? got.number : null, amount: got ? got.amount : 0 }); }
  if (p === '/metrics/start' && m === 'POST') { d.trialStart = Date.now(); audit('trialStart', { by: req.admin && req.admin.name }); store.save(); return send(res, 200, { trialStart: d.trialStart }); }
  if (p === '/metrics' && m === 'GET') {
    // مقاييس التجربة الأولى: كم دقيقة حتى أول استجابة، نسبة رد المحلات، نسبة الإنجاز — بالأرقام لا بالانطباع
    const since = d.trialStart || 0;                                  // بداية التجربة الحقيقية: ما قبلها تجارب تقنية لا تُحتسب
    const rs = Object.values(d.requests).filter((r) => !isInternalRequest(r) && r.createdAt >= since).sort((a, b) => a.createdAt - b.createdAt);
    const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return Math.round(b[Math.floor(b.length / 2)] * 10) / 10; };
    const first = rs.map((r) => { const e = (r.events || []).find((x) => ['offer', 'nominated'].includes(x.type)); return e ? (e.at - r.createdAt) / 60000 : null; });
    const accept = rs.map((r) => (r.assignedAt ? (r.assignedAt - r.createdAt) / 60000 : null)).filter((x) => x != null);
    const refs = Object.values(d.referrals).filter((f) => d.requests[f.requestId] && !isInternalRequest(d.requests[f.requestId]) && d.requests[f.requestId].createdAt >= since);
    const answered = refs.filter((f) => ['nominated', 'declined'].includes(f.status)).length; const nominated = refs.filter((f) => f.status === 'nominated').length;
    const done = rs.filter((r) => r.status === 'done'); const withResp = first.filter((x) => x != null);
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
    const m1 = { name: 'أول استجابة خلال 30 دقيقة', target: '70% من الطلبات', value: pct(withResp.filter((x) => x <= 30).length, rs.length), unit: '%', min: 70 };
    const m2 = { name: 'ردّ المحلات (ترشيح أو اعتذار)', target: '15% على الأقل', value: pct(answered, refs.length), unit: '%', min: 15 };
    const m3 = { name: 'طلبات اكتملت', target: '50% على الأقل', value: pct(done.length, rs.length), unit: '%', min: 50 };
    const gates = [m1, m2, m3].map((g) => ({ ...g, pass: g.value != null && g.value >= g.min }));
    const cancelReasons = {}; for (const r of rs) if (r.status === 'cancelled') { const k = r.cancelReason || 'unknown'; cancelReasons[k] = (cancelReasons[k] || 0) + 1; }
    const internalExcluded = Object.values(d.requests).filter((r) => isInternalRequest(r) && r.createdAt >= since).length;
    return send(res, 200, { total: rs.length, internalExcluded, cancelReasons, target: 10, done: done.length, cancelled: rs.filter((r) => r.status === 'cancelled').length, open: rs.filter((r) => ['searching', 'waiting', 'open', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)).length,
      medianFirstResponseMin: med(withResp), medianAcceptMin: med(accept), shopsContacted: refs.length, shopsAnswered: answered, shopsNominated: nominated, avgBill: done.length ? Math.round(done.reduce((a, r) => a + (r.price || 0), 0) / done.length) : null, gates,
      ready: rs.length >= 10 && gates.every((g) => g.pass) });
  }
  if (p === '/fcm' && m === 'GET') return send(res, 200, push.state());
  if (p === '/fcm' && m === 'POST') {
    try { return send(res, 200, { ok: true, ...push.saveAccount(String(body.json || '')) }); } catch (e) { return fail(res, 400, 'ملف غير صالح: ' + e.message); }
  }
  if (p === '/livetest/setup' && m === 'POST') {
    // حسابان تجريبيان معزولان (عميل + فني) في موقع نائي لا يلمسان الفنيين ولا المحلات الحقيقية
    const LOC = { lat: 21.0, lng: 39.0 }; const lt = (d.livetest = d.livetest || {});
    const mkUser = (key, phone, role, name) => { let u = d.users[lt[key]]; if (!u) { u = { id: store.id('u'), phone, role, name, test: true, createdAt: now() }; d.users[u.id] = u; lt[key] = u.id; } return u; };
    const cu = mkUser('customer', '966500009901', 'customer', 'اختبار عميل'); const wu = mkUser('workerUser', '966500009902', 'worker', 'اختبار فني');
    let w = d.workers[lt.worker];
    if (!w) { w = { id: store.id('w'), userId: wu.id, phone: wu.phone, name: 'فني اختبار', craft: 'plumbing', slug: slugify('ftest-' + Date.now()), claimed: true, verified: true, online: true, jobs: 0, rating: 0, ratingCount: 0, test: true, createdAt: now() }; d.workers[w.id] = w; lt.worker = w.id; }
    Object.assign(w, { online: true, verified: true, lat: LOC.lat, lng: LOC.lng, lastSeen: now(), sponsor: { name: 'كفيل اختبار', phone: '966500009999' } });
    for (const [t, uid] of Object.entries(d.sessions)) if (uid === cu.id || uid === wu.id) delete d.sessions[t];
    // حساب إداري للاختبار فقط (بريد على نطاق .invalid لا يمكن توثيقه عبر Google، وجلسته تُحذف بالتنظيف)
    const su = mkUser('staffUser', '966500009903', 'customer', 'مدير اختبار'); su.email = 'staff-test@dalleni.invalid'; su.emailVerified = true;
    d.staff = d.staff || {}; d.staff[sha('email:' + su.email)] = { name: 'مدير اختبار', role: 'owner', email: su.email, at: now(), test: true };
    for (const [t, uid] of Object.entries(d.sessions)) if (uid === su.id) delete d.sessions[t];
    const ct = store.token(); const wt = store.token(); const st = store.token(); d.sessions[ct] = cu.id; d.sessions[wt] = wu.id; d.sessions[st] = su.id; store.save();
    return send(res, 200, { customerToken: ct, workerToken: wt, staffToken: st, loc: LOC, craft: 'plumbing' });
  }
  if (p === '/try/offers' && m === 'POST') {
    // معاينة قائمة العروض: طلب تجريبي لحساب «عميل تجربة» عليه خمسة عروض من فنيين تجريبيين، بلا إشعارات ولا أثر على حقيقيين
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const t = (d.tryDemo = d.tryDemo || {});
    let cu = d.users[t.customer];
    if (!cu) { cu = { id: store.id('u'), phone: '966500009911', role: 'customer', name: 'عميل تجربة', test: true, createdAt: now() }; d.users[cu.id] = cu; t.customer = cu.id; }
    for (const id of t.offerWorkers || []) delete d.workers[id];
    if (t.offersReqId) delete d.requests[t.offersReqId];
    const demo = [['أحمد (تجربة)', 4.8, 120, 210, 0, 25, true], ['سعيد (تجربة)', 4.9, 64, 95, 110, 10, false], ['خالد (تجربة)', 4.6, 38, 52, 90, 15, false], ['محمد (تجربة)', 4.2, 17, 20, 70, 35, false], ['ياسر (تجربة)', 3.9, 3, 5, 60, 50, false]];
    const r = { id: store.id('q'), customerId: cu.id, craft: 'plumbing', lat: 21.0, lng: 39.0, desc: 'تسريب ماء تحت المغسلة (طلب تجريبي لمعاينة العروض)', photos: [], services: [], path: 'direct', status: 'open', createdAt: now(), deadline: now() + cfg.requestMinutes * 60 * 1000, offers: [], referrals: [], events: [{ at: now(), type: 'created', text: 'استُلم الطلب' }], round: 0, test: true };
    t.offerWorkers = [];
    demo.forEach(([name, rating, ratingCount, jobs, price, eta, free], i) => {
      const w = { id: store.id('w'), phone: '96650000994' + i, name, craft: 'plumbing', slug: slugify('tryoffer-' + Date.now() + i), claimed: true, verified: true, online: true, jobs, rating, ratingCount, lat: 21.0 + i * 0.004, lng: 39.0 + i * 0.003, lastSeen: now(), test: true, createdAt: now() };
      d.workers[w.id] = w; t.offerWorkers.push(w.id);
      r.offers.push({ id: store.id('b'), workerId: w.id, price: free ? 0 : price, etaMin: eta, free, at: now() - (5 - i) * 60e3 });
    });
    d.requests[r.id] = r; t.offersReqId = r.id; store.save();
    return send(res, 200, { ok: true, requestId: r.id, offers: r.offers.length });
  }
  if (p === '/viewas' && m === 'POST') {   // معاينة حساب حقيقي بصلاحية قراءة فقط (قرار المالك 2026-12-14): 30 دقيقة، مسجَّلة
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const u = d.users[String(body.userId || '')]; if (!u) return fail(res, 404, 'لا حساب لهذا الشخص بعد');
    d.viewTokens = d.viewTokens || {};
    for (const [k, v] of Object.entries(d.viewTokens)) if (v.exp < now()) { delete d.viewTokens[k]; delete d.sessions[k]; }
    const tk = store.token(); d.sessions[tk] = u.id; d.viewTokens[tk] = { userId: u.id, by: req.admin.name, at: now(), exp: now() + 30 * 60e3 };
    audit('viewAs', { by: req.admin.name, userId: u.id, name: u.name || null, role: u.role }); store.save();
    return send(res, 200, { token: tk, label: u.name || 'مستخدم', role: u.role, minutes: 30 });
  }
  if (p === '/try' && m === 'POST') {
    // بيئة التجربة: المالك يبدّل لحساب تجريبي معزول بضغطة (عميل/فني/موظف بأي دور/مشرف حي) ويعود لحسابه من الشريط
    if (req.admin.role !== 'owner') return fail(res, 403, 'للمالك فقط');
    const as = String(body.as || ''); const t = (d.tryDemo = d.tryDemo || {});
    const mkUser = (key, phone, role, name) => { let u = d.users[t[key]]; if (!u) { u = { id: store.id('u'), phone, role, name, test: true, createdAt: now() }; d.users[u.id] = u; t[key] = u.id; } if (u.recOk == null) u.recOk = false; return u; };
    const session = (u) => { for (const [tk, uid] of Object.entries(d.sessions)) if (uid === u.id) delete d.sessions[tk]; const tk = store.token(); d.sessions[tk] = u.id; store.save(); return tk; };
    if (as === 'customer') { const u = mkUser('customer', '966500009911', 'customer', 'عميل تجربة'); return send(res, 200, { token: session(u), as, label: 'عميل' }); }
    // محل تجربة بلا مشرف حقيقي (لا create: لا ترشيح لمشرف)، وفريق دعوات وهمي بمراحل مختلفة لرحلة «ابنِ فريقك»
    const tryShop = () => {
      const u = mkUser('shop', '966500009914', 'customer', 'محل تجربة'); let pt = (d.partners || {})[t.shopPartnerId];
      if (!pt) { pt = { id: store.id('p'), name: 'محل تجربة', phone: u.phone, type: 'shop', shopId: null, area: 'حي التجربة', code: 'TRY' + store.token().slice(0, 3).toUpperCase(), token: store.token(), createdAt: now() }; (d.partners = d.partners || {})[pt.id] = pt; t.shopPartnerId = pt.id; }
      Object.assign(pt, { userId: u.id, status: 'active', maxUnrated: 50, test: true });
      return { u, pt };
    };
    const seedTeam = (key, by, extra) => {
      if (t[key]) return; t[key] = true; const inv = network.invites();
      [['محمد الغامدي', 'linked'], ['سعيد العتيبي', 'msg'], ['فهد الشهري', 'new'], ['ياسر الزهراني', 'new']].forEach(([nm, st], i) => {
        const v = { id: store.id('v'), token: store.token(), type: 'worker', name: nm + ' (تجربة)', phone: '9665000099' + (50 + i), by, createdAt: now() - 864e5, expiresAt: now() + 7 * 864e5, test: true, ...extra };
        if (st !== 'new') v.sentAt = now() - 36e5;
        if (st === 'linked') { v.boundAt = now() - 18e5; v.doneAt = now() - 17e5; v.msgs = { video: now() - 3e6 }; }
        inv[v.id] = v;
      });
    };
    if (as === 'shop') {
      const { u, pt } = tryShop(); seedTeam('shopTeam', { type: 'shop', id: pt.id, name: pt.name }, { shopPartnerId: pt.id });
      store.save(); return send(res, 200, { token: session(u), as, label: 'محل' });
    }
    if (as === 'worker') {
      const u = mkUser('worker', '966500009912', 'worker', 'فني تجربة'); let w = d.workers[t.workerId];
      if (!w) { w = { id: store.id('w'), userId: u.id, phone: u.phone, name: 'فني تجربة', craft: 'plumbing', slug: slugify('trydemo-' + Date.now()), claimed: true, verified: true, online: true, jobs: 0, rating: 0, ratingCount: 0, test: true, createdAt: now() }; d.workers[w.id] = w; t.workerId = w.id; }
      Object.assign(w, { online: true, verified: true, lat: 21.0, lng: 39.0, lastSeen: now(), sponsor: { name: 'كفيل تجربة', phone: '966500009999' } });
      const tsw = tryShop(); Object.assign(w, { partnerId: tsw.pt.id, partnerSince: w.partnerSince || now(), partnerRemoved: null, vouchedBy: tsw.pt.id, approvedAt: w.approvedAt || now() });
      seedTeam('workerTeam', { type: 'worker', id: w.id, name: w.name }, { shopPartnerId: tsw.pt.id, recruitedBy: w.id });
      store.save(); return send(res, 200, { token: session(u), as, label: 'فني' });
    }
    if (as === 'supervisor') {
      let p0 = Object.values(d.partners || {}).find((x) => x.id === t.partnerId);
      if (!p0) { p0 = partners.create({ name: 'مشرف تجربة', phone: '966500009913', type: 'person', area: 'حي التجربة' }); t.partnerId = p0.id; p0.test = true; }
      p0.status = 'active'; p0.maxUnrated = 50;
      // فريق تجريبي بخمس مراحل من الدعوة (أُضيف ← دُعي ← سجّل ← متصل ← أول عمل) لتجرّب الرحلة كاملة؛ أرقامه وهمية ولا تُراسَل
      if (!t.demoWorkers) {
        const stages = [['سالم (أُضيف فقط)', {}], ['ياسر (دُعي)', { invitedAt: now() }], ['ماجد (سجّل)', { invitedAt: now(), claimed: true }], ['فهد (متصل)', { invitedAt: now(), claimed: true, online: true, lastSeen: now() }], ['خالد (أول عمل)', { invitedAt: now(), claimed: true, online: true, lastSeen: now(), jobs: 1 }]];
        stages.forEach(([nm, st], i) => { const r0 = partners.addWorker(p0, { name: nm, phone: '96650000993' + i, craft: 'plumbing' }, normPhone); if (r0.ok) Object.assign(r0.worker, st, { test: true }); });
        t.demoWorkers = true;
      }
      store.save();
      return send(res, 200, { as, label: 'مشرف مهنة', panel: `${cfg.baseUrl}/p/${p0.token}` });
    }
    if (as === 'investor') {
      let iv = (t.investorId && investors.map()[t.investorId]) || null;
      if (!iv) { const did = Object.keys(d.districts || {})[0]; const r0 = investors.create({ name: 'مستثمر تجربة', phone: null, districtId: did, budget: 3000, by: { role: 'owner', name: 'تجربة' } }); if (!r0.ok) return fail(res, 400, r0.error); iv = r0.investor; t.investorId = iv.id; }
      return send(res, 200, { as, label: 'مستثمر', panel: `${cfg.baseUrl}/inv/${iv.token}` });
    }
    if (STAFF_ROLES.includes(as)) {
      const u = mkUser('staff_' + as, '9665000099' + (20 + STAFF_ROLES.indexOf(as)), 'customer', ROLE_AR[as] + ' (تجربة)');
      u.email = `try-${as}@dalleni.invalid`; u.emailVerified = true; d.staff = d.staff || {};
      d.staff[sha('email:' + u.email)] = { name: ROLE_AR[as] + ' (تجربة)', role: as, email: u.email, at: now(), test: true, ...(as === 'area' ? { districts: Object.keys(d.districts || {}).slice(0, 3) } : {}) };
      return send(res, 200, { token: session(u), as, label: ROLE_AR[as] });
    }
    if (as === 'owner_view') {   // معاينة بصلاحية المالك: قراءة فقط 30 دقيقة، تُسجَّل (قرار المالك 2026-12-18)
      const u = mkUser('staff_owner_view', '966500009930', 'customer', 'المالك (معاينة)');
      u.email = 'try-ownerview@dalleni.invalid'; u.emailVerified = true; d.staff = d.staff || {};
      d.staff[sha('email:' + u.email)] = { name: 'المالك (معاينة)', role: 'owner', email: u.email, at: now(), test: true };
      const tk = session(u); d.viewTokens = d.viewTokens || {};
      for (const [k, v] of Object.entries(d.viewTokens)) if (v.exp < now()) { delete d.viewTokens[k]; delete d.sessions[k]; }
      d.viewTokens[tk] = { userId: u.id, by: req.admin.name, at: now(), exp: now() + 30 * 60e3 };
      audit('viewAsOwner', { by: req.admin.name }); store.save();
      return send(res, 200, { token: tk, as, label: 'المالك (معاينة)', minutes: 30 });
    }
    return fail(res, 400, 'دور غير معروف');
  }
  if (p === '/livetest/cleanup' && m === 'POST') {
    let n = 0; const lt0 = d.livetest || {}; for (const [id, r] of Object.entries(d.requests)) if (r.test || (lt0.customer && r.customerId === lt0.customer) || (lt0.worker && r.assignedWorkerId === lt0.worker)) { for (const rid of r.referrals || []) delete d.referrals[rid]; delete d.requests[id]; lastView.delete(id); n++; }
    const w = d.workers[(d.livetest || {}).worker]; if (w) { w.online = false; w.assignedTest = false; }
    for (const [h, x] of Object.entries(d.staff || {})) if (x.test) delete d.staff[h];
    for (const [t, uid] of Object.entries(d.sessions)) if (uid === lt0.staffUser) delete d.sessions[t];
    for (const uid of [lt0.customer, lt0.staffUser, (d.workers[lt0.worker] || {}).userId]) if (uid && d.support) delete d.support[uid];
    control.reconcile();
    store.save(); return send(res, 200, { removed: n });
  }
  if (p === '/recent' && m === 'GET') { const q = url.searchParams.get('u'); const n = Math.min(Number(url.searchParams.get('n')) || 80, 600); return send(res, 200, { items: recent.filter((x) => !q || (x.u || '').includes(q)).slice(-n).reverse() }); }
  if (p === '/messenger' && m === 'GET') return send(res, 200, { ...messenger.status(), ai: !!process.env.DEEPSEEK_API_KEY, webhook: !!process.env.GREEN_WEBHOOK_SECRET, webhookUrl: process.env.GREEN_WEBHOOK_SECRET ? `${cfg.baseUrl}/webhooks/green/${process.env.GREEN_WEBHOOK_SECRET}` : null });
  if (p === '/convos' && m === 'GET') {
    const items = Object.values(d.convos || {}).sort((a, b) => b.lastAt - a.lastAt).slice(0, 100).map((c) => {
      const sh = Object.values(d.shops).find((x) => x.phone === c.phone); const wk = Object.values(d.workers).find((x) => x.phone === c.phone);
      const last = c.msgs[c.msgs.length - 1] || {};
      return { phone: c.phone, name: (sh && sh.name) || (wk && wk.name) || c.name || '', role: c.role, needsHuman: !!c.needsHuman, handoffReason: c.handoffReason || '', optedOut: !!c.optedOut, lastAt: c.lastAt, last: last.t || '', lastBy: last.r };
    });
    return send(res, 200, { items });
  }
  mm = p.match(/^\/convos\/(\d+)$/);
  if (mm && m === 'GET') { const c = (d.convos || {})[mm[1]]; return c ? send(res, 200, c) : fail(res, 404, 'لا محادثة'); }
  mm = p.match(/^\/convos\/(\d+)\/(reply|resolve)$/);
  if (mm && m === 'POST') {
    const c = (d.convos || {})[mm[1]]; if (!c) return fail(res, 404, 'لا محادثة');
    if (mm[2] === 'reply') {
      const t = String(body.text || '').trim().slice(0, 1000); if (!t) return fail(res, 400, 'النص فارغ');
      c.msgs.push({ r: 'bot', t, at: now(), by: req.admin.name }); c.lastAt = now(); messenger.enqueue(c.phone, t, 'reply'); audit('convoReply', { phone: c.phone });
    } else { c.needsHuman = false; c.handoffReason = ''; audit('convoResolve', { phone: c.phone }); }
    store.save(); return send(res, 200, { ok: true });
  }
  if (p === '/ai/instructions' && m === 'GET') return send(res, 200, { text: fs.readFileSync(process.env.AI_INSTRUCTIONS || path.join(__dirname, 'ai', 'instructions.md'), 'utf8') });
  if (p === '/ai/instructions' && m === 'POST') {
    const t = String(body.text || ''); if (t.length < 200 || t.length > 40000) return fail(res, 400, 'طول التعليمات غير معقول');
    const f = process.env.AI_INSTRUCTIONS || path.join(__dirname, 'ai', 'instructions.md');
    fs.copyFileSync(f, f + '.prev'); fs.writeFileSync(f, t); audit('aiInstructions', { len: t.length }); return send(res, 200, { ok: true });
  }
  if (p === '/field' && m === 'GET') {
    // شاشة المسوّق: كل حي بحرفاته، ومرشحو كل خانة ومرحلتهم في مسار مشرف المنطقة
    const ov = districts.overview(); const did = url.searchParams.get('district');
    const jc = Object.values(journeys.contacts()).filter((c) => c.role === 'area');
    const stage = (phone) => { const c = phone && jc.find((x) => x.phone === phone); return c ? journeys.view(c) : null; };
    const rows = ov.districts.map((dd) => ({ id: dd.id, name: dd.name, filled: dd.filled, total: dd.total, reqs: Object.values(d.requests).filter((r) => !r.test && (districts.nearest(r) || {}).id === dd.id).length }));
    const out = { crafts: ov.crafts, districts: rows, steps: (journeys.JOURNEYS.marketer || []).map((s) => ({ id: s.id, title: s.title, kind: s.kind, awaits: s.awaits })), course: `${cfg.baseUrl}/learn/marketer`, pdf: `${cfg.baseUrl}/learn/marketer.pdf`, areaSteps: (journeys.JOURNEYS.area || []).map((s) => ({ title: s.title, kind: s.kind })) };
    if (did) {
      const dd = ov.districts.find((x) => x.id === did); if (!dd) return fail(res, 404, 'الحي غير موجود');
      const cu = {}; for (const r of Object.values(d.requests)) { if (r.test || r.internal || !r.customerId || (districts.nearest(r) || {}).id !== did) continue; const c = (cu[r.customerId] = cu[r.customerId] || { n: 0, last: r }); c.n++; if (r.createdAt > c.last.createdAt) c.last = r; }
      out.customers = Object.entries(cu).map(([id, c]) => ({ name: (d.users[id] || {}).name || 'عميل بلا اسم', requests: c.n, craft: engine.craftName(c.last.craft), status: c.last.status, lastAt: c.last.createdAt })).sort((a, b) => b.lastAt - a.lastAt).slice(0, 60);
      out.district = { id: dd.id, name: dd.name, crafts: ov.crafts.map((c) => {
        const sl = dd.slots[c.id];
        const pend = Object.values(journeys.contacts()).find((x) => x.role === 'area' && x.districtId === did && x.nominated && !x.nominated.approvedAt && (d.shops[x.shopId] || {}).craft === c.id);
        return { id: c.id, name: c.name, pending: pend ? { id: pend.id, name: pend.name, by: pend.nominated.by } : null, supervisor: sl ? { ...sl, stage: stage(sl.phone) } : null, candidates: sl ? [] : (districts.candidates(did, c.id, 6) || []).map((x) => ({ ...x, stage: stage(x.phone), invite: shopInvite(d.shops[x.id]) })) };
      }) };
    }
    return send(res, 200, out);
  }
  // الترشيح بطبقات: المدير ← المسوّق وموظفو الإدارة، المسوّق ← مشرف المنطقة والمستثمر، مشرف المنطقة ← الفني. كل دور يرى مرشَّحيه فقط
  const jWho = req.admin ? { role: req.admin.role, name: req.admin.name || '' } : { role: 'owner', name: '' };
  const jOwner = jWho.role === 'owner';
  const jAll = jOwner || jWho.role === 'marketer';   // المسوّق يرى كل المرشحين والمستثمرين؛ الاعتماد والتسوية للمالك وحده
  const jMine = (c) => jAll || (c.by && c.by.role === jWho.role && c.by.name === jWho.name);
  const jCan = journeys.NOMINATE[jWho.role] || [];
  // مستثمرو الأحياء: المدير/المسوّق ينشئ ويسجّل الصرف الفعلي، والمستثمر يرى لوحته برابط خاص
  const invMine = (x) => jAll || (x.by && x.by.role === jWho.role && x.by.name === jWho.name);
  if (p === '/investors' && m === 'GET') return send(res, 200, { items: Object.values(investors.map()).filter(invMine).sort((a, b) => b.createdAt - a.createdAt).map((x) => ({ ...investors.view(x), panel: `${cfg.baseUrl}/inv/${x.token}`, phone: x.phone })), defaults: investors.DEFAULTS });
  if (p === '/investors' && m === 'POST') { const r = investors.create({ ...body, by: { role: jWho.role, name: jWho.name } }); if (!r.ok) return fail(res, 400, r.error); const panel = `${cfg.baseUrl}/inv/${r.investor.token}`; const jc = body.contactId && journeys.contacts()[body.contactId]; if (jc && jMine(jc)) { jc.panel = panel; store.save(); } return send(res, 200, { ...investors.view(r.investor), panel }); }
  mm = p.match(/^\/investors\/([^/]+)\/(update|spend|payout)$/);
  if (mm && m === 'POST') { const x = investors.map()[mm[1]]; if (!x || !invMine(x)) return fail(res, 404, 'غير موجود'); if (mm[2] === 'payout' && !jOwner) return fail(res, 403, 'التسوية للإدارة'); const r = mm[2] === 'spend' ? investors.addSpend(x, body, jWho) : mm[2] === 'payout' ? investors.payout(x, body, jWho) : investors.update(x, body); audit('investor' + mm[2], { id: x.id, by: jWho.name }); return r.ok ? send(res, 200, investors.view(x)) : fail(res, 400, r.error); }
  if (p === '/merchants' && m === 'GET') { const did = url.searchParams.get('district'); if (did && !(db().districts || {})[did]) return fail(res, 404, 'الحي غير موجود'); return send(res, 200, { items: merchants.list({ districtId: did || null, city: url.searchParams.get('city') || null, limit: 40 }) }); }
  if (p === '/journeys' && m === 'GET') return send(res, 200, { canNominate: jCan, roles: Object.keys(journeys.JOURNEYS).filter((r) => jCan.includes(r)).map((r) => ({ role: r, name: journeys.ROLE_NAMES[r], course: journeys.COURSES[r] ? `${cfg.baseUrl}/learn/${r}` : null, pdf: journeys.COURSES[r] ? `${cfg.baseUrl}/learn/${r}.pdf` : null, steps: journeys.JOURNEYS[r].map((s) => ({ id: s.id, kind: s.kind, title: s.title, awaits: s.awaits, asset: s.asset || null, assetUrl: journeys.assetUrl(s) })) })), items: Object.values(journeys.contacts()).filter(jMine).sort((a, b) => b.createdAt - a.createdAt).map((c) => ({ ...journeys.view(c), registered: !!(c.phone && Object.values(d.users).some((u) => !u.test && u.phone === c.phone)) })) });
  if (p === '/journeys' && m === 'POST') { if (!jCan.includes(String(body.role))) return fail(res, 403, 'لا تملك ترشيح هذا الدور'); const r = journeys.add(body, normPhone, { role: jWho.role, name: jWho.name }); return r.ok ? send(res, 200, journeys.view(r.contact)) : fail(res, 400, r.error); }
  mm = p.match(/^\/journeys\/([^/]+)\/(nominate|approve)$/);
  if (mm && m === 'POST') {
    const c = journeys.contacts()[mm[1]]; if (!c || !jMine(c)) return fail(res, 404, 'غير موجود');
    if (mm[2] === 'nominate') { if (c.role !== 'area') return fail(res, 400, 'الترشيح لاستلام المنطقة لمشرفي المناطق فقط'); if (!c.shopId) { const sh = Object.values(db().shops).find((x) => x.phone === c.phone && x.craft && (!c.craft || true)); if (sh) { c.shopId = sh.id; if (!c.districtId) { const z = districts.nearest(sh); if (z) c.districtId = z.id; } } }
    if (!c.shopId || !c.districtId) return fail(res, 400, 'رشّحه من قائمة محلات الحي كي نعرف محله وحيّه'); c.nominated = { at: now(), by: jWho.name || jWho.role }; store.save(); audit('journeyNominate', { name: c.name, by: jWho.name }); return send(res, 200, journeys.view(c)); }
    if (!jOwner) return fail(res, 403, 'الاعتماد للمدير'); if (!c.nominated) return fail(res, 400, 'لم يُرشَّح بعد');
    const x = await appointShop(c.districtId, c.shopId); if (x.error) return fail(res, x.code, x.error);
    c.nominated.approvedAt = now(); if ((journeys.JOURNEYS.area[c.step] || {}).kind === 'nominate') journeys.move(c, 1, 'اعتمد المدير استلامه المنطقة'); store.save(); return send(res, 200, journeys.view(c));
  }
  mm = p.match(/^\/journeys\/([^/]+)\/(next|back|delete|later)$/);
  if (mm && m === 'POST') { const c = journeys.contacts()[mm[1]]; if (!c || !jMine(c)) return fail(res, 404, 'غير موجود'); delete c.news; if (mm[2] === 'later') { c.snoozeUntil = now() + 24 * 3600e3; store.save(); return send(res, 200, { ok: true }); } if (mm[2] === 'delete') { delete journeys.contacts()[mm[1]]; store.save(); return send(res, 200, { ok: true }); } journeys.move(c, mm[2] === 'next' ? 1 : -1, body.note); return send(res, 200, journeys.view(c)); }
  if (p === '/partners' && m === 'GET') return send(res, 200, { items: Object.values(d.partners || {}).sort((a, b) => b.createdAt - a.createdAt).map((x) => ({ id: x.id, name: x.name, phone: x.phone, type: x.type, area: x.area, status: x.status, code: x.code, maxUnrated: x.maxUnrated, ...partners.state(x).stats, money: partners.totals(x), shop: x.shopId ? (d.shops[x.shopId] || {}).name : null, panel: `${cfg.baseUrl}/p/${x.token}`, recruit: `${cfg.baseUrl}/join?p=${x.code}`,
    ...partnerInvite(x) })), platformFlat: COMMISSION_FLAT(), sponsorFlat: partners.sponsorFlat() });
  if (p === '/partners' && m === 'POST') {
    const ph = normPhone(body.phone); const shopRef = body.shopId && d.shops[body.shopId];
    const nm = shopRef ? String(shopRef.name || '').trim() : String(body.name || '').trim();   // اسم المحل الحقيقي لا اسم العرض الموسوم في قائمة المحلات
    if (!ph || !nm) return fail(res, 400, 'الاسم والجوال مطلوبان');
    if (Object.values(d.partners || {}).some((x) => x.phone === ph)) return fail(res, 409, 'هذا الرقم شريك بالفعل');
    const x = partners.create({ name: nm, phone: ph, type: body.shopId ? 'shop' : body.type, shopId: body.shopId, area: body.area });
    // محل مسجّل سابقاً بالرقم نفسه؟ نربطه
    const shop = body.shopId ? d.shops[body.shopId] : Object.values(d.shops).find((s) => s.phone === ph);
    if (shop) { x.shopId = shop.id; x.type = 'shop'; if (shop.status !== 'suspended') shop.status = 'responsible'; }
    if (shop) { try { await places.details(shop); } catch (e) { logErr(e); } }
    x.consent = true;
    if (shop && shop.userId) x.userId = shop.userId;
    if (shop && !x.area && shopnotify.supervisorName(shop)) x.area = `مشرف: ${shopnotify.supervisorName(shop)}`;
    for (const o of partners.placeWaiting()) ping(o.userId, { title: 'محل أقرب لك', body: `${o.name} يبعد ${o.km} كم. اتصل به${o.phone ? ' على +' + o.phone : ''} ليضيفك إلى فريقه`, data: { type: 'nearerShop' }, tag: 'nearer' });
    audit('addPartner', { name: nm }); store.save();
    return send(res, 200, { id: x.id, code: x.code, panel: `${cfg.baseUrl}/p/${x.token}`, recruit: `${cfg.baseUrl}/join?p=${x.code}`, ...partnerInvite(x) });
  }
  mm = p.match(/^\/partners\/([^/]+)\/(suspend|resume|settle)$/);
  if (mm && m === 'POST') {
    const x = (d.partners || {})[mm[1]]; if (!x) return fail(res, 404, 'غير موجود');
    if (mm[2] === 'settle') { let n = 0; for (const e of d.ledger || []) if (e.partnerId === x.id && e.status === 'accrued' && !collection.isHeld(e) && !(body.before && e.at >= body.before)) { e.status = 'paid'; delete e.ack; e.paidAt = now(); e.paidBy = req.admin.name; n++; } audit('settle', { partner: x.name, n }); store.save(); return send(res, 200, { settled: n }); }
    x.status = mm[2] === 'suspend' ? 'suspended' : 'active';
    if (x.status === 'suspended') for (const w of partners.workersOf(x)) if (w.vouchedBy === x.id && !(w.ratingCount > 0)) { w.verified = false; w.online = false; }
    audit(mm[2], { partner: x.name }); store.save(); return send(res, 200, { ok: true });
  }
  if (p === '/alerts' && m === 'GET') return send(res, 200, { items: alerts.compute(), now: now() });
  if (p === '/alerts/snooze' && m === 'POST') { d.alertSnooze = d.alertSnooze || {}; { const until = now() + (Number(body.minutes) || 30) * 60000; const al = alerts.compute({ ignoreSnooze: true }).find((x) => x.key === String(body.key) || (x.keys || []).includes(String(body.key))); for (const k of (al && al.keys) || [String(body.key)]) d.alertSnooze[k] = until; } audit('snooze', { key: body.key }); store.save(); return send(res, 200, { ok: true }); }
  if (p === '/health' && m === 'GET') {
    let backup = null; try { const dir = '/backups'; const f = fs.readdirSync(dir).filter((x) => x.startsWith('db-')).sort().pop(); backup = f ? fs.statSync(path.join(dir, f)).mtimeMs : null; } catch (_) {}
    let dbSize = 0; try { dbSize = fs.statSync(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')).size; } catch (_) {}
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
    return send(res, 200, { uptimeMin: Math.round((now() - STARTED) / 60000), diskFreeMB: alerts.diskFreeMB(), lastBackup: backup, dbKB: Math.round(dbSize / 1024), errors: errors.slice(-10).reverse(),
      outboxThisMonth: d.outbox.filter((o) => o.at >= month.getTime()).length, messagingPaused: !!(d.settings || {}).messagingPaused, whatsappLive: cfg.whatsappLive, devOtp: cfg.devOtp,
      realtime: rt.counts(), push: push.state(), providers: oauth.enabled(), version: process.version,
      places: { configured: places.configured(), used: places.usage()[places.monthKey()] || 0, cap: places.cap() } });
  }
  if (p === '/settings' && m === 'POST') { d.settings = d.settings || {}; if (typeof body.holdUnregistered === 'boolean') { d.settings.holdUnregistered = body.holdUnregistered; audit('holdUnregistered', { v: body.holdUnregistered }); }
    if (typeof body.messagingPaused === 'boolean') { d.settings.messagingPaused = body.messagingPaused; audit('messagingPaused', { v: body.messagingPaused }); } store.save(); return send(res, 200, d.settings); }
  if (p === '/audit' && m === 'GET') return send(res, 200, { items: (d.audit || []).slice(-200).reverse() });
  if (p === '/import-shops' && m === 'POST') {
    const { importShops } = require('./lib/import');
    try { return send(res, 200, await importShops(body)); } catch (e) { return fail(res, 502, String(e.message || e)); }
  }
  return fail(res, 404, 'not found');
}

// ---------- صفحات المحلات والعمال ----------
async function webPages(req, res, url) {
  const p = url.pathname; const m = req.method; const d = db();
  let mm0;
  if (p === '/privacy' && m === 'GET') return html(res, 200, pages.privacyPage());
  if (p === '/terms' && m === 'GET') return html(res, 200, pages.termsPage());
  if (p === '/delete-account' && m === 'GET') return html(res, 200, pages.deletePage());
  mm0 = p.match(/^\/learn\/(area|tech|marketer|staff|investor)\.pdf$/);
  if (mm0 && m === 'GET') { const f = path.join(PUBLIC, 'learn', mm0[1] + '.pdf'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="dalleni-${mm0[1]}.pdf"`, 'cache-control': 'public, max-age=300' }); return fs.createReadStream(f).pipe(res); }
  mm0 = p.match(/^\/learn\/(area|tech|marketer|staff|investor)$/);
  if (mm0 && m === 'GET') return html(res, 200, learn.page(mm0[1], url.searchParams.get('print') === '1'));
  if ((/^\/(m|inv)\/[a-f0-9]{32}$/.test(p) || p === '/admin' || p === '/admin/' || p === '/admin.html') && m === 'GET') { res.writeHead(302, { location: '/', 'cache-control': 'no-store' }); return res.end(); }   // تطبيقات فقط

  mm0 = p.match(/^\/q\/([A-Za-z0-9]{4,8})\.svg$/);
  if (mm0 && m === 'GET') { const pt = partners.byCode(mm0[1]); if (!pt) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' }); return res.end(pages.qrSvg(partners.qrLink(pt))); }
  mm0 = p.match(/^\/q\/([A-Za-z0-9]{4,8})(\/poster)?$/);
  if (mm0 && m === 'GET') {
    const pt = partners.byCode(mm0[1]);
    if (!pt || pt.status !== 'active') return html(res, 404, pages.shell('غير موجود', '<h1>الرمز غير صالح</h1>'));
    if (!mm0[2]) { const fp = `${req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''}|${req.headers['user-agent'] || ''}`; if (!/bot|crawl|spider|preview/i.test(req.headers['user-agent'] || '')) partners.scan(pt, fp); }
    return html(res, 200, mm0[2] ? pages.qrPoster({ name: pt.name, code: pt.code, link: partners.qrLink(pt) }) : pages.qrLanding({ name: pt.name, code: pt.code, play: process.env.PLAY_URL || '', appstore: process.env.APPSTORE_URL || '' }));
  }
  // ربط الروابط العميقة: الرابط الشخصي يفتح التطبيق مباشرة إن كان مثبتاً (أندرويد App Links وiOS Universal Links)
  if (p === '/.well-known/assetlinks.json' && m === 'GET') return send(res, 200, [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'net.wardyat.dalleni',
    sha256_cert_fingerprints: ['5B:DF:4B:1F:A9:05:7D:29:B0:B0:1D:CA:D9:56:3F:79:06:69:F0:ED:99:FE:6C:8E:67:2F:9E:DF:9F:C7:8E:C0', '77:5F:2F:8C:52:88:7D:D2:9C:BE:7D:B0:24:24:28:2B:BC:3C:24:B6:9D:B1:41:86:9E:00:5C:7B:33:F7:3A:D1'] } }, { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'net.wardyat.dalleni.test',
    sha256_cert_fingerprints: ['5B:DF:4B:1F:A9:05:7D:29:B0:B0:1D:CA:D9:56:3F:79:06:69:F0:ED:99:FE:6C:8E:67:2F:9E:DF:9F:C7:8E:C0', '77:5F:2F:8C:52:88:7D:D2:9C:BE:7D:B0:24:24:28:2B:BC:3C:24:B6:9D:B1:41:86:9E:00:5C:7B:33:F7:3A:D1'] } }]);
  if (p === '/.well-known/apple-app-site-association' && m === 'GET') return send(res, 200, { appclips: { apps: ['823299AJGN.net.wardyat.dalleni.Clip'] }, applinks: { details: [{ appIDs: ['823299AJGN.net.wardyat.dalleni'], components: [{ '/': '/i/*' }, { '/': '/j/*' }, { '/': '/l/*' }, { '/': '/q/*.svg', exclude: true }, { '/': '/q/*/poster', exclude: true }, { '/': '/q/*' }] }] } });
  // الرابط الشخصي للمرشَّح: صفحة ترحيب بزرّي الدخول؛ الدخول يربط حسابه بسجله مباشرة (بلا رموز)
  mm0 = p.match(/^\/j\/([a-f0-9]{32})(?:\/go\/(google|apple))?$/);
  if (mm0 && m === 'GET') {   // 2026-12-13: لا دخول من الويب؛ الصفحة تفتح التطبيق أو المتجر تلقائياً
    const c = Object.values(journeys.contacts()).find((x) => x.token === mm0[1]);
    if (!c) return html(res, 404, pages.shell('معلم', '<h1>الرابط غير صالح</h1><p>اطلب رابطاً جديداً ممن أرسله لك.</p>'));
    if (mm0[2]) { res.writeHead(302, { location: '/j/' + mm0[1], 'cache-control': 'no-store' }); return res.end(); }
    return html(res, 200, netpages.openPage('j', mm0[1]));
  }
  if (m === 'GET' && netpages.web(req, res, p, { html })) return;
  if ((p === '/shop' || p === '/join') && m === 'GET') { res.writeHead(302, { location: '/', 'cache-control': 'no-store' }); return res.end(); }   // تطبيقات فقط: التسجيل من داخل التطبيق
  if (p === '/sw-shop.js' && m === 'GET') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }); return res.end(shopnotify.SW); }
  mm0 = p.match(/^\/p\/([a-f0-9]{32})\.webmanifest$/);
  if (mm0 && m === 'GET') {
    const pt = partners.byToken(mm0[1]); if (!pt) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8' });
    return res.end(JSON.stringify({ name: 'لوحة محلي — معلم', short_name: 'لوحة محلي', start_url: `/p/${pt.token}`, scope: '/p/', display: 'standalone', dir: 'rtl', lang: 'ar', background_color: '#ffffff', theme_color: '#233d7b', icons: [{ src: '/icons/Icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/Icon-512.png', sizes: '512x512', type: 'image/png' }] }));
  }


  mm0 = p.match(/^\/p\/([a-f0-9]{32})$/);
  if (mm0 && m === 'GET') { const pt = partners.byToken(mm0[1]); return pt ? html(res, 200, pages.partnerPage({ token: pt.token, name: pt.name, crafts: cfg.crafts })
    .replace('<meta name="theme-color"', `<link rel="manifest" href="/p/${pt.token}.webmanifest"><meta name="theme-color"`) + shopnotify.panelSnippet(pt.token)
    + `<a href="/add/p/${pt.token}" style="position:fixed;bottom:64px;inset-inline-start:14px;z-index:20;background:#233d7b;color:#fff;border-radius:99px;padding:11px 18px;text-decoration:none;font-weight:700">＋ أضف فنيين</a>`) : html(res, 404, pages.shell('غير موجود', '<h1>الرابط غير صالح</h1>')); }
  mm0 = p.match(/^\/auth\/(google|apple)\/callback$/);
  if (mm0 && m === 'POST') {
    const form = await readBody(req).catch(() => ({}));
    const asJson = String(req.headers['content-type'] || '').includes('json');   // الدخول الأصلي من التطبيق: يردّ JSON لا صفحة
    const msg = (t, ok) => pages.shell('معلم', `<h1 class="${ok ? 'ok' : ''}">${t}</h1><p>${ok ? 'ارجع الآن إلى تطبيق معلم وسيكتمل الدخول تلقائياً.' : 'أعد المحاولة من التطبيق.'}</p>`);
    try {
      if (!oauth.enabled().includes(mm0[1])) throw new Error('مزوّد غير مفعّل');
      const st = oauth.readState(form.state);
      if (st.provider !== mm0[1]) throw new Error('مزوّد لا يطابق');
      const e = (d.handoff || {})[st.handoff]; if (!e) throw new Error('انتهت الجلسة');
      const claims = await oauth.verifyIdToken(mm0[1], form.id_token, st.nonce);
      if (e.purpose === 'admin' || e.purpose === 'bind') {
        const email = String(claims.email || '').toLowerCase(); const verified = claims.email_verified === true || claims.email_verified === 'true';
        delete d.handoff[st.handoff];
        const page = (title, body, ok) => pages.shell('معلم', `<h1 class="${ok ? 'ok' : ''}">${title}</h1>${body}<a class="btn" href="/admin">لوحة الإدارة</a>`);
        if (!email || !verified) return html(res, 403, page('بريد غير موثّق', '<p>يلزم حساب Google ببريد موثّق.</p>', false));
        if (e.purpose === 'bind') {
          d.ownerEmails = d.ownerEmails || []; if (!d.ownerEmails.includes(email)) d.ownerEmails.push(email);
          audit('bindOwner', { email }); store.save();
          return html(res, 200, page('تم ربط حسابك', `<p>صار بإمكانك الدخول إلى لوحة الإدارة بحساب ${pages.esc(email)}.</p>`, true));
        }
        const who = identityFor(email);
        if (!who) { audit('loginDenied', { email }); store.save(); return html(res, 403, page('غير مصرَّح', `<p>الحساب ${pages.esc(email)} ليس ضمن فريق الإدارة. اطلب من المدير إضافة بريدك.</p>`, false)); }
        const tk = require('crypto').randomBytes(16).toString('hex'); d.adminSessions = d.adminSessions || {};
        for (const [k, v] of Object.entries(d.adminSessions)) if (v.exp < now()) delete d.adminSessions[k];
        d.adminSessions[sha(tk)] = { email, exp: now() + 12 * 3600 * 1000 };
        audit('login', { name: who.name, role: who.role, via: 'google' }); store.save();
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': `dl_admin=${tk}; Path=/; Max-Age=${12 * 3600}; HttpOnly; Secure; SameSite=Lax` });
        const dest = e.next === '/team' ? '/team' : '/admin';
        return res.end(pages.shell('معلم', `<h1 class="ok">تم الدخول</h1><p>جارٍ الفتح…</p><a class="btn" href="${dest}">افتح</a><script>setTimeout(function(){location.replace("${dest}")},700)</script>`));
      }
      const ident = `${mm0[1]}:${claims.sub}`;
      const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
      let u = Object.values(d.users).find((x) => (x.identities || []).includes(ident));
      if (u) { if (claims.email) u.email = claims.email; u.emailVerified = emailVerified; }
      if (!u) {
        let nm = claims.name || '';
        try { const ap = form.user ? JSON.parse(form.user) : null; if (ap && ap.name) nm = [ap.name.firstName, ap.name.lastName].filter(Boolean).join(' '); } catch (_) {}
        u = { id: store.id('u'), phone: null, role: 'customer', name: String(nm).slice(0, 60), email: claims.email || null, emailVerified, identities: [ident], createdAt: now() };
        d.users[u.id] = u;
        require('./lib/persons').joined(u, 'customer');
        require('./lib/directory').announce('سجّل مستخدم جديد', u.name || u.email);
      }
      if (e.invite) {   // ربط دعوة: يربط الحساب بمن أضافه
        delete d.handoff[st.handoff];
        const r = network.bind(e.invite, u, claims, { identityFor, ua: req.headers['user-agent'] });
        store.save();
        if (r.error && asJson) return fail(res, 409, r.error);
        if (r.error) return html(res, 409, netpages.plain('تعذّر الربط', `<h1>تعذّر الربط</h1><p>${pages.esc(r.error)}</p><a class="btn" href="/l/${pages.esc(e.invite)}">أعد المحاولة</a>`));
        if (asJson) return send(res, 200, { ok: true });
        res.writeHead(303, { location: netpages.storeUrl(r.inv, req.headers['user-agent']), 'cache-control': 'no-store' }); return res.end();
      }
      if (e.lk) {   // دخول + ربط دعوة في طلب واحد: الخادم مصدر الحقيقة، والتطبيق يستلم النتيجة مع رمز الجلسة
        const ua0 = req.headers['user-agent'] || ''; const ip0 = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
        const o0 = network.open(e.lk, ua0, { k: 'app_open', ip: ip0 });
        const r0 = o0.error ? { error: o0.error } : network.bind(e.lk, u, claims, { identityFor, ua: ua0, ip: ip0, app: asJson });
        e.bound = r0.error ? { ok: false, error: r0.error } : network.reply(r0.inv); e.lk = null;
      }
      if (e.contact) { try { journeys.bind(e.contact, u); } catch (er) { logErr(er); } }
      if (e.worker) { try { claimWorkerByToken(e.worker, u); } catch (er) { logErr(er); } }   // رابط دعوة العامل: يربط الحساب بملفه بضغطة
      const t = store.token(); d.sessions[t] = u.id; e.done = true; e.doneAt = now(); e.token = t; store.save();
      devdiag.rec(req, 'auth_ok', mm0[1] + (asJson ? ' native' : ' web'), u);
      if (asJson) return send(res, 200, { ok: true });
      if (e.sheet) { res.writeHead(302, { location: 'dalleni://done', 'cache-control': 'no-store' }); return res.end(); }
      const ua = req.headers['user-agent'] || ''; const android = /Android/.test(ua); const ios = /iPhone|iPad/.test(ua);
      const web = `${cfg.baseUrl}/?h=${st.handoff}`;
      const back = android ? `intent://done#Intent;scheme=dalleni;package=net.wardyat.dalleni;S.browser_fallback_url=${encodeURIComponent(web)};end`.replace('package=net.wardyat.dalleni;', `package=${e.pkg || 'net.wardyat.dalleni'};`) : ios ? 'dalleni://done' : null;
      return html(res, 200, pages.shell('معلم', `<h1 class="ok">تم الدخول</h1><p>${back ? 'اضغط الزر للعودة إلى تطبيق معلم.' : 'جارٍ فتح معلم…'}</p><a class="btn" href="${pages.esc(back || web)}">${back ? 'العودة إلى معلم' : 'افتح معلم'}</a>${back ? `<p class="muted">إن لم يفتح التطبيق، ارجع إليه يدوياً من قائمة التطبيقات وسيكتمل الدخول تلقائياً.</p>` : ''}<script>setTimeout(function(){${back ? `location.href=${JSON.stringify(back)}` : `location.replace(${JSON.stringify(web)})`}},${back ? 500 : 900})</script>`));
    } catch (err) {
      try {   // فشل دخول رابط ربط: يُسجَّل بتشخيصه
        const st0 = oauth.readState(form.state); const h0 = (d.handoff || {})[st0.handoff];
        if (h0 && h0.invite) network.log('login', network.byToken(h0.invite), { message: `${err.message}${form.error ? ` (${form.error})` : ''}`.slice(0, 200), ua: req.headers['user-agent'], step: 'login' });
      } catch (_) {}
      devdiag.rec(req, 'auth_fail', mm0[1] + (asJson ? ' native: ' : ' web: ') + String(err.message || err));
      try { console.log('AUTHFAIL ' + JSON.stringify({ t: new Date().toISOString(), prov: mm0[1], native: asJson, err: String(err.message || err).slice(0, 120), form_err: String(form.error || '').slice(0, 80), has_token: !!form.id_token, ua: String(req.headers['user-agent'] || '').slice(0, 140) })); } catch (_) {}
      if (asJson) return fail(res, 400, String(err.message || 'تعذّر الدخول'));
      try {   // دخول من صفحة الدعوة تعذّر أو أُلغي: يعود لرابطه لا إلى «التطبيق»
        const h1 = (d.handoff || {})[oauth.readState(form.state).handoff];
        if (h1 && h1.invite) return html(res, 400, netpages.plain('لم يكتمل الدخول', `<h1>لم يكتمل الدخول</h1><a class="btn" href="/l/${pages.esc(h1.invite)}">أعد المحاولة</a>`));
      } catch (_) {}
      return html(res, 400, msg(String(err.message || 'تعذّر الدخول'), false));
    }
  }
  let mm = p.match(/^\/r\/([a-f0-9]{32})(?:\/(\w+))?$/);
  if (mm) {
    const ref = Object.values(d.referrals).find((f) => f.token === mm[1]);
    if (!ref) return html(res, 404, pages.shell('غير موجود', '<h1>الرابط غير صالح</h1>'));
    const shop = d.shops[ref.shopId]; const r = d.requests[ref.requestId];
    const body = m === 'POST' ? await readBody(req).catch(() => ({})) : {};
    const craftName = engine.craftName(r.craft);
    if (mm[2] === 'stop') { shop.optedOut = true; store.save(); return html(res, 200, pages.shell('تم الإيقاف', '<h1>تم إيقاف الرسائل</h1><p>لن نرسل لكم طلبات بعد الآن.</p>')); }
    if (mm[2] === 'register' && m === 'POST') {
      if (shop.status !== 'suspended') { shop.status = 'registered'; shop.registeredAt = shop.registeredAt || now(); } store.save();
      return html(res, 200, pages.shell('تم التسجيل', '<h1 class="ok">تم تسجيل محلكم</h1><p>ستصلكم الطلبات القريبة أولاً. سنتواصل لاستكمال بياناتكم.</p>'));
    }
    const closed = ['cancelled', 'done', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status) || ref.status === 'expired' && false;
    if (mm[2] === 'nominate' && m === 'POST') {
      if (closed) return html(res, 200, pages.shell('انتهى', '<h1>انتهى هذا الطلب</h1>'));
      const phone = normPhone(body.phone); const name = String(body.name || '').trim().slice(0, 60);
      if (!phone || !name) return html(res, 400, pages.shell('خطأ', '<h1>تحقق من الاسم ورقم الجوال</h1><p><a href="javascript:history.back()">رجوع</a></p>'));
      const w = core.nominate({ ref, shop, req: r, name, phone, eta: body.eta });
      notifyNomination(r, shop, w, ref);
      return html(res, 200, pages.shopPage({ ref, shop, req: r, craftName, workerName: w.name, done: { invite: `${cfg.baseUrl}/i/${w.inviteToken || (w.inviteToken = store.token())}`, code: w.inviteCode || (w.inviteCode = crypto6()) } }));
    }
    const ptn = partners.byShop(shop.id); const team = ptn ? partners.workersOf(ptn).filter((x) => x.verified && x.craft === r.craft).map((x) => ({ name: x.name, phone: x.phone })) : [];
    return html(res, 200, pages.shopPage({ ref, shop, req: { ...r, km: Math.round(km(r, shop) * 10) / 10 }, craftName, closed, team }));
  }
  mm = p.match(/^\/w\/([^/]+)$/);
  if (mm) {
    const w = Object.values(d.workers).find((x) => x.slug === decodeURIComponent(mm[1]));
    if (!w) return html(res, 404, pages.shell('غير موجود', '<h1>الصفحة غير موجودة</h1>'));
    return html(res, 200, pages.workerPage({ w, shopName: w.nominatedBy ? (d.shops[w.nominatedBy] || {}).name : null, craftName: engine.craftName(w.craft), appUrl: cfg.baseUrl }));
  }
  mm = p.match(/^\/i\/([a-f0-9]{32})(?:\/go\/(google|apple))?$/);
  if (mm) {   // 2026-12-13: لا دخول من الويب؛ الصفحة تفتح التطبيق أو المتجر تلقائياً
    const w = Object.values(d.workers).find((x) => x.inviteToken === mm[1]);
    if (!w) return html(res, 404, pages.shell('غير موجود', '<h1>الرابط غير صالح</h1>'));
    if (mm[2]) { res.writeHead(302, { location: '/i/' + mm[1], 'cache-control': 'no-store' }); return res.end(); }
    return html(res, 200, netpages.openPage('i', mm[1], { name: w.name }));
  }
  return null;
}

// ---------- استقبال رسائل Green API ----------
async function greenWebhook(req, res, url) {
  const secret = process.env.GREEN_WEBHOOK_SECRET || '';
  if (!secret || url.pathname !== `/webhooks/green/${secret}`) { res.writeHead(404); return res.end(); }
  let b = {}; try { b = await readBody(req); } catch (_) {}
  res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}');           // نردّ فوراً ونعالج بعدها
  try {
    if (b.typeWebhook !== 'incomingMessageReceived') return;
    const chat = (b.senderData && b.senderData.chatId) || '';
    if (!chat.endsWith('@c.us')) return;                                                         // لا مجموعات ولا قنوات
    const phone = chat.replace('@c.us', ''); if (!/^\d{9,15}$/.test(phone)) return;
    const md = b.messageData || {}; let text = '';
    if (md.typeMessage === 'textMessage') text = (md.textMessageData || {}).textMessage || '';
    else if (md.typeMessage === 'extendedTextMessage') text = (md.extendedTextMessageData || {}).text || '';
    else { if (md.typeMessage) { const c = agent.convo(phone); messenger.enqueue(phone, 'وصلتني رسالتك لكن أستطيع قراءة النص فقط، فاكتب لي رسالتك من فضلك.', 'reply'); c.lastAt = now(); store.save(); } return; }
    await agent.handleIncoming(phone, text, (b.senderData || {}).senderName);
  } catch (e) { logErr(e); }
}

function serveAdImage(res, url) {
  const f = path.basename(decodeURIComponent(url.pathname));
  const file = path.join(ADS_DIR(), f);
  if (!ads.IMG_RE.test(f) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=300' });
  fs.createReadStream(file).pipe(res);
}

function serveAdVideo(req, res, url) {
  const f = path.basename(decodeURIComponent(url.pathname));
  const file = path.join(ADS_DIR(), f);
  if (!/^dalleni_(vid|aud|img)_[a-z0-9_]+\.(mp4|m4a|mp3|ogg|opus|jpg|jpeg|png|webp)$/.test(f) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const MT = { mp4: 'video/mp4', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[f.split('.').pop()];
  const size = fs.statSync(file).size; const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  const h = { 'content-type': MT, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=300' };
  if (rg && (rg[1] || rg[2])) {
    const a = rg[1] ? +rg[1] : Math.max(0, size - +rg[2]); const b = rg[1] && rg[2] ? Math.min(+rg[2], size - 1) : size - 1;
    if (a > b || a >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 }); return fs.createReadStream(file, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { ...h, 'content-length': size }); fs.createReadStream(file).pipe(res);
}

// صفحة /voices التفاعلية: المالك يعدّل النص المعروض والمنطوق وملاحظات الصوت، ويقرؤها Claude ويعتمدها (مفتاح سرّي في الرابط)
async function voiceEdits(req, res, url) {
  const key = process.env.VOICES_KEY || ''; const k = url.searchParams.get('k') || '';
  if (!key || k.length !== key.length || !require('crypto').timingSafeEqual(Buffer.from(k), Buffer.from(key))) { res.writeHead(404); return res.end(); }
  const d = db(); d.voiceEdits = d.voiceEdits || {};
  if (req.method === 'GET') return send(res, 200, { edits: d.voiceEdits });
  if (req.method !== 'POST') return fail(res, 405, 'method');
  let b; try { b = await readBody(req); } catch (_) { return fail(res, 400, 'bad body'); }
  if (!/^([a-z_]+:\d|general)$/.test(String(b.id || ''))) return fail(res, 400, 'معرّف غير صالح');
  const cut = (v) => String(v == null ? '' : v).slice(0, 400);
  if (b.clear) delete d.voiceEdits[b.id];
  else if (b.applied) { if (d.voiceEdits[b.id]) d.voiceEdits[b.id].status = 'applied'; }
  else d.voiceEdits[b.id] = { screen: cut(b.screen), say: cut(b.say), note: cut(b.note), at: Date.now(), status: 'pending' };
  store.save(); return send(res, 200, { edits: d.voiceEdits });
}

function servePhoto(res, url) {
  const dir = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'photos');
  const file = path.join(dir, path.basename(decodeURIComponent(url.pathname)));
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': file.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'public, max-age=86400' });
  fs.createReadStream(file).pipe(res);
}

// ---------- إخفاء واجهة التطبيق عن المتصفحات (تبقى داخل غلاف أندرويد/iOS) ----------
const PREVIEW = process.env.APP_PREVIEW_KEY || '';
const previewCookie = () => 'dl_preview=' + sha('preview:' + PREVIEW).slice(0, 24);
function appAllowed(req) {
  if (/DalleniApp/.test(req.headers['user-agent'] || '')) return true;                      // الغلاف يضيف هذه العلامة لهويته
  return !!PREVIEW && (req.headers.cookie || '').split(/;\s*/).includes(previewCookie());     // مفتاح المعاينة للمالك فقط
}
const OPEN_PATHS = new Set(['/v/shop.mp4', '/v/tech.mp4', '/v/sup.mp4', '/v/shop-v2.mp4', '/v/tech-v2.mp4', '/v/est.mp4', '/v/guide-sup.mp4', '/v/guide-shop.mp4', '/v/guide-tech.mp4', '/v/guide-est.mp4', '/privacy', '/terms', '/delete-account', '/voices', '/voices.html', '/dalleni.apk', '/robots.txt', '/favicon.png', '/logo.png', '/icons/Icon-192.png', '/icons/Icon-512.png', '/assets/assets/fonts/Tajawal-Regular.ttf', '/assets/assets/fonts/Tajawal-Bold.ttf', '/assets/assets/fonts/Tajawal-ExtraBold.ttf']);
const isApkPath = (p) => /^\/dalleni(-[\d.]+)?\.apk$/.test(p);

function serveStatic(req, res, url) {
  if (PREVIEW && url.searchParams.get('preview') === PREVIEW) {
    res.writeHead(302, { 'set-cookie': `${previewCookie()}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, location: '/' });
    return res.end();
  }
  if (!appAllowed(req) && !OPEN_PATHS.has(url.pathname) && !isApkPath(url.pathname) && !/^\/v\/guide-(sup|shop|tech|est)-(ur|bn|hi|en|fil|new)\.mp4$/.test(url.pathname)) {   // فيديوهات الشرح بلغاتها تُفتح من رابط واتساب
    if (url.pathname === '/') return html(res, 200, pages.landingPage({ play: process.env.PLAY_URL || '', appstore: process.env.APPSTORE_URL || '', loggedIn: !!url.searchParams.get('h') }));
    res.writeHead(404, { 'cache-control': 'no-store, private' }); return res.end();   // لا يُخزَّن عند Cloudflare فلا يسمّم الأصول عن الغلاف
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/voices') rel = '/voices.html';
  let file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  if (!fs.existsSync(file)) return html(res, 200, pages.shell('معلم', '<h1>معلم</h1><p>الخدمة تعمل. التطبيق قيد الإنشاء.</p>'));
  if (file.endsWith('index.html') && require('./lib/lab5').injectIndex(req, res, file)) return;   // سائق الجوالات الخمسة
  const ext = path.extname(file);
  if (ext === '.apk') { res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'cache-control': 'no-store, private', 'content-disposition': 'attachment' }); return fs.createReadStream(file).pipe(res); }
  // المقاطع بالمدى (Range): آيفون لا يشغّل فيديو من رابط بدونه
  if (ext === '.mp4') {
    const size = fs.statSync(file).size; const h = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=3600' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      const start = r[1] ? Number(r[1]) : Math.max(0, size - Number(r[2])); const end = r[1] && r[2] ? Math.min(Number(r[2]), size - 1) : size - 1;
      if (start > end || start >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { ...h, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...h, 'content-length': size }); return fs.createReadStream(file).pipe(res);
  }
  const long = /\.(png|jpg|svg|ttf|otf|woff2|wasm)$/.test(ext);
  // canvaskit باسم ثابت لإصدار Flutter ولا يتغير إلا بترقية المحرك: شهر كامل (7MB) كي لا يُنزَّل يومياً
  if (/\/canvaskit\//.test(file)) { res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'public, max-age=2592000' }); return fs.createReadStream(file).pipe(res); }
  if (/(main\.dart\.js|flutter_bootstrap\.js|flutter_service_worker\.js|native_bridge\.js)$/.test(file)) {
    // ملفات التطبيق: تُراجَع عند كل تحميل (ETag) كي لا يخدم الوسيط (Cloudflare) نسخة قديمة بعد النشر
    const st = fs.statSync(file); const et = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    if (req.headers['if-none-match'] === et) { res.writeHead(304, { etag: et, 'cache-control': url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'no-cache' }); return res.end(); }
    // الرابط ببصمة (?v=) لا يتغير محتواه أبداً: يُخزَّن سنة فيفتح التطبيق من ذاكرة الجهاز فوراً. بلا بصمة: مراجعة بـETag
    const cc = url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cc, etag: et });
    return res.end(fs.readFileSync(file));
  }
  // ملفات assets (خط الأيقونات والصور) تتغير مع كل بناء بنفس الاسم: تُراجَع بـETag لا تُخزَّن يوماً، وإلا اختفت أيقونات جديدة من خطٍّ قديم محفوظ. canvaskit باسم ثابت لإصداره فيُخزَّن
  const volatile = /\/assets\//.test(file.replace(PUBLIC, '')) && !/canvaskit/.test(file);
  if (volatile) {
    const st = fs.statSync(file); const et = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    const immutable = /\.[0-9a-f]{10}\.(otf|ttf)$/.test(file);   // خطوط ببصمة في الاسم لا يتغير محتواها
    const cc = immutable ? 'public, max-age=31536000, immutable' : 'no-cache';
    if (req.headers['if-none-match'] === et) { res.writeHead(304, { etag: et, 'cache-control': cc }); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cc, etag: et });
    return fs.createReadStream(file).pipe(res);
  }
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': long && !/index/.test(file) ? 'public, max-age=86400' : 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const recent = [];
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (/^\/(api|auth|webhooks)\//.test(url.pathname) && !/^\/api\/(screen-log|screen-shot|stream)/.test(url.pathname)) {
    const ent = { at: Date.now(), m: req.method, p: url.pathname.replace(/[a-f0-9]{24,}/g, ':id').replace(/\/webhooks\/green\/.+/, '/webhooks/green/:secret'), app: /DalleniApp/.test(req.headers['user-agent'] || ''), ua: /Android/.test(req.headers['user-agent'] || '') ? 'android' : /iPhone|iPad/.test(req.headers['user-agent'] || '') ? 'ios' : 'other' };
    recent.push(ent); if (recent.length > 1500) recent.shift();
    res.on('finish', () => {
      ent.s = res.statusCode; ent.ms = Date.now() - ent.at;
      try { const u = authUser(req); const tm = team.member(u); if (ent.m !== 'GET' || ent.s >= 400) team.action(u, { m: ent.m, p: ent.p, s: ent.s, ms: ent.ms, os: ent.ua }); if (tm && (ent.m !== 'GET' || ent.s >= 400)) team.log(tm, u, { k: 'api', m: ent.m, p: ent.p, s: ent.s, ms: ent.ms }); if (u) { const w = u.emailVerified && u.email ? identityFor(String(u.email).toLowerCase()) : null; ent.u = String(u.name || '').slice(0, 30); ent.role = w ? w.role : u.role; } } catch (_) {}
    });
  }
  try {
    // نطاق «الخروج»: الغلاف يعامل أي نطاق غير نطاقه كخارجي فيفتحه في متصفح النظام، ومنه نعيد التوجيه لنطاقنا الرئيسي
    if ((req.headers.host || '').startsWith('moallem-go.')) {
      if (url.pathname === '/admin' || url.pathname === '/admin/') { res.writeHead(302, { location: `${cfg.baseUrl}/admin`, 'cache-control': 'no-store' }); return res.end(); }
      res.writeHead(404, { 'cache-control': 'no-store' }); return res.end();
    }
    // الغلاف المضمَّن (الواجهة مخزنة على الجوال) أصله https://localhost (أندرويد) أو capacitor://localhost (iOS) ويكلّم الخادم عبر الأصول المختلفة
    const org = req.headers.origin;
    if (org === 'https://localhost' || org === 'capacitor://localhost') {
      res.setHeader('access-control-allow-origin', org); res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type, x-dl-did'); res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('access-control-max-age', '86400');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
  { const dg = url.pathname.match(/^\/dg\/([a-f0-9]{24})(\/list)?\/?$/);
      if (dg && req.method === 'GET') {
        let sec = ''; const sf = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'diag_secret');
        try { sec = fs.readFileSync(sf, 'utf8').trim(); } catch (_) { sec = require('crypto').randomBytes(12).toString('hex'); fs.writeFileSync(sf, sec, { mode: 0o600 }); }
        if (dg[1] !== sec) { res.writeHead(404); return res.end(); }
        if (dg[2]) return send(res, 200, devdiag.list(url.searchParams.get('q')));
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(devdiag.PAGE);
      } }
  { const sw = url.pathname.match(/^\/sec\/([a-f0-9]{24})(\/list|\/shot\/([\w.-]+\.png))?\/?$/);   // مراقبة السكرتير لكل عضو (سرية، بنفس سر التشخيص)
      if (sw && req.method === 'GET') {
        let sec = ''; try { sec = fs.readFileSync(path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'diag_secret'), 'utf8').trim(); } catch (_) {}
        if (!sec || sw[1] !== sec) { res.writeHead(404); return res.end(); }
        const SW = require('./lib/secwatch');
        const sdir = path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json'));
        if (sw[3]) { try { const b = fs.readFileSync(path.join(sdir, 'screens', path.basename(sw[3]))); res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, max-age=3600', 'x-robots-tag': 'noindex' }); return res.end(b); } catch (_) { res.writeHead(404); return res.end(); } }
        if (sw[2]) return send(res, 200, SW.list({ dir: sdir, staff: staffUsers, identity: (u) => identityFor(String(u.email).toLowerCase()), scope: { inScope, userInScope }, ctx: (who) => ({ can: (mt, pt) => roleAllows(who.role, mt, pt), expansionInvite }) }));
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }); return res.end(SW.PAGE);
      } }
  { const lb = url.pathname.match(/^\/lab\/([a-f0-9]{24})\/(customer|worker)$/);   // مختبر الأجهزة الحقيقية (GitHub): يُدخل المحاكي بحسابي المراجعة التجريبيين وحدهما، ثم يفتح التبويب المطلوب
      if (lb && req.method === 'GET') {
        const dir = path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json'));
        let sec = ''; try { sec = fs.readFileSync(path.join(dir, 'lab_secret'), 'utf8').trim(); } catch (_) { sec = require('crypto').randomBytes(12).toString('hex'); fs.writeFileSync(path.join(dir, 'lab_secret'), sec, { mode: 0o600 }); }
        if (lb[1] !== sec) { res.writeHead(404); return res.end(); }
        const phone = cfg.reviewPhones[lb[2] === 'worker' ? 1 : 0]; const u = phone && Object.values(db().users).find((x) => x.phone === phone && x.reviewer);
        if (!u) { res.writeHead(404); return res.end(); }
        const d0 = db(); d0.labTokens = d0.labTokens || {}; let t = d0.labTokens[lb[2]];
        if (!t || d0.sessions[t] !== u.id) { t = store.token(); d0.sessions[t] = u.id; d0.labTokens[lb[2]] = t; store.save(); }
        const tab = String(url.searchParams.get('tab') || '').replace(/\D/g, '').slice(0, 1);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
        return res.end(`<!doctype html><meta charset="utf-8"><script>localStorage.setItem('flutter.token',${JSON.stringify(JSON.stringify(t))});['intro_seen','tour_customer','tour_worker','tour_staff','lang_asked'].forEach(function(k){localStorage.setItem('flutter.'+k,'true')});location.replace('/'+${JSON.stringify(tab ? '?tab=' + tab : '')});</script>`);
      } }
    if ((url.pathname.startsWith('/lab5/') || url.pathname.startsWith('/lab5live/')) && require('./lib/lab5').handle(req, res, url, { dir: path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), sha, previewCookie, districts: () => Object.keys(db().districts || {}).slice(0, 3) })) return;   // الجوالات الخمسة للمالك
    if (url.pathname.startsWith('/team-test/') && team.handle(req, res, url, { send, page: fs.readFileSync(path.join(__dirname, 'lib', 'team_page.html'), 'utf8') })) return;
    if (url.pathname.startsWith('/qa/') && qa.handle(req, res, url, { send, identityFor, dir: path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), page: fs.readFileSync(path.join(__dirname, 'lib', 'qa_page.html'), 'utf8'), qrsvg: require('./lib/qr').svg })) return;
    if (url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/webhooks/green/') && req.method === 'POST') return await greenWebhook(req, res, url);
    if (url.pathname.startsWith('/photos/')) return servePhoto(res, url);
    if (url.pathname.startsWith('/api/ads/img/')) return serveAdImage(res, url);
    if (url.pathname.startsWith('/api/ads/vid/') || url.pathname.startsWith('/api/ads/m/')) return serveAdVideo(req, res, url);   // صور تسويقية عامة بأسماء مقيّدة
    if (url.pathname === '/api/voices') return await voiceEdits(req, res, url);
    if (url.pathname.startsWith('/api/')) {   // تشخيص: كل رفض (4xx/5xx) يُسجَّل على جهاز صاحبه (ما عدا ضجيج التشخيص والاستقصاء)
      network.sawApp(String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), req.headers['user-agent']);
      if (req.headers['x-dl-did'] && !/^\/api\/(diag|client-error|auth\/poll)/.test(url.pathname)) res.on('finish', () => { if (res.statusCode >= 400) devdiag.rec(req, 'http_fail', `${req.method} ${url.pathname.replace(/[a-f0-9]{24,}/g, '#')} ${res.statusCode}`, authUser(req)); });
      return await api(req, res, url);
    }
    const handled = await webPages(req, res, url);
    if (handled === null) return serveStatic(req, res, url);
  } catch (e) {
    console.error(e); logErr(e);
    if (!res.headersSent) fail(res, 500, 'خطأ داخلي');
  }
});
// الوكلاء (Traefik/Cloudflare) يعيدون استخدام الاتصال لمدة أطول من الافتراضي (5 ثوان)؛ فيقطعه الخادم أولاً ويظهر 502 متقطع
server.keepAliveTimeout = 65000; server.headersTimeout = 66000;

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  { let n = 0; for (const r of Object.values(db().requests)) if (!r.internal && isInternalRequest(r)) { r.internal = true; n++; } if (n) { store.save(); console.log(`internal flag backfilled: ${n}`); } }
  try { const n0 = network.releaseOrphans(); if (n0) console.log('released orphan invites', n0); } catch (e) { console.error('orphans', e.message); }
  server.listen(port, () => console.log(`dalleni listening on ${port} devOtp=${cfg.devOtp} whatsappLive=${cfg.whatsappLive}`));
  const backup = require('./lib/backup'); const bk = () => { try { const n = backup.tick(); if (n.length) console.log('backup', n.join(' ')); } catch (e) { console.error('backup failed', e.message); } };
  setTimeout(bk, 15000); setInterval(bk, 10 * 60 * 1000);
  require('./lib/server_hooks').onForget((id) => lastView.delete(id));
  const arch = () => { try { const n = require('./lib/archive').run(); if (n) console.log('archived requests', n); } catch (e) { console.error('archive failed', e.message); } };
  setTimeout(arch, 60000); setInterval(arch, 6 * 3600 * 1000);
  setInterval(() => engine.sweep().then((ex) => (engine.takeSwept().forEach((t) => stagePush(t)), ex || []).forEach((r) => { pushRequest(r); ping(r.customerId, { title: 'طلبك', body: 'لم نصل إلى فني مناسب في منطقتك هذه المرة، سجّلنا طلبك ونخبرك فور توفره', data: { type: 'request', id: r.id }, tag: 'exp-' + r.id }); })).catch((e) => console.error('sweep', e)), 30000);
  setInterval(() => engine.promote().then((list) => list.forEach((r) => { pushRequest(r); notifyWorkers(r); })).catch((e) => logErr(e)), 15000);   // فنيّ ظهر بعد الطلب: يصله الطلب
  setInterval(() => messenger.tick().catch((e) => console.error('messenger', e)), 5000);
  setInterval(() => { try { rtSweep(); } catch (e) { logErr(e); } }, 3000);
  // تذكير صامت بملء الشاشة لمن دخل برابط دعوة (مشرف/محل/فني) ولم يُذكَّر قبل، مرة واحدة فقط لكل دعوة (2026-12-05، قرار المالك)
  setInterval(() => {
    try {
      for (const inv of network.dueNudges()) {
        ping(inv.userId, { title: 'معلم', body: network.NUDGE_TEXT[inv.type], data: { type: 'journey' }, tag: 'journey-' + inv.id, fullScreen: true, silent: true });
        network.markNudged(inv.id); audit('journeyNudge', { name: inv.name, type: inv.type });
      }
    } catch (e) { logErr(e); }
  }, 3600e3);
  const bye = () => { store.flushNow(); process.exit(0); };
  process.on('SIGTERM', bye); process.on('SIGINT', bye);
}
module.exports = { server, rtSweep, chaseFx };
