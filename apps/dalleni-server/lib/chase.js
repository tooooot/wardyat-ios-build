// ملاحقة الفني بالتصعيد (قرار المالك 2026-12-10). كل درجة تبحث عن بديل لمن تحتها:
//   الفني (يتحرك/يتأخر/يعتذر) ← المحل يختار فنياً آخر من فريقه ← المشرف يختار محلاً آخر ← المالك يختار مشرفاً آخر
//   (المشرف الجديد يحلّ محل السابق في كل الطلبات: تنتقل إليه محلاته وأحياؤه).
// تبدأ حين يُقبل الفني ولا يتحرك، أو يتأخر عن موعده، أو ينقطع اتصاله قبل الوصول. لكل درجة مهلة، فإن لم تتصرف
// انتقلت للتي بعدها، وكل تسليم يبدأ مهلة جديدة. الأزرار يحددها الخادم. الآثار تُمرَّر من server.js (fx).
const crypto = require('crypto');
const store = require('./store');
const { km } = require('./geo');

const MIN = 60e3;
// «open» (أمر المالك 2026-12-10): الطلب مربوط بوجود فني لا بالمحل؛ النظام يفتح المجال للبديل بلا إذن المحل
const ORDER = ['worker', 'open', 'shop', 'supervisor', 'owner'];
const MINS = { worker: 10, open: 20, shop: 10, supervisor: 15, owner: 0 };
const LOUD = { worker: true, open: true, shop: true, supervisor: false, owner: false };
const EVERY = { worker: 3, open: 3, shop: 3 };
const LVL_AR = { worker: 'الفني', open: 'الفنيون القريبون', shop: 'المحل', supervisor: 'مشرف الحي', owner: 'المالك' };
const TITLE = { worker: 'العميل ينتظرك', open: 'عميل ينتظر فنياً بديلاً الآن', shop: 'لم يقبل بديل: أرسل من فريقك', supervisor: 'طلب متعثر: أرسله لمحل آخر', owner: 'طلب متعثر: اختر مشرفاً آخر' };
const MAX_AGE_H = 6; const IDLE_MIN = 15; const LATE_GRACE = 10; const LOST_MIN = 5;
const on = () => process.env.CHASE !== '0';
const d = () => store.data();
const tok = () => crypto.randomBytes(12).toString('hex');
const W = (id) => d().workers[id] || {};
const P = (id) => (id && (d().partners || {})[id]) || null;
const shopOf = (p) => (p && p.shopId && (d().shops || {})[p.shopId]) || null;
// عالم الجوالات الخمسة (lab5.js، أمر المالك 2026-12-11): طلب العميل التجريبي يُلاحَق عبر المحل والمشرف والمالك التجريبيين وحدهم،
// بمهلات دقيقتين ليُرى التصعيد كاملاً، ولا يمس أي حساب حقيقي
const LAB_MIN = 2;
const isLab = (r) => !!((d().users[r.customerId] || {}).lab);
const labUser = (k) => { const id = ((d().lab5 || {}).users || {})[k]; return id && d().users[id] ? id : null; };
const minsOf = (r, lvl) => (isLab(r) ? LAB_MIN : MINS[lvl]);

// لماذا نلاحق؟ (انقطع ← تأخر ← لم يتحرك)
function reason(r, now = Date.now()) {
  if (!['assigned', 'enroute'].includes(r.status) || !r.assignedWorkerId) return null;
  const w = d().workers[r.assignedWorkerId]; if (!w) return null;
  const since = r.assignedAt || r.createdAt;
  if (now - since > MAX_AGE_H * 3600e3) return null;   // طلب قديم جداً: العميل غالباً لم يعد ينتظر، يبقى تنبيهاً للمالك
  const promise = r.promiseAt || since + (r.etaMin || 30) * MIN;
  if (w.lastSeen && now - w.lastSeen > LOST_MIN * MIN && now - since > LOST_MIN * MIN) return { kind: 'lost', mins: Math.round((now - w.lastSeen) / MIN) };
  if (now > promise + LATE_GRACE * MIN) return { kind: 'late', mins: Math.round((now - promise) / MIN) };
  if (r.status === 'assigned' && now - since > (isLab(r) ? LAB_MIN : IDLE_MIN) * MIN) return { kind: 'idle', mins: Math.round((now - since) / MIN) };
  return null;
}

