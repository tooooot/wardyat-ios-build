// المراسلة الخاصة داخل الطلب (قرار المالك 2026-12-10، البروتوتايب dm-proto-q6t9w4):
// - محادثة الطلب هي المجموعة؛ ضغطة على صورة مشارك تفتح محادثة خاصة بين طرفين فقط مربوطة بالطلب.
// - لا يراها غيرهما، إلا إذا فُتحت شكوى على الطلب: يقرؤها من عليه القرار فيها دليلاً (قراءة فقط)، ويُكتب هذا للطرفين.
// - تبقى مفتوحة 7 أيام بعد إغلاق الطلب ثم للقراءة فقط.
// - العميل يرى المالك ويراسله فقط حين تصل شكواه إلى المالك (أو بدأ المالك المحادثة).
// الأطراف برموز الدور في الطلب: c عميل، t.<workerId> فني، s محل، a مشرف الحي، m المالك، e المؤسسة الكافلة.
const store = require('./store');
const tickets = require('./tickets');
const casefile = require('./casefile');
const d = () => store.data(); const now = () => Date.now();
const DAY = 86400e3; const KEEP = 7 * DAY;
const ROLE_AR = { c: 'العميل', t: 'الفني', s: 'المحل', a: 'مشرف الحي', m: 'المالك', e: 'المؤسسة الكافلة' };
const TURN = { open_supervisor: 's', open_area: 'a', open_admin: 'm' };

const engineCraft = (c) => { try { return require('./engine').craftName(c.root.craft); } catch (_) { return ''; } };
const kind = (p) => String(p).split('.')[0];
const meOf = (c) => (c.role === 't' ? `t.${c.workerId}` : c.role);
const all = () => (d().dms = d().dms || {});
const keyOf = (root, a, b) => `${root}|${[a, b].sort().join('~')}`;
const threadsOf = (root) => Object.entries(all()).filter(([k]) => k.startsWith(root + '|'));

function closedAt(c) {
  const t = c.ticket; if (t && tickets.OPEN.includes(t.status)) return null;
  if (!c.chain.every((r) => ['done', 'cancelled'].includes(r.status))) return null;
  return Math.max(...c.chain.map((r) => r.doneAt || r.cancelledAt || r.createdAt || 0), t ? t.resolvedAt || 0 : 0);
}
const readOnlyAll = (c) => { const at = closedAt(c); return !!at && now() - at > KEEP; };

function nameOf(c, p) {
  const k = kind(p);
  if (k === 'c') return (d().users[c.root.customerId] || {}).name || 'العميل';
  if (k === 't') return (d().workers[p.slice(2)] || {}).name || 'الفني';
  if (k === 's') return c.shop ? c.shop.name : 'المحل';
  if (k === 'a') { const u = casefile.areaUsers(c.shop)[0]; return u ? u.name || 'مشرف الحي' : 'مشرف الحي'; }
  if (k === 'm') return 'إدارة معلم';
  if (k === 'e') return (c.sponsor || {}).name || 'المؤسسة';
  return '';
}

// المشاركون في الطلب كما يراهم صاحب الدور
function people(c) {
  const root = c.root.id; const me = meOf(c);
  const ps = ['c'];
  for (const r of c.chain) if (r.assignedWorkerId && !ps.includes(`t.${r.assignedWorkerId}`)) ps.push(`t.${r.assignedWorkerId}`);
  if (c.shop) ps.push('s');
  if (c.shop && casefile.areaUsers(c.shop).length) ps.push('a');
  ps.push('m');
  if (c.sponsor) ps.push('e');
  const t = c.ticket;
  return ps.filter((p) => {
    if (p === me) return false;
    // العميل لا يرى المالك إلا حين تصل شكواه إليه أو بدأ المالك المحادثة
    if (me === 'c' && p === 'm') return (t && t.status === 'open_admin') || !!all()[keyOf(root, 'c', 'm')];
    return true;
  });
}

function evidenceFor(c) {   // من عليه القرار في شكوى مفتوحة يقرأ المحادثات الخاصة لهذا الطلب
  const t = c.ticket; if (!t || !tickets.OPEN.includes(t.status)) return false;
  return TURN[t.status] === c.role || c.role === 'm';
}

function unread(th, p) { return th.msgs.slice((th.seen || {})[p] || 0).filter((m) => m.from !== p).length; }

function list(c) {
  const me = meOf(c); const root = c.root.id;
  const ps = people(c).map((p) => {
    const th = all()[keyOf(root, me, p)];
    const last = th && th.msgs[th.msgs.length - 1];
    return { party: p, name: nameOf(c, p), role: ROLE_AR[kind(p)], unread: th ? unread(th, me) : 0, last: last ? { text: last.text || (last.photo ? '📷 صورة' : last.voice ? '🎤 رسالة صوتية' : ''), mine: last.from === me, at: last.at } : null };
  });
  const evidence = evidenceFor(c) ? threadsOf(root).filter(([, th]) => !th.pair.includes(me) && th.msgs.length).map(([k, th]) => ({ key: k.split('|')[1], names: th.pair.map((p) => `${nameOf(c, p)} (${ROLE_AR[kind(p)]})`).join(' ↔ '), count: th.msgs.length })) : [];
  return { me, people: ps, evidence, readOnly: readOnlyAll(c) };
}

