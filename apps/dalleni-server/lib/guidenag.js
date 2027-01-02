// «مرشدك» يلحّ (أمر المالك 2027-01-02): لا يهدأ مع المحل والمشرف حتى يكون في فريقه واحد متصل على الأقل،
// ويلحّ على كل الأدوار يوم التحصيل حتى يُسدَّد/يُحصَّل. هذا الملف يحسب «ماذا ينقص الآن» لكل مستخدم فقط؛ الواجهة هي من تلحّ.
const store = require('./store');
const d = () => store.data();
const DAY = 24 * 3600 * 1000;
// الجمل المنطوقة ثابتة (بلا أرقام) فتُسجَّل صوتاً مرة واحدة؛ النص الظاهر يحمل الأرقام. يجب أن تطابق «nag» في guide_v2.json
const VOICE = {
  tech: 'اليوم يوم التحصيل. سدّد عمولتك وأرفق الإيصال حتى لا يتوقف استقبالك للطلبات',
  shop: 'اليوم يوم التحصيل. استلم عمولات فنيّيك من المالية، وحوّل المستحق للمنصة',
  sup: 'اليوم يوم التحصيل. في فريقك من لم يسدد بعد. افتح شجرة فريقك وذكّره',
  own: 'اليوم يوم التحصيل. راجع المالية: ما على المحلات والفنيين، واصرف حصص الشهر',
};

const shopOf = (user) => Object.values(d().partners || {}).find((p) => p.userId === user.id && p.type === 'shop' && p.status === 'active') || null;
const workerOf = (user) => Object.values(d().workers || {}).find((w) => w.userId === user.id) || null;

function team(user, who, shop) {
  const isSup = !!who && who.role === 'area';
  if (!shop && !isSup) return null;
  const roots = (require('./teamctl').tree(user, who).roots) || [];
  let nodes;
  if (isSup) { const me = roots.find((r) => r.kind === 'sup' && r.uid === user.id); nodes = me ? me.children || [] : roots.flatMap((r) => r.children || []); }
  else nodes = roots.length ? roots[0].children || [] : [];
  const online = nodes.filter((n) => n.state === 'on').length;
  const unit = isSup ? 'محل' : 'فني';
  const say = !nodes.length ? `فريقك فارغ. ادعُ أول ${unit} الآن، ولن أتركك حتى يتصل واحد منهم`
    : `لا أحد من فريقك متصل الآن. ذكّرهم أو ادعُ ${unit}اً جديداً حتى يتصل واحد على الأقل`;
  return { role: isSup ? 'sup' : 'shop', total: nodes.length, online, need: online === 0, say, voice: say, task: nodes.length ? 'v2_tree' : 'v2_invite' };
}

function collect(user, who, shop, now) {
  const col = require('./collection');
  const w = workerOf(user);
  if (w && !shop && !(who && (who.role === 'owner' || who.role === 'area'))) {   // الفني: جاء موعد فاتورته ولم يسددها
    const s = col.stageOf(w, now);
    if (s && !s.covered && s.amount > 0 && now >= s.dueAt - DAY) return { due: true, role: 'tech', amount: s.amount, say: `اليوم يوم التحصيل. عليك ${s.amount} ريال. سدّدها وأرفق الإيصال حتى لا يتوقف استقبالك للطلبات`, voice: VOICE.tech, task: 'v2_collect_t' };
    return { due: false, role: 'tech' };
  }
  const mine = col.listFor(user, who, now, { test: !!user.test }).items.filter((i) => i.yours);
  if (who && who.role === 'owner') {
    const shops = require('./shopcollect').allOwes().filter((x) => x.dueNow > 0 && (!x.test || user.test));
    const due = shops.length > 0 || mine.length > 0;
    return { due, role: 'own', shops: shops.length, workers: mine.length, say: due ? VOICE.own : '', voice: VOICE.own, task: 'v2_collect_o' };
  }
  if (who && who.role === 'area') {
    // من شجرة المشرف نفسها (ما يراه بعينه): كل فني تحته عليه مبلغ وصل دوره للمشرف أو بعده ولم يغطِّه إيصال
    const walk = (n, acc) => { if (n.kind === 'worker') acc.push(n.id); (n.children || []).forEach((c) => walk(c, acc)); return acc; };
    const ids = []; ((require('./teamctl').tree(user, who).roots) || []).forEach((r) => walk(r, ids));
    const late = ids.filter((id) => { const w0 = d().workers[id]; const s = w0 && col.stageOf(w0, now); return s && !s.covered && s.amount > 0 && (s.stage === 'supervisor' || s.stage === 'manager'); });
    const all = new Set([...mine.map((i) => i.workerId), ...late]); mine.length = 0; all.forEach((x) => mine.push({ workerId: x }));
    const due = mine.length > 0;
    return { due, role: 'sup', workers: mine.length, say: due ? `يوم التحصيل: ${mine.length} من فريقك لم يسددوا بعد. افتح شجرة فريقك وذكّر من عليه المبلغ` : '', voice: VOICE.sup, task: 'v2_collect_a' };
  }
  if (shop) {
    const o = require('./shopcollect').owes(shop); const wait = require('./shopcollect').waiting(shop).length;
    const due = o.dueNow > 0 || mine.length > 0 || wait > 0;
    return { due, role: 'shop', dueNow: o.dueNow, waiting: wait, workers: mine.length, say: due ? VOICE.shop : '', voice: VOICE.shop, task: 'v2_collect_s' };
  }
  return null;
}

function forUser(user, who, now = Date.now()) {
  const shop = shopOf(user);
  let t = null, c = null;
  try { t = team(user, who, shop); } catch (e) { t = null; }
  try { c = collect(user, who, shop, now); } catch (e) { c = null; }
  return { team: t, collect: c };
}

module.exports = { forUser };