// ── البدائل
// فنيو المحل الموثّقون (المتصل أولاً) عدا الفني الحالي
function team(r, c) {
  const pt = (d().partners || {})[c.partnerId]; if (!pt) return [];
  return require('./avail').team(pt, r, { except: r.assignedWorkerId }).map((o) => ({ id: o.id, name: o.name, online: !!o.online }));
}
// محلات أخرى نشطة لها فني موثّق في الحرفة، الأقرب للعميل أولاً
function shops(r, c) {
  const out = []; if (isLab(r)) return out;   // التجريبي لا يُحوَّل لمحل حقيقي
  for (const p of Object.values(d().partners || {})) {
    if (p.status !== 'active' || p.test || p.id === c.partnerId || (c.triedShops || []).includes(p.id)) continue;
    const ws = Object.values(d().workers).filter((o) => o.partnerId === p.id && o.verified && o.userId && !o.suspendedAt && !o.test && (!o.craft || o.craft === r.craft));
    if (!ws.length) continue;
    const sh = shopOf(p); const dist = sh && sh.lat != null && r.lat != null ? km(r, sh) : null;
    out.push({ id: p.id, name: p.name, km: dist == null ? null : Math.round(dist * 10) / 10, online: ws.filter((o) => o.online).length, workers: ws.length });
  }
  return out.sort((a, b) => (a.km == null ? 999 : a.km) - (b.km == null ? 999 : b.km)).slice(0, 10);
}
// مشرفو المناطق الآخرون الذين لهم حساب، الأقرب لحي الطلب أولاً
function supervisors(r, c, fx) {
  const ds = require('./districts').list(); const cur = new Set(to(r, c, 'supervisor', fx));
  const out = []; if (isLab(r)) return out;   // ولا لمشرف حقيقي
  for (const [h, s] of Object.entries(d().staff || {})) {
    if (s.role !== 'area' || s.test || s.suspended) continue;
    const u = fx.userByEmail(s.email); if (!u || cur.has(u.id)) continue;
    const mine = ds.filter((z) => (s.districts || []).includes(z.id));
    const dist = mine.length && r.lat != null ? Math.min(...mine.map((z) => km(r, z))) : null;
    out.push({ id: h.slice(0, 10), name: s.name, km: dist == null ? null : Math.round(dist * 10) / 10, areas: mine.map((z) => z.name).slice(0, 3) });
  }
  return out.sort((a, b) => (a.km == null ? 999 : a.km) - (b.km == null ? 999 : b.km)).slice(0, 10);
}

// ── من يُلاحَق في كل درجة
function to(r, c, lvl, fx) {
  const w = W(r.assignedWorkerId);
  if (lvl === 'worker') return w.userId ? [w.userId] : [];
  if (lvl === 'open') return (c.subs || []).filter((id) => !(c.skipped || []).includes(id)).map((id) => W(id).userId).filter(Boolean);
  const p = P(c.partnerId);
  if (lvl === 'shop') return p && p.userId && p.userId !== w.userId && d().users[p.userId] ? [p.userId] : [];
  if (isLab(r) && lvl === 'supervisor') return [labUser('area')].filter(Boolean);
  if (isLab(r) && lvl === 'owner') return [labUser('owner')].filter(Boolean);
  if (lvl === 'supervisor') return (c.supUsers && c.supUsers.length ? c.supUsers : (p ? require('./shopnotify').supervisorsOf(p).map((u) => u.id) : [])).filter((id) => id !== w.userId);
  return fx.owners().map((u) => u.id);
}

