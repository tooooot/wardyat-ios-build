// شبكة الربط: المدير ← مشرف المنطقة ← المحل ← العامل ← المؤسسة (صاحبة إقامته).
// الإضافة بالاسم والجوال فقط، ثم رسالة واتساب يرسلها المُضيف بيده فيها رابط شخصي (/l/<token>).
// الربط: يفتح الرابط ← يدخل بـ Google أو Apple ← يُربط حسابه بمن أضافه. لا رموز ولا بصمة جهاز.
// كل تعثّر يُسجَّل في سجل الربط بتشخيصه، ويظهر للمدير تنبيهاً.
const crypto = require('crypto');
const path = require('path');
const store = require('./store');
const cfg = require('./config');
const partners = require('./partners');
const shoprule = require('./shoprule');

const d = () => store.data();
const now = () => Date.now();
const DAY = 24 * 3600 * 1000;
const TTL = () => Number(process.env.INVITE_DAYS || 14) * DAY;
const sha = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
const crafts = () => cfg.crafts.filter((c) => c.id !== 'other');
const TYPE_AR = { supervisor: 'مشرف منطقة', shop: 'محل', worker: 'فني', est: 'مؤسسة' };
const invites = () => (d().invites = d().invites || {});
const ests = () => (d().establishments = d().establishments || {});
const byToken = (t) => Object.values(invites()).find((x) => x.token === t) || null;
const estByToken = (t) => Object.values(ests()).find((x) => x.token === t) || null;

// ───── سجل الربط
const linklog = () => (d().linklog = d().linklog || []);
function log(kind, inv, extra = {}) {
  const L = linklog();
  const e = { id: store.id('k'), at: now(), kind, level: extra.level || 'error', inviteId: inv ? inv.id : null, type: inv ? inv.type : null, name: inv ? inv.name : null, phone: inv ? inv.phone : null,
    by: inv ? inv.by : null, message: String(extra.message || '').slice(0, 300), step: extra.step || null, ua: String(extra.ua || '').slice(0, 220), resolved: false, count: 1 };
  // تكرار المشكلة نفسها لا يملأ السجل
  const same = L.find((x) => !x.resolved && x.kind === e.kind && x.inviteId === e.inviteId && x.message === e.message);
  if (same) { same.count++; same.at = e.at; if (e.ua) same.ua = e.ua; store.save(); return same; }
  L.push(e); if (L.length > 500) L.splice(0, L.length - 500); store.save(); return e;
}
// يبدأ حين يتعثر من فتح الرابط، وينتهي: بارتباط صاحبه، أو برابط جديد، أو بإزالتك له، أو تلقائياً بعد 7 أيام
const ERROR_DAYS = 7;
const openErrors = () => linklog().filter((x) => !x.resolved && x.level === 'error' && now() - x.at <= ERROR_DAYS * 24 * 3600 * 1000);
function resolve(id) { const e = linklog().find((x) => x.id === id); if (!e) return false; e.resolved = true; e.resolvedAt = now(); store.save(); return true; }

const KIND_AR = { bad_token: 'رابط غير صالح', expired: 'رابط منتهٍ', used: 'رابط استُخدم بحساب آخر', login: 'فشل تسجيل الدخول', email: 'بريد غير موثّق',
  conflict: 'تعارض في الربط', setup: 'تعذّر إكمال البيانات', inapp: 'فُتح داخل متصفح تطبيق', stuck: 'فتح الرابط ولم يكمل', client: 'خطأ في صفحة الربط' };

// ───── المؤسسة
function findOrCreateEst(name, phone) {
  let e = Object.values(ests()).find((x) => x.phone === phone);
  if (!e) { e = { id: store.id('e'), token: store.token(), name: String(name).slice(0, 60), phone, status: 'pending', createdAt: now() }; ests()[e.id] = e; }
  return e;
}
const workersOfEst = (e) => Object.values(d().workers).filter((w) => w.estId === e.id);
// من عُلّق لغياب شرط يرجع حين يكتمل
function restore() {
  let n = 0;
  for (const w of Object.values(d().workers)) if (w.heldForShop && !w.verified && !w.suspendedAt && shoprule.shopOk(w)) { w.verified = true; delete w.heldForShop; n++; }
  if (n) store.save(); return n;
}

