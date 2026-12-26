'use strict';
// المحادثة الخاصة الموحّدة: محادثة واحدة لكل شخصين مهما كان مدخلها (طلب أو شجرة الفريق أو ملف الشخص).
// تجمع في عرض واحد: رسائل الفريق (db.chats) + رسائل كل طلب جمعهما (db.dms) موسومة باسم الطلب. لا يُحذف شيء.
// الإرسال: إن كان بينهما علاقة فريق → خيط الفريق (بلا قفل)؛ وإلا يُرسَل داخل الطلب المحدد (وله قفل 7 أيام).
const store = require('./store');
const casefile = require('./casefile');
const dm = require('./dm');
const d = () => store.data(); const now = () => Date.now();
const chats = () => (d().chats = d().chats || {});
const pairKey = (a, b) => [a, b].sort().join('|');
const nm = (uid) => (d().users[uid] || {}).name || 'مستخدم';

// ---- ختم هوية المستخدمين على خيوط الطلب (لنعرف مَن طرفا كل خيط) ----
function stamp(c, party, ownerIds) {
  try {
    const me = dm.meOf(c); const k = `${c.root.id}|${[me, party].sort().join('~')}`;
    const th = (d().dms || {})[k]; if (!th) return;
    const u1 = c.user.id; const u2 = (dm.usersOf(c, party, ownerIds || (() => [])).filter(Boolean)[0]) || null;
    th.uids = th.uids || {}; if (u1) th.uids[me] = u1; if (u2) th.uids[party] = u2;
  } catch (e) { /* الختم لا يوقف الرسالة */ }
}

// ترقية الخيوط القديمة: تُختم مرة واحدة من أي طرف يفتحها
function backfill(ctxFor, ownerIds) {
  const all = d().dms || {}; let n = 0;
  for (const [k, th] of Object.entries(all)) {
    if (th.uids && th.pair.every((p) => th.uids[p])) continue;
    const root = k.split('|')[0]; const r = d().requests[root]; if (!r) continue;
    const cands = [r.customerId, ...Object.values(d().workers).filter((w) => w.userId).map((w) => w.userId)];
    for (const uid of cands) {
      const user = d().users[uid]; if (!user) continue;
      const c = casefile.open(user, root, ctxFor(user)); if (!c) continue;
      const me = dm.meOf(c); if (!th.pair.includes(me)) continue;
      const other = th.pair.find((p) => p !== me); stamp(c, other, ownerIds); if (th.uids && th.pair.every((p) => th.uids[p])) { n++; break; }
    }
  }
  if (n) store.save();
  return n;
}

// ---- من يحق له مراسلة من (علاقة فريق) ----
function teamUids(user, who) {
  const set = new Set(); const tc = require('./teamctl');
  const walk = (n) => { if (n.uid) set.add(n.uid); (n.children || []).forEach(walk); };
  try { (tc.tree(user, who).roots || []).forEach(walk); } catch (e) { /* لا شجرة */ }
  try { tc.managers(user).items.forEach((x) => set.add(x.userId)); } catch (e) { /* لا مدراء */ }
  set.delete(user.id); return set;
}

const orderThreads = (me, other) => Object.entries(d().dms || {}).filter(([, th]) => th.uids && Object.values(th.uids).includes(me) && Object.values(th.uids).includes(other) && th.uids[th.pair[0]] !== th.uids[th.pair[1]]);
const orderTag = (root) => { const r = d().requests[root]; if (!r) return 'طلب'; try { return 'طلب ' + require('./engine').craftName(casefile.rootOf(r).craft); } catch (e) { return 'طلب'; } };

// الطرف الآخر: اسمه ودوره
function peer(other) {
  const u = d().users[other]; if (!u) return null;
  const w = Object.values(d().workers || {}).find((x) => x.userId === other); const p = Object.values(d().partners || {}).find((x) => x.userId === other && x.type === 'shop');
  const st = u.email && Object.values(d().staff || {}).find((s) => s.email && String(s.email).toLowerCase() === String(u.email).toLowerCase());
  const role = st ? (st.roleName || (st.role === 'area' ? 'مشرف الحي' : 'الإدارة')) : p ? 'المحل' : w ? 'فني' : 'عميل';
  return { uid: other, name: u.name || 'مستخدم', role, photo: (w && w.photo) || u.photo || null };
}

