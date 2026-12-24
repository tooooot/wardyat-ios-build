// التحصيل: المال يذهب من الفني إلى حساب الإدارة. المحل ثم المشرف يلاحقان «الإيصال» لا المال، والإدارة تتحقق من وصوله.
// المرحلة من عمر أقدم عمولة لم تُسدد: 0-2 الفني، 3-5 المحل، 6-7 المشرف، 8+ الإدارة. محل بلا مشرف يتصعد إلى الإدارة في اليوم 6.
// العقوبات (إيقاف الفني، وحجز حصة المحل ثم المشرف) لا تعمل إلا بعد أن يفعّلها المالك: settings.collectionEnforce
const store = require('./store');
const finance = require('./finance');

const DAY = 24 * 3600 * 1000;
const d = () => store.data();
const r2 = (n) => Math.round(n * 100) / 100;
// منذ 2026-12-10 العمر يُحسب من استحقاق الفاتورة الشهرية (يوم 5): قبله الفني وحده، ثم المحل يومين، فالمشرف يومين، فالمالك
const SHOP_DAY = 0, SUP_DAY = 3, MGR_DAY = 5;
const inv = () => require('./invoices');
const STAGES = ['worker', 'shop', 'supervisor', 'manager'];
const settings = () => (d().settings = d().settings || {});
const enforced = () => !!settings().collectionEnforce;
// العمر يُحسب من يوم بدء العمل بالنظام: لا يتفاجأ أحد بديون سابقة
const since = () => { const s = settings(); if (!s.collectionSince) { s.collectionSince = Date.now(); store.save(); } return s.collectionSince; };

const partnerOf = (w) => w && w.partnerId && (d().partners || {})[w.partnerId];
const supervisors = (p) => (p ? require('./shopnotify').supervisorsOf(p).filter((u) => u.id !== p.userId) : []);
const dueOf = (workerId) => (d().commissions || []).filter((c) => c.workerId === workerId && c.status === 'due' && !inv().disputed(c));
const pendingList = (workerId) => (d().payments || []).filter((p) => p.workerId === workerId && p.status === 'pending');

function stageOf(w, now = Date.now()) {
  const list = dueOf(w.id); if (!list.length) return null;
  const base = Math.min(...list.map((c) => inv().dueAt(c)));
  const pre = now <= base; const days = pre ? 0 : Math.floor((now - base) / DAY);
  const p = partnerOf(w); const hasShop = !!(p && p.status === 'active'); const hasSup = hasShop && supervisors(p).length > 0;
  let stage = pre ? 'worker' : days >= MGR_DAY ? 'manager' : days >= SUP_DAY ? 'supervisor' : 'shop';
  if (stage === 'shop' && !hasShop) stage = 'manager';
  if (stage === 'supervisor' && !hasSup) stage = 'manager';
  const next = { worker: null, shop: SUP_DAY, supervisor: MGR_DAY }[stage];
  const amount = r2(list.reduce((a, c) => a + c.amount, 0)); const pending = r2(pendingList(w.id).reduce((a, p0) => a + p0.amount, 0));
  return { amount, orders: list.length, days, stage, dueAt: base, daysLeft: next == null ? null : Math.max(0, next - days), pending, covered: pending >= amount };
}

// الإيقاف بالعمر (فوق حد المبلغ الموجود): لا يوقَف من رفع إيصالاً يغطي المبلغ
// قرار المالك 2026-12-10: لا حد مبلغ؛ يتوقف استقبال الفني فقط إن مضى يوم 5 ولم يسدد فاتورته (أو يرفع إيصالاً يغطيها)
const overdue = (w) => { const s = stageOf(w); return !!s && s.stage !== 'worker' && !s.covered; };