// ───── الدعوات
const linkOf = (inv) => `${cfg.baseUrl}/l/${inv.token}`;
function message(inv, fromName) {
  const M = require('./msgs'); const lang = inv.lang && M.LANGS.includes(inv.lang) ? inv.lang : M.inferLang(inv.phone);
  const flat = Number(process.env.SUPERVISOR_FLAT || 2);
  const first = lang === 'ar'
    ? { supervisor: inv.districtName ? `محلكم من محلات ${inv.districtName} المعروفة، ونرشّحكم مشرفاً للحي في «معلم»: تضيفون محلات الحي وتتابعونها، ولكم ${flat} ريال عن كل طلب مكتمل منها.` : M.SUP().ar, shop: `${M.FIRST.shop.ar}\nولكم ${require('./partners').sponsorFlat()} ريال عن كل طلب مدفوع ينجزه فني جلبتموه، و${require('./partners').sponsorFlat() - require('./partners').recruitFlat()} ريال إن جلبه فني آخر وأضفناه لمحلكم.`, worker: M.FIRST.worker.ar, est: M.FIRST.est.ar }[inv.type]
    : { supervisor: M.SUP()[lang], shop: M.FIRST.shop[lang], worker: M.FIRST.worker[lang], est: M.FIRST.est[lang] }[inv.type];
  // أسماء لا يطابقها send_invite في التطبيقات القديمة، فترسل رابط المقطع الجديد بدل الملف القديم المضمّن
  const base = { supervisor: 'sup', shop: 'shop-v2', worker: 'tech-v2', est: 'est' }[inv.type];
  const video = base ? M.videoFor(base, lang, path.join(__dirname, '..', 'public')) : null;
  void video;   // مراحل الدعوة (2026-12-12): الرسالة الأولى تعريف ورابط، والفيديو رسالة ثانية (videoMessage)، وفيديو المهام ثالثة بعد التسجيل (tasksMessage)
  return `${M.W.hello[lang](inv.name)}\n${first}\n${fromName ? `${M.W.from[lang]}: ${fromName}\n` : ''}\n${M.W.link[lang]}:\n${linkOf(inv)}`;
}
const GUIDE = { supervisor: 'guide-sup', shop: 'guide-shop', worker: 'guide-tech', est: 'guide-est' };
const INTRO = { supervisor: 'sup', shop: 'shop-v2', worker: 'tech-v2', est: 'est' };
function videoLine(inv, base, head) {
  const M = require('./msgs'); const lang = inv.lang && M.LANGS.includes(inv.lang) ? inv.lang : M.inferLang(inv.phone);
  const v = base ? M.videoFor(base, lang, path.join(__dirname, '..', 'public')) : null;
  return v ? `${head(lang)}\n${cfg.baseUrl}/v/${v}.mp4` : null;
}
/** الرسالة الثانية: الفيديو التعريفي */
const videoMessage = (inv) => videoLine(inv, INTRO[inv.type], (l) => `${require('./msgs').W.video[l]}:`);
/** الرسالة الثالثة بعد التسجيل: فيديو المهام */
const tasksMessage = (inv) => videoLine(inv, GUIDE[inv.type], () => 'شرح المهام بعد التسجيل:');
const waLink = (inv, text) => (text ? `https://wa.me/${inv.phone}?text=${encodeURIComponent(text)}` : null);
/** مراحل الملاحقة لكل مدعو: 1 رسالة التعريف والرابط، 2 الفيديو التعريفي، 3 ينتظر التسجيل، 4 فيديو المهام، 5 ينتظر الانضمام وبدء العمل، 6 اكتمل */
function stageInfo(inv) {
  const m = inv.msgs || {}; const bound = !!(inv.boundAt || inv.doneAt);
  const n = inv.doneAt ? (m.tasks ? 6 : 4) : !inv.sentAt ? 1 : !m.video && !bound ? 2 : !bound ? 3 : !m.tasks ? 4 : 5;
  const next = { 1: { kind: 'intro', label: 'رسالة التعريف والرابط' }, 2: { kind: 'video', label: 'الفيديو التعريفي' }, 4: { kind: 'tasks', label: 'فيديو المهام' } }[n] || null;
  const wait = { 3: 'ينتظر تسجيله بالرابط', 5: 'ينتظر انضمامه وبدء العمل' }[n] || null;
  return { n, next, wait };
}
/** المُرسِل يختار لغة رسالة دعوته (فتُبنى رسالتها ورابط فيديوها بها) */
function setLang(id, by, lang) {
  const inv = invites()[id]; if (!inv || (by && !sameOwner(inv, by))) return { error: 'غير موجود' };
  if (!require('./msgs').LANGS.includes(lang)) return { error: 'لغة غير معروفة' };
  inv.lang = lang; store.save(); return { ok: true, wa: view(inv).wa, lang };
}
// تعدد الدعوات لرقم واحد (قرار 2026-12-09): الأعلى صلاحية يغلب، والأدنى أو المساوي ينتظر موافقة المالك
const RANK = { owner: 4, supervisor: 3, shop: 2, est: 1, worker: 1 };
function reconcile(inv) {
  // القرار يأخذه البرنامج: الأعلى صلاحية يغلب، وعند التساوي الأقدم. المغلوبة تُلغى وروابطها تُحوَّل للفائزة. المالك يُعلَم فقط
  const group = Object.values(invites()).filter((x) => x.phone === inv.phone && x.expiresAt > now());
  const types = new Set(group.map((x) => x.type)); if (types.size < 2) return null;
  const pri = (x) => [x.boundAt || x.doneAt ? 1 : 0, RANK[x.by.type] || 0, -x.createdAt];
  const best = group.slice().sort((p, q) => { const a = pri(p), b = pri(q); return (b[0] - a[0]) || (b[1] - a[1]) || (b[2] - a[2]); })[0];
  const lost = group.filter((x) => x !== best && x.type !== best.type && !x.boundAt && !x.doneAt);
  for (const o of lost) { o.expiresAt = 0; o.supersededBy = best.id; delete o.hold; }
  if (lost.includes(inv)) { try { require('./problems').crash('دعوة أُلغيت تلقائياً', `${inv.name}: دعوة «${TYPE_AR[inv.type]}» من ${inv.by.name} أُلغيت لأن عنده «${TYPE_AR[best.type]}» أعلى`, 'الشبكة'); } catch (e) {} }
  if (lost.length) store.save();
  return lost.length ? { kept: best.id } : null;
}
/** عند الإقلاع: يسوّي ما تراكم قبل القاعدة */
function settle() { try { require('./convert').repairShops(); } catch (e) { console.error('repairShops', e.message); } try { require('./convert').tidyInvites(); } catch (e) { console.error('tidy', e.message); } try { void 0; } catch (e) { console.error('repairShops', e.message); } try { require('./convert').repair(); } catch (e) { console.error('repair', e.message); } const seen = new Set(); for (const i of Object.values(invites())) if (!seen.has(i.phone)) { seen.add(i.phone); reconcile(i); } }
function view(inv) {
  const status = inv.boundAt ? (inv.doneAt ? 'linked' : 'setup') : inv.openedAt ? 'opened' : inv.sentAt ? 'sent' : 'new';
  const err = openErrors().find((x) => x.inviteId === inv.id);
  const text = message(inv, inv.by.name);
  return { id: inv.id, type: inv.type, typeName: TYPE_AR[inv.type], name: inv.name, phone: inv.phone, status, error: err ? `${KIND_AR[err.kind] || err.kind}: ${err.message}` : null,
    link: linkOf(inv), wa: `https://wa.me/${inv.phone}?text=${encodeURIComponent(text)}`, lang: inv.lang || require('./msgs').inferLang(inv.phone), createdAt: inv.createdAt,
    stg: stageInfo(inv), videoWa: waLink(inv, videoMessage(inv)), tasksWa: waLink(inv, tasksMessage(inv)),
    profile: (() => { const u = inv.userId && d().users[inv.userId]; if (!u) return null; const w = Object.values(d().workers || {}).find((x) => x.userId === u.id);
      return { photo: !!(u.photo || (w && w.photo)), id: !!(u.idStatus || (w && w.idStatus && w.idStatus !== 'none')), vehicle: !!(u.vehicle || (w && w.vehicle)) }; })(),
    live: (() => { const w = inv.userId && Object.values(d().workers || {}).find((x) => x.userId === inv.userId); return w ? { online: !!w.online, rating: w.ratingCount > 0 ? Math.round(w.rating * 10) / 10 : null, jobs: w.jobs || 0 } : null; })() };
}
const sameOwner = (inv, by) => inv.by.type === by.type && inv.by.id === by.id;
// يضيف قائمة (اسم + جوال). الرقم المضاف سابقاً من المُضيف نفسه يُجدَّد رابطه ولا يتكرر
function add(type, items, by, extra, normPhone) {
  if (!TYPE_AR[type]) return { error: 'نوع غير صحيح' };
  const added = []; const failed = [];
  for (const it of (Array.isArray(items) ? items : []).slice(0, 100)) {
    const name = String((it && it.name) || '').trim().slice(0, 60); const phone = normPhone(it && it.phone);
    if (!name || !phone) { failed.push({ name: name || String((it && it.phone) || ''), error: 'اسم أو رقم غير صحيح' }); continue; }
    if (require('./persons').banned(phone)) { failed.push({ name, error: 'محظور: لا تُرسل له دعوة' }); continue; }
    // لا دعوة ثانية لمسجَّل فعلاً ولا لمن دعاه غيرك وما زالت دعوته قائمة: تُذكَّر باسم من دعاه
    const D0 = d();
    const reg = (type === 'worker' && Object.values(D0.workers || {}).find((w) => !w.test && w.phone === phone && w.userId && D0.users[w.userId]))
      || (type === 'shop' && Object.values(D0.partners || {}).find((p) => !p.test && p.phone === phone && p.status === 'active' && p.userId && D0.users[p.userId]));
    if (reg) { failed.push({ name, error: `مسجَّل فعلاً باسم «${reg.name}» ولا حاجة لدعوته` }); continue; }
    const other = Object.values(invites()).find((x) => x.type === type && x.phone === phone && !x.doneAt && !sameOwner(x, by) && x.expiresAt > now());
    if (other) { failed.push({ name, error: `دعاه ${(other.by && other.by.name) || 'غيرك'} قبل ${Math.max(1, Math.round((now() - other.createdAt) / DAY))} يوم وما زالت دعوته قائمة: لاحقه بها` }); continue; }
    let inv = Object.values(invites()).find((x) => x.type === type && x.phone === phone && sameOwner(x, by));
    if (!inv) {
      if (Object.values(invites()).filter((x) => sameOwner(x, by) && now() - x.createdAt < DAY).length >= 200) { failed.push({ name, error: 'بلغت حد الإضافة اليومي' }); continue; }
      inv = { id: store.id('v'), token: store.token(), type, name, phone, by: { type: by.type, id: by.id, name: by.name }, createdAt: now(), ...(extra || {}) }; invites()[inv.id] = inv;
    } else Object.assign(inv, extra || {});
    inv.name = name; inv.expiresAt = now() + TTL(); reconcile(inv); added.push(view(inv));
  }
  store.save();
  return { added, failed };
}
const listBy = (by) => Object.values(invites()).filter((x) => sameOwner(x, by)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300).map(view);
/** تراجع عن علامة «أُرسلت» التي سُجّلت بلا إرسال فعلي. لا يُسمح بعد أن فتح صاحبها الرابط */
function unsent(id, by) { const inv = invites()[id]; if (!inv || (by && !sameOwner(inv, by)) || inv.openedAt || inv.boundAt) return false; delete inv.sentAt; store.save(); return true; }
function sent(id, by, kind) {
  const inv = invites()[id]; if (!inv || (by && !sameOwner(inv, by))) return false;
  if (kind === 'video' || kind === 'tasks') { inv.msgs = { ...(inv.msgs || {}), [kind]: now() }; if (!inv.sentAt) inv.sentAt = now(); } else inv.sentAt = now();
  store.save(); return true;
}
// رابط جديد لدعوة لم تكتمل: يبطل القديم ويفك ما عُلّق عليه
function renew(id) {
  const inv = invites()[id]; if (!inv) return { error: 'الدعوة غير موجودة' };
  if (inv.doneAt) return { error: 'ارتبط صاحبها بالفعل' };
  inv.token = store.token(); inv.expiresAt = now() + TTL();
  delete inv.boundAt; delete inv.userId; delete inv.openedAt; delete inv.setupKey; delete inv.setupAt; delete inv.stuckLogged; delete inv.autoAt;
  for (const x of linklog()) if (x.inviteId === inv.id && !x.resolved) { x.resolved = true; x.resolvedAt = now(); }
  store.save(); return { invite: view(inv) };
}
// دعوة لوحة مؤسسة: يرسلها المدير أو المشرف
function estInvite(e, by) {
  let inv = Object.values(invites()).find((x) => x.type === 'est' && x.estId === e.id);
  if (!inv) { inv = { id: store.id('v'), token: store.token(), type: 'est', name: e.name, phone: e.phone, estId: e.id, by: { type: by.type, id: by.id, name: by.name }, createdAt: now() }; invites()[inv.id] = inv; }
  if (!inv.boundAt) inv.expiresAt = now() + TTL();
  store.save(); return inv;
}

