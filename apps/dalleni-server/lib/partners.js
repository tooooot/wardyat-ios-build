// شركاء المنطقة: يجنّدون عمالاً ويكفلونهم، ويربحون حصة من عمولة المنصة (لا من العميل ولا العامل).
// الدفتر تراكمي فقط؛ الصرف يدوي من الإدارة بعد الاستشارة القانونية.
const cfg = require('./config');
const store = require('./store');
const { km } = require('./geo');
const engine = require('./engine');
const shoprule = require('./shoprule');

const MONTH = 30 * 24 * 3600 * 1000;
const d = () => store.data();
const code6 = () => require('crypto').randomBytes(4).toString('hex').slice(0, 6).toUpperCase();

function create({ name, phone, type, shopId, area }) {
  const p = { id: store.id('p'), name: String(name).slice(0, 60), phone, type: type === 'shop' ? 'shop' : 'person', shopId: shopId || null, area: String(area || '').slice(0, 60),
    code: code6(), token: store.token(), status: 'active', maxUnrated: 15, createdAt: Date.now() };
  (d().partners = d().partners || {})[p.id] = p;
  require("./supervise").auto(p);   // محل جديد: يُرشَّح له أقرب مشرف وينتظر قبوله
  return p;
}
const byToken = (t) => Object.values(d().partners || {}).find((p) => p.token === t);
const byCode = (c) => Object.values(d().partners || {}).find((p) => p.code === String(c || '').toUpperCase());
const byShop = (shopId) => Object.values(d().partners || {}).find((p) => p.shopId === shopId && p.status === 'active');
const workersOf = (p) => Object.values(d().workers).filter((w) => w.partnerId === p.id);
const unrated = (p) => workersOf(p).filter((w) => w.verified && w.vouchedBy === p.id && !(w.ratingCount > 0)).length;

// المحل (الشريك) يضيف عامله مباشرة: يُوثَّق بكفالة المحل، ويصله رمز دعوة ليدخل التطبيق ويربط حسابه
function addWorker(p, { name, phone, craft }, normPhone) {
  if (p.status !== 'active') return { ok: false, error: 'حسابك موقوف' };
  const nm = String(name || '').trim().slice(0, 60); const ph = normPhone(phone);
  if (!nm || !ph) return { ok: false, error: 'الاسم ورقم الجوال مطلوبان' };
  if (!cfg.crafts.some((c) => c.id === craft)) return { ok: false, error: 'اختر الحرفة' };
  const existing = Object.values(d().workers).find((x) => x.phone === ph && !x.test);
  if (existing && existing.partnerId && existing.partnerId !== p.id && !existing.partnerRemoved && !existing.autoPlaced && !(existing.nearer && existing.nearer.partnerId === p.id)) return { ok: false, error: 'هذا الرقم عامل لدى شريك آخر' };
  if (!(existing && existing.verified) && unrated(p) >= p.maxUnrated) return { ok: false, error: `بلغت حد ${p.maxUnrated} عمال غير مقيَّمين؛ ننتظر تقييماتهم أو مراجعة الإدارة` };
  const shop = p.shopId ? d().shops[p.shopId] : null;
  const code = () => require('crypto').randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
  let w = existing;
  if (!w) {
    const { slugify } = require('./core');
    w = { id: store.id('w'), phone: ph, name: nm, craft, slug: slugify(nm), claimed: false, verified: false, online: false, jobs: 0, rating: 0, ratingCount: 0, createdAt: Date.now() };
    d().workers[w.id] = w;
  }
  Object.assign(w, { name: w.claimed ? w.name : nm, craft: w.claimed ? w.craft : craft, partnerId: p.id, partnerSince: Date.now(), partnerRemoved: null, nominatedBy: p.shopId || w.nominatedBy || null, addedByShop: true,
    verified: true, vouchedBy: p.id, approvedAt: Date.now() });
  delete w.autoPlaced; delete w.heldForShop; delete w.nearer;
  if (!shoprule.estOk(w)) { w.verified = false; w.heldForShop = Date.now(); }   // يعمل حين تكتمل مؤسسته
  if (w.lat == null && shop && shop.lat != null) { w.lat = shop.lat; w.lng = shop.lng; w.approxLocation = true; }   // موقع المحل مؤقتاً حتى يدخل الفني ويشغّل GPS
  if (!w.inviteToken) w.inviteToken = store.token();
  if (!w.inviteCode) w.inviteCode = code();
  store.save();
  return { ok: true, worker: w };
}