const custName = (r) => (d().users[r.customerId] || {}).name || 'العميل';
function why(r, rs, lvl) {
  const w = W(r.assignedWorkerId); const c = custName(r);
  if (lvl === 'open') return `${c} ينتظر، وتأخر فنيه. ${r.price ? `السعر المتفق عليه ${r.price} ريال · ` : ''}أول من يقبل يُرسل إليه`;
  if (lvl === 'worker') return rs.kind === 'lost' ? `انقطع اتصالك منذ ${rs.mins} دقيقة و${c} ينتظرك` : rs.kind === 'late' ? `تأخرت عن موعدك مع ${c} ${rs.mins} دقيقة` : `${c} ينتظرك منذ ${rs.mins} دقيقة ولم تتحرك`;
  const who = w.name || 'الفني';
  return rs.kind === 'lost' ? `${who} انقطع اتصاله منذ ${rs.mins} دقيقة و${c} ينتظر` : rs.kind === 'late' ? `${who} تأخر ${rs.mins} دقيقة عن موعده مع ${c}` : `${who} قُبل منذ ${rs.mins} دقيقة ولم يتحرك، و${c} ينتظر`;
}

// الأزرار: post (ينفّذ بالخادم، وقد يحمل arg) · tel (اتصال) · open (يفتح شاشة الملاحقة لاختيار من قائمة)
function buttons(r, c, lvl, fx) {
  const w = W(r.assignedWorkerId); const p = P(c.partnerId); const sh = shopOf(p);
  const B = (id, label, kind, extra = {}) => ({ id, label, kind, ...extra });
  const callW = w.phone ? [B('call_worker', 'اتصل بالفني', 'tel', { phone: w.phone })] : [];
  if (lvl === 'worker') return [
    r.status === 'assigned' ? B('enroute', 'في الطريق', 'post', { color: 'green' }) : B('arrived', 'وصلت', 'open', { color: 'green' }),
    B('late15', 'سأتأخر 15 دقيقة', 'post'),
    B('cant', 'لا أستطيع', 'post', { color: 'red', confirm: 'يُعرض الطلب على فني بديل فوراً. متأكد؟' }),
  ];
  if (lvl === 'open') return [
    B('take', r.price ? `اقبل بـ${r.price} ريال وتوجّه الآن` : 'اقبل وتوجّه الآن', 'post', { color: 'green', confirm: 'يُسند إليك الطلب فوراً وتبدأ ملاحقتك. متأكد؟' }),
    B('skip', 'لا أستطيع', 'post'),
  ];
  if (lvl === 'shop') {
    const t = team(r, c); const top = t[0];
    return [...(top ? [B('pick', `أرسل ${top.name}`, 'post', { arg: top.id, color: 'green', confirm: `إرسال ${top.name} للعميل بدل ${w.name || 'الفني'}؟` })] : []),
      ...(t.length > 1 ? [B('list', 'اختر فنياً آخر', 'open')] : []), ...callW,
      B('none', 'ليس عندي فني', 'post', { color: 'red', confirm: 'يُبلَّغ المشرف ليرسل الطلب لمحل آخر. متأكد؟' })];
  }
  if (lvl === 'supervisor') {
    const s = shops(r, c); const top = s[0]; const phone = (p && p.phone) || (sh && sh.phone);
    return [...(top ? [B('shop', `أرسله إلى ${top.name}`, 'post', { arg: top.id, color: 'green', confirm: `تحويل الطلب إلى ${top.name} ليرسل فنياً؟` })] : []),
      ...(s.length > 1 ? [B('list', 'اختر محلاً آخر', 'open')] : []), ...(phone ? [B('call_shop', 'اتصل بالمحل', 'tel', { phone })] : []),
      B('none', 'لا يوجد محل', 'post', { color: 'red', confirm: 'يُرفع الطلب للمالك ليختار مشرفاً آخر. متأكد؟' })];
  }
  const s = supervisors(r, c, fx); const top = s[0];
  return [...(top ? [B('sup', `سلّم ${top.name}`, 'post', { arg: top.id, color: 'green', confirm: `يصير ${top.name} المشرف بدل الحالي في كل الطلبات: تنتقل إليه محلاته وأحياؤه. متأكد؟` })] : []),
    ...(s.length > 1 ? [B('list', 'اختر مشرفاً آخر', 'open')] : []), ...callW,
    B('close', 'أغلق الطلب واعتذر للعميل', 'post', { color: 'red', confirm: 'إغلاق الطلب وإبلاغ العميل بالاعتذار؟' })];
}
function choices(r, c, lvl, fx) {
  if (lvl === 'shop') return { kind: 'pick', title: 'فنيو محلك', items: team(r, c).map((x) => ({ id: x.id, name: x.name, sub: x.online ? 'متصل الآن' : 'غير متصل' })) };
  if (lvl === 'supervisor') return { kind: 'shop', title: 'محلات قريبة لها فنيون', items: shops(r, c).map((x) => ({ id: x.id, name: x.name, sub: [x.km != null ? `${x.km} كم` : null, `${x.online} متصل من ${x.workers}`].filter(Boolean).join(' · ') })) };
  if (lvl === 'owner') return { kind: 'sup', title: 'المشرفون الآخرون', items: supervisors(r, c, fx).map((x) => ({ id: x.id, name: x.name, sub: [x.km != null ? `${x.km} كم` : null, x.areas.join('، ')].filter(Boolean).join(' · ') })) };
  return null;
}