/** بطاقة متابعة مؤسسة الفني في لوحته: مرحلة دعوتها وزر الرابط والفيديو والمتابعة (الدعوة تُنشأ له إن لم تكن) */
function estCard(w) {
  const e = w.estId && ests()[w.estId]; if (!e) return null;
  const inv = estInvite(e, { type: 'worker', id: w.id, name: w.name });
  const v = view(inv); const f = inv.follow || {};
  const state = e.confirmedAt ? 'linked' : v.status;
  const stage = inv.boundAt ? 'setup' : inv.openedAt ? 'opened' : inv.sentAt ? 'sent' : null;
  return { id: inv.id, name: e.name, phone: e.phone, state, inviteId: inv.id, wa: v.wa, lang: v.lang, guideVideo: `v/${require('./msgs').videoFor('guide-est', v.lang, path.join(__dirname, '..', 'public'))}.mp4`, ...(stage && state !== 'linked' ? { stage, since: inv.boundAt || inv.openedAt || inv.sentAt } : {}), reason: f.reason || null, next: f.next || null, log: (f.log || []).slice(-8), candidates: [] };
}

// ───── ربط الدعوة المؤجّل (بعد تثبيت التطبيق)، على طريقة «ثبات»:
// صفحة الدعوة تترك مواصفات الجهاز العامة (بلا عنوان شبكة) في ذاكرة الخادم 30 دقيقة، والتطبيق عند أول دخول يسأل عن دعوة تطابقها
// فيعرض «هل أنت فلان؟» ولا يُسلَّم الرمز إلا بتأكيد المستخدم. لا شيء منها يُكتب على القرص.
const HINT_TTL = 30 * 60e3; const HINTS = []; const hrate = new Map();
const hitRate = (k, n) => { const t = now(); const r = (hrate.get(k) || []).filter((x) => t - x < 600e3); r.push(t); hrate.set(k, r); if (hrate.size > 2000) hrate.clear(); return r.length <= n; };
function cleanFp(f) {
  f = f && typeof f === 'object' ? f : {}; const t = (v, n) => String(v == null ? '' : v).slice(0, n);
  const model = t(f.model, 40).trim(); const k = /^k$/i.test(model);   // كروم الحديث يُخفي الطراز («K») والإصدار: مجهولان لا مختلفان
  return { plat: f.plat === 'android' || f.plat === 'ios' ? f.plat : '', model: k ? '' : model.toLowerCase(), os: k ? '' : t(f.os, 12).split('.')[0], scr: t(f.scr, 20), lang: t(f.lang, 12).slice(0, 2).toLowerCase(), tz: t(f.tz, 40) };
}
const sameFp = (a, b) => !!a.plat && a.plat === b.plat && !!a.scr && a.scr === b.scr && a.lang === b.lang && a.tz === b.tz && (!a.model || !b.model || a.model === b.model) && (!a.os || !b.os || a.os === b.os);
const liveHints = () => { const t = now(); for (let i = HINTS.length - 1; i >= 0; i--) if (t - HINTS[i].t > HINT_TTL) HINTS.splice(i, 1); return HINTS; };
// الحساب الذي رُبط من صفحة الدعوة ولم يُستعمل داخل التطبيق قط: الدور ينتقل إلى الحساب الذي يستعمله صاحبه فعلاً
function unused(userId) {
  const u = (d().users || {})[userId];
  return !u || (!(u.devices || []).length && !Object.values(d().sessions || {}).includes(userId));
}
const open4 = (inv) => !!inv && (!inv.boundAt || (!!inv.userId && (!inv.doneAt || unused(inv.userId))));
function move(inv, user) {
  const old = inv.userId;
  if (inv.type === 'supervisor' && inv.email) { const k = sha('email:' + inv.email); if (((d().staff || {})[k] || {}).invitedBy === inv.by.id) delete d().staff[k]; }
  for (const p of Object.values(d().partners || {})) if (p.userId === old) p.userId = user.id;
  for (const w of Object.values(d().workers || {})) if (w.userId === old) w.userId = user.id;
  for (const e of Object.values(ests())) if (e.userId === old) e.userId = user.id;
  for (const k of ['boundAt', 'doneAt', 'staffId', 'email']) delete inv[k];
  inv.userId = user.id; inv.movedFrom = old; inv.expiresAt = Math.max(inv.expiresAt, now() + 60e3);
}
// أين رأينا التطبيق قبل قليل (أثر مُجزّأ للشبكة + النظام، في الذاكرة يوماً): من يضغط رابطه والتطبيق عنده يُفتح له لا المتجر
const SEEN = new Map();
const sysOf = (ua) => (/iPhone|iPad|iPod/.test(ua || '') ? 'ios' : /Android/.test(ua || '') ? 'android' : '');
function sawApp(ip, ua) { if (!/DalleniApp/.test(ua || '') || !sysOf(ua)) return; SEEN.set(ipH(ip) + sysOf(ua), now()); if (SEEN.size > 5000) SEEN.clear(); }
const appSeen = (ip, ua) => now() - (SEEN.get(ipH(ip) + sysOf(ua)) || 0) < 24 * 3600e3;
function hint(token, fp, ip, route) {
  if (!hitRate('h:' + ip, 30)) return { error: 'محاولات كثيرة' };
  const inv = byToken(String(token || '')); if (!inv || !open4(inv) || inv.expiresAt < now()) return { error: 'دعوة غير صالحة' };
  const f = cleanFp(fp); if (!f.plat) return { error: 'جهاز غير مدعوم' };
  const hs = liveHints(); const old = hs.findIndex((x) => x.token === inv.token && sameFp(x.fp, f)); if (old >= 0) hs.splice(old, 1);
  evid(inv, 'web_fp', { ip, ua: (f.plat || '') + ' ' + (f.model || '') });
  if (route === 'gateway' || route === 'web') { inv.route = route; inv.routeSys = f.plat; inv.routeAt = now(); }   // أي مسار سلكه هذا المدعو: لنعرف أيهما يربط أكثر
  hs.push({ mid: store.id('m'), token: inv.token, fp: f, t: now(), ip: ipH(ip) }); if (hs.length > 500) hs.shift();
  return { ok: true };
}
/** نتيجة كل مسار (بوابة/ويب) لكل نظام خلال 30 يوماً: كم دعوة سلكته وكم ارتبطت. المسار التلقائي يعتمد عليه */
function routeStats(sys) {
  const out = { gateway: { n: 0, bound: 0 }, web: { n: 0, bound: 0 } };
  for (const i of Object.values(invites())) {
    if (!i.route || !out[i.route] || (sys && i.routeSys !== sys) || now() - (i.routeAt || 0) > 30 * DAY) continue;
    out[i.route].n++; if (i.boundAt || i.doneAt) out[i.route].bound++;
  }
  return out;
}
/** هل تعمل البوابة لهذا النظام؟ تتوقف تلقائياً إن ربط الويب أكثر منها بوضوح (بعد 8 تجارب على الأقل لكل منهما) */
function gatewayOk(sys) {
  const st = routeStats(sys); const g = st.gateway, w = st.web;
  if (g.n < 8 || w.n < 8) return true;
  return g.bound / g.n >= 0.6 * (w.bound / w.n);
}
// التطبيق: ما الدعوات التي زار صاحب هذا الجهاز صفحاتها قبل دقائق؟ (أسماء فقط، بلا رمز)
const LASTM = [];   // تشخيص المختبر فقط: آخر مطابقات (مواصفات الجهاز العامة بلا رمز ولا شبكة)
function diag() { return { match: LASTM.slice(-10), hints: liveHints().slice(-10).map((h) => ({ fp: h.fp, age: Math.round((now() - h.t) / 1000) })) }; }
function match(fp, ip) {
  if (!hitRate('m:' + ip, 20)) return { error: 'محاولات كثيرة' };
  const f = cleanFp(fp); const out = []; LASTM.push({ at: now(), fp: f }); if (LASTM.length > 30) LASTM.shift();
  const sure = new Set();
  for (const h of liveHints()) {
    if (!sameFp(h.fp, f)) continue;
    const inv = byToken(h.token); if (!open4(inv)) continue;
    if (!inv.boundAt) evid(inv, 'app_match', { ip, ua: f.plat });
    if (h.ip && h.ip === ipH(ip)) sure.add(h.mid);   // الجهاز نفسه والشبكة نفسها
    if (!out.some((o) => o.name === inv.name && o.type === inv.type)) out.push({ mid: h.mid, name: inv.name, type: inv.type });
  }
  // ربط من صفحة الدعوة ولم يدخل التطبيق بعد: التطبيق يعرض له الدخول بالحساب نفسه بدل شاشة العميل (بلا أسماء)
  const done = liveHints().filter((h) => sameFp(h.fp, f)).map((h) => byToken(h.token)).find((x) => x && x.boundAt && x.userId);
  const u = done && (d().users || {})[done.userId];
  return { matches: out.slice(0, 5), ...(out.length === 1 && sure.has(out[0].mid) ? { auto: out[0].mid } : {}), ...(u ? { bound: String((u.identities || [])[0] || '').split(':')[0] } : {}) };
}
// يستلم الرمز بعد تأكيد المستخدم لاسمه؛ مرة واحدة
function claim(mid, ip) {
  if (!hitRate('c:' + ip, 20)) return { error: 'محاولات كثيرة' };
  const hs = liveHints(); const i = hs.findIndex((x) => x.mid === String(mid || '')); if (i < 0) return { error: 'انتهت المطابقة' };
  const h = hs[i]; hs.splice(i, 1); const inv = byToken(h.token); if (!open4(inv)) return { error: 'الدعوة لم تعد متاحة' };
  return { token: inv.token };
}
const boundUserIds = () => new Set(Object.values(invites()).filter((x) => x.userId).map((x) => x.userId));
// سحب الصلاحية أو حذف الحساب: الدعوات المربوطة بصاحبه تعود «مُرسلة» فيمكن إعادة التجربة بالرابط نفسه
/** دعوات مربوطة بحسابات محذوفة (حُذفت قبل هذا الإصلاح): تعود قابلة للربط */
function releaseOrphans() {
  const us = d().users || {};
  return release((x) => x.userId && !us[x.userId]);
}