function banner(c) {
  return 'محادثة خاصة بينكما فقط. إن فُتحت شكوى على هذا الطلب يطّلع عليها من يقرر فيها. الإجراءات (فاتورة، شكوى، قرار) من محادثة الطلب ليراها الجميع.';
}

// فتح محادثة: party = طرف آخر، أو "a~b" لقارئ الدليل
function resolve(c, party) {
  const me = meOf(c); const root = c.root.id;
  if (String(party).includes('~')) {
    if (!evidenceFor(c)) return { error: 'غير مسموح', code: 403 };
    const k = `${root}|${party}`; const th = all()[k]; if (!th) return { error: 'غير موجود', code: 404 };
    return { key: k, th, me, peer: null, evidence: true };
  }
  if (!people(c).includes(party)) return { error: 'ليس مشاركاً في هذا الطلب', code: 403 };
  const k = keyOf(root, me, party);
  return { key: k, th: all()[k] || null, me, peer: party, evidence: false };
}

function view(c, party, { mark = true } = {}) {
  const o = resolve(c, party); if (o.error) return o;
  const th = o.th || { msgs: [], seen: {}, pair: [o.me, o.peer] };
  if (o.th && mark && !o.evidence) { th.seen = th.seen || {}; th.seen[o.me] = th.msgs.length; store.save(); }
  const other = o.peer; const otherSeen = other ? (th.seen || {})[other] || 0 : 0;
  return {
    peer: other ? { party: other, name: nameOf(c, other), role: ROLE_AR[kind(other)] } : null,
    title: o.evidence ? th.pair.map((p) => nameOf(c, p)).join(' ↔ ') : nameOf(c, other),
    sub: o.evidence ? 'دليل في الشكوى · قراءة فقط' : `${ROLE_AR[kind(other)]} · محادثة خاصة داخل طلب ${engineCraft(c)}`,
    banner: o.evidence ? 'تقرؤها لأنك تقرر في الشكوى المفتوحة على هذا الطلب.' : banner(c),
    readOnly: o.evidence || readOnlyAll(c),
    msgs: th.msgs.map((m, i) => ({ id: m.id, mine: m.from === o.me, from: m.from, name: nameOf(c, m.from), text: m.text, photo: m.photo || null, voice: m.voice || null, sec: m.sec || null, at: m.at, read: m.from === o.me && i < otherSeen })),
  };
}

function send(c, party, body, attach) {
  const o = resolve(c, party); if (o.error) return { ok: false, error: o.error };
  if (o.evidence) return { ok: false, error: 'قراءة فقط' };
  if (readOnlyAll(c)) return { ok: false, error: 'أُغلقت المحادثة بعد 7 أيام من إغلاق الطلب' };
  const text = String(body.text || '').trim().slice(0, 1000);
  const att = attach(body); if (att.error) return { ok: false, error: att.error };
  if (!text && !att.photo && !att.voice) return { ok: false, error: 'الرسالة فارغة' };
  const th = all()[o.key] = all()[o.key] || { root: c.root.id, pair: [o.me, o.peer].sort(), msgs: [], seen: {}, at: now() };
  const msg = { id: store.id('dm'), from: o.me, text, at: now(), ...att };
  th.msgs.push(msg); if (th.msgs.length > 500) th.msgs.shift();
  th.seen[o.me] = th.msgs.length; th.at = msg.at; store.save();
  return { ok: true, msg, to: o.peer };
}

// ملف مرفق في محادثة خاصة يراها صاحب الدور
function canFile(c, name) {
  const me = meOf(c); const ev = evidenceFor(c);
  return threadsOf(c.root.id).some(([, th]) => (th.pair.includes(me) || ev) && th.msgs.some((m) => m.photo === name || m.voice === name));
}

// المستلمون (معرّفات مستخدمين) لطرف، للإشعار
function usersOf(c, p, ownerIds) {
  const k = kind(p);
  if (k === 'c') return [c.root.customerId];
  if (k === 't') return [(d().workers[p.slice(2)] || {}).userId];
  if (k === 's') return [c.shop && c.shop.userId];
  if (k === 'a') return casefile.areaUsers(c.shop).map((u) => u.id);
  if (k === 'm') return ownerIds();
  if (k === 'e') return [(c.sponsor || {}).userId];
  return [];
}

// للصندوق الموحّد: محادثاتي الخاصة مع غير المقروء
function mine(c) {
  const me = meOf(c);
  return threadsOf(c.root.id).filter(([, th]) => th.pair.includes(me) && th.msgs.length).map(([, th]) => {
    const other = th.pair.find((p) => p !== me); const last = th.msgs[th.msgs.length - 1];
    return { party: other, name: nameOf(c, other), role: ROLE_AR[kind(other)], unread: unread(th, me), at: last.at, sub: `${last.from === me ? 'أنت: ' : ''}${last.text || (last.photo ? '📷 صورة' : '🎤 رسالة صوتية')}` };
  });
}

module.exports = { list, view, send, canFile, usersOf, mine, people, meOf, KEEP };