function removeWorker(p, w) {
  if (w.partnerId !== p.id) return { ok: false, error: 'هذا العامل ليس من فريقك' };
  w.verified = false; w.online = false; w.partnerRemoved = Date.now(); w.partnerId = null; store.save();
  return { ok: true };
}

function approve(p, w) {
  if (p.status !== 'active') return { ok: false, error: 'حسابك موقوف' };
  if (w.partnerId !== p.id) return { ok: false, error: 'هذا العامل ليس من فريقك' };
  if (require('./persons').banned(w.phone)) return { ok: false, error: require('./persons').BANNED_MSG };
  if (!w.verified && unrated(p) >= p.maxUnrated) return { ok: false, error: `بلغت حد ${p.maxUnrated} عمال غير مقيَّمين؛ ننتظر مراجعة الإدارة أو تقييمات` };
  w.verified = true; w.vouchedBy = p.id; w.approvedAt = Date.now(); delete w.autoPlaced; delete w.heldForShop; if (!shoprule.estOk(w)) { w.verified = false; w.heldForShop = Date.now(); } store.save();
  return { ok: true };
}

// عند إتمام عمل بمبلغ: تتراكم للكفيل (المحل) عمولة ثابتة (SPONSOR_FLAT، الافتراضي 5 ريال) على كل طلب لأي عامل من فريقه، بلا سقف زمني
const sponsorFlat = () => Number(process.env.SPONSOR_FLAT || 5);
const recruitFlat = () => Number(process.env.RECRUIT_FLAT || 3);   // قرار المالك 2026-12-14: من حصة المحل لفني جلب فنياً
function accrue(req) {
  const w = d().workers[req.assignedWorkerId]; if (!w) return null;
  const pay = payee(req, w); if (!pay) return null;
  d().ledger = d().ledger || [];
  if (d().ledger.some((x) => x.requestId === req.id && x.kind !== 'compensation')) return null;
  const price = Number(req.price) || 0;
  if (!(price > 0)) return null;
  const e = { id: store.id('l'), at: Date.now(), partnerId: pay.p.id, workerId: w.id, requestId: req.id, customerId: req.customerId, price, commission: Number(process.env.COMMISSION_FLAT || 5), share: sponsorFlat(), status: 'accrued', ...(pay.via === 'qr' ? { kind: 'qr' } : {}) };
  // فني جلب هذا العامل وأضفناه لمحله: يأخذ الجالب RECRUIT_FLAT (3) من حصة المحل (5)، فيبقى للمحل 2. لا يمس المنصة ولا ما يدفعه العامل
  const rc = w.recruitedBy && d().workers[w.recruitedBy];
  if (rc && rc.id !== w.id && rc.partnerId === pay.p.id && !rc.partnerRemoved && pay.via !== 'qr') {
    const cut = Math.min(recruitFlat(), e.share);
    if (cut > 0) { e.share -= cut; e.recruitCut = cut; d().ledger.push({ id: store.id('l'), at: e.at, kind: 'recruiter', recruiterId: rc.id, fromWorkerId: w.id, fromPartnerId: pay.p.id, workerId: w.id, requestId: req.id, price: 0, commission: 0, share: cut, status: 'accrued' }); }
  }
  d().ledger.push(e);
  // المشرف يأخذ من حصة التطبيق لا من المحل ولا من العميل؛ حصة التطبيق تنقص بمقدارها
  const shop = pay.p.shopId && (d().shops || {})[pay.p.shopId];
  const cov = shop && require('./cover').supOfShop(shop);   // الأصيل، وإلا أقرب مشرف بالنيابة يأخذ الحصة كاملة
  const sup = cov && Object.entries(d().staff || {}).find(([h, s]) => h.startsWith(cov.sid) && (!s.test || pay.p.test));   // مشرف التجربة يكسب من محل التجربة وحده فيُختبر المال بصرياً
  if (sup && !(shop.phone && sup[1].phone && String(shop.phone).replace(/\D/g, '') === String(sup[1].phone).replace(/\D/g, ''))) {   // محله هو: لا حصة إشراف من نفسه
    const share = Math.min(supervisorFlat(), e.commission);
    d().ledger.push({ id: store.id('l'), at: e.at, kind: 'supervisor', staffId: cov.sid, acting: cov.acting || undefined, fromPartnerId: pay.p.id, workerId: w.id, requestId: req.id, price: 0, commission: 0, share, status: 'accrued', viaShop: pay.p.status === 'active' ? pay.p.id : undefined });   // قرار 2026-12-24: المحل النشط يصرف حصة المشرف
    e.platformNet = e.commission - share;
  }
  store.save(); return e;
}
const recruiterTotals = (workerId) => {
  const l = (d().ledger || []).filter((x) => x.kind === 'recruiter' && x.recruiterId === workerId && x.status !== 'void');
  const sum = (f) => l.filter(f).reduce((a, x) => a + x.share, 0);
  return { orders: l.length, total: sum(() => true), paid: sum((x) => x.status === 'paid'), due: sum((x) => x.status === 'accrued'), perOrder: recruitFlat() };
};
const supervisorFlat = () => Number(process.env.SUPERVISOR_FLAT || 2);
const supervisorTotals = (staffId) => {
  const l = (d().ledger || []).filter((x) => x.kind === 'supervisor' && x.staffId === staffId && x.status !== 'void');
  return { orders: l.filter((x) => !x.comp).length, total: l.reduce((a, x) => a + x.share, 0), paid: l.filter((x) => x.status === 'paid').reduce((a, x) => a + x.share, 0), perOrder: supervisorFlat() };
};


