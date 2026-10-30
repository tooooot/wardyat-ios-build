// التوسع بالطلب: الطلب الذي لا يجد فنياً ولا محلاً مسؤولاً يتحول إلى «طلب توسع»، وتنتخب الإدارة له أفضل محل ليصير مشرف منطقة.
// الدرجة من 100: التقييم المصحَّح 40 + حجم النشاط (عدد التقييمات) 25 + جودة التعليقات 15 + القرب 12 + قابلية الوصول بواتساب 8.
const store = require('./store');
const cfg = require('./config');
const { km } = require('./geo');

const HOUR = 3600 * 1000;
const WAIT_HOURS = () => Number(process.env.EXPANSION_HOURS || 72);
const PRIOR = 4.0, PRIOR_N = 15;                    // متوسط مرجّح: محل بتقييم قليل المراجعين لا يتفوق على محل راسخ
const enabled = () => process.env.EXPANSION !== '0';

const POS = ['ممتاز', 'رائع', 'محترف', 'سريع', 'أمين', 'نظيف', 'ملتزم', 'أنصح', 'متقن', 'دقيق', 'مرتب', 'متعاون', 'جيد', 'ممتازه', 'شكرا', 'شكراً', 'احترافي', 'صادق', 'مضمون'];
const NEG = ['سيء', 'سيئ', 'نصاب', 'نصب', 'غش', 'تأخر', 'تاخر', 'مماطل', 'لا أنصح', 'لا انصح', 'رديء', 'كذب', 'مستغل', 'سرقة', 'سرق', 'وحش', 'مو أمين', 'ما رد', 'لا يرد', 'اسوأ', 'أسوأ'];
const mobile = (p) => /^9665\d{8}$/.test(String(p || ''));

// تحليل المراجعات (نحفظ الدرجة فقط لا النصوص، التزاماً بشروط Google)
function reviewScoreOf(reviews) {
  const rs = (reviews || []).slice(0, 5); if (!rs.length) return null;
  let pos = 0, neg = 0, sum = 0, n = 0;
  for (const r of rs) {
    const t = String((r.text && r.text.text) || r.originalText && r.originalText.text || '');
    for (const w of POS) if (t.includes(w)) pos++;
    for (const w of NEG) if (t.includes(w)) neg++;
    if (typeof r.rating === 'number') { sum += r.rating; n++; }
  }
  const sentiment = (pos + 1) / (pos + neg + 2);
  const avg = n ? sum / n / 5 : 0.7;
  return { score: Math.round((0.5 * avg + 0.5 * sentiment) * 100) / 100, n: rs.length, neg };
}

function score(shop, from) {
  const rating = Number(shop.details && shop.details.rating || shop.rating) || 0;
  const cnt = Number(shop.details && shop.details.ratingCount || shop.ratingCount) || 0;
  const reasons = []; let total = 0;
  if (cnt > 0) {
    const bayes = (rating * cnt + PRIOR * PRIOR_N) / (cnt + PRIOR_N);
    const a = Math.max(0, Math.min(1, (bayes - 3.5) / 1.5)) * 40; total += a;
    reasons.push(`تقييم ${rating.toFixed(1)} من ${cnt} مراجعاً`);
    const b = Math.min(1, Math.log(1 + cnt) / Math.log(301)) * 25; total += b;
  } else { total += 10 + 4; reasons.push('بلا تقييمات في Google'); }
  if (shop.reviewScore != null) { total += shop.reviewScore * 15; reasons.push(shop.reviewScore >= 0.7 ? 'تعليقات إيجابية' : shop.reviewScore < 0.5 ? 'تعليقات مختلطة' : 'تعليقات مقبولة'); } else total += 7;
  if (shop.ai && shop.ai.v) {   // حكم الذكاء الاصطناعي بدل مطابقة الكلمات
    total += shop.ai.fit * 1.2; if (shop.ai.cls === 'material_store' && shop.ai.fit >= 6) total += 4;
    reasons.push(`${require('./aisort').LABEL[shop.ai.cls]}: ${shop.ai.why || 'مناسب'}`);
  } else if (craftFit(shop.name, shop.craft) > 0) { total += 10; reasons.push('اسم المحل يدل على الحرفة'); }
  const dk = from ? km(from, shop) : 0;
  total += Math.max(0, 1 - dk / 25) * 12;
  total += mobile(shop.phone) ? 8 : 2; if (!mobile(shop.phone)) reasons.push('رقم أرضي (قد لا يستقبل واتساب)');
  return { score: Math.min(100, Math.round(total)), km: Math.round(dk * 10) / 10, rating, ratingCount: cnt, reasons };
}