// حجز لا مصادرة: حصة المحل عن طلب تأخرت عمولته 6 أيام، وحصة المشرف بعد 8، تعود حين يصل المال
function isHeld(e, now = Date.now()) {
  if (e.viaShop && e.kind === 'supervisor' && e.status === 'accrued') return true;   // يصرفها المحل لا المالك
  if (!enforced() || e.status !== 'accrued' || !e.requestId || e.kind === 'compensation') return false;
  const c = (d().commissions || []).find((x) => x.requestId === e.requestId && x.status === 'due' && !inv().disputed(x)); if (!c) return false;
  return now - inv().dueAt(c) >= (e.kind === 'supervisor' ? MGR_DAY : SUP_DAY) * DAY;
}

const LANGS = { ar: 'العربية', ur: 'اردو', en: 'English', hi: 'हिन्दी', bn: 'বাংলা' };
// رسائل جاهزة يرسلها صاحبها بيده. الترجمات تحتاج مراجعة متحدث بكل لغة
const TEXT = {
  ar: (n, a, i) => `السلام عليكم ${n}. عليك عمولة معلم ${a} ريال. حوّلها إلى حساب الإدارة${i} ثم ارفع صورة الإيصال من التطبيق: الأرباح ← سدّدت.`,
  ur: (n, a, i) => `السلام علیکم ${n}۔ آپ پر معلم کی کمیشن ${a} ریال باقی ہے۔ یہ رقم انتظامیہ کے اکاؤنٹ میں بھیجیں${i} پھر ایپ میں رسید کی تصویر اپ لوڈ کریں: الأرباح ← سدّدت۔`,
  en: (n, a, i) => `Hello ${n}. You owe a Moallem commission of ${a} SAR. Transfer it to the management account${i} then upload a photo of the receipt in the app: الأرباح ← سدّدت.`,
  hi: (n, a, i) => `नमस्ते ${n}। आप पर मुअल्लिम का ${a} रियाल कमीशन बाकी है। इसे प्रबंधन के खाते में भेजें${i} फिर ऐप में रसीद की फोटो अपलोड करें: الأرباح ← سدّدت।`,
  bn: (n, a, i) => `আসসালামু আলাইকুম ${n}। আপনার মুআল্লিম কমিশন ${a} রিয়াল বাকি আছে। ম্যানেজমেন্টের অ্যাকাউন্টে পাঠান${i} তারপর অ্যাপে রসিদের ছবি আপলোড করুন: الأرباح ← سدّدت।`,
};
function message(w, amount) {
  const t = finance.payTo(); const iban = t && t.iban ? ` (IBAN: ${t.iban}${t.name ? ' - ' + t.name : ''})` : '';
  return (TEXT[w.lang] || TEXT.ar)(w.name || '', amount, iban);
}

// ما يخص هذا المستخدم: المدير يرى الكل، والمشرف محلاته، والمحل فنييه
function scopeOf(user, who) {
  const p = Object.values(d().partners || {}).find((x) => x.userId === user.id && x.status === 'active') || null;
  return (w) => {
    if (who && who.role === 'owner') return 'manager';
    if (p && w.partnerId === p.id) return 'shop';
    if (who && who.role === 'area' && supervisors(partnerOf(w)).some((u) => u.id === user.id)) return 'supervisor';
    return null;
  };
}

function listFor(user, who, now = Date.now()) {
  const role = scopeOf(user, who); const items = [];
  for (const id of new Set((d().commissions || []).filter((c) => c.status === 'due').map((c) => c.workerId))) {
    const w = d().workers[id]; if (!w || w.test) continue; const mine = role(w); if (!mine) continue;
    const s = stageOf(w, now); const p = partnerOf(w); const last = ((d().collectionLog || {})[id] || []).slice(-1)[0] || null;
    const rejected = (d().payments || []).filter((x) => x.workerId === id).sort((a, b) => b.at - a.at)[0];
    items.push({ workerId: id, name: w.name || '', phone: w.phone || null, shop: p ? p.name : null, lang: w.lang || 'ar', ...s, as: mine,
      yours: !s.covered && STAGES.indexOf(s.stage) >= STAGES.indexOf(mine), blocked: overdue(w) || s.amount >= Number(process.env.DUES_LIMIT || Infinity), rejected: !!rejected && rejected.status === 'rejected',
      lastContact: last ? { at: last.at, by: last.by, how: last.how } : null,
      wa: w.phone ? `https://wa.me/${w.phone}?text=${encodeURIComponent(message(w, s.amount))}` : null });
  }
  items.sort((a, b) => (b.yours ? 1 : 0) - (a.yours ? 1 : 0) || b.days - a.days || b.amount - a.amount);
  return { items, enforce: enforced(), langs: LANGS, canToggle: !!who && who.role === 'owner', days: { shop: SHOP_DAY, supervisor: SUP_DAY, manager: MGR_DAY } };
}