function view(user, who, other, { mark = true, allowEmpty = false } = {}) {
  const pe = peer(other); if (!pe) return { ok: false, error: 'غير موجود' };
  const team = teamUids(user, who).has(other); const ths = orderThreads(user.id, other);
  const ch = chats()[pairKey(user.id, other)];
  if (!team && !ths.length && !ch && !allowEmpty) return { ok: false, error: 'لا محادثة بينكما' };
  const rows = [];
  if (ch) ch.msgs.forEach((m, i) => rows.push({ id: m.id, mine: m.from === user.id, who: nm(m.from), text: m.text, photo: m.photo || null, voice: m.voice || null, at: m.at, sys: !!m.sys, tag: null, read: m.from === user.id && i < ((ch.seen || {})[other] || 0) }));
  for (const [k, th] of ths) {
    const root = k.split('|')[0]; const mineP = th.pair.find((p) => th.uids[p] === user.id);
    th.msgs.forEach((m, i) => rows.push({ id: m.id, mine: m.from === mineP, who: nm(th.uids[m.from]), text: m.text, photo: m.photo || null, voice: m.voice || null, sec: m.sec || null, at: m.at, tag: orderTag(root), orderId: root, read: m.from === mineP && i < ((th.seen || {})[th.pair.find((p) => p !== mineP)] || 0) }));
    if (mark) { th.seen = th.seen || {}; th.seen[mineP] = th.msgs.length; }
  }
  if (ch && mark) { ch.seen = ch.seen || {}; ch.seen[user.id] = ch.msgs.length; }
  if (mark) store.save();
  rows.sort((a, b) => a.at - b.at);
  return { ok: true, peer: pe, title: pe.name, sub: pe.role + (team ? ' · فريقك' : ''), banner: 'محادثة خاصة بينكما فقط، تجمع كل رسائلكما: من الفريق ومن كل طلب جمعكما. الإجراءات (فاتورة، شكوى، قرار) من قروب الطلب.', team, readOnly: false, orders: ths.map(([k]) => k.split('|')[0]), msgs: rows };
}

function add(a, b, msg) {
  const k = pairKey(a, b); const ch = (chats()[k] = chats()[k] || { pair: [a, b].sort(), msgs: [], seen: {}, at: now() });
  const m = { id: store.id('cm'), at: now(), ...msg }; ch.msgs.push(m); if (ch.msgs.length > 2000) ch.msgs.shift(); ch.seen[msg.from] = ch.msgs.length; ch.at = m.at; store.save(); return m;
}

// إرسال في خيط الفريق (يُستدعى بعد التحقق أنه ضمن الفريق)
function sendTeam(user, other, body) {
  const text = String(body.text || '').trim().slice(0, 1000);
  const att = casefile.attachments('tc-' + pairKey(user.id, other).replace(/[^a-z0-9]/gi, '').slice(-10), body);
  if (att.error) return { ok: false, error: att.error };
  if (!text && !att.photo && !att.voice) return { ok: false, error: 'الرسالة فارغة' };
  return { ok: true, msg: add(user.id, other, { from: user.id, text, ...att }) };
}

function fileOk(user, who, other, name) {
  const v = view(user, who, other, { mark: false }); if (!v.ok) return false;
  return v.msgs.some((m) => m.photo === name || m.voice === name);
}

// الصندوق الموحّد: شخص واحد = سطر واحد
function rows(user, who) {
  const out = new Map();
  const bump = (uid, row) => { const o = out.get(uid); if (!o || row.at > o.at) out.set(uid, { ...row, unread: (o ? o.unread : 0) + row.unread }); else o.unread += row.unread; };
  for (const [, ch] of Object.entries(chats())) {
    if (!ch.pair.includes(user.id) || !ch.msgs.length) continue; const other = ch.pair.find((x) => x !== user.id); const pe = peer(other); if (!pe) continue;
    const last = ch.msgs[ch.msgs.length - 1]; const un = ch.msgs.slice((ch.seen || {})[user.id] || 0).filter((m) => m.from !== user.id).length;
    bump(other, { uid: other, title: pe.name, role: pe.role, at: last.at, unread: un, sub: `${last.from === user.id ? 'أنت: ' : ''}${last.text || (last.photo ? '📷 صورة' : '🎤 رسالة صوتية')}` });
  }
  for (const [, th] of Object.entries(d().dms || {})) {
    if (!th.uids || !th.msgs.length) continue; const mineP = th.pair.find((p) => th.uids[p] === user.id); if (!mineP) continue;
    const otherP = th.pair.find((p) => p !== mineP); const other = th.uids[otherP]; const pe = other && peer(other); if (!pe) continue;
    const last = th.msgs[th.msgs.length - 1]; const un = th.msgs.slice((th.seen || {})[mineP] || 0).filter((m) => m.from !== mineP).length;
    bump(other, { uid: other, title: pe.name, role: pe.role, at: last.at, unread: un, sub: `${last.from === mineP ? 'أنت: ' : ''}${last.text || (last.photo ? '📷 صورة' : '🎤 رسالة صوتية')}` });
  }
  return [...out.values()].sort((a, b) => b.at - a.at);
}

module.exports = { stamp, backfill, teamUids, view, add, sendTeam, fileOk, rows, peer, orderThreads, pairKey };
