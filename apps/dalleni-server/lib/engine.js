// محرك التوجيه المتدرج: فنيون في التطبيق ← محل مسجّل ← محلات مسحوبة ← انتظار صادق
const cfg = require('./config');
const store = require('./store');
const { km } = require('./geo');
const outbox = require('./outbox');
const places = require('./places');
const expansion = require('./expansion');

const craftName = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || id;
const now = () => Date.now();
const MIN = 60 * 1000;

function event(req, type, text, by) {   // by: { side, name, role } من نفّذ الإجراء (يظهر بطاقةً باسمه في محادثة الطلب)
  req.events.push(by ? { at: now(), type, text, by } : { at: now(), type, text });
}

const BUSY = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];
function busyWorkers() {   // مسح واحد للطلبات بدل مسح لكل عامل (كان O(عمال × طلبات))
  const set = new Set();
  for (const r of Object.values(store.data().requests)) if (r.assignedWorkerId && BUSY.includes(r.status)) set.add(r.assignedWorkerId);
  return set;
}
function nearbyWorkers(craft, p, radius, test = false) {
  const busy = busyWorkers();
  const all = Object.values(store.data().workers)
    .filter((w) => !!w.test === !!test && w.claimed && w.verified && w.online && !w.paused && !w.hold && w.craft === craft && w.lat != null && !busy.has(w.id))
    .map((w) => ({ w, d: km(p, w) })).sort((a, b) => a.d - b.d);
  const near = all.filter((x) => x.d <= (x.w.radiusKm || radius));   // نصف قطر الفني الخاص (5–25 كم) إن حدّده
  // لا خانة فارغة (أمر المالك 2026-12-10): لا أحد في النطاق ← أقرب فني متاح أينما كان
  return near.length ? near : all.slice(0, 1).map((x) => ({ ...x, far: true }));
}

function candidateShops(req, radius, statuses) {
  const shops = Object.values(store.data().shops);
  const refs = store.data().referrals;
  const used = new Set((req.referrals || []).map((id) => refs[id]).filter(Boolean).map((r) => r.shopId));
  const cooldown = cfg.shopCooldownHours * 60 * MIN;
  const regular = (s) => s.status === 'registered' || s.status === 'responsible';
  return shops
    .filter((s) => !require('./outbox').held(s))
    .filter((s) => s.craft === req.craft && !require('./relevance').unfit(s.name) && statuses.includes(s.status) && !s.optedOut && !used.has(s.id))
    // المسجّلة تُراسَل دائماً؛ غيرها مرة كل فترة تهدئة حتى لا نزعجها
    .filter((s) => s.phone && (regular(s) || !s.lastContacted || now() - s.lastContacted > cooldown))
    .map((s) => ({ s, d: km(req, s) }))
    .filter((x) => x.d <= radius)
    .sort((a, b) => a.d - b.d);
}

async function refer(req, shops) {
  const db = store.data();
  for (const { s } of shops) {
    const ref = {
      id: store.id('f'), requestId: req.id, shopId: s.id, token: store.token(),
      status: 'sent', sentAt: now(), deadlineAt: now() + cfg.referralMinutes * MIN,
      round: req.round,
    };
    db.referrals[ref.id] = ref;
    req.referrals.push(ref.id);
    const entry = await outbox.sendShopRequest({ shop: s, referral: ref, request: req, craftName: craftName(req.craft) });
    s.lastContacted = now();
    s.sent = (s.sent || 0) + 1;
    if (entry.live && s.status === 'unreached') s.status = 'contacted';   // «تم الاتصال» لا تعني ترشيحاً تجريبياً لم يُرسَل
    event(req, 'referral', `أُرسل الطلب إلى المحل ${s.name}${entry.live ? '' : ' (وضع تجريبي)'}`);
  }
}