function tokenFor(c, uid, lvl) {
  let t = Object.keys(c.tokens).find((k) => c.tokens[k].uid === uid && c.tokens[k].lvl === lvl && !c.tokens[k].dead);
  if (!t) { t = tok(); c.tokens[t] = { uid, lvl }; }
  return t;
}
function send(r, c, lvl, fx) {
  const ids = to(r, c, lvl, fx);
  for (const uid of ids) {
    const t = tokenFor(c, uid, lvl);
    const btns = buttons(r, c, lvl, fx);
    fx.send(uid, { title: '⚠️ ' + TITLE[lvl], body: why(r, c.reason, lvl), data: { type: 'chase', id: r.id, t, lvl, btns: JSON.stringify(btns.map((b) => ({ id: b.id, label: b.label, kind: b.kind, arg: b.arg || '', phone: b.phone || '', color: b.color || '' }))) }, fullScreen: true, silent: !LOUD[lvl], urgent: true, category: 'CHASE_' + lvl.toUpperCase(), timeSensitive: true, tag: 'chase-' + r.id });
  }
  if (lvl === 'shop' && fx.shopWeb && !isLab(r)) { const p = P(c.partnerId); if (p) fx.shopWeb(p, TITLE.shop, why(r, c.reason, 'shop')); }
  return ids.length;
}

// ينقل الملاحقة لدرجة (أو أول درجة بعدها لها من يستقبل) ويبدأ مهلتها
function goTo(r, c, lvl, fx, now, note) {
  let i = ORDER.indexOf(lvl);
  if (lvl === 'open' && !c.subs) c.subs = isLab(r) ? [] : fx.subs ? fx.subs(r) : [];   // التجريبي: فني واحد، فتنتقل للمحل مباشرة   // أقرب الفنيين المتاحين من أي محل (بلا حد للمسافة)
  while (i < ORDER.length - 1 && !to(r, c, ORDER[i], fx).length) i++;
  const L = ORDER[i];
  // من كان في درجة أدنى من المحل/المشرف المستبدَل لم يعد مسؤولاً: تُبطل رموزه
  c.level = L; c.levelAt = now; c.pings = { at: now, n: 1 };
  send(r, c, L, fx);
  fx.event(r, 'chase', note || `انتقلت الملاحقة إلى ${LVL_AR[L]}`, curBy || undefined);   // ضغطة صاحب الدرجة: بطاقة باسمه
  if (L !== 'worker' && !c.custTold) { c.custTold = now; fx.customer(r, 'نتابع مع الفني', 'تأخر الفني قليلاً، ونحن نتابعه الآن لنوصله إليك أو نرسل غيره'); }
  return L;
}

