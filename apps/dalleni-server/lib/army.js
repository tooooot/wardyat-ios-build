// شجرة «فريقي» (أمر المالك 2026-12-12): الداعي يرى جيشه كله في مكوّن واحد: شجرة، قائمة، خريطة.
// المالك ← مشرفون ← محلات ← فنيون، ومعهم الدعوات المعلّقة (رمادي/أصفر) حتى ينضموا فيتلوّنوا.
// المصدر: staff/shops/partners/workers/invites كما هي، بلا جداول جديدة. القراءة فقط.
const store = require('./store');
const d = () => store.data();
const H = 3600e3;
const hrs = (t) => (t ? Math.max(0, (Date.now() - t) / H) : 0);
const sid = (h) => String(h).slice(0, 10);

// حالة العقدة: linked أخضر، setup/opened أصفر، sent/new رمادي، stalled أحمر (توقّف طويل)
const STALL = { new: 24, sent: 24, opened: 48, setup: 72 };
let MARK = '/api/admin/invites';   // مسار تسجيل «أُرسلت» (للمحل: مساره الخاص)
function inviteNode(inv) {
  const net = require('./network'); const v = net.view(inv);
  const t0 = inv.boundAt || inv.openedAt || inv.sentAt || inv.createdAt;
  let status = v.status; if (status !== 'linked' && hrs(t0) >= (STALL[status] || 48)) status = 'stalled';
  return { ref: { role: inv.type, id: inv.id }, id: 'i:' + inv.id, inviteId: inv.id, kind: inv.type, name: inv.name, phone: inv.phone, status, since: t0, pending: true, link: v.link, wa: v.wa, videoWa: v.videoWa, tasksWa: v.tasksWa, stg: v.stg, mark: `${MARK}/${inv.id}/sent`, kids: [] };
}
// المسجَّل فعلاً = له حساب دخول: متصل الآن (أخضر ساطع) / نشيط ظهر خلال 7 أيام (أخضر) / غير نشيط (برتقالي) / بلا جهاز لم يدخل التطبيق قط (أحمر منقّط: يحتاج ملاحقة أو صرف نظر)
const ACTIVE_D = 7;
const REG = new Set(['online', 'active', 'idle']);
function life(rec, user) {
  const seen = Math.max((user && user.seenAt) || 0, (rec && rec.lastSeen) || 0);
  if (!user && !seen) return { status: 'nodevice', seen: null };
  if (rec && rec.online && Date.now() - seen < 10 * 60e3) return { status: 'online', seen };
  if (seen && Date.now() - seen < ACTIVE_D * 86400e3) return { status: 'active', seen };
  return { status: 'idle', seen: seen || null };
}
const nodeLife = (u, rec, ok) => { if (!ok) return { status: 'setup' }; const l = life(rec, u); return { status: l.status, seen: l.seen }; };
const userOf = (uid) => (uid && (d().users || {})[uid]) || null;
/** آخر دعوة له بنفس الرقم والنوع (لإعادة إرسال نفسها لا إنشاء جديدة) */
function inviteFor(role, phone) {
  if (!phone) return null; const net = require('./network');
  return Object.values(net.invites()).filter((i) => i.type === role && i.phone === phone).sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
function chaseOf(role, phone) {
  const inv = inviteFor(role, phone); if (!inv) return null; const v = require('./network').view(inv);
  return { inviteId: inv.id, link: v.link, wa: v.wa, videoWa: v.videoWa, tasksWa: v.tasksWa, stg: v.stg, sentAt: inv.sentAt || null, openedAt: inv.openedAt || null, count: Object.keys(inv.msgs || {}).length + (inv.sentAt ? 1 : 0) };
}
const stamp = (n) => {
  n.count = n.kids.reduce((a, k) => a + 1 + (k.count || 0), 0);
  n.linked = n.kids.reduce((a, k) => a + (REG.has(k.status) ? 1 : 0) + (k.linked || 0), 0);
  n.online = n.kids.reduce((a, k) => a + (k.status === 'online' ? 1 : 0) + (k.onlineN || 0), 0); n.onlineN = n.online;
  return n;
};

function build(viewer) {
  MARK = '/api/admin/invites';
  const D = d(); const lab = !!viewer.lab; const net = require('./network');
  const invs = Object.values(net.invites()).filter((i) => !i.doneAt && lab === /\(تجربة\)/.test(i.name));
  const workersOf = (partnerId) => Object.values(D.workers || {}).filter((w) => w.partnerId === partnerId && !!w.test === lab && !w.partnerRemoved && (w.userId || w.claimed || w.verified));
  const workerNode = (w) => ({ ref: { role: 'worker', id: w.id }, id: 'w:' + w.id, kind: 'worker', name: w.name, phone: w.phone, ...nodeLife(w.userId ? userOf(w.userId) : null, w, w.verified), online: !!w.online, lat: w.lat, lng: w.lng, since: w.partnerSince, kids: [] });
  const shopNode = (s) => {
    const pt = Object.values(D.partners || {}).find((p) => p.shopId === s.id && p.status === 'active');
    const n = { ref: pt && { role: 'shop', id: pt.id }, id: 's:' + s.id, kind: 'shop', name: s.name, phone: s.phone, ...(pt ? nodeLife(userOf(pt.userId || s.userId), pt, true) : { status: 'setup' }), lat: s.lat, lng: s.lng, partnerId: pt && pt.id, kids: [] };
    if (pt) { n.kids.push(...workersOf(pt.id).map(workerNode)); n.kids.push(...invs.filter((i) => i.type === 'worker' && (i.shopPartnerId === pt.id || (i.by && i.by.type === 'shop' && i.by.id === pt.id))).map(inviteNode)); }
    return stamp(n);
  };
  const supNode = ([h, s]) => {
    const id = sid(h); const n = { ref: { role: 'supervisor', id }, id: 'a:' + id, kind: 'supervisor', name: s.name, phone: s.phone, ...nodeLife(userOf(s.userId) || (s.email && Object.values(D.users || {}).find((u) => u.email === s.email)), s, true), kids: [] };
    n.kids.push(...Object.values(D.shops || {}).filter((x) => x.supervisorId === id && !!x.test === lab && isMember(x)).map(shopNode));
    n.kids.push(...invs.filter((i) => i.type === 'shop' && i.by && i.by.type === 'supervisor' && i.by.id === id).map(inviteNode));
    return stamp(n);
  };
  // مسجَّل فعلاً: له شريك فعّال (دخل التطبيق بدعوته أو تسجيله)، لا المحلات المسحوبة من الخرائط ولا من لم يُدعَ
  const partnerOf = (s) => Object.values(D.partners || {}).find((p) => p.shopId === s.id && ['active', 'suspended', 'unapproved'].includes(p.status));
  const isMember = (s) => !!partnerOf(s);
  const staff = Object.entries(D.staff || {}).filter(([, s]) => s.role === 'area' && !s.suspended && !!s.test === lab);
  if (viewer.role === 'owner') {
    const root = { id: 'root', kind: 'owner', name: viewer.name || 'المالك', status: 'linked', kids: [] };
    root.kids.push(...staff.map(supNode));
    const noSup = Object.values(D.shops || {}).filter((x) => !x.supervisorId && !!x.test === lab && isMember(x));
    root.kids.push(...noSup.map(shopNode));
    root.kids.push(...invs.filter((i) => i.by && i.by.type === 'owner' && ['supervisor', 'shop', 'worker'].includes(i.type)).map(inviteNode));
    return decorate(stamp(root));
  }
  if (viewer.role === 'area') {
    const mine = staff.find(([, s]) => s.name === viewer.name);
    if (!mine) return stamp({ id: 'root', kind: 'supervisor', name: viewer.name, status: 'linked', kids: [] });
    return decorate(supNode(mine));
  }
  return null;
}

/** المحل: فنيوه ودعواته فقط */
/** من سُجّل بلا جهاز: تُرفق دعوته القائمة (لإعادة إرسالها نفسها) فلا تُنشأ ثانية */
function decorate(n) {
  if (n.status === 'nodevice' && n.ref) n.chase = chaseOf(n.kind === 'shop' ? 'shop' : n.kind, n.phone);
  (n.kids || []).forEach(decorate); return n;
}
function buildShop(pt) {
  MARK = `/api/partner/${pt.token}/invites`;
  const D = d(); const net = require('./network'); const lab = !!pt.test;
  const root = { id: 'root', kind: 'shop', name: pt.name, status: 'linked', kids: [] };
  root.kids.push(...Object.values(D.workers || {}).filter((w) => w.partnerId === pt.id && !w.partnerRemoved && (w.userId || w.claimed || w.verified)).map((w) => ({ ref: { role: 'worker', id: w.id }, id: 'w:' + w.id, kind: 'worker', name: w.name, phone: w.phone, ...nodeLife(userOf(w.userId), w, w.verified), online: !!w.online, lat: w.lat, lng: w.lng, since: w.partnerSince, kids: [] })));
  root.kids.push(...Object.values(net.invites()).filter((i) => !i.doneAt && i.type === 'worker' && (i.shopPartnerId === pt.id || (i.by && i.by.type === 'shop' && i.by.id === pt.id)) && (/\(تجربة\)/.test(i.name) === lab)).map(inviteNode));
  return decorate(stamp(root));
}

/** أعلى الشجرة: عدّاد الجيش، وآخر من دُعي، واقتراح واحد */
function summary(root) {
  const flat = []; (function walk(n) { for (const k of n.kids || []) { flat.push(k); walk(k); } })(root);
  const pend = flat.filter((n) => n.pending); const by = (st) => flat.filter((n) => !n.pending && n.status === st).length;
  const onlineN = by('online'), active = by('active'), idle = by('idle'), nodevice = by('nodevice'); const linked = onlineN + active + idle;
  const week = pend.concat(flat).filter((n) => (n.since || 0) > Date.now() - 7 * 24 * H).length;
  const last = pend.sort((a, b) => (b.since || 0) - (a.since || 0))[0] || null;
  const stalled = pend.filter((n) => n.status === 'stalled').sort((a, b) => (a.since || 0) - (b.since || 0))[0] || null;
  const nx = stalled && stalled.stg && stalled.stg.next; const days = stalled ? Math.floor(hrs(stalled.since) / 24) : 0;
  const tip = stalled ? { text: nx ? `${stalled.name}: أرسل ${nx.label} (${days >= 1 ? 'مضى ' + days + ' يوم' : 'تأخّر'})` : `${stalled.name}: ${(stalled.stg && stalled.stg.wait) || 'تأخّر'}، ذكّره (${days >= 1 ? 'مضى ' + days + ' يوم' : 'تأخّر'})`, id: stalled.id } : null;
  const ghost = flat.find((n) => !n.pending && n.status === 'nodevice');
  const tip2 = tip || (ghost ? { text: `${ghost.name}: في الفريق بلا جهاز. ${ghost.chase ? 'أعد إرسال دعوته نفسها' : 'أرسل له دعوة'} أو اصرف النظر`, id: ghost.id } : null);
  return { total: flat.length, linked, online: onlineN, active, idle, nodevice, pending: pend.length, week, last: last && { id: last.id, name: last.name, status: last.status, kind: last.kind }, tip: tip2 };
}

/** تفاصيل شخص بإثباتات تسجيله: حسابه وجهازه ورابطه ومراحل دعوته وصورته (للمالك والمشرف) */
function detail(role, id) {
  const D = d(); const net = require('./network'); const out = { role, facts: [], timeline: [] };
  const ago = (t) => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : null);
  const add = (k, v) => { if (v != null && v !== '') out.facts.push({ k, v: String(v) }); };
  let rec = null; let phone = null; let uid = null; let inv = null;
  if (role === 'worker') { rec = (D.workers || {})[id]; if (rec) { out.photo = rec.photo || null; phone = rec.phone; uid = rec.userId; add('المهنة', rec.craft); add('الأعمال المنجزة', rec.jobs || 0); add('التقييم', rec.rating ? `${rec.rating} (${rec.ratingCount || 0})` : null); add('موثّق', rec.verified ? 'نعم' : 'لا'); add('متصل الآن', rec.online ? 'نعم' : 'لا'); add('آخر ظهور', ago(rec.lastSeen)); add('انضم للفريق', ago(rec.partnerSince)); } }
  else if (role === 'shop') { const pt = (D.partners || {})[id]; rec = pt; if (pt) { const sh = (D.shops || {})[pt.shopId] || {}; phone = pt.phone || sh.phone; uid = pt.userId || sh.userId; add('اسم المحل', pt.name); add('الحرفة', sh.craft); add('الحالة', pt.status); add('الفنيون', Object.values(D.workers || {}).filter((w) => w.partnerId === pt.id && !w.partnerRemoved).length); add('الموقع', sh.lat != null ? `${sh.lat}, ${sh.lng}` : null); } }
  else if (role === 'supervisor') { const e = Object.entries(D.staff || {}).find(([h]) => h.startsWith(id)); rec = e && e[1]; if (rec) { phone = rec.phone; add('البريد', rec.email); add('انضم', ago(rec.at)); add('الأحياء', (rec.districts || []).length); add('المحلات', Object.values(D.shops || {}).filter((x) => x.supervisorId === id).length); } }
  else if (['shop', 'worker', 'supervisor', 'est'].includes(role) || true) { inv = net.invites()[id] || null; }
  if (!inv) inv = Object.values(net.invites()).filter((i) => i.type === role && phone && i.phone === phone).sort((a, b) => b.createdAt - a.createdAt)[0] || net.invites()[id] || null;
  const u = uid && (D.users || {})[uid];
  if (u) { add('حساب الدخول', u.email || u.phone); add('طريقة الدخول', ((u.identities || [])[0] || {}).provider || (u.email ? 'بريد' : null)); add('آخر نشاط بالحساب', ago(u.seenAt)); }
  if (inv) {
    const v = net.view(inv); const pr = net.proof(inv);
    out.link = v.link; out.stg = v.stg; out.pending = !inv.doneAt;
    add('الرابط', v.link); add('اللغة', v.lang);
    if (pr) add('إثبات الجهاز', pr.text);
    const ev = (inv.evidence || []).filter((e) => e.ua).slice(-2).map((e) => e.ua).filter(Boolean); if (ev.length) add('الجهاز', ev[ev.length - 1]);
    const T = [['أُنشئت الدعوة', inv.createdAt], ['أُرسلت رسالة التعريف', inv.sentAt], ['أُرسل الفيديو التعريفي', (inv.msgs || {}).video], ['فتح الرابط', inv.openedAt], ['سجّل بالرابط', inv.boundAt], ['أُرسل فيديو المهام', (inv.msgs || {}).tasks], ['اكتمل الانضمام', inv.doneAt]];
    out.timeline = T.filter((x) => x[1]).map((x) => ({ t: x[0], at: ago(x[1]) }));
    out.name = inv.name; phone = phone || inv.phone;
  }
  out.name = out.name || (rec && rec.name) || null; out.phone = phone || null;
  out.registered = !!(u || (inv && inv.boundAt));
  const lf = life(rec, u); out.life = lf.status; out.seen = lf.seen ? ago(lf.seen) : null;
  if (!u) { out.chase = chaseOf(role, phone); }
  add('آخر ظهور', out.seen);
  return out;
}

module.exports = { build, buildShop, summary, detail };
