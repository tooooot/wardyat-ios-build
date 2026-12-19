// «المناطق»: أي حي له مشرف، ومن أكبر محلاته. المدير يعرض الإشراف على أكبرها، والمشرف يدعو محلات حيّه.
// المرشحون من المحلات المحفوظة فقط (لا استدعاء مدفوع لـ Google). المؤرشف بلا اسم لا يُعرض.
const store = require('./store');
const districts = require('./districts');
const relevance = require('./relevance');
const network = require('./network');
const cfg = require('./config');
const { km } = require('./geo');

const d = () => store.data();
const RADIUS = 5; // كم من مركز الحي
const RADIUS_BY = { paint: 8, carpentry: 10 }; // مهنتان قليلتا المحلات: نصف قطر أوسع
const radiusOf = (craft) => RADIUS_BY[craft] || RADIUS;
const usable = (s) => s && !s.stub && s.name && s.lat != null && !s.optedOut && s.status !== 'suspended' && !relevance.unfit(s.name);
const craftName = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || '';

function byDistrict() {
  const list = districts.list(); const out = new Map(list.map((x) => [x.id, []]));
  for (const s of Object.values(d().shops)) {
    if (!usable(s)) continue;
    const dd = districts.nearest(s, radiusOf(s.craft)); if (dd) out.get(dd.id).push(s);
  }
  return out;
}
const supervisorsOf = (id) => Object.values(d().staff || {}).filter((s) => s.role === 'area' && !s.test && (s.districts || []).includes(id)).map((s) => s.name);
// المشرف يرى أحياءه. من لا حي له بعد يرى الكل
function mine(staffId) {
  if (!staffId) return null;
  const h = Object.entries(d().staff || {}).find(([k]) => k.slice(0, 10) === staffId);
  const ids = h && h[1].districts; return ids && ids.length ? new Set(ids) : null;
}
const invitesFor = (type) => Object.values(network.invites()).filter((x) => x.type === type);

// أحياء فيها محل (له صاحب مرتبط أو موافق) بفني موثّق اتصل مرة على الأقل
function liveDistricts() {
  const out = new Set();
  for (const w of Object.values(d().workers)) {
    if (w.test || !w.verified || !w.claimed || !w.lastSeen || w.partnerRemoved) continue;
    const p = w.partnerId && (d().partners || {})[w.partnerId]; const s = p && p.shopId && d().shops[p.shopId];
    if (!p || p.status !== 'active' || !s || s.lat == null) continue;
    const dd = districts.nearest(s, RADIUS); if (dd) out.add(dd.id);
  }
  return out;
}
// طلبات تنتظر فنياً في الحي (بديل غرفة التوسع: الحملة تعرضها فوق قائمة المحلات)
function waitingIn(districtId) {
  const dist = require('./districts'); let gs = []; try { gs = require('./expansion').groups(); } catch (_) {}
  return Object.values(d().requests || {}).filter((r) => !r.test && !r.internal && ['waiting', 'searching', 'open'].includes(r.status) && ((dist.nearest(r) || {}).id === districtId))
    .sort((a, b) => a.createdAt - b.createdAt).slice(0, 20).map((r) => ({ id: r.id, craft: r.craft, craftName: craftName(r.craft), desc: String(r.desc || '').slice(0, 50), createdAt: r.createdAt, widenKey: ((gs.find((g) => (g.requests || []).some((x) => x.id === r.id)) || {}).key) || null }));
}
function overview(by) {
  const shops = byDistrict(); const own = by.type === 'owner' ? null : mine(by.id); const live = liveDistricts();
  const rows = districts.list().filter((x) => !own || own.has(x.id)).map((x) => {
    const l = shops.get(x.id) || [];
    const sup = supervisorsOf(x.id);
    return { id: x.id, name: x.name, waiting: waitingIn(x.id).length, shops: l.length, reachable: l.filter((s) => s.phone).length, supervisor: own ? 'أنت' : sup[0] || null, closed: !!sup[0] && live.has(x.id), launch: launchIds().includes(x.id),
      invited: invitesFor('supervisor').filter((v) => v.district === x.id && !v.doneAt).length };
  });
  rows.sort((a, b) => (a.supervisor ? 1 : 0) - (b.supervisor ? 1 : 0) || b.reachable - a.reachable);
  const best = rows.find((r) => !r.supervisor && !r.invited && r.reachable > 0) || null;
  return { total: rows.length, covered: rows.filter((r) => r.supervisor).length, closed: rows.filter((r) => r.closed).length, best, items: rows };
}

// قائمة المشرف: لكل مهنة عشرة محلات للمراسلة؛ من لم يردّ خلال 48 ساعة يُستبدل بالتالي في الترتيب، ومن انضم يُعرض أولاً.
// إن انضمّ محل وفنيّوه قليلون (أقل من اثنين لكل محل) يتّسع العدد خمسة بدلاء.
const SLOTS = 10, EXTRA = 5, WAIT = 48 * 3600 * 1000;
function groupsOf(items) {
  const parts = Object.values(d().partners || {}); const workers = Object.values(d().workers || {});
  return cfg.crafts.filter((c) => c.id !== 'other').map((c) => {
    const all = items.filter((i) => i.craftId === c.id);
    const joined = all.filter((i) => i.partner || (i.invite && ['linked', 'setup'].includes(i.invite.status)));
    const lost = all.filter((i) => !joined.includes(i) && i.invite && i.invite.status === 'sent' && i.sentAt && Date.now() - i.sentAt > WAIT);
    const byOwner = all.filter((i) => (i.byOwner || i.byOther) && !joined.includes(i));
    const pool = all.filter((i) => !joined.includes(i) && !lost.includes(i) && !i.byOwner && !i.byOther && i.phone);
    const pids = new Set(parts.filter((p) => p.status === 'active' && joined.some((j) => j.shopId === p.shopId)).map((p) => p.id));
    const techs = workers.filter((w) => !w.test && w.partnerId && pids.has(w.partnerId)).length;
    const target = SLOTS + (joined.length && techs < joined.length * 2 ? EXTRA : 0);
    const slots = pool.slice(0, target);
    return { craft: c.id, name: c.name, target, joined: joined.length, techs, lost: lost.length, reserve: pool.length - slots.length, short: Math.max(0, target - slots.length),
      items: [...joined, ...slots.map((i) => i), ...lost.map((i) => ({ ...i, lost: true })), ...byOwner] };
  });
}