// يُستدعى كل 30 ثانية
function tick(fx, now = Date.now()) {
  if (!on()) return 0;
  let changed = 0;
  for (const r of Object.values(d().requests)) {
    if ((r.test || r.internal) && !isLab(r)) continue;
    let c = r.chase && !r.chase.closedAt ? r.chase : null;
    const rs = reason(r, now);
    if (c && !rs) { close(r, 'resolved', fx, now, ['assigned', 'enroute'].includes(r.status) ? 'تحرّك الفني' : 'تقدّم الطلب'); changed++; continue; }
    if (!rs) continue;
    if (!c) {
      if ((r.chaseQuietUntil || 0) > now) continue;
      const w = W(r.assignedWorkerId);
      c = r.chase = { id: tok().slice(0, 8), startedAt: now, reason: rs, partnerId: w.partnerId || null, tokens: {}, steps: [], triedShops: [] };
      c.reason = rs;
      goTo(r, c, 'worker', fx, now, `بدأت ملاحقة ${w.name || 'الفني'}: ${why(r, rs, 'shop')}`);
      changed++; continue;
    }
    c.reason = rs;
    const el = now - c.levelAt;
    if (c.level !== 'owner' && el >= minsOf(r, c.level) * MIN) { goTo(r, c, ORDER[ORDER.indexOf(c.level) + 1], fx, now, `لم يتصرف ${LVL_AR[c.level]} خلال ${minsOf(r, c.level)} دقائق، فانتقلت الملاحقة`); changed++; continue; }
    if (EVERY[c.level] && now - c.pings.at >= EVERY[c.level] * MIN && c.pings.n < 5) { c.pings = { at: now, n: c.pings.n + 1 }; send(r, c, c.level, fx); changed++; }
  }
  if (changed) store.save();
  return changed;
}

function close(r, outcome, fx, now = Date.now(), text) {
  const c = r.chase; if (!c || c.closedAt) return;
  c.closedAt = now; c.outcome = outcome;
  r.chases = [...(r.chases || []), { id: c.id, startedAt: c.startedAt, closedAt: now, outcome, level: c.level, steps: c.steps, reason: c.reason && c.reason.kind }].slice(-10);
  if (text) fx.event(r, 'chase-end', `انتهت الملاحقة: ${text}`);
  const seen = new Set();
  for (const k of Object.keys(c.tokens)) { const u = c.tokens[k].uid; if (!seen.has(u)) { seen.add(u); fx.dismiss && fx.dismiss(u, r.id); } }
}

function byToken(t) {
  for (const r of Object.values(d().requests)) { const c = r.chase; if (c && !c.closedAt && c.tokens && c.tokens[t] && !c.tokens[t].dead) return { r, c, who: c.tokens[t] }; }
  return null;
}

