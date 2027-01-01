// صندوق الرسائل الموحّد (قرار المالك 2026-12-10، بروتوتايب get.wardyat.net/inbox-proto-t5m2q8/):
// قائمة واحدة لكل دور بشكل واتساب: «راسلنا» مثبّتة، ثم محادثة لكل طلب، والشكوى شارة على محادثة طلبها مع «عليك الدور».
const store = require('./store');
const casefile = require('./casefile');
const tickets = require('./tickets');
const engine = require('./engine');
const d = () => store.data(); const now = () => Date.now();

const TURN = { open_supervisor: { who: 'المحل', role: 's' }, open_area: { who: 'المشرف', role: 'a' }, open_admin: { who: 'المالك', role: 'm' } };
const ROLE_FROM = { c: 'customer', t: 'worker' };

function seen(userId) { const x = d(); x.inboxSeen = x.inboxSeen || {}; return (x.inboxSeen[userId] = x.inboxSeen[userId] || {}); }
function markSeen(user, key) { if (!/^[\w:-]{1,60}$/.test(String(key || ''))) return false; seen(user.id)[key] = now(); store.save(); return true; }

/** آخر ما قيل في الطلب ومن قاله */
function lastOf(c) {
  const list = casefile.view(c, { noActs: true }).items || [];
  for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; const text = x.text || (x.voice ? '🎤 تسجيل صوتي' : x.photo ? '📷 صورة' : x.type === 'report' ? '🛠 تقرير الزيارة' : ''); if (text) return { text: String(text).slice(0, 90), at: x.at || c.root.createdAt, from: x.from || null, name: x.name || '' }; }
  return { text: '', at: c.root.createdAt, from: null, name: '' };
}

function titleFor(c) {
  const cust = (d().users[c.root.customerId] || {}).name || 'عميل'; const w = d().workers[c.current && c.current.assignedWorkerId] || d().workers[c.root.assignedWorkerId];
  const craft = engine.craftName(c.root.craft);
  if (c.role === 'c') return `${craft} · ${w ? w.name : 'بانتظار فني'}`;
  if (c.role === 't') return `${cust} · ${craft}`;
  return `${cust} ← ${w ? w.name : 'فني'} · ${craft}`;
}

function supportItem(user, who) {
  const all = d().support || {};
  if (who && (who.role === 'owner' || who.role === 'area')) {
    const list = Object.values(all).filter((t) => t.messages && t.messages.length);
    const unread = list.reduce((a, t) => a + (t.unread || 0), 0); const last = list.sort((a, b) => b.at - a.at)[0];
    return { key: 'support-admin', kind: 'support', pinned: true, title: `رسائل العملاء (راسلنا) · ${list.length}`, sub: last ? `${last.name}: ${String((last.messages[last.messages.length - 1] || {}).text || '').slice(0, 80)}` : 'لا رسائل', at: last ? last.at : 0, unread, open: 'support-admin' };
  }
  const th = all[user.id];
  const last = th && th.messages && th.messages[th.messages.length - 1];
  const sk = seen(user.id)['support'] || 0;
  const unread = th ? th.messages.filter((m) => m.from !== 'user' && m.at > sk).length : 0;
  return { key: 'support', kind: 'support', pinned: true, title: 'راسلنا', sub: last ? `${last.from === 'user' ? 'أنت: ' : ''}${String(last.text || '').slice(0, 80)}` : (th && th.partnerId ? 'يرد عليك مشرف حيّك' : 'سؤال؟ اكتب لنا هنا'), at: last ? last.at : 0, unread, open: 'support' };
}