// باركود المحل: عميل جاء من رمز المحل يُنسب إليه. العمولات ثلاث فقط لكل عمل (المنصة والمستثمر والمحل، لكلٍّ 5 ريال): عمولة «المحل» تذهب لمحل واحد فقط؛
// إن جاء العميل من باركود محل فالمحل صاحب الباركود، وإلا محل العامل (أو العكس إن SHOP_SHARE_PRIORITY=team). لا مبلغ رابع. تُصرف يدوياً بعد الاستشارة القانونية.
const qrJobsMax = () => Number(process.env.QR_JOBS_MAX || 3);
const refDays = () => Number(process.env.QR_REF_DAYS || 30);
const qrLink = (p) => `${cfg.baseUrl}/q/${p.code}`;
const DAY = 24 * 3600 * 1000;

// مسح الرمز: يُعدّ مرة لكل جهاز في اليوم (بصمة IP+متصفح مجزّأة)
function scan(p, fp) {
  const day = Math.floor(Date.now() / DAY); const key = `${require('crypto').createHash('sha1').update(String(fp)).digest('hex').slice(0, 10)}:${day}`;
  p.scanSeen = p.scanSeen || {};
  if (p.scanSeen[key]) return false;
  const keys = Object.keys(p.scanSeen); if (keys.length > 3000) for (const k of keys) if (Number(k.split(':')[1]) < day - 2) delete p.scanSeen[k];
  p.scanSeen[key] = 1; p.scans = (p.scans || 0) + 1; store.save(); return true;
}
// المحل لا يكافأ على عميل هو نفسه أو من فريقه (جوال المحل أو شريكه أو عماله)
function ownPhone(p, phone) {
  if (!phone) return false; const sh = p.shopId && d().shops[p.shopId];
  return phone === p.phone || (sh && sh.phone === phone) || workersOf(p).some((w) => w.phone === phone);
}
// ربط عميل بمحل (أول ربط يبقى): بالمسح (code من الرابط) أو بإدخال الرمز في التطبيق
function attribute(user, code, via) {
  const p = byCode(code); if (!p || p.status !== 'active') return { ok: false, error: 'رمز المحل غير صحيح' };
  if (user.refPartnerId && Date.now() - (user.refAt || 0) < refDays() * DAY) return { ok: true, already: true, name: (d().partners[user.refPartnerId] || {}).name };
  if (ownPhone(p, user.phone)) return { ok: false, error: 'لا يمكن ربط حسابك بمحلك' };
  user.refPartnerId = p.id; user.refAt = Date.now(); user.refVia = via || 'code';
  p.attributed = (p.attributed || 0) + 1; store.save(); return { ok: true, name: p.name };
}
// محل العمولة لعمل: صاحب الباركود (حتى QR_JOBS_MAX أعمال لكل عميل، وليس عميله هو أو فريقه) أو محل العامل النشط
function payee(req, w) {
  const act = (id) => { const x = id && (d().partners || {})[id]; return x && x.status === 'active' ? x : null; };
  let qrP = act(req.refPartnerId);
  if (qrP && !req.warrantyJob) {
    const u = d().users[req.customerId];
    const used = (d().ledger || []).filter((x) => x.kind === 'qr' && x.customerId === req.customerId && x.partnerId === qrP.id && x.status !== 'void' && x.requestId !== req.id).length;
    if ((u && ownPhone(qrP, u.phone)) || used >= qrJobsMax()) qrP = null;
  } else qrP = null;
  const teamP = w && !w.partnerRemoved && !w.autoPlaced ? act(w.partnerId) : null;   // عامل سجّل بنفسه وُزّع تلقائياً: لا عمولة للمحل (للتطبيق فقط)
  if (process.env.SHOP_SHARE_PRIORITY === 'team') return teamP ? { p: teamP, via: 'team' } : qrP ? { p: qrP, via: 'qr' } : null;
  return qrP ? { p: qrP, via: 'qr' } : teamP ? { p: teamP, via: 'team' } : null;
}
// عدّاد المحل: مسح ← عملاء ربطوا ← طلبات ← أعمال منجزة ← مكسب الباركود
function qrStats(p) {
  const us = Object.values(d().users).filter((u) => u.refPartnerId === p.id && !u.test);
  const ids = new Set(us.map((u) => u.id));
  const reqs = Object.values(d().requests).filter((r) => r.refPartnerId === p.id && !r.test && !r.internal);
  const led = (d().ledger || []).filter((x) => x.partnerId === p.id && x.kind === 'qr');
  const earned = Math.round(led.filter((x) => x.status !== 'void').reduce((a, x) => a + x.share, 0) * 100) / 100;
  return { code: p.code, link: qrLink(p), scans: p.scans || 0, customers: us.length, requests: reqs.length, jobs: led.filter((x) => x.status !== 'void').length, earned, perJob: sponsorFlat(), maxJobs: qrJobsMax(), _ids: ids.size };
}