// تنفيذ زر. من في درجة أدنى من الحالية يبقى قادراً على الحل (الفني يتحرك، المحل يرسل فنياً) ما دام مسؤولاً
let curBy = null;   // من ضغط زر الملاحقة الآن (يُكتب في حدث الطلب)
async function act(t, a, arg, fx) {
  try { return await act0(t, a, arg, fx); } finally { curBy = null; }
}
async function act0(t, a, arg, fx) {
  const f = byToken(String(t || '')); if (!f) return { error: 'انتهت هذه الملاحقة: المشكلة حُلّت أو انتقلت لغيرك', gone: true };
  const { r, c, who } = f; const now = Date.now(); const lvl = who.lvl;
  if (!to(r, c, lvl, fx).includes(who.uid)) return { error: 'لم يعد هذا الطلب بيدك', gone: true };
  const allowed = new Set([...buttons(r, c, lvl, fx).filter((b) => b.kind === 'post').map((b) => b.id), ...(lvl === 'shop' ? ['pick'] : lvl === 'supervisor' ? ['shop'] : lvl === 'owner' ? ['sup'] : [])]);
  if (!allowed.has(a)) return { error: 'هذا الزر ليس لك' };
  const w = W(r.assignedWorkerId); const wn = w.name || 'الفني';
  const step = (extra) => c.steps.push({ at: now, lvl, a, ...extra });
  { const u = d().users[who.uid] || {}; curBy = { side: { worker: 't', open: 't', shop: 's', supervisor: 'a', owner: 'm' }[lvl] || 'm', name: u.name || LVL_AR[lvl], role: LVL_AR[lvl] }; }
  switch (a) {
    case 'enroute': {
      const e = fx.setStatus(r, 'enroute'); if (e) return { error: e };
      const q = Math.max(15, r.etaMin || 15) * MIN; r.chaseQuietUntil = now + q; r.promiseAt = now + q; step();
      close(r, 'worker', fx, now, `${wn} ضغط «في الطريق»`); store.save(); return { ok: true, msg: 'سجّلنا أنك في الطريق وأبلغنا العميل' };
    }
    case 'late15':
      r.promiseAt = now + 15 * MIN; r.chaseQuietUntil = now + 15 * MIN; step();
      fx.customer(r, 'الفني سيتأخر قليلاً', `${wn} يصلك خلال 15 دقيقة`);
      close(r, 'worker', fx, now, `${wn} طلب 15 دقيقة إضافية`); store.save(); return { ok: true, msg: 'أبلغنا العميل: تصل خلال 15 دقيقة' };
    case 'cant':
      step(); goTo(r, c, 'open', fx, now, `${wn} اعتذر، فعُرض الطلب على أقرب الفنيين`); store.save();
      return { ok: true, msg: 'عرضنا الطلب على فني بديل' };
    case 'take': {   // أول فني يقبل يُسند إليه الطلب بلا إذن المحل
      const nw = Object.values(d().workers).find((x) => x.userId === who.uid && (c.subs || []).includes(x.id));
      if (!nw) return { error: 'لم يعد هذا العرض لك', gone: true };
      step({ arg: nw.id }); close(r, 'open', fx, now, `قبل ${nw.name} الطلب بديلاً عن ${wn}`);
      const e = fx.assignTo(r, nw, 'النظام (أول فني قبل)'); if (e) return { error: e };
      return { ok: true, msg: 'أُسند إليك الطلب: توجّه للعميل الآن' };
    }
    case 'skip': {
      const nw = Object.values(d().workers).find((x) => x.userId === who.uid);
      c.skipped = [...(c.skipped || []), nw && nw.id].filter(Boolean); c.tokens[t].dead = true; step();
      if (!to(r, c, 'open', fx).length) goTo(r, c, 'shop', fx, now, 'اعتذر الفنيون القريبون، فانتقلت الملاحقة للمحل');
      store.save(); return { ok: true, msg: 'شكراً، أُبلغنا' };
    }
    case 'pick': {
      const nw = team(r, c).find((x) => x.id === String(arg || '')); if (!nw) return { error: 'اختر فنياً موثّقاً من محلك' };
      step({ arg: nw.id }); close(r, 'shop', fx, now, `أرسل المحل ${nw.name} بدل ${wn}`);
      const e = fx.assignTo(r, d().workers[nw.id], LVL_AR[lvl]); if (e) return { error: e };
      return { ok: true, msg: `أُرسل ${nw.name} للعميل` };
    }
    case 'none':
      step(); goTo(r, c, lvl === 'shop' ? 'supervisor' : 'owner', fx, now, lvl === 'shop' ? 'المحل ليس عنده فني، فانتقلت الملاحقة للمشرف' : 'المشرف لم يجد محلاً، فانتقلت الملاحقة للمالك'); store.save();
      return { ok: true, msg: lvl === 'shop' ? 'أبلغنا المشرف ليرسله لمحل آخر' : 'رفعناه للمالك' };
    case 'shop': {
      const np = shops(r, c).find((x) => x.id === String(arg || '')); if (!np) return { error: 'اختر محلاً نشطاً له فني موثّق' };
      step({ arg: np.id });
      for (const k of Object.keys(c.tokens)) if (c.tokens[k].lvl === 'shop') c.tokens[k].dead = true;   // المحل السابق لم يعد مسؤولاً
      c.triedShops = [...(c.triedShops || []), c.partnerId].filter(Boolean); c.partnerId = np.id;
      const L = goTo(r, c, 'shop', fx, now, `حوّل ${LVL_AR[lvl]} الطلب إلى محل ${np.name}`); store.save();
      return { ok: true, msg: L === 'shop' ? `أُرسل الطلب إلى ${np.name} ليختار فنياً` : `${np.name} بلا حساب في التطبيق، فانتقل الطلب لـ${LVL_AR[L]}` };
    }
    case 'sup': {
      const ns = supervisors(r, c, fx).find((x) => x.id === String(arg || '')); if (!ns) return { error: 'اختر مشرف مناطق قائماً' };
      step({ arg: ns.id });
      const old = to(r, c, 'supervisor', fx);
      const moved = fx.replaceSupervisors(old, ns.id, r);   // المشرف الجديد يحلّ محل السابق في كل الطلبات
      for (const k of Object.keys(c.tokens)) if (c.tokens[k].lvl === 'supervisor') c.tokens[k].dead = true;
      const nu = fx.userByEmail((Object.entries(d().staff || {}).find(([h]) => h.startsWith(ns.id)) || [, {}])[1].email);
      c.supUsers = nu ? [nu.id] : [];
      goTo(r, c, 'supervisor', fx, now, `سلّم المالك المسؤولية إلى ${ns.name}${moved ? ` (نُقل إليه ${moved.shops} محلاً و${moved.districts} حياً)` : ''}`); store.save();
      return { ok: true, msg: `صار ${ns.name} المشرف المسؤول، ووصله الطلب الآن` };
    }
    case 'close':
      step(); close(r, lvl, fx, now, `${LVL_AR[lvl]} أغلق الطلب`); fx.closeReq(r, LVL_AR[lvl], curBy); return { ok: true, msg: 'أُغلق الطلب وأُبلغ العميل بالاعتذار' };
  }
  return { error: 'زر غير معروف' };
}