function release(match) {
  let n = 0;
  for (const inv of Object.values(invites())) {
    if (!inv.boundAt && !inv.doneAt) continue;
    if (!match(inv)) continue;
    const p = inv.partnerId && (d().partners || {})[inv.partnerId];
    if (p && p.userId && p.userId === inv.userId) delete p.userId;
    for (const k of ['boundAt', 'doneAt', 'userId', 'staffId', 'email', 'setupKey', 'setupAt', 'stuckLogged', 'linkedBy', 'partnerId', 'openedAt', 'autoAt']) delete inv[k];
    inv.expiresAt = now() + TTL();
    inv.sentAt = inv.sentAt || now();
    n++;
  }
  if (n) store.save();
  return n;
}
// المدير يربط حساباً مسجّلاً بدعوة يدوياً (حين لا يكفي التطابق التلقائي)
function linkUser(invId, userId, identityFor) {
  const inv = invites()[invId]; const user = d().users[userId];
  if (!inv || !user) return { error: 'الدعوة أو الحساب غير موجود' };
  if (!candidates(inv).some((c) => c.id === user.id)) return { error: 'هذا الحساب لا يصلح للربط بهذه الدعوة' };
  const r = bind(inv.token, user, { email: user.email, email_verified: user.emailVerified }, { identityFor, ua: 'owner-link' });
  if (r.error) return r;
  r.inv.linkedBy = { at: now(), userId: user.id, how: 'owner' };
  store.save(); return { ok: true, inv: r.inv };
}
// مسجّلون جدد لم يرتبطوا: يختار المدير منهم صاحب الدعوة
// ربط تمّ وينقصه إكمال (موقع المحل أو حرفة الفني): التطبيق يفتح صفحته من نفسه
function pendingFor(userId) {
  const inv = Object.values(invites()).find((i) => i.userId === userId && i.boundAt && !i.doneAt && (i.type === 'shop' || i.type === 'worker') && i.expiresAt > now());
  return inv ? `/l/${inv.token}` : null;
}
function candidates(inv) {
  if (inv.boundAt || inv.doneAt) return [];
  const taken = boundUserIds(); const since = Math.min(inv.sentAt || inv.createdAt, inv.createdAt);
  const cl = inv.claim && d().users[inv.claim.userId];   // من كتب رقمه بنفسه: يتصدّر القائمة ولو سجّل قبل الدعوة
  const claimed = cl && !cl.test && !taken.has(cl.id) ? [{ id: cl.id, name: cl.name || '', email: cl.email || '', at: inv.claim.at, claimed: true }] : [];
  return [...claimed, ...Object.values(d().users || {}).filter((u) => !u.test && u.role === 'customer' && u.createdAt >= since && !taken.has(u.id) && !claimed.some((c) => c.id === u.id))
    .map((u) => ({ id: u.id, name: u.name || '', email: u.email || '', at: u.createdAt }))
    .sort((a, b) => b.at - a.at)].slice(0, 5);
}
/** طلب ربط من المستخدم نفسه برقمه: لا يمنح شيئاً، بل يضعه أول المرشحين عند المالك. الرد واحد سواء وُجدت دعوة أم لا */
const claimRate = new Map();
function claimByPhone(user, phone) {
  const t = now(); const r = (claimRate.get(user.id) || []).filter((x) => t - x < DAY); r.push(t); claimRate.set(user.id, r);
  if (r.length > 5) return { error: 'محاولات كثيرة اليوم. حاول غداً' };
  let n = 0;
  for (const inv of Object.values(invites())) {
    if (inv.phone !== phone || inv.boundAt || inv.doneAt || inv.expiresAt < t) continue;
    inv.claim = { userId: user.id, at: t }; n++;
  }
  if (n) store.save();
  return { ok: true, message: 'وصل طلبك. إن كانت دعوتك مفتوحة بهذا الرقم فسيربطك صاحبها خلال وقت قصير.' };
}