const { unfit, craftFit } = require('./relevance');
const { supervisorOk } = require('./aisort');
const eligible = (s, craft, taken, fitMin = 4) => s.craft === craft && supervisorOk(s) && (s.ai && s.ai.v ? s.ai.fit >= fitMin : !unfit(s.name) && craftFit(s.name, craft) >= 0) && mobile(s.phone) && !s.optedOut && s.status !== 'suspended' && !taken.has(s.id)
  && !(Number(s.rating || (s.details && s.details.rating)) > 0 && (Number(s.ratingCount || (s.details && s.details.ratingCount)) || 0) >= 10 && Number(s.rating || s.details.rating) < 3.5);

// لماذا استُبعد المحل من الترشيح؟ (للمراجعة اليدوية: قد يكون منها ما لا يجب أن يُستبعد)
function whyNot(s, craft, taken, maxKm, from) {
  if (s.craft !== craft || s.stub) return null;
  const dk = from ? km(from, s) : 0; if (dk > maxKm) return null;
  const A = require('./aisort');
  if (taken.has(s.id)) return 'مشرف حالياً';
  if (s.optedOut) return 'طلب عدم المراسلة';
  if (s.status === 'suspended') return 'موقوف';
  if (!mobile(s.phone)) return s.phone ? 'رقمه أرضي (لا واتساب)' : 'بلا رقم جوال';
  if (!s.ai || !s.ai.v) return 'لم يُفرز بعد';
  if (!A.SUPERVISOR_CLS.has(s.ai.cls)) return `${A.LABEL[s.ai.cls]}: ${s.ai.why || ''}`.trim();
  if (s.ai.fit < 4) return `ملاءمة ${s.ai.fit}/10: ${s.ai.why || ''}`.trim();
  if (Number(s.rating) > 0 && (Number(s.ratingCount) || 0) >= 10 && Number(s.rating) < 3.5) return `تقييم منخفض ${Number(s.rating).toFixed(1)}`;
  return null;
}
function excluded(g, limit = 40) {
  const d = store.data(); const dd = g.districtId && (d.districts || {})[g.districtId]; const from = dd || g;
  const taken = new Set(Object.values(d.responsibles || {}).flatMap((sl) => Object.values(sl)));
  const wide = !!(d.expansionWiden || {})[g.key];
  const out = [];
  for (const s of Object.values(d.shops)) { const why = whyNot(s, g.craft, taken, wide ? 45 : 30, from); if (why) out.push({ s, why, km: Math.round(km(from, s) * 10) / 10 }); }
  return out.sort((a, b) => a.km - b.km).slice(0, limit);
}

const cellOf = (r) => `${Math.round(r.lat * 10) / 10}:${Math.round(r.lng * 10) / 10}`;
const groupKey = (r) => { const dd = require('./districts').nearest(r); return `${dd ? dd.id : 'c' + cellOf(r)}|${r.craft}`; };

// طلب توسع: لا فنيون قريبون ولا محل مسؤول لحيّه وحرفته ولا محل مسجّل قريب
function qualifies(req) {
  if (!enabled()) return false;
  const dist = require('./districts'); const hit = dist.forRequest(req);
  if (hit && hit.shop) return false;
  const near = Object.values(store.data().shops).some((s) => s.craft === req.craft && (s.status === 'registered' || s.status === 'responsible') && s.phone && !s.optedOut && km(req, s) <= cfg.shopRadiusKm);
  return !near;
}

function mark(req) {
  req.expansion = true; req.expansionUntil = Date.now() + WAIT_HOURS() * HOUR; req.path = 'expansion'; req.status = 'waiting';
  req.deadline = req.expansionUntil;
}