// توزيع العامل الجديد تلقائياً على محل: مسؤول حيّه في حرفته، وإلا أقرب محل شريك نشط من الحرفة نفسها، وإلا أقرب شريك أياً كانت حرفته (ضمن PLACE_KM)
const placeKm = () => Number(process.env.PLACE_KM || 15);
function placeFor({ craft, lat, lng, skip }) {
  if (process.env.AUTO_PLACE === '0' || lat == null || lng == null) return null;
  const districts = require('./districts'); const hit = districts.forRequest({ lat, lng, craft });
  const usable = (x) => x && shoprule.consenting(x) && (!shoprule.on() || hasAccount(x)) && !(skip || []).includes(x.id);
  let pt = hit && hit.shop ? byShop(hit.shop.id) : null; let how = 'district';
  if (!usable(pt)) pt = null;
  const shopOf = (x) => x.shopId && d().shops[x.shopId];
  const near = (filter, max) => Object.values(d().partners || {}).filter((x) => x.status === 'active' && x.type === 'shop' && usable(x) && filter(x)).map((x) => ({ x, k: shopOf(x) && shopOf(x).lat != null ? km({ lat, lng }, shopOf(x)) : Infinity }))
    .filter((e) => e.k <= (max || placeKm())).sort((a, b) => a.k - b.k)[0];
  const serves = (x) => { const s = shopOf(x) || {}; return (s.crafts || [s.craft]).includes(craft); };
  if (!pt) { const e = near(serves); if (e) { pt = e.x; how = 'craft'; } }
  if (!pt) { const e = near(() => true); if (e) { pt = e.x; how = 'nearest'; } }
  if (!pt) { const far = Number(process.env.FAR_KM || Infinity); /* لا حد للمسافة (أمر المالك 2026-12-10) */ const e = near(serves, far) || near(() => true, far); if (e) { pt = e.x; how = 'far'; } }
  if (!pt) return null;
  const sh = shopOf(pt) || {}; const dd = sh.lat != null ? { km: Math.round(km({ lat, lng }, sh) * 10) / 10 } : {};
  return { partner: pt, how, name: pt.name, km: dd.km != null ? dd.km : null, phone: sh.phone || pt.phone || null, mapsUrl: sh.lat != null ? `https://www.google.com/maps/search/?api=1&query=${sh.lat},${sh.lng}` : null, district: hit && hit.district ? hit.district.name : null };
}

