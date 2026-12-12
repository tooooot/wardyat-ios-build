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
  return { id: 'i:' + inv.id, inviteId: inv.id, kind: inv.type, name: inv.name, phone: inv.phone, status, since: t0, pending: true, link: v.link, wa: v.wa, videoWa: v.videoWa, tasksWa: v.tasksWa, stg: v.stg, mark: `${MARK}/${inv.id}/sent`, kids: [] };
}
const stamp = (n) => { n.count = n.kids.reduce((a, k) => a + 1 + (k.count || 0), 0); n.linked = n.kids.reduce((a, k) => a + (k.status === 'linked' ? 1 : 0) + (k.linked || 0), 0); return n; };

function build(viewer) {
  MARK = '/api/admin/invites';
  const D = d(); const lab = !!viewer.lab; const net = require('./network');
  const invs = Object.values(net.invites()).filter((i) => !i.doneAt && lab === /\(تجربة\)/.test(i.name));
  const workersOf = (partnerId) => Object.values(D.workers || {}).filter((w) => w.partnerId === partnerId && !!w.test === lab && !w.partnerRemoved);
  const workerNode = (w) => ({ id: 'w:' + w.id, kind: 'worker', name: w.name, phone: w.phone, status: w.verified ? (w.online ? 'linked' : 'linked') : 'setup', online: !!w.online, lat: w.lat, lng: w.lng, since: w.partnerSince, kids: [] });
  const shopNode = (s) => {
    const pt = Object.values(D.partners || {}).find((p) => p.shopId === s.id && p.status === 'active');
    const n = { id: 's:' + s.id, kind: 'shop', name: s.name, phone: s.phone, status: pt ? 'linked' : 'setup', lat: s.lat, lng: s.lng, partnerId: pt && pt.id, kids: [] };
    if (pt) { n.kids.push(...workersOf(pt.id).map(workerNode)); n.kids.push(...invs.filter((i) => i.type === 'worker' && (i.shopPartnerId === pt.id || (i.by && i.by.type === 'shop' && i.by.id === pt.id))).map(inviteNode)); }
    return stamp(n);
  };
  const supNode = ([h, s]) => {
    const id = sid(h); const n = { id: 'a:' + id, kind: 'supervisor', name: s.name, phone: s.phone, status: 'linked', kids: [] };
    n.kids.push(...Object.values(D.shops || {}).filter((x) => x.supervisorId === id && !!x.test === lab).map(shopNode));
    n.kids.push(...invs.filter((i) => i.type === 'shop' && i.by && i.by.type === 'supervisor' && i.by.id === id).map(inviteNode));
    return stamp(n);
  };
  const staff = Object.entries(D.staff || {}).filter(([, s]) => s.role === 'area' && !s.suspended && !!s.test === lab);
  if (viewer.role === 'owner') {
    const root = { id: 'root', kind: 'owner', name: viewer.name || 'المالك', status: 'linked', kids: [] };
    root.kids.push(...staff.map(supNode));
    const noSup = Object.values(D.shops || {}).filter((x) => !x.supervisorId && !!x.test === lab && (x.status === 'responsible' || x.partnerId));
    root.kids.push(...noSup.map(shopNode));
    root.kids.push(...invs.filter((i) => i.by && i.by.type === 'owner' && ['supervisor', 'shop', 'worker'].includes(i.type)).map(inviteNode));
    return stamp(root);
  }
  if (viewer.role === 'area') {
    const mine = staff.find(([, s]) => s.name === viewer.name);
    if (!mine) return stamp({ id: 'root', kind: 'supervisor', name: viewer.name, status: 'linked', kids: [] });
    return supNode(mine);
  }
  return null;
}

/** المحل: فنيوه ودعواته فقط */
function buildShop(pt) {
  MARK = `/api/partner/${pt.token}/invites`;
  const D = d(); const net = require('./network'); const lab = !!pt.test;
  const root = { id: 'root', kind: 'shop', name: pt.name, status: 'linked', kids: [] };
  root.kids.push(...Object.values(D.workers || {}).filter((w) => w.partnerId === pt.id && !w.partnerRemoved).map((w) => ({ id: 'w:' + w.id, kind: 'worker', name: w.name, phone: w.phone, status: 'linked', online: !!w.online, lat: w.lat, lng: w.lng, since: w.partnerSince, kids: [] })));
  root.kids.push(...Object.values(net.invites()).filter((i) => !i.doneAt && i.type === 'worker' && (i.shopPartnerId === pt.id || (i.by && i.by.type === 'shop' && i.by.id === pt.id)) && (/\(تجربة\)/.test(i.name) === lab)).map(inviteNode));
  return stamp(root);
}

/** أعلى الشجرة: عدّاد الجيش، وآخر من دُعي، واقتراح واحد */
function summary(root) {
  const flat = []; (function walk(n) { for (const k of n.kids || []) { flat.push(k); walk(k); } })(root);
  const pend = flat.filter((n) => n.pending); const linked = flat.filter((n) => !n.pending && n.status === 'linked').length;
  const week = pend.concat(flat).filter((n) => (n.since || 0) > Date.now() - 7 * 24 * H).length;
  const last = pend.sort((a, b) => (b.since || 0) - (a.since || 0))[0] || null;
  const stalled = pend.filter((n) => n.status === 'stalled').sort((a, b) => (a.since || 0) - (b.since || 0))[0] || null;
  const nx = stalled && stalled.stg && stalled.stg.next; const days = stalled ? Math.floor(hrs(stalled.since) / 24) : 0;
  const tip = stalled ? { text: nx ? `${stalled.name}: أرسل ${nx.label} (${days >= 1 ? 'مضى ' + days + ' يوم' : 'تأخّر'})` : `${stalled.name}: ${(stalled.stg && stalled.stg.wait) || 'تأخّر'}، ذكّره (${days >= 1 ? 'مضى ' + days + ' يوم' : 'تأخّر'})`, id: stalled.id } : null;
  return { total: flat.length, linked, pending: pend.length, week, last: last && { id: last.id, name: last.name, status: last.status, kind: last.kind }, tip };
}

module.exports = { build, buildShop, summary };