// أدلة الجهاز لكل دعوة: متى فُتحت ومن أي جهاز/شبكة ومن ربطها. لا تحوي بريداً ولا رقماً، والـIP يُخزَّن مجزَّأً.
const ipH = (ip) => ip ? sha('ip:' + ip).slice(0, 8) : '';
function evid(inv, k, o = {}) {
  if (!inv) return; const L = (inv.evidence = inv.evidence || []);
  L.push({ t: now(), k, did: o.did ? String(o.did).slice(0, 40) : '', ip: ipH(o.ip), ua: String(o.ua || '').slice(0, 90), uid: o.uid || '' });
  if (L.length > 20) L.splice(0, L.length - 20); store.save();
}
function proof(inv) {
  const L = (inv && inv.evidence) || []; const b = [...L].reverse().find((e) => e.k === 'bind');
  if (!b) return L.length ? { code: 'opened', text: 'فُتح الرابط ولم يرتبط بعد' } : null;
  const before = L.filter((e) => e.k !== 'bind' && e.t <= b.t);
  if (b.did && before.some((e) => e.did && e.did === b.did)) return { code: 'same', text: '✔ نفس الجهاز: الذي فتح الرابط هو الذي سجّل' };
  const dids = before.filter((e) => e.did);
  if (b.did && dids.length && !dids.some((e) => e.did === b.did)) return { code: 'diff', text: '⚠ فُتح الرابط من جهاز وسُجّل الحساب من جهاز آخر' };
  if (b.ip && before.some((e) => e.ip && e.ip === b.ip)) return { code: 'net', text: '◐ نفس الشبكة فقط (ليس إثباتاً للجهاز)' };
  if (!before.length) return { code: 'direct', text: 'ارتبط دون فتح مسجَّل للرابط (دخل التطبيق ثم ربط)' };
  return { code: 'unknown', text: 'لا دليل جهاز كافٍ' };
}
const INAPP = /FBAN|FBAV|Instagram|Snapchat|TikTok|Line\/|; wv\)|WhatsApp/i;
/** تعريف الدعوة لشاشة الدخول قبل تسجيل الدخول: من دعاك وبأي دور فقط (لا اسم المدعو ولا رقمه). لا يسجّل فتحاً */
function peek(token) {
  const inv = byToken(token);
  if (!inv || (!inv.boundAt && inv.expiresAt < now())) return null;
  const by = String((inv.by && inv.by.name) || '').replace(/\s*\(تجربة\)\s*$/, '').slice(0, 40);
  return by ? { by, typeName: TYPE_AR[inv.type] || '' } : null;
}