const allowed = (user, who, workerId) => { const w = d().workers[workerId]; if (!w) return null; const as = scopeOf(user, who)(w); return as ? { w, as } : null; };
const AS_AR = { manager: 'المدير', shop: 'المحل', supervisor: 'المشرف' };

function contact(w, by, how) {
  d().collectionLog = d().collectionLog || {};
  const l = (d().collectionLog[w.id] = d().collectionLog[w.id] || []); l.push({ at: Date.now(), by, how: how === 'call' ? 'call' : 'whatsapp' });
  d().collectionLog[w.id] = l.slice(-30); store.save();
}

// تنبيه واحد عند كل انتقال مرحلة. يُستدعى دورياً
function tick(ping, ownerUsers, now = Date.now()) {
  const state = (d().collectionStage = d().collectionStage || {}); const out = []; let changed = false;
  const due = new Set((d().commissions || []).filter((c) => c.status === 'due').map((c) => c.workerId));
  for (const id of Object.keys(state)) if (!due.has(id)) { delete state[id]; changed = true; }
  for (const id of due) {
    const w = d().workers[id]; if (!w || w.test) continue; const s = stageOf(w, now);
    if (s.covered || state[id] === s.stage) continue;
    const first = state[id] == null; state[id] = s.stage; changed = true;
    if (first && s.stage === 'worker') continue;   // عمولة جديدة: الفني يعرفها من طلبه
    const p = partnerOf(w); const body = `${w.name || 'فني'}: ${s.amount} ريال`;
    const to = s.stage === 'shop' ? (p && p.userId ? [p.userId] : []) : s.stage === 'supervisor' ? supervisors(p).map((u) => u.id) : s.stage === 'manager' ? ownerUsers().map((u) => u.id) : [];
    for (const uid of to) ping(uid, { title: s.stage === 'manager' ? 'عمولة متأخرة وصلت إليك' : 'حصّل إيصال فنيّك', body, data: { type: 'collect' }, tag: `col-${id}` });
    if (w.userId && s.stage !== 'worker') ping(w.userId, { title: 'عمولتك متأخرة', body: `${s.amount} ريال. حوّلها ثم ارفع الإيصال`, data: { type: 'dues' }, tag: 'col' });
    out.push({ workerId: id, stage: s.stage, to });
  }
  // صدور الفاتورة يوم 1: إشعار واحد للفني بكل فاتورة عليها مبلغ
  const seen = (d().invoiceSeen = d().invoiceSeen || {});
  for (const k of Object.keys(seen)) if (now - seen[k] > 100 * DAY) { delete seen[k]; changed = true; }
  for (const w of Object.values(d().workers)) {
    if (w.test || !w.userId) continue;
    for (const f of inv().forWorker(w, now).filter((x) => x.closed && x.due > 0)) {
      const k = `${w.id}:${f.period}`; if (seen[k]) continue; seen[k] = now; changed = true;
      ping(w.userId, { title: `فاتورة ${f.label}: ${f.due} ريال`, body: `حوّلها وارفع الإيصال قبل نهاية يوم ${inv().DUE_DAY}، أو اعترض على أي طلب فيها`, data: { type: 'dues' }, tag: 'inv-' + f.period });
    }
  }
  if (changed) store.save();
  return out;
}

module.exports = { stageOf, overdue, isHeld, listFor, allowed, contact, tick, message, enforced, since, LANGS, AS_AR };