// عامل سجّل من التطبيق (أو بلا محل): يُوزَّع فور توفّر حرفته وموقعه، ولا يُعاد توزيعه إن أزاله محله أو عيّنته الإدارة
function autoPlace(w) {
  if (w.partnerRemoved || w.test || w.internal || w.lat == null || !w.craft) return null;
  const cur = w.partnerId && (d().partners || {})[w.partnerId];
  // مربوط بالفعل: لا يُعاد توزيعه، إلا إن كان ينتظر محلاً لم يوافق أصلاً على استقبال أحد
  if (w.partnerId && !(w.autoPlaced && cur && !shoprule.consenting(cur))) return null;
  const pl = placeFor({ craft: w.craft, lat: w.lat, lng: w.lng, skip: w.rejectedBy }); if (!pl) return null;
  w.partnerId = pl.partner.id; w.partnerSince = Date.now(); w.autoPlaced = pl.how; store.save(); return pl;
}
// محل جديد اعتُمد: المنتظر يُحوَّل إليه إن كان أقرب، والمقبول لدى محل أبعد يُشعَر (ولا يُنقل إلا إن تواصل مع المحل الأقرب فأضافه)
const kmTo = (w, pid) => { const p = (d().partners || {})[pid]; const s = p && p.shopId && d().shops[p.shopId]; return s && s.lat != null && w.lat != null ? km(w, s) : null; };
const closerBy = () => Number(process.env.CLOSER_KM || 3);
function placeWaiting() {
  const offers = [];
  if (!shoprule.on()) return offers;
  for (const w of Object.values(d().workers)) {
    if (w.test || w.internal || w.partnerRemoved || !w.claimed || w.lat == null || !w.craft) continue;
    if (!w.partnerId) { autoPlace(w); continue; }
    const cur = kmTo(w, w.partnerId); if (cur == null) { autoPlace(w); continue; }
    const pl = placeFor({ craft: w.craft, lat: w.lat, lng: w.lng, skip: w.rejectedBy });
    if (!pl || pl.partner.id === w.partnerId) continue;
    const next = kmTo(w, pl.partner.id); if (next == null || cur - next < closerBy()) continue;
    if (w.autoPlaced && !shoprule.shopOk(w)) { w.partnerId = pl.partner.id; w.partnerSince = Date.now(); w.autoPlaced = pl.how; continue; }
    if (w.nearer && w.nearer.partnerId === pl.partner.id) continue;
    if (w.nearerNo === pl.partner.id) continue;   // اختار البقاء: لا نعيد عرضه
    w.nearer = { partnerId: pl.partner.id, name: pl.name, phone: pl.phone, km: Math.round(next * 10) / 10, at: Date.now() };
    offers.push({ userId: w.userId, ...w.nearer });
  }
  store.save(); return offers;
}
// بطاقة محل العامل كما يراها في تطبيقه
function shopCard(w) {
  const p = w.partnerId && !w.partnerRemoved && (d().partners || {})[w.partnerId]; if (!p) return null;
  const sh = p.shopId && d().shops[p.shopId];
  const n = w.nearer && w.nearer.partnerId !== w.partnerId ? w.nearer : null;
  // التطبيق المنشور يعرض الاسم فقط، فنضع فيه المحل الأقرب ورقمه حتى يراه الفني دون تحديث
  return { name: n ? `${p.name} — يوجد محل أقرب لك: ${n.name} (${n.km} كم) ${n.phone ? '+' + n.phone : ''}`.trim() : p.name, nearer: n, phone: (sh && sh.phone) || p.phone || null, km: sh && sh.lat != null && w.lat != null ? Math.round(km(w, sh) * 10) / 10 : null, verified: !!w.verified };
}