function open(token, ua, ev) {
  let inv = byToken(token);
  // رابط دعوة غُلبت بدعوة أعلى لنفس الرقم: يفتح صاحب الرقم دعوة الفائزة بدل صفحة «انتهت الصلاحية» (2026-12-12)
  for (let k = 0; inv && !inv.boundAt && inv.expiresAt < now() && inv.supersededBy && k < 3; k++) { const w = invites()[inv.supersededBy]; if (!w || w === inv) break; inv = w; token = w.token; }
  if (!inv) { log('bad_token', null, { message: 'رابط ربط غير موجود', ua, step: 'open' }); return { error: 'الرابط غير صالح. اطلب رابطاً جديداً ممن أرسله لك.' }; }
  if (!inv.boundAt && inv.expiresAt < now()) { log('expired', inv, { ua, step: 'open', message: 'انتهت صلاحية الرابط' }); return { error: 'انتهت صلاحية الرابط. اطلب رابطاً جديداً ممن أرسله لك.' }; }
  // معاينة الرابط التي ينشئها واتساب المرسِل (UA يبدأ بـWhatsApp/) ليست فتحاً من المرشح
  if (/^(WhatsApp|facebookexternalhit|TelegramBot|Twitterbot)/i.test(ua || '')) return { inv, inapp: false, preview: true };
  if (!inv.openedAt) { inv.openedAt = now(); store.save(); }
  if (ev) evid(inv, ev.k || 'open', { ...ev, ua });
  const inapp = INAPP.test(ua || '');
  if (inapp) log('inapp', inv, { ua, step: 'open', level: 'warn', message: 'قد يمنع Google الدخول من هذا المتصفح' });
  return { inv, inapp };
}

// بعد دخول Google/Apple: يربط الحساب بالدعوة
function bind(token, user, claims, { identityFor, ua, did, ip, app }) {
  const inv = byToken(token);
  if (!inv) { log('bad_token', null, { message: 'رابط غير موجود بعد الدخول', ua, step: 'bind' }); return { error: 'الرابط غير صالح' }; }
  const fail = (kind, msg) => { log(kind, inv, { message: msg, ua, step: 'bind' }); return { error: msg }; };
  // من التطبيق فقط: من يحمل الرابط على الويب لا ينقل دوراً مربوطاً
  if (app && inv.boundAt && inv.userId !== user.id && unused(inv.userId) && !(identityFor && identityFor(String(claims.email || '').toLowerCase()))) move(inv, user);
  if (inv.boundAt && inv.userId !== user.id) return fail('used', 'هذا الرابط مربوط بحساب آخر. ادخل بالحساب نفسه أو اطلب رابطاً جديداً.');
  if (!inv.boundAt && inv.expiresAt < now()) { const cur = inv.supersededBy && invites()[inv.supersededBy]; if (cur && cur.expiresAt > now()) return bind(cur.token, user, claims, { identityFor, ua, did, ip, app }); return fail('expired', 'انتهت صلاحية الرابط'); }
  if (require('./persons').banned(inv.phone) || require('./persons').banned(user.phone)) return fail('banned', require('./persons').BANNED_MSG);
  if (inv.type === 'supervisor') {
    const email = String(claims.email || '').toLowerCase(); const verified = claims.email_verified === true || claims.email_verified === 'true';
    if (!email || !verified) return fail('email', 'يلزم حساب ببريد موثّق');
    const key = sha('email:' + email); const who = identityFor(email);
    // عضو في الفريق فتح رابط غيره: نُعلمه ولا نسجّلها مشكلة في الدعوة
    if (who && !(inv.boundAt && inv.userId === user.id)) return { error: 'هذا الرابط لشخص آخر، وأنت داخل بحساب في فريق معلم. أرسله لصاحبه ولا تفتحه من جوالك.' };
    d().staff = d().staff || {};
    if (!d().staff[key]) d().staff[key] = { name: inv.name, role: 'area', email, at: now(), districts: inv.district ? [inv.district] : [], phone: inv.phone, invitedBy: inv.by.id, ...(inv.test ? { test: true } : {}) };
    inv.staffId = key.slice(0, 10); inv.email = email; inv.doneAt = now();
    try { require('./convert').noShopFor({ phone: inv.phone, email, userId: user.id }); } catch (e) { console.error('noShop', e.message); }
  }
  if (inv.type === 'est') {
    const e = ests()[inv.estId]; if (!e) return fail('conflict', 'المؤسسة غير موجودة');
    if (e.userId && e.userId !== user.id) return fail('used', 'هذه المؤسسة مربوطة بحساب آخر');
    e.userId = user.id; e.confirmedAt = e.confirmedAt || now(); e.status = e.status === 'suspended' ? 'suspended' : 'active'; inv.doneAt = now();
  }
  if (inv.type === 'shop') {
    if (require('./convert').isSupervisor({ phone: inv.phone, email: claims.email })) return fail('conflict', 'هذا الشخص مشرف منطقة، والمشرف لا يملك محلاً: اللوحتان لا تجتمعان');
    const p = Object.values(d().partners || {}).find((x) => x.phone === inv.phone);
    if (p) { if (p.userId && p.userId !== user.id) return fail('used', 'هذا المحل مربوط بحساب آخر'); p.userId = user.id; inv.partnerId = p.id; inv.doneAt = now(); }
  }
  if (inv.type === 'worker') {
    const mine = Object.values(d().workers).find((w) => w.userId === user.id);
    const byPhone = Object.values(d().workers).find((w) => w.phone === inv.phone && !w.test);
    if (mine && byPhone && mine.id !== byPhone.id) return fail('conflict', 'حسابك مربوط بملف فني برقم آخر');
    if (byPhone && byPhone.userId && byPhone.userId !== user.id) return fail('used', 'هذا الرقم مربوط بحساب آخر');
  }
  inv.boundAt = inv.boundAt || now(); inv.userId = user.id; inv.setupKey = store.token(); inv.setupAt = now();
  // ما سبق من أخطاء لهذه الدعوة انحلّ
  for (const x of linklog()) if (x.inviteId === inv.id && !x.resolved) { x.resolved = true; x.resolvedAt = now(); }
  for (const h of HINTS) if (h.token === inv.token) h.t = now();
  evid(inv, 'bind', { did, ip, ua, uid: user.id });
  store.save(); if (inv.type === 'est') restore();
  return { ok: true, inv };
}

const next = (inv) => {
  if (inv.type === 'supervisor') return '/team';
  if (inv.type === 'est') return `/e/${ests()[inv.estId].token}`;
  if (inv.type === 'shop' && inv.doneAt) return `/p/${d().partners[inv.partnerId].token}`;
  return null;   // يحتاج إكمال بيانات
};

