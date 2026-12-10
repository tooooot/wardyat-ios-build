// «لا خانة فارغة» (أمر المالك 2026-12-10): أينما وُجد طلب أو فني أو محل، تمتلئ خاناته فوراً حتى المالك:
// أقرب فني، أقرب محل، أقرب مشرف، والمالك. من يملأ خانة ليست له يملؤها «بالنيابة» بلا حد للمسافة،
// وتُنشأ مهمة التوظيف عند من يوظّف (المشرف يجنّد المحل، والمالك يعيّن المشرف).
// حين يُعيَّن الأصيل: الجديد يذهب إليه فوراً، والطلبات الجارية يكملها النائب حتى تُغلق (r.cover).
// والنائب يأخذ حصة الإشراف كاملة عمّا يغطيه.
const store = require('./store');
const { km } = require('./geo');
const d = () => store.data();
const has = (p) => p && p.lat != null && p.lng != null;
const r1 = (x) => Math.round(x * 10) / 10;
const shopOf = (p) => (p && p.shopId && (d().shops || {})[p.shopId]) || null;
const digits = (v) => String(v || '').replace(/\D/g, '');

/** المشرفون العاملون: [{sid, name, phone, points}] ونقاطهم مراكز أحيائهم ومواقع محلاتهم */
function sups() {
  const D = d().districts || {}; const S = Object.values(d().shops || {});
  return Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test && !s.suspended).map(([h, s]) => {
    const sid = h.slice(0, 10);
    const points = [...(s.districts || []).map((id) => D[id]), ...S.filter((x) => x.supervisorId === sid)].filter(has);
    return { sid, name: s.name, phone: s.phone || null, points };
  });
}

/** أقرب مشرف لنقطة، بلا حد للمسافة. ownPhone: لا يُشرف محلٌّ على نفسه */
function nearestSup(p, ownPhone) {
  if (!has(p)) return null;
  let best = null;
  for (const s of sups()) {
    if (ownPhone && s.phone && digits(s.phone) === digits(ownPhone)) continue;
    for (const q of s.points) { const k = km(p, q); if (!best || k < best.km) best = { sid: s.sid, name: s.name, km: r1(k) }; }
  }
  return best;
}

/** مشرف المحل: أصيله، وإلا أقرب مشرف بالنيابة */
function supOfShop(sh) {
  if (!sh) return null;
  if (sh.supervisorId) return { sid: sh.supervisorId, acting: false };
  const n = nearestSup(sh, sh.phone);
  return n ? { sid: n.sid, name: n.name, km: n.km, acting: true } : null;
}

/** أقرب محل يخدم الحرفة: من له فنيون عاملون أولاً، ثم الأقرب. skip: محلات لا تُختار */
function nearestShop(p, craft, skip = []) {
  if (!has(p)) return null;
  const live = (pt) => Object.values(d().workers || {}).some((w) => w.partnerId === pt.id && w.verified && !w.suspendedAt && !w.hold && !w.partnerRemoved && !w.test);
  const c = Object.values(d().partners || {}).filter((pt) => !pt.test && pt.status === 'active' && pt.userId && !skip.includes(pt.id))   // محل له حساب فقط: محلات الخريطة لم تُوظَّف بعد (قرار المالك 2026-12-10)
    .map((pt) => ({ pt, s: shopOf(pt) })).filter((x) => x.s && has(x.s) && (x.s.crafts || [x.s.craft]).includes(craft))
    .map((x) => ({ pt: x.pt, k: km(p, x.s), live: live(x.pt) }))
    .sort((a, b) => (Number(b.live) - Number(a.live)) || (a.k - b.k));
  return c[0] ? { pt: c[0].pt, km: r1(c[0].k), live: c[0].live } : null;
}

const OPEN = (r) => !['done', 'cancelled', 'expired'].includes(r.status);

/** خانات الطلب: المحل والمشرف، أصيلين أو بالنيابة. real: {workerPt, districtPt, supId}
 *  الترتيب: محل الفني المُسنَد ← نائب سابق لطلب جارٍ ← المحل المسؤول عن الحي ← أقرب محل بالنيابة.
 *  المشرف: نائب سابق لطلب جارٍ ← مشرف المحل أو الحي ← أقرب مشرف بالنيابة */
