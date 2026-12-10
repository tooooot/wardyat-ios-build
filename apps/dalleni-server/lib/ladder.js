// سلّم المسؤولية (أمر المالك 2026-12-10): «لا إجراء للمالك قبل إجراء المشرف، ولا للمشرف قبل المحل».
// كل مهمة على طلب تبدأ عند أدنى مستوى مسؤول عنه، ولا تصعد إلا إذا مضت مهلته ولم يحلّها.
// المستوى الغائب يُتخطّى، فتُختصر المدة: محل بلا مشرف يصعد من المحل إلى المالك مباشرة بعد مهلة المحل.
const store = require('./store');
const H = 3600e3;
const d = () => store.data();
// [ساعات حتى يصل المشرف، ساعات حتى يصل المالك] من بداية المهمة
const WINDOWS = {
  waiting: [1, 3],       // عميل بلا فني: المحلات تُعرض عليها آلياً ← المشرف يجنّد محلاً ← المالك
  stuck: [4, 12],        // طلب لم يُغلق
  closure: [6, 24],      // رضا العميل: إلغاء بسببنا، تقييم منخفض، سؤال عن الرضا
  shopAccept: [24, 48],  // فني ينتظر قبول محله
  est: [72, 120],        // مؤسسة لم تفتح لوحتها (يتابعها فنيها أولاً)
};
const LVL_AR = { shop: 'المحل', supervisor: 'المشرف', owner: 'المالك', worker: 'الفني' };

const supOfDistrict = (id) => { const e = id && Object.entries(d().staff || {}).find(([, s]) => s.role === 'area' && !s.test && !s.suspended && (s.districts || []).includes(id)); return e ? e[0].slice(0, 10) : null; };
const supName = (sid) => { const e = sid && Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid)); return e ? e[1].name : null; };

/** المحل والمشرف المسؤولان عن الطلب: محل فنيه، وإلا المحل المسؤول عن حيّه وحرفته؛ ومشرف ذلك المحل، وإلا مشرف الحي */
function people(r) {
  const P = d().partners || {}; const S = d().shops || {};
  const dd = r.lat != null ? require('./districts').nearest(r) : null;
  const w = r.assignedWorkerId && d().workers[r.assignedWorkerId];
  let pt = w && w.partnerId && P[w.partnerId] && P[w.partnerId].status === 'active' ? P[w.partnerId] : null;
  if (!pt && dd) { const sid = ((d().responsibles || {})[dd.id] || {})[r.craft]; pt = sid ? Object.values(P).find((p) => p.shopId === sid && p.status === 'active') || null : null; }
  const sh = pt && S[pt.shopId];
  const supId = (sh && sh.supervisorId) || supOfDistrict(dd && dd.id);
  return { pt, supId, district: dd };
}

/** عند من المهمة الآن؟ hasShop: للعميل المنتظر المحلات موجودة دائماً (العرض الآلي) */
function stage(r, t0, kind, now = Date.now(), hasShop) {
  const { pt, supId } = people(r);
  const lv = []; if (hasShop || pt) lv.push('shop'); if (supId) lv.push('supervisor'); lv.push('owner');
  // المواعيد ثابتة: المالك لا يصل إليه شيء قبل مهلته الكاملة حتى لو غاب المحل أو المشرف (يبقى عند أدنى من وُجد)
  const W = WINDOWS[kind] || WINDOWS.closure; const starts = { shop: 0, supervisor: W[0], owner: W[1] };
  const age = (now - (t0 || now)) / H;
  let at = lv[0]; for (const l of lv) if (age >= starts[l]) at = l;
  if (at === 'owner' && age < starts.owner) at = 'none';   // لا أحد تحته: تنتظر مهلتها، ومهمة المالك حينها «الحي بلا مشرف»
  const next = at === 'none' ? 'owner' : lv[lv.indexOf(at) + 1] || null;
  return { at, pt, supId, levels: lv, next, nextInH: next ? Math.max(0, starts[next] - age) : null };
}

const rank = { none: -1, shop: 0, worker: 0, supervisor: 1, owner: 2 };
/** هل يراها هذا الدور الآن؟ المالك حين تصل إليه، والمشرف حين تصل إليه أو تتجاوزه (وهو مشرفها) */
function visible(st, admin, sidOf) {
  if (admin.role === 'owner') return st.at === 'owner';
  if (admin.role === 'area') return rank[st.at] >= rank.supervisor && (!st.supId || st.supId === sidOf(admin));
  return false;
}
/** سطر يشرح لماذا وصلت إليك: من سبقك ولم يحلّها */
function whyHere(st) {
  if (st.at === 'shop') return '';
  const before = st.levels.slice(0, st.levels.indexOf(st.at)).map((l) => (l === 'shop' && st.pt ? `المحل (${st.pt.name})` : l === 'supervisor' ? `المشرف (${supName(st.supId) || ''})` : LVL_AR[l]));
  return before.length ? `وصلتك لأن ${before.join(' ثم ')} لم ${before.length > 1 ? 'يحلّاها' : 'يحلّها'} في مهلته` : '';
}
const sidOf = (admin) => (Object.entries(d().staff || {}).find(([, x]) => x.name === admin.name && x.role === 'area') || [''])[0].slice(0, 10);

module.exports = { WINDOWS, people, stage, visible, whyHere, sidOf, supOfDistrict, supName, LVL_AR };
