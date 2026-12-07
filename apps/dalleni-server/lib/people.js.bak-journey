// «الأشخاص»: لكل دور (مشرف، محل، فني، مؤسسة) قائمة واحدة، ولكل اسم خطوة تالية واحدة:
// أرسل الدعوة ← ذكّره ← أرسل المهام ← تم. الإرسال بيد صاحبه دائماً؛ هنا نجهّز النص ونحفظ ما أُرسل.
const store = require('./store');
const cfg = require('./config');
const network = require('./network');

const d = () => store.data();
const ROLES = { supervisor: 'مشرف', shop: 'محل', worker: 'فني', est: 'مؤسسة' };
const GUIDE = { supervisor: 'guide-sup', shop: 'guide-shop', worker: 'guide-tech', est: 'guide-est' };
const INTRO_TASKS = { supervisor: 'مهامك مشرفاً', shop: 'مهام المحل', worker: 'مهامك فنياً', est: 'مهام المؤسسة' };
const ORDER = { signup: -1, linked: 0, new: 1, opened: 2, setup: 3, sent: 4, tasked: 5 };

const tasksText = (role, name, lang) => {
  const M = require('./msgs'); const l = M.LANGS.includes(lang) ? lang : 'ar';
  const v = M.videoFor(GUIDE[role], l, require('path').join(__dirname, '..', 'public'));
  return `${M.W.hello[l](name)}\n${M.W.linked[l](M.ROLE[role][l])}\n\n${M.W.video[l]}:\n${cfg.baseUrl}/v/${v}.mp4\n\n${M.W.start[l]}`;
};
/** لغة صاحب الرقم: ما اختارها في حسابه، وإلا قرينة رمز دولة جواله */
const langOf = (phone) => { const u = Object.values(d().users || {}).find((x) => x.phone && x.phone === phone); return (u && u.lang) || require('./msgs').inferLang(phone); };
const waOf = (phone, text) => (phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null);
const tasked = () => (d().tasked = d().tasked || {});
const keyOf = (role, phone, id) => `${role}:${phone || id}`;

// المرتبطون فعلاً من سجلات الدور، ولو لم يأتوا من دعوة
function members(role, scope, partnerId, estId) {
  if (role === 'supervisor') return scope ? [] : Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test).map(([h, s]) => ({ id: h.slice(0, 10), name: s.name, phone: s.phone }));
  const mine = (p) => !scope || ((d().shops || {})[p.shopId] || {}).supervisorId === scope;
  const partners = Object.values(d().partners || {}).filter((p) => !p.test && mine(p));
  if (role === 'shop') return partners.filter((p) => p.status === 'active').map((p) => ({ id: p.id, name: p.name, phone: p.phone }));
  const ids = new Set(partners.map((p) => p.id));
  const workers = Object.values(d().workers || {}).filter((w) => !w.test && !w.internal && !w.partnerRemoved && !w.suspendedAt && (estId ? w.estId === estId : partnerId ? w.partnerId === partnerId : (!scope || ids.has(w.partnerId))));
  if (role === 'worker') return workers.filter((w) => w.claimed).map((w) => ({ id: w.id, name: w.name, phone: w.phone }));
  const estIds = new Set(workers.map((w) => w.estId));
  return Object.values(network.ests()).filter((e) => e.confirmedAt && e.status !== 'suspended' && (!scope || estIds.has(e.id))).map((e) => ({ id: e.id, name: e.name, phone: e.phone }));
}