// ضمان الكفيل: مخالفات فريقه (بلاغات على أعماله، وتقييمات 2 فأقل). عند بلوغ الحد يُوقَف حسابه وتتوقف عمولاته
const STRIKE_LIMIT = () => Number(process.env.STRIKE_LIMIT || 3);
function strikes(p) {
  const ids = new Set(workersOf(p).map((w) => w.id)); let n = 0;
  for (const r of Object.values(d().requests)) {
    if (!ids.has(r.assignedWorkerId) || r.test || r.internal) continue;
    const disputed = (r.disputes || []).length > 0; const low = r.review && Number(r.review.workerRating) > 0 && Number(r.review.workerRating) <= 2;
    const upheld = ((d().fund && d().fund.claims) || []).some((c) => c.requestId === r.id && c.status === 'upheld') || require('./tickets').upheldFor(r.id);
    if (disputed || low || upheld) n++;
  }
  return n;
}
function suspend(p, reason) {
  p.status = 'suspended'; p.suspendedAt = Date.now(); p.suspendReason = reason || null;
  for (const w of workersOf(p)) if (w.vouchedBy === p.id && !(w.ratingCount > 0)) { w.verified = false; w.online = false; }
  store.save();
}
function checkStrikes() {
  const out = [];
  for (const p of Object.values(d().partners || {})) {
    if (p.status !== 'active') continue;
    const n = strikes(p); if (n >= STRIKE_LIMIT()) { suspend(p, `بلغ ${n} مخالفات من فريقه`); out.push({ partner: p.name, strikes: n }); }
  }
  return out;
}

// الكفيل يُحدَّد من بيانات يدخلها العامل (اسم + جوال): إن طابق جوال شريك نشط ارتبط به، وإلا يبقى بانتظار ربط الإدارة
function linkSponsor(w, name, phone, normPhone) {
  const ph = normPhone(phone); const nm = String(name || '').trim().slice(0, 60);
  if (!ph || !nm) return { ok: false, error: 'أكمل بيانات الكفيل (اسمه وجواله)' };
  w.sponsor = { name: nm, phone: ph };
  const p = Object.values(d().partners || {}).find((x) => x.phone === ph && x.status === 'active');
  if (p && !w.partnerId) { w.partnerId = p.id; w.partnerSince = Date.now(); }
  w.sponsorPending = !w.partnerId;
  return { ok: true, linked: !!p };
}
const hasSponsor = (w) => !!(w.partnerId || (w.sponsor && w.sponsor.phone));

function totals(p) {
  const l = (d().ledger || []).filter((x) => x.partnerId === p.id);
  const sum = (st) => Math.round(l.filter((x) => x.status === st).reduce((a, x) => a + x.share, 0) * 100) / 100;
  const late = l.filter((x) => require('./collection').isHeld(x)).reduce((a, x) => a + x.share, 0);   // محجوز لتأخر عمولة الفني
  return { accrued: sum('accrued') - late, paid: sum('paid'), held: sum('held'), late, jobs: l.filter((x) => !x.kind).length };
}