/** القائمة كاملة: مثبّتة أولاً، ثم «عليك الدور»، ثم الأحدث */
function list(user, ctx = {}) {
  const who = ctx.who || null; const out = [supportItem(user, who)];
  // المالك: كل عميل راسلنا في سطر مستقل يفتح محادثته كاملة (بدل صفحة تجمع العملاء كلهم)
  if (who && who.role === 'owner') {
    out.length = 0;
    for (const t of Object.values(d().support || {})) {
      if (!t.messages || !t.messages.length) continue; const m = t.messages[t.messages.length - 1];
      out.push({ key: `s:${t.userId}`, kind: 'support-user', userId: t.userId, title: t.name || 'عميل', tag: 'راسلنا', sub: `${m.from === 'user' ? '' : 'أنت: '}${String(m.text || '').slice(0, 80)}`, at: t.at || m.at, unread: t.unread || 0 });
    }
  }
  const dmx = require('./dm');
  const roots = Object.values(d().requests).filter((r) => !r.warrantyOf && r.assignedWorkerId).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300);
  const sk = seen(user.id); const labV = !!(user.lab || user.test || (ctx.who && ctx.who.lab));   // المشاهد التجريبي يرى الطلبات التجريبية؛ المالك الحقيقي لا
  for (const root of roots) {
    const c = casefile.open(user, root.id, ctx); if (!c) continue;
    if (c.role === 'm' && root.test && !labV) continue;   // التجريبي يُخفى عن المالك الحقيقي فقط، والمالك التجريبي يراه
    if (root.internal && ['m', 'a'].includes(c.role) && !labV) continue;   // طلبات الفريق/المراجعة تظهر لأصحابها (عميل/فني/محل) لا في صندوق الإشراف
    const t = c.ticket; const tr = t && TURN[t.status];
    const last = lastOf(c); const key = `r:${root.id}`;
    const mineFrom = ROLE_FROM[c.role];
    const unread = last.at > (sk[key] || 0) && last.from && last.from !== mineFrom && last.from !== 'system' ? 1 : 0;
    const open = t && tickets.OPEN.includes(t.status);
    out.push({ key, kind: 'request', requestId: root.id, role: c.role, title: titleFor(c), sub: `${last.name && last.from !== mineFrom ? last.name + ': ' : last.from === mineFrom ? 'أنت: ' : ''}${last.text}`, at: last.at,
      unread, readOnly: !['c', 't'].includes(c.role),
      complaint: t ? { open, ticketId: t.id, turn: tr ? tr.who : null, mine: !!(tr && tr.role === c.role), text: open ? (tr && tr.role === c.role ? 'عليك الدور' : `الدور على ${tr ? tr.who : ''}`) : 'شكوى مغلقة' } : null,
      status: root.status,
      dms: dmx.mine(c).map((x) => ({ key: `d:${root.id}:${x.party}`, kind: 'dm', requestId: root.id, party: x.party, title: x.name, tag: `خاص · ${x.role}`, sub: x.sub, at: x.at, unread: x.unread })) });
    const it = out[out.length - 1]; for (const x of it.dms) it.at = Math.max(it.at, x.at);
  }
  const pinned = out.filter((x) => x.pinned); const rest = out.filter((x) => !x.pinned);
  rest.sort((a, b) => ((b.complaint && b.complaint.mine) ? 1 : 0) - ((a.complaint && a.complaint.mine) ? 1 : 0) || b.at - a.at);
  const items = [...pinned, ...rest.slice(0, 150)];
  return { items, counts: { unread: items.reduce((a, x) => a + (x.unread ? 1 : 0) + (x.dms || []).filter((y) => y.unread).length, 0), turn: items.filter((x) => x.complaint && x.complaint.mine).length } };
}

const listRaw = list;
function listDbg(user, ctx = {}) {   // تشخيص المختبر: آخر ما أُعيد لكل دور
  const r = listRaw(user, ctx);
  try { const w = ctx.who || {}; const D = (d().__inboxDbg = d().__inboxDbg || {}); D[w.role || (user.lab ? 'lab-none' : 'none')] = { lab: !!user.lab, test: !!user.test, wlab: !!w.lab, items: r.items.length, req: r.items.filter((x) => x.kind === 'request').length, all: Object.values(d().requests).filter((q) => q.assignedWorkerId).length }; } catch (_) {}
  return r;
}
module.exports = { list: listDbg, markSeen };