/** by: صاحب الطلب (المدير أو المشرف). المدير يرى كل الدعوات، والمشرف دعواته ومن تحت محلاته */
function list(role, by, opts = {}) {
  const scope = by.type === 'owner' ? null : by.id;
  const rows = new Map();
  // مؤسسة سجّلها عمالها ولم تفتح لوحتها بعد: تُجهَّز دعوتها لتظهر في القائمة
  if (role === 'est') {
    const mine = new Set(Object.values(d().partners || {}).filter((p) => !scope || ((d().shops || {})[p.shopId] || {}).supervisorId === scope).map((p) => p.id));
    for (const e of Object.values(network.ests())) if (!e.confirmedAt && (!scope || network.workersOfEst(e).some((w) => mine.has(w.partnerId)))) network.estInvite(e, by);
  }
  for (const x of Object.values(network.invites())) {
    if (x.type !== role || (scope && !(x.by.type === by.type && x.by.id === by.id))) continue;
    const v = network.view(x);
    rows.set(x.phone || x.id, { id: x.id, name: x.name, phone: x.phone, state: v.status, inviteId: x.doneAt ? null : x.id, wa: v.wa, ...(role === 'supervisor' && !scope && x.staffId && Object.keys(d().staff || {}).some((h) => h.startsWith(x.staffId)) ? { staffId: x.staffId } : {}) });
  }
  for (const m of members(role, scope, opts.partnerId, opts.estId)) {
    const k = m.phone || m.id; const old = rows.get(k);
    rows.set(k, { id: old ? old.id : m.id, name: m.name || (old && old.name) || '', phone: m.phone || null, state: 'linked', inviteId: null, ...(role === 'supervisor' && !scope ? { staffId: m.id } : {}) });
  }
  // محلات سجّلت بنفسها وتنتظر اعتماد المالك: لا دعوة ولا شريك بعد، فكانت لا تظهر في «محل» (ملاحظة المالك 2026-12-06)
  if (role === 'shop' && !scope) for (const sh of Object.values(d().shops || {})) {
    if (sh.source !== 'signup' || sh.status !== 'pending' || sh.test) continue;
    rows.set('signup:' + sh.id, { id: sh.id, shopId: sh.id, name: sh.name, phone: sh.phone || null, state: 'signup', inviteId: null, wa: null });
  }
  const guideAsset = (r, lang) => `v/${require('./msgs').videoFor(GUIDE[role], require('./msgs').LANGS.includes(lang) ? lang : 'ar', require('path').join(__dirname, '..', 'public'))}.mp4`;
  const items = [...rows.values()].map((r) => {
    if (r.state !== 'linked') return r;
    const at = tasked()[keyOf(role, r.phone, r.id)];
    return { ...r, state: at ? 'tasked' : 'linked', tasksAt: at || null, wa: waOf(r.phone, tasksText(role, r.name, langOf(r.phone))), guideVideo: guideAsset(r, langOf(r.phone)) };
  });
  for (const r of items) if (!r.guideVideo) r.guideVideo = guideAsset(r, r.lang || require('./msgs').inferLang(r.phone));
  { const SUF = { same: ' · ✔ نفس الجهاز', diff: ' · ⚠ جهاز آخر', net: ' · ◐ نفس الشبكة' };
    for (const r of items) { const iv = Object.values(network.invites()).find((x) => x.type === role && x.boundAt && (x.id === r.id || x.id === r.inviteId || (r.phone && x.phone === r.phone))); const pf = iv ? network.proof(iv) : null; if (pf) { r.proof = pf.text; r.proofCode = pf.code; if (SUF[pf.code]) r.name = String(r.name || '') + SUF[pf.code]; } } }
  items.sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  // كل ما تحتاجه البطاقة في الرد نفسه: مرحلة الدعوة وموعد المتابعة والمرشحون، وللمشرف المرتبط محلاته ومستحقاته
  const fl = {}; for (const f of network.followList(by).items) fl[f.id] = f;
  const sups = role === 'supervisor' && !scope ? Object.entries(d().staff || {}).filter(([, s]) => s.role === 'area' && !s.test).map(([h, s]) => ({ id: h.slice(0, 10), name: s.name })) : [];
  const partners = require('./partners');
  for (const r of items) {
    const f = fl[r.id];
    if (f && r.inviteId) Object.assign(r, { stage: f.stage, since: f.since, reason: f.reason, next: f.next, candidates: f.candidates, log: f.log, lang: f.lang });
    if (r.staffId) {
      const sid = r.staffId; const entry = Object.entries(d().staff || {}).find(([h]) => h.startsWith(sid));
      const shops = Object.values(d().shops || {}).filter((x) => x.supervisorId === sid);
      const tot = partners.supervisorTotals(sid);
      r.shopsCount = shops.length; r.shopNames = shops.slice(0, 8).map((x) => x.name || 'محل');
      r.due = (d().ledger || []).filter((e) => e.kind === 'supervisor' && e.staffId === sid && e.status === 'accrued').reduce((a, e) => a + e.share, 0);
      r.paid = tot.paid; r.orders = tot.orders;
      r.districtNames = entry ? (entry[1].districts || []).map((i) => ((d().districts || {})[i] || {}).name).filter(Boolean) : [];
      r.others = sups.filter((x) => x.id !== sid);
    }
  }
  return { role, roleName: ROLES[role], items, reasons: network.REASONS };
}

function markTasked(role, id, by, opts = {}) {
  const it = list(role, by, opts).items.find((x) => x.id === id);
  if (!it || !['linked', 'tasked'].includes(it.state)) return false;
  tasked()[keyOf(role, it.phone, it.id)] = Date.now(); store.save(); return true;
}

module.exports = { ROLES, GUIDE, list, markTasked, tasksText };