// ما يعيده الخادم للتطبيق بعد ربط دعوة: يخدم /api/link/bind ومسار الدخول الموحَّد
function reply(inv) {
  if (!next(inv)) {
    if (inv.doneAt) return { ok: true, type: inv.type, message: 'حسابك مربوط' };
    const est = inv.estId ? ests()[inv.estId] : null;
    // حرفة الفني معروفة من محل الدعوة إن كان بحرفة واحدة: تُتخطّى خطوتها (نقد التسجيل 2026-12-11)
    const ipt = inv.type === 'worker' && inv.shopPartnerId && (d().partners || {})[inv.shopPartnerId]; const ish = ipt && (d().shops || {})[ipt.shopId];
    const icr = ish ? [...new Set((ish.crafts || [ish.craft]).filter(Boolean))] : [];
    return { ok: true, type: inv.type, setup: { token: inv.token, key: inv.setupKey, type: inv.type, name: inv.name, by: inv.by.name, estName: est ? est.name : null, ...(icr.length === 1 ? { crafts: icr } : {}) } };
  }
  return { ok: true, type: inv.type, message: { supervisor: 'صرت مشرف منطقة', shop: 'ارتبط محلك', est: 'ارتبطت مؤسستك' }[inv.type] || 'تم الربط' };
}

// إكمال بيانات المحل (التخصصات والموقع) أو الفني (الحرفة والمؤسسة)
function setup(token, body, normPhone) {
  const inv = byToken(token);
  if (!inv || !inv.setupKey || String(body.key || '') !== inv.setupKey || now() - inv.setupAt > DAY) return { error: 'انتهت الجلسة. افتح رابطك وسجّل الدخول من جديد.' };
  const fail = (msg) => { log('setup', inv, { message: msg, step: 'setup' }); return { error: msg }; };
  const user = d().users[inv.userId]; if (!user) return fail('الحساب غير موجود');
  const lat = Number(body.lat); const lng = Number(body.lng);
  const hasPt = body.lat != null && body.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 15 && lat <= 33 && lng >= 34 && lng <= 56;
  if (inv.type === 'supervisor') {   // المشرف لا يملك محلاً (قرار المالك 2026-12-09): لا نموذج محل، وأي محل مسجّل برقمه أو حسابه يُجمَّد
    try { require('./convert').noShopFor({ phone: inv.phone, email: user.email, userId: user.id }); } catch (e) { console.error('noShop', e.message); }
    return { go: next(inv) };
  }
  if (inv.type === 'shop') {
    if (inv.doneAt) return { go: next(inv) };
    const picked = [...new Set((Array.isArray(body.crafts) ? body.crafts : []).map(String))].filter((c) => crafts().some((x) => x.id === c));
    if (!picked.length) return fail('اختر تخصصاً واحداً على الأقل');
    if (!hasPt) return fail('حدّد موقع المحل على الخريطة');
    const sh = Object.values(d().shops).find((s) => s.phone === inv.phone) || { id: store.id('s'), createdAt: now() };
    Object.assign(sh, { name: inv.name, phone: inv.phone, craft: picked[0], crafts: picked, lat, lng, city: 'manual', source: 'signup', status: 'responsible', userId: user.id, supervisorId: inv.by.type === 'supervisor' ? inv.by.id : sh.supervisorId || null });
    d().shops[sh.id] = sh;
    const p = partners.create({ name: inv.name, phone: inv.phone, type: 'shop', shopId: sh.id, area: inv.by.type === 'supervisor' ? `مشرف: ${inv.by.name}` : '' });
    p.consent = true; p.userId = user.id; if (!user.phone) user.phone = inv.phone;
    inv.partnerId = p.id; inv.doneAt = now(); store.save(); partners.placeWaiting();
    return { go: next(inv) };
  }
  if (inv.type === 'worker') {
    const p = (d().partners || {})[inv.shopPartnerId];
    const noShop = !inv.shopPartnerId && inv.by.type === 'owner';   // دعوة المالك لفني بلا محل: يُسجَّل «بلا محل» حتى تربطه الإدارة
    if (!noShop && (!p || p.status !== 'active')) return fail('المحل الذي أُضفت إليه غير متاح');
    const craft = String(body.craft || ''); if (!crafts().some((c) => c.id === craft)) return fail('اختر حرفتك');
    let e = inv.estId ? ests()[inv.estId] : null;
    if (!e) {
      // المؤسسة لا توقف العمل: تُضاف الآن أو لاحقاً
      const nm = String(body.estName || '').trim().slice(0, 60); const ph = normPhone(body.estPhone);
      if (nm || String(body.estPhone || '').trim()) {
        if (!nm || !ph) return fail('اكتب اسم المؤسسة ورقم جوالها، أو اتركها لوقت لاحق');
        if (ph === inv.phone) return fail('رقم المؤسسة لا يكون رقمك');
        e = findOrCreateEst(nm, ph);
      }
    }
    let w = Object.values(d().workers).find((x) => x.userId === user.id) || Object.values(d().workers).find((x) => x.phone === inv.phone && !x.test);
    const fromShop = inv.by.type === 'shop';
    if (p && w && w.partnerId && w.partnerId !== p.id && !w.partnerRemoved && !w.autoPlaced) return fail('أنت ضمن فريق محل آخر. اطلب منه إزالتك أولاً.');
    if (!w) { const { slugify } = require('./core'); w = { id: store.id('w'), phone: inv.phone, name: inv.name, craft, slug: slugify(inv.name), claimed: false, verified: false, online: false, jobs: 0, rating: 0, ratingCount: 0, createdAt: now() }; d().workers[w.id] = w; }
    Object.assign(w, { craft, claimed: true, userId: user.id, estId: e ? e.id : w.estId || null, ...(p ? { partnerId: p.id, partnerSince: now(), partnerRemoved: null } : {}) });
    delete w.autoPlaced; delete w.estPaused; delete w.suspendedAt; delete w.paused; delete w.convertedAt;
    if (inv.recruitedBy && inv.recruitedBy !== w.id && !w.recruitedBy && !w.jobs) w.recruitedBy = inv.recruitedBy;   // جلبه فني زميل: له حصة من طلباته
    if (inv.recruitedBy && w.recruitedBy === inv.recruitedBy) {   // شكر للجالب: زميله سجّل
      const rc = d().workers[inv.recruitedBy]; const ru = rc && rc.userId && d().users[rc.userId];
      if (ru) { try { require('./push').send(ru, { title: 'سجّل زميلك 🎉', body: `${w.name} انضم إلى فريقك. لك ${require('./partners').recruitFlat()} ريال من كل طلب ينجزه`, data: { type: 'earnings' }, tag: 'recruit' }).catch(() => {}); } catch (e) { console.error('recruit push', e.message); } }
    }
    const sh = p && p.shopId && d().shops[p.shopId];
    if (hasPt) { w.lat = lat; w.lng = lng; } else if (w.lat == null && sh) { w.lat = sh.lat; w.lng = sh.lng; w.approxLocation = true; }
    // أضافه محله: موثّق بكفالته. أضافته مؤسسته: ينتظر قبول المحل
    if (!p) { w.verified = false; w.heldForShop = w.heldForShop || now(); }
    else if (fromShop) { w.vouchedBy = p.id; w.approvedAt = now(); w.verified = true; delete w.heldForShop; w.shopNotified = p.id; }
    else { w.verified = false; delete w.shopNotified; }
    user.role = 'worker'; user.name = user.name || w.name; if (!user.phone) user.phone = inv.phone;
    inv.doneAt = now(); inv.workerId = w.id; store.save();
    if (w.verified && !shoprule.shopOk(w)) { w.verified = false; w.heldForShop = now(); store.save(); }
    return { done: true, waiting: !w.verified ? (!p ? 'بانتظار ربطك بمحل من الإدارة' : fromShop && e ? `بانتظار مؤسسة «${e.name}» أن تفتح لوحتها` : 'بانتظار قبول المحل') : null };
  }
  return fail('لا يحتاج هذا الرابط بيانات إضافية');
}