function candidates(districtId, by) {
  const dd = districts.list().find((x) => x.id === districtId); if (!dd) return null;
  const own = by.type === 'owner' ? null : mine(by.id); if (own && !own.has(districtId)) return null;
  const type = by.forType || (by.type === 'owner' ? 'supervisor' : 'shop');
  const sent = invitesFor(type); const partners = Object.values(d().partners || {});
  const ownerPhones = new Set(Object.values(d().shops || {}).filter((x) => x.ownerContactedAt && x.phone).map((x) => x.phone));
  const items = (byDistrict().get(districtId) || []).map((s) => {
    const inv = s.phone && sent.find((v) => v.phone === s.phone);
    const mineInv = !inv || (inv.by && inv.by.type === (by.type === 'owner' ? 'owner' : 'supervisor') && String(inv.by.id) === String(by.id || 'owner'));
    return { shopId: s.id, name: s.name.replace(/\s+/g, ' ').slice(0, 60), craft: craftName(s.craft), craftId: s.craft, byOwner: !!s.ownerContactedAt || ownerPhones.has(s.phone), byOther: mineInv ? null : ((inv.by && inv.by.name) || 'غيرك'), sentAt: inv ? (inv.sentAt || null) : null, rating: s.rating || null, reviews: s.ratingCount || 0,
      phone: s.phone || null, km: Math.round(km(dd, s) * 10) / 10, mapUrl: relevance.mapUrl(s),
      partner: partners.some((p) => p.shopId === s.id && p.userId), invite: mineInv && inv ? network.view(inv) : null };
  });
  // من له جوال أولاً، ثم الأكبر نشاطاً
  items.sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0) || b.reviews - a.reviews || (b.rating || 0) - (a.rating || 0) || a.km - b.km);
  return { district: { id: dd.id, name: dd.name }, waiting: waitingIn(districtId), type, supervisor: by.type === 'owner' ? supervisorsOf(districtId)[0] || null : null, groups: groupsOf(items), items: items.slice(0, 60) };
}

// دعوة مرشح بضغطة: لا تُرسل شيئاً، بل تجهّز رسالة الواتساب
function invite(districtId, shopId, by, normPhone) {
  const c = candidates(districtId, by); if (!c) return { error: 'الحي غير متاح لك' };
  const s = c.items.find((x) => x.shopId === shopId); if (!s) return { error: 'المحل غير موجود في هذا الحي' };
  if (s.byOwner && by.type !== 'owner') return { error: 'راسل المالك هذا المحل من قبل: لا تراسله أنت' };
  if (s.byOther) return { error: `دعاه ${s.byOther} من قبل: لا تراسله أنت` };
  if (!s.phone) return { error: 'لا جوال محفوظ لهذا المحل' };
  const extra = c.type === 'supervisor' ? { district: districtId, districtName: c.district.name, shopId } : { shopId };
  const r = network.add(c.type, [{ name: s.name, phone: s.phone }], by, extra, normPhone);
  if (r.error || !r.added.length) return { error: r.error || (r.failed[0] || {}).error || 'تعذّرت الإضافة' };
  return { invite: r.added[0] };
}

// أحياء فيها محل مرتبط بتطبيق ولا مشرف لها
function bareDistricts() {
  const ids = new Set();
  for (const p of Object.values(d().partners || {})) {
    if (p.status !== 'active' || !p.userId || p.test) continue; const s = p.shopId && d().shops[p.shopId]; if (!s || s.lat == null) continue;
    const dd = districts.nearest(s, RADIUS); if (dd && !supervisorsOf(dd.id).length) ids.add(dd.id);
  }
  return districts.list().filter((x) => ids.has(x.id)).map((x) => ({ id: x.id, name: x.name }));
}

// الأحياء التي يبدؤها المالك الآن: السكرتير يقود افتتاحها (مشرف ثم خطة التوسع)
const launchIds = () => String(process.env.LAUNCH_DISTRICTS || 'dy1o47h').split(',').map((x) => x.trim()).filter(Boolean);
const mineIds = (staffId) => mine(String(staffId || '').slice(0, 10));
// خطة التوسع: لكل مهنة كم دُعي وكم انضم ومن التالي بالمراسلة (دعوات المحلات لا المشرفين)
function plan(districtId, by) {
  const c = candidates(districtId, { ...(by || { type: 'owner', id: 'owner' }), forType: 'shop' }); if (!c) return null;
  const groups = (c.groups || []).map((g) => {
    const live = g.items.filter((i) => !i.lost && !i.byOwner && !i.byOther);
    const invited = live.filter((i) => i.invite && !['linked', 'setup'].includes(i.invite.status) && !i.partner).length + (!by || by.type === 'owner' ? g.items.filter((i) => i.byOther).length : 0);
    return { craft: g.craft, name: g.name, target: g.target, joined: g.joined, lost: g.lost, invited, short: g.short, next: live.find((i) => i.phone && !i.invite && !i.partner) || null };
  });
  return { district: c.district, groups };
}
module.exports = { overview, candidates, invite, bareDistricts, launchIds, mineIds, plan, supervisorsOf };