// الجولة: تُراسَل كل المحلات المؤهلة معاً (المسجّلة أولاً في الترتيب) بسقف blastMax، ونافذة الرد referralMinutes.
// الجولة 2 توسّع النصف القطري ×2 وتشمل ما لم يُراسَل بعد.
async function nextRound(req) {
  req.round = (req.round || 0) + 1;
  // الجولة الأولى: المحل المسؤول عن حيّ الطلب في هذه الحرفة وحده (إن وُجد)، ثم تتّسع الجولات كالمعتاد
  if (req.round === 1) {
    const hit = require('./districts').forRequest(req);
    if (hit && hit.shop && candidateShops(req, 1e6, ['registered', 'responsible', 'unreached', 'contacted']).some((x) => x.s.id === hit.shop.id)) {
      req.path = 'shop'; req.district = hit.district.id; req.responsibleShop = hit.shop.id;
      await refer(req, [{ s: hit.shop, d: km(req, hit.shop) }]);
      req.deadline = Math.max(req.deadline, now() + cfg.referralMinutes * MIN);
      return true;
    }
  }
  if (req.round > cfg.maxRounds + (req.responsibleShop ? 1 : 0)) return false;
  const k = req.round - (req.responsibleShop ? 1 : 0) <= 1 ? 1 : 2;
  const reg = candidateShops(req, cfg.shopRadiusKm * k, ['registered', 'responsible']);
  const other = candidateShops(req, cfg.scrapedRadiusKm * k, ['unreached', 'contacted']);
  const picks = [...reg, ...other].slice(0, cfg.blastMax);
  if (!picks.length) return false;
  req.path = reg.length ? 'shop' : 'whatsapp';
  await refer(req, picks);
  req.deadline = Math.max(req.deadline, now() + cfg.referralMinutes * MIN);
  return true;
}

// توسيع يدوي من الإدارة: مراسلة محلات إضافية (نصف قطر ×3) خارج حدّ الجولتين، بسقف n
async function expand(req, n = 10) {
  const reg = candidateShops(req, cfg.shopRadiusKm * 3, ['registered', 'responsible']);
  const other = candidateShops(req, cfg.scrapedRadiusKm * 3, ['unreached', 'contacted']);
  const picks = [...reg, ...other].slice(0, n);
  if (!picks.length) return 0;
  req.round = (req.round || 0) + 1;
  if (!req.path || req.path === 'waiting') req.path = reg.length ? 'shop' : 'whatsapp';
  await refer(req, picks);
  req.deadline = Math.max(req.deadline, now() + cfg.referralMinutes * MIN);
  if (req.status === 'waiting') req.status = 'searching';
  return picks.length;
}

async function dispatch(req) {
  const near = nearbyWorkers(req.craft, req, cfg.directRadiusKm, req.test);
  if (near.length) {
    req.path = 'direct';
    req.status = 'open';
    req.notified = near.map((x) => x.w.id);
    event(req, 'direct', near[0].far ? `لا فني في النطاق؛ عُرض على أقرب فني (على ${Math.round(near[0].d)} كم)` : `وُجد ${near.length} فني قريب`);
    return req;
  }
  if (req.test && expansion.qualifies(req)) { expansion.mark(req); event(req, 'expansion', `نبحث لك عن أفضل فني قريب منك؛ قد يستغرق الأمر حتى ${expansion.waitText()}، وسنخبرك فور توفره`); return req; }
  if (req.test) { req.path = 'waiting'; req.status = 'waiting'; event(req, 'waiting', 'طلب اختبار: لا مراسلة للمحلات'); return req; }   // اختبار الحيوية لا يراسل أحداً
  req.status = 'searching';
  req.round = 0;
  try { const f = await places.discover(req); if (f && f.added) event(req, 'discover', `اكتُشف ${f.added} محلاً قريباً`); }
  catch (e) { event(req, 'discover-failed', 'تعذّر اكتشاف محلات إضافية'); console.error('places', e.message); }
  // لا فنيين ولا محلاً مسؤولاً: طلب توسع. لا نراسل محلات الطلب، بل تنتخب الإدارة أفضل محل وتدعوه ليصير مشرف منطقة
  if (expansion.qualifies(req)) { expansion.mark(req); event(req, 'expansion', `نبحث لك عن أفضل فني قريب منك؛ قد يستغرق الأمر حتى ${expansion.waitText()}، وسنخبرك فور توفره`); return req; }
  const ok = await nextRound(req);
  if (!ok) {
    req.path = 'waiting';
    req.status = 'waiting';
    event(req, 'waiting', 'لا يوجد مرشّحون الآن؛ الطلب سُجّل ليُخبَر العميل فور توفر حرفي');
  }
  return req;
}