function state(p) {
  const ws = workersOf(p);
  const rated = ws.filter((w) => w.ratingCount > 0);
  const avg = rated.length ? rated.reduce((a, w) => a + w.rating, 0) / rated.length : 0;
  let open = [];
  if (p.shopId) {
    const shop = d().shops[p.shopId];
    open = Object.values(d().referrals).filter((f) => f.shopId === p.shopId && f.status === 'sent')
      .map((f) => ({ f, r: d().requests[f.requestId] })).filter((x) => x.r && ['searching', 'open', 'waiting'].includes(x.r.status))
      .map(({ f, r }) => ({ craft: engine.craftName(r.craft), km: shop ? Math.round(km(r, shop) * 10) / 10 : null, minutesLeft: Math.max(0, Math.round((f.deadlineAt - Date.now()) / 60000)), ref: f.token, desc: r.desc || '', link: `${cfg.baseUrl}/r/${f.token}` }));
  }
  const link = `${cfg.baseUrl}/join?p=${p.code}`;
  return {
    partner: { name: p.name, type: p.type, area: p.area, code: p.code, status: p.status, maxUnrated: p.maxUnrated, perOrder: sponsorFlat(), suspendReason: p.suspendReason || null },
    quality: { strikes: strikes(p), limit: STRIKE_LIMIT() },
    shop: (() => {
      const sh = p.shopId && d().shops[p.shopId]; if (!sh) return null; const dt = sh.details || {};
      return { name: sh.name, phone: sh.phone || null, phones: (() => { const seen = new Set(); return [sh.phone ? '+' + sh.phone : null, ...(dt.phones || [])].filter(Boolean).filter((t) => { const k = t.replace(/\D/g, '').slice(-9); if (seen.has(k)) return false; seen.add(k); return true; }); })(), lat: sh.lat, lng: sh.lng, address: dt.address || null, rating: dt.rating || sh.rating || null, ratingCount: dt.ratingCount || sh.ratingCount || 0,
        mapsUrl: dt.mapsUrl || (sh.lat != null ? `https://www.google.com/maps/search/?api=1&query=${sh.lat},${sh.lng}` : null), website: dt.website || null, hasPhoto: !!dt.photoName };
    })(),
    supervisor: (() => {
      const sh = p.shopId && d().shops[p.shopId]; const resp = d().responsibles || {}; let district = null;
      for (const [did, slots] of Object.entries(resp)) if (Object.values(slots).includes(p.shopId)) { const dd = (d().districts || {})[did]; if (dd) district = dd.name; }
      return { craft: sh ? sh.craft : null, district };
    })(),
    stats: { workers: ws.length, verified: ws.filter((w) => w.verified).length, pending: ws.filter((w) => !w.verified).length, jobs: ws.reduce((a, w) => a + (w.jobs || 0), 0), avgRating: Math.round(avg * 10) / 10, unrated: unrated(p) },
    money: totals(p),
    qr: (() => { const q = qrStats(p); delete q._ids; return q; })(),
    workers: ws.sort((a, b) => b.createdAt - a.createdAt).map((w) => ({ direct: !!w.autoPlaced, car: !!w.hasCar && (!w.vehicle || w.vehicle.status === 'verified'), own: (w.myServices || []).length, radiusKm: w.radiusKm || null, paused: !!w.paused, craftId: w.craft, id: w.id, name: w.name, craft: engine.craftName(w.craft), verified: !!w.verified, phone: w.phone, jobs: w.jobs || 0, rating: w.ratingCount ? Math.round(w.rating * 10) / 10 : null, online: !!w.online, busy: Object.values(d().requests || {}).some((r) => r.assignedWorkerId === w.id && ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status)), claimed: !!w.claimed, inviteCode: w.claimed ? null : w.inviteCode || null, invite: w.claimed ? null : `${cfg.baseUrl}/i/${w.inviteToken}`,
      share: `https://wa.me/${w.phone}?text=${encodeURIComponent(inviteText(p, w))}`, journey: journey(w), tel: `tel:+${w.phone}`})),
    openRequests: open,
    recruitLink: link,
    share: `https://wa.me/?text=${encodeURIComponent(`سجّل كفني في تطبيق معلم تحت فريق ${p.name} لتصلك طلبات صيانة قريبة منك، مجاناً: ${link}`)}`,
  };
}