function ofRequest(r, real) {
  const P = d().partners || {}; const c = r.cover || {}; const open = OPEN(r);
  let pt = null; let ptActing = false; let ptKm = null;
  if (open && c.forced && c.pt && P[c.pt] && P[c.pt].status === 'active') { pt = P[c.pt]; ptActing = true; }   // حوّله المشرف أو المالك
  if (!pt) pt = real.workerPt || null;
  if (!pt && open && c.pt && P[c.pt] && P[c.pt].status === 'active') { pt = P[c.pt]; ptActing = true; ptKm = c.ptKm || null; }
  if (!pt && real.districtPt) pt = real.districtPt;
  if (!pt) {
    const n = nearestShop(r, r.craft);
    if (n) { pt = n.pt; ptActing = true; ptKm = n.km; if (open) { r.cover = { ...(r.cover || {}), pt: pt.id, ptKm }; store.save(); } }
  }
  let supId = null; let supActing = false; let supKm = null;
  const alive = (sid) => sups().some((s) => s.sid === sid);
  if (open && c.sup && alive(c.sup)) { supId = c.sup; supActing = true; supKm = c.supKm || null; }
  if (!supId) {
    const ss = pt ? supOfShop(shopOf(pt)) : null;
    if (ss && !ss.acting) supId = ss.sid;
    else if (real.supId) supId = real.supId;
    else {
      const n = ss || nearestSup(r);
      if (n) { supId = n.sid; supActing = true; supKm = n.km; if (open) { r.cover = { ...(r.cover || {}), sup: supId, supKm }; store.save(); } }
    }
  }
  return { pt, supId, ptActing, supActing, ptKm, supKm };
}

/** مهام التوظيف: خانة يملؤها نائب ← مهمة لمن يوظّف. المحل: المشرف (أو المالك إن لم يوجد مشرف)؛ المشرف: المالك */
function hireTasks(admin) {
  const owner = admin.role === 'owner';
  const L = require('./ladder'); const dist = require('./districts'); const cfg = require('./config');
  const mySid = owner ? null : L.sidOf(admin);
  const craftAr = (c) => (cfg.crafts.find((x) => x.id === c) || {}).name || c;
  const recent = Object.values(d().requests || {}).filter((r) => !r.test && !r.internal && (OPEN(r) || Date.now() - (r.cancelledAt || r.doneAt || r.createdAt) < 7 * 864e5));
  const shopSlots = new Map(); const supSlots = new Map();
  for (const r of recent) {
    const p = L.people(r); const dd = p.district; const place = dd ? `حي ${dd.name}` : 'طلبات خارج الأحياء المسجّلة';
    if (p.ptActing && p.pt) { const k = `${dd ? dd.id : 'x'}:${r.craft}`; if (!shopSlots.has(k)) shopSlots.set(k, { k, place, craft: r.craft, pt: p.pt, km: p.ptKm, supId: p.supId, n: 0 }); shopSlots.get(k).n++; }
    if (p.supActing && p.supId) { const k = dd ? dd.id : `out:${p.supId}`; if (!supSlots.has(k)) supSlots.set(k, { k, place, dd, supId: p.supId, km: p.supKm, n: 0 }); supSlots.get(k).n++; }
  }
  const out = [];
  for (const s of shopSlots.values()) {
    if (owner ? !!s.supId : s.supId !== mySid) continue;   // يجنّد المحلَّ مشرفُه، والمالك حين لا مشرف أبداً
    out.push({ id: `hire_shop:${s.k}`, icon: 'person_add_alt_1', sev: 'warn',
      what: `لا محل مسؤول عن ${craftAr(s.craft)} في ${s.place}`,
      why: `يغطيها «${s.pt.name}» بالنيابة${s.km != null ? ` على ${s.km} كم` : ''} · ${s.n} ${s.n === 1 ? 'طلب' : 'طلبات'}`,
      todo: 'جنّد محلاً من الحي نفسه ليكون المسؤول؛ حين يُعتمد تنتقل إليه الطلبات الجديدة فوراً',
      fix: { label: 'أضف محلاً', op: 'open', go: 'addshop' }, alts: [] });
  }
  if (owner) for (const s of supSlots.values()) {
    const nm = require('./ladder').supName(s.supId) || 'مشرف';
    out.push({ id: `hire_sup:${s.k}`, icon: 'how_to_reg', sev: 'warn',
      what: s.dd ? `${s.place} بلا مشرف` : `${s.place} بلا مشرف (أضف أحياءها)`,
      why: `يغطيه ${nm} بالنيابة${s.km != null ? ` على ${s.km} كم` : ''} · ${s.n} ${s.n === 1 ? 'طلب' : 'طلبات'}`,
      todo: 'عيّن مشرفاً للحي؛ حين يُعيَّن يأخذ الجديد كله، ويكمل النائب ما بدأه',
      fix: { label: 'عيّن مشرفاً', op: 'open', go: 'areas' }, alts: [] });
  }
  void dist;
  return out;
}

module.exports = { sups, nearestSup, supOfShop, nearestShop, ofRequest, hireTasks, OPEN };