// يستدعى كل 30 ثانية
let sweptTickets = [];
async function sweep() {
  places.purgeExpired();
  try { require('./shoprule').enforce(); } catch (e) { console.error('shoprule', e.message); }
  try { sweptTickets.push(...require('./tickets').sweep()); } catch (e) { console.error('tickets', e.message); }
  try { for (const x of require('./partners').checkStrikes()) event({ events: [] }, 'partner-suspended', `أُوقف الشريك ${x.partner} (${x.strikes} مخالفات)`); } catch (e) { console.error('strikes', e.message); }
  const db = store.data();
  const t = now(); const expired = [];
  for (const req of expansion.expired()) {
    // انتهت مهلة التوسع بلا مشرف: اعتذار صادق وتسجيل الاهتمام، بلا أثر على العميل
    req.status = 'cancelled'; req.cancelReason = 'timeout'; req.cancelledAt = t; req.expansion = false; event(req, 'expansion-expired', 'لم نصل إلى فني مناسب في منطقتك هذه المرة، سجّلنا طلبك ونخبرك فور توفره', { side: 'sys', name: 'النظام', role: 'إغلاق آلي بعد 72 ساعة' });
    db.waitlist = db.waitlist || {}; db.waitlist[`${req.customerId}:${req.craft}`] = { id: `${req.customerId}:${req.craft}`, userId: req.customerId, craft: req.craft, lat: req.lat, lng: req.lng, at: t, fromExpansion: true };
    expired.push(req);
  }
  for (const req of Object.values(db.requests)) {
    if (!['searching', 'waiting', 'open'].includes(req.status)) continue;
    if (req.expansion) continue;
    if (t > req.deadline) {
      if (req.status !== 'waiting') { req.status = 'waiting'; event(req, 'waiting', 'انتهت مهلة البحث؛ سنبلغك فور توفر حرفي'); }
      continue;
    }
    if (req.status !== 'searching') continue;
    const refs = req.referrals.map((id) => db.referrals[id]);
    if (refs.some((r) => r.status === 'nominated')) continue;
    const live = refs.filter((r) => r.status === 'sent');
    const expired = live.filter((r) => t > r.deadlineAt);
    if (!live.length || expired.length === live.length) {
      expired.forEach((r) => { r.status = 'expired'; });
      const ok = await nextRound(req);
      if (!ok) { req.path = 'waiting'; req.status = 'waiting'; event(req, 'waiting', 'لم يرد أحد حتى الآن؛ سنبلغك فور توفر حرفي'); }
    }
  }
  store.save();
  return expired;
}

// فنيّ صار متاحاً بعد إنشاء الطلب (سُجّل ووُثّق أو اتصل): نحوّل الطلب المنتظر (عند محل أو انتظار أو توسع) إلى توجيه مباشر إليه.
// لا نمسّ طلباً رشّح له محل فنياً أو قُبل. يُرجع الطلبات المحوّلة ليُبلَّغ فنيوها.
async function promote() {
  const db = store.data(); const out = [];
  for (const req of Object.values(db.requests)) {
    if (!['searching', 'waiting'].includes(req.status) || req.assignedWorkerId) continue;
    const refs = (req.referrals || []).map((id) => db.referrals[id]).filter(Boolean);
    if (refs.some((r) => r.status === 'nominated')) continue;
    const near = nearbyWorkers(req.craft, req, cfg.directRadiusKm, req.test);
    // فقط فني جديد لم يصله الطلب: من وصله ولم يقدّم عرضاً لا يُعاد إشعاره، فيبقى الطلب «ينتظر» ويصعد في سلّم المسؤولية
    const told = new Set(req.notified || []);
    if (!near.some((x) => !told.has(x.w.id))) continue;
    refs.forEach((r) => { if (r.status === 'sent') r.status = 'expired'; });
    req.path = 'direct'; req.status = 'open'; req.expansion = false; req.expansionUntil = null;
    req.notified = [...new Set([...told, ...near.map((x) => x.w.id)])];
    req.deadline = Math.max(req.deadline, now() + cfg.requestMinutes * MIN);
    event(req, 'direct', near[0].far ? `لا فني في النطاق؛ عُرض على أقرب فني (على ${Math.round(near[0].d)} كم)` : `وُجد ${near.length} فني قريب`);
    out.push(req);
  }
  if (out.length) store.save();
  return out;
}

// يحرر طلبات التوسع في حي × حرفة بعد تعيين مشرفهم: تعود إلى المسار العادي نحو المحل المسؤول
async function release(districtId, craft) {
  const list = expansion.releasable(districtId, craft); const out = [];
  for (const req of list) {
    req.expansion = false; req.expansionUntil = null; req.status = 'searching'; req.round = 0; req.path = null; req.deadline = now() + cfg.requestMinutes * MIN;
    event(req, 'expansion-released', 'وجدنا لك فنياً مناسباً، الطلب يصله الآن');
    const ok = await nextRound(req);
    if (!ok) { req.path = 'waiting'; req.status = 'waiting'; }
    out.push(req);
  }
  store.save(); return out;
}

const takeSwept = () => sweptTickets.splice(0);
module.exports = { takeSwept, release, dispatch, expand, sweep, promote, nearbyWorkers, event, craftName };