// دورياً: من فتح رابطه ولم يكمل خلال ساعتين يُسجَّل مرة واحدة
function sweep() {
  for (const inv of Object.values(invites())) {
    if (inv.doneAt || inv.stuckLogged || !inv.openedAt || now() - inv.openedAt < Number(process.env.STUCK_HOURS || 2) * 3600e3 || inv.expiresAt < now()) continue;
    inv.stuckLogged = now(); log('stuck', inv, { step: inv.boundAt ? 'setup' : 'login', message: inv.boundAt ? 'سجّل الدخول ولم يكمل بياناته' : 'فتح الرابط ولم يسجّل الدخول' });
  }
}

// «من أنا في الشبكة»: محل و/أو مؤسسة و/أو مشرف، للمستخدم المسجّل
function whoAmI(user, identityFor) {
  const em = user.emailVerified ? String(user.email || '').toLowerCase() : '';
  const who = em ? identityFor(em) : null;
  const staff = em ? Object.entries(d().staff || {}).find(([, s]) => s.email === em) : null;
  const supId = staff && who && who.role === 'area' ? staff[0].slice(0, 10) : null;
  const p = Object.values(d().partners || {}).find((x) => x.userId === user.id && x.status === 'active');
  if (p && supId) { const sh = p.shopId && d().shops[p.shopId]; if (sh && !sh.supervisorId) { sh.supervisorId = supId; store.save(); } }
  const e = Object.values(ests()).find((x) => x.userId === user.id);
  return { shop: p ? { token: p.token, id: p.id, name: p.name } : null, est: e ? { token: e.token, name: e.name } : null,
    supervisor: supId ? { id: supId, name: who.name, shopLink: `${cfg.baseUrl}/shop?s=${supId}` } : null, owner: !!(who && who.role === 'owner') };
}

function ownShopHint(inv) {
  const sh = inv.shopId && d().shops[inv.shopId];
  return sh ? { shopName: sh.name, crafts: crafts().some((c) => c.id === sh.craft) ? [sh.craft] : [], lat: sh.lat, lng: sh.lng } : {};
}
// ق6: مسار دعوات المدير للمشرفين: فتح، ارتبط، تأخر يومين
const LATE = 2 * 24 * 3600 * 1000;
function supervisorSteps(at = now()) {
  return Object.values(invites()).filter((x) => x.type === 'supervisor' && x.by.type === 'owner').map((x) => {
    const where = x.districtName || '';
    const late = !x.doneAt && (x.openedAt || x.sentAt) && at - (x.openedAt || x.sentAt) > LATE;
    return { inv: x, where, late: !!late, opened: !!x.openedAt && !x.doneAt, linked: !!x.doneAt };
  });
}

// متابعة «أُرسلت ولم ترتبط»: لماذا لم يسجّل، ومتى نعود إليه
const REASONS = ['لم يرد', 'مشغول', 'يبغى شرح', 'غير مقتنع', 'رقم خطأ', 'مشكلة تقنية', 'يحتاج زيارة'];
function followList(by) {
  const rows = Object.values(invites()).filter((x) => sameOwner(x, by) && x.type !== 'est' && !x.doneAt && (x.sentAt || x.openedAt || x.boundAt)).map((x) => {
    const stage = x.boundAt ? 'setup' : x.openedAt ? 'opened' : 'sent';
    const f = x.follow || {};
    return { ...view(x), stage, since: x.boundAt || x.openedAt || x.sentAt, candidates: by && by.type === 'owner' ? candidates(x) : [], reason: f.reason || null, next: f.next || null, log: (f.log || []).slice(-8) };
  });
  // من حان موعده أولاً، ثم الأقدم
  const t = now();
  rows.sort((a, b) => ((a.next && a.next > t) ? 1 : 0) - ((b.next && b.next > t) ? 1 : 0) || a.since - b.since);
  return { items: rows, reasons: REASONS };
}
function followUp(id, by, { reason, nextDays, how }) {
  const inv = invites()[id]; if (!inv || !sameOwner(inv, by)) return { error: 'غير موجود' };
  if (inv.doneAt) return { error: 'ارتبط صاحبها بالفعل' };
  const f = (inv.follow = inv.follow || { log: [] });
  if (how) f.log.push({ at: now(), text: how === 'call' ? 'اتصال' : 'تذكير بالواتساب' });
  else {
    if (!REASONS.includes(reason)) return { error: 'اختر السبب' };
    const days = [1, 3, 7].includes(Number(nextDays)) ? Number(nextDays) : 1;
    f.reason = reason; f.next = now() + days * DAY; f.log.push({ at: now(), text: reason });
  }
  f.log = f.log.slice(-30); store.save(); return { ok: true };
}

// تذكير صامت بملء الشاشة لمن دخل برابط دعوة (مشرف/محل/فني) ولم نذكّره قبل: مرة واحدة فقط لكل دعوة، بعد مدة كافية من أول دخول
const NUDGE_AFTER = 20 * 3600 * 1000;
const NUDGE_TEXT = { supervisor: 'أكمل تسجيلك: أضف محلات حيّك', shop: 'أكمل تسجيلك: أضف أول فني', worker: 'أكمل تسجيلك: أضف صورك وهويتك' };
function dueNudges(at = now()) {
  return Object.values(invites()).filter((x) => NUDGE_TEXT[x.type] && x.userId && x.boundAt && !x.nudgedAt && at - x.boundAt > NUDGE_AFTER);
}
function markNudged(id) { const inv = invites()[id]; if (inv) { inv.nudgedAt = now(); store.save(); } }

module.exports = { reply, peek, diag, routeStats, gatewayOk, reconcile, settle, pendingFor, sawApp, appSeen, unsent, proof, evid, claimByPhone, setLang, estCard, releaseOrphans, release, linkUser, candidates, hint, match, claim, cleanFp, sameFp, followList, followUp, REASONS, ownShopHint, supervisorSteps, renew, whoAmI, add, listBy, sent, view, open, bind, setup, next, sweep, log, resolve, openErrors, linklog, KIND_AR, TYPE_AR, byToken, estByToken, ests, invites, findOrCreateEst, workersOfEst, estInvite, restore, crafts, dueNudges, markNudged, NUDGE_TEXT };