// ما ينتظر هذا المستخدم الآن (شاشة الملاحقة داخل التطبيق): أعلى درجة له ما زال مسؤولاً فيها
function mine(uid, fx) {
  const out = [];
  for (const r of Object.values(d().requests)) {
    const c = r.chase; if (!c || c.closedAt || !c.tokens) continue;
    const mineT = Object.entries(c.tokens).filter(([, x]) => x.uid === uid && !x.dead && to(r, c, x.lvl, fx).includes(uid));
    if (!mineT.length) continue;
    const [t, x] = mineT.sort((a, b) => ORDER.indexOf(b[1].lvl) - ORDER.indexOf(a[1].lvl))[0];
    out.push({ id: r.id, t, lvl: x.lvl, level: c.level, levelName: LVL_AR[c.level], title: TITLE[x.lvl], body: why(r, c.reason, x.lvl), loud: !!LOUD[x.lvl], since: c.startedAt, levelAt: c.levelAt, levelMins: minsOf(r, c.level), btns: buttons(r, c, x.lvl, fx), choices: choices(r, c, x.lvl, fx) });
  }
  return out;
}

// حالة الملاحقة لبطاقة التنبيه
const status = (r) => (r.chase && !r.chase.closedAt ? { level: r.chase.level, levelName: LVL_AR[r.chase.level], since: r.chase.startedAt } : null);

module.exports = { tick, act, mine, reason, close, status, ORDER, MINS, LVL_AR, isLab };