// رسالة الدعوة (تُرسل يدوياً بضغطة واتساب): رابط واحد يحمل كل الخطوات، ورمز الدعوة احتياطاً
function inviteText(p, w) {
  return `أهلاً ${w.name} 👋\nدعاك ${p.name} للعمل مع «معلم»: تصلك طلبات صيانة قريبة منك وتستلم أجرك من العميل مباشرة.\n\nافتح هذا الرابط واتبع الخطوات (دقيقتان):\n${cfg.baseUrl}/i/${w.inviteToken}\n\nمقطع قصير:\n${cfg.baseUrl}/v/tech-v2.mp4\n`;
}
// رحلة العامل بعد إضافته: أُضيف ← دُعي ← سجّل ← متصل ← أول عمل (وبه أول مبلغ)
function journey(w) {
  const invited = !!(w.invitedAt || w.claimed), reg = !!w.claimed, on = !!(w.online || (w.jobs || 0) > 0), job = (w.jobs || 0) > 0;
  const steps = [true, invited, reg, on, job];
  const done = steps.filter(Boolean).length;
  const next = !invited ? 'أرسل له الدعوة الآن'
    : !reg ? 'لم يسجّل بعد — أعد إرسال الدعوة أو اتصل به'
    : !on ? 'سجّل — اطلب منه الضغط على «متصل» ليستقبل الطلبات'
    : !job ? 'جاهز — بانتظار أول طلب قريب منه'
    : 'يعمل ويستلم أجره من العملاء';
  return { steps, done, next, labels: ['أُضيف', 'دُعي', 'سجّل', 'متصل', 'أول عمل'] };
}
/** محلات تقترحها الشبكة لفني: الأقرب أولاً، ومن تخدم حرفته قبل غيرها عند التساوي في القرب، ومن وافقت على الانضمام فقط */
/** له حساب في التطبيق فيستطيع أن يقبل */
const hasAccount = (p) => !!(p && p.userId && (d().users || {})[p.userId]);

/** ربط فني بمحل: لمحل له حساب اقتراح ينتظر قبوله، ولمحل بلا حساب لا أحد يقبل فيربطه المالك مباشرة (قرار 2026-12-08) */
function linkTo(w, p, direct, by) {
  if (direct) {
    Object.assign(w, { partnerId: p.id, partnerRemoved: false, partnerSince: Date.now(), sponsorPending: false, sponsor: { name: p.name, phone: p.phone }, shopNotified: p.id });
    delete w.autoPlaced;
  } else Object.assign(w, { partnerId: p.id, partnerRemoved: false, autoPlaced: 'suggested', partnerSince: Date.now() });
  require('./persons').note(w.phone, 'worker', 'transfer', direct ? `رُبط مباشرة بمحل ${p.name}` : `إلى محل ${p.name} بانتظار قبوله`, by);
  store.save();
}

function suggestFor(w) {
  const rows = Object.values(d().partners || {}).filter((x) => x.status === 'active' && x.type === 'shop').map((x) => {
    const s = (x.shopId && d().shops[x.shopId]) || {};
    const k = w.lat != null && s.lat != null ? Math.round(km(w, s) * 10) / 10 : null;
    return { partnerId: x.id, name: x.name || s.name || 'محل', area: x.area || s.city || '', km: k, serves: (s.crafts || [s.craft]).includes(w.craft), consent: shoprule.consenting(x), account: hasAccount(x) };
  });
  rows.sort((a, b) => (a.km == null) - (b.km == null) || (a.km - b.km) || (b.serves - a.serves));
  return rows;
}

module.exports = { recruitFlat, recruiterTotals, hasAccount, linkTo, suggestFor, supervisorTotals, placeWaiting, autoPlace, shopCard, placeFor, scan, attribute, payee, qrStats, qrLink, inviteText, journey, sponsorFlat, strikes, suspend, checkStrikes, linkSponsor, hasSponsor, addWorker, removeWorker, create, byToken, byCode, byShop, approve, accrue, state, totals, workersOf };