// المتاح لطلب: فنيون موثّقون من حرفته ضمن نطاقهم + مشرف الحي. أقل من الحد (5 افتراضياً) = يلزم تجنيد
const LIVE = ['waiting', 'searching', 'open', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];
const MIN_SUPPLY = () => Number(process.env.RECRUIT_MIN || 5);
function supply(r) {
  if (!r || r.lat == null || !LIVE.includes(r.status)) return null;
  const fr = require('./districts').forRequest(r); const sup = fr && fr.shop ? 1 : 0;
  const near = Object.values(store.data().workers).filter((w) => !w.test && !w.internal && w.verified && !w.suspended && w.craft === r.craft && w.lat != null && km(r, w) <= (w.radiusKm || cfg.directRadiusKm)).length;
  const have = sup + near; const min = MIN_SUPPLY();
  return have < min ? { have, min, district: fr && fr.district ? fr.district.name : null } : null;
}

// مجموعات الطلب: حي × حرفة. تضم طلبات التوسع وكل طلب حيّ متاحوه أقل من الحد (لتجنيد المنطقة)
function groups() {
  const d = store.data(); const out = {};
  for (const r of Object.values(d.requests)) {
    if (!(r.expansion && ['waiting', 'searching', 'open'].includes(r.status)) && !supply(r)) continue;
    const k = groupKey(r); const dd = require('./districts').nearest(r);
    const g = (out[k] = out[k] || { key: k, craft: r.craft, districtId: dd ? dd.id : null, area: dd ? dd.name : null, lat: r.lat, lng: r.lng, requests: [], oldest: r.createdAt });
    g.requests.push(r.id); g.oldest = Math.min(g.oldest, r.createdAt);
  }
  return Object.values(out).sort((a, b) => b.requests.length - a.requests.length || a.oldest - b.oldest);
}

function ranked(g, limit = 5) {
  const d = store.data(); const dd = g.districtId && (d.districts || {})[g.districtId];
  const taken = new Set(Object.values(d.responsibles || {}).flatMap((sl) => Object.values(sl)));
  const wide = !!(d.expansionWiden || {})[g.key];   // «وسّع البحث»: مدى أبعد (حكم الذكاء الاصطناعي بالملاءمة لا يُخفَّض: محل إنارة لا يصلح لسباكة)
  const live = Object.values(d.shops).filter((s) => eligible(s, g.craft, taken))
    .map((s) => ({ s, ...score(s, dd || g) })).filter((x) => x.km <= (wide ? 45 : 30));
  // محلات أُرشفت بياناتها بعد 30 يوماً (شروط Google): تبقى مرشحة بدرجتها، وتُجلب بياناتها بضغطة عند الرغبة في مراسلتها
  const stubs = Object.values(d.shops).filter((s) => s.stub && s.craft === g.craft && s.groupKey === g.key && !s.optedOut && s.status !== 'suspended' && !taken.has(s.id))
    .map((s) => ({ s, score: s.lastScore || 0, km: 0, rating: 0, ratingCount: 0, reasons: ['محل مرشح بياناته مؤرشفة: اجلبها لتراسله'], stub: true }));
  return [...live, ...stubs].sort((a, b) => b.score - a.score).slice(0, limit);
}

// يحرر الطلبات عند تعيين مشرف: تعود إلى المسار العادي نحو المحل المسؤول
function releasable(districtId, craft) {
  const d = store.data(); const dist = require('./districts');
  return Object.values(d.requests).filter((r) => r.expansion && r.craft === craft && ['waiting', 'searching', 'open'].includes(r.status) && (dist.nearest(r) || {}).id === districtId);
}

// المنتهية: يُعتذر للعميل ويُسجَّل اهتمامه
function expired() {
  const d = store.data(); const t = Date.now(); const out = [];
  for (const r of Object.values(d.requests)) if (r.expansion && ['waiting', 'searching', 'open'].includes(r.status) && r.expansionUntil && t > r.expansionUntil) out.push(r);
  return out;
}

// نص المهلة للعميل: «حتى 3 أيام» بدل رقم ساعات خام
const waitText = () => { const h = WAIT_HOURS(); if (h % 24) return `${h} ساعة`; const d = h / 24; return d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? `${d} أيام` : `${d} يوماً`; };
module.exports = { waitText, supply, excluded, enabled, qualifies, mark, groups, ranked, score, groupKey, reviewScoreOf, releasable, expired, WAIT_HOURS, mobile };
