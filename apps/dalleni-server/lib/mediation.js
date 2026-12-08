// السلطات الثلاث على العامل عند النزاع: المحل (المشرف، وهو أول الدرجات في tickets.js)، ثم الكفيل، ثم شيخ الجالية.
// الكفيل والشيخ بلا حساب ولا صلاحية في النظام: رابط خاص (/m/<token>) يرى فيه بلاغات من يخصّه ويردّ بنتيجة وملاحظة، فتُسجَّل في البلاغ
// وترجع للإدارة لتقرّر. لا يرون بيانات العميل (لا اسم ولا جوال ولا عنوان). الدعوة تُرسل يدوياً بواتساب (لا بوتات).
const store = require('./store');
const cfg = require('./config');
const d = () => store.data();
const now = () => Date.now();
const ROLE = { sponsor: 'الكفيل', elder: 'شيخ الجالية' };
const NATIONS = ['سوداني', 'مصري', 'باكستاني', 'يمني', 'بنغالي', 'هندي', 'إثيوبي', 'سعودي', 'أخرى'];
const OUTCOMES = { settled: 'تواصلت مع العامل وتمت التسوية', pledge: 'أتعهد بإعادة العامل لإصلاح العمل', denies: 'العامل ينكر', refused: 'العامل رفض التعاون', needs_admin: 'أحتاج تدخل الإدارة' };
const all = () => (d().mediators = d().mediators || {});
const byToken = (t) => Object.values(all()).find((m) => m.token === t);

function findOrCreate(role, { name, phone, nationality }) {
  if (!ROLE[role] || !phone) return null;
  let m = Object.values(all()).find((x) => x.role === role && x.phone === phone);
  if (!m) { m = { id: store.id('m'), role, name: String(name || '').trim().slice(0, 60) || ROLE[role], phone, nationality: NATIONS.includes(nationality) ? nationality : null, token: store.token(), status: 'pending', createdAt: now() }; all()[m.id] = m; }
  return m;
}
// يحدّد سلطات العامل (من نموذج التسجيل أو من الإدارة). الشيخ والكفيل يبقيان «بانتظار اعتماد الإدارة» حتى لا تصل البلاغات لمن لم يُتحقَّق منه
function setAuthorities(w, { nationality, elderName, elderPhone, sponsorName, sponsorPhone }, normPhone) {
  if (nationality) w.nationality = NATIONS.includes(nationality) ? nationality : 'أخرى';
  const ep = normPhone(elderPhone); if (ep) { const m = findOrCreate('elder', { name: elderName, phone: ep, nationality: w.nationality }); w.elderId = m.id; }
  const sp = normPhone(sponsorPhone); if (sp) { const m = findOrCreate('sponsor', { name: sponsorName, phone: sp }); w.sponsorMediatorId = m.id; }
  store.save();
}
// سلاسل الدرجات لعامل: المحل ثم الكفيل ثم الشيخ
function chain(w) {
  const pt = w.partnerId && !w.partnerRemoved ? (d().partners || {})[w.partnerId] : null;
  const out = [{ role: 'shop', label: 'المحل', name: pt ? pt.name : null, phone: pt ? pt.phone : null, status: pt ? pt.status : 'none' }];
  for (const [role, id] of [['sponsor', w.sponsorMediatorId], ['elder', w.elderId]]) {
    const m = id && all()[id];
    out.push({ role, label: ROLE[role], name: m ? m.name : null, phone: m ? m.phone : null, status: m ? m.status : 'none', mediatorId: m ? m.id : null });
  }
  return out;
}
const inviteText = (m, t) => `السلام عليكم ${m.name}،\nعندنا بلاغ على أحد جماعتكم في «معلم» (${(d().workers[t.workerId] || {}).name || ''}) ونريد عونكم في حله بالتي هي أحسن.\nافتح الرابط وردّ بما تيسّر: ${cfg.baseUrl}/m/${m.token}`;

// يدعو الوسيط (كفيل/شيخ) لبلاغ: مرة واحدة لكل دور، وللمعتمد فقط
function invite(t, role) {
  const w = d().workers[t.workerId]; if (!w) return { ok: false, error: 'لا عامل' };
  const mid = role === 'elder' ? w.elderId : role === 'sponsor' ? w.sponsorMediatorId : null; const m = mid && all()[mid];
  if (!m) return { ok: false, error: `لم يُحدَّد ${ROLE[role] || 'الوسيط'} لهذا العامل` };
  if (m.status !== 'active') return { ok: false, error: `${ROLE[role]} بانتظار اعتماد الإدارة` };
  t.mediation = t.mediation || [];
  let e = t.mediation.find((x) => x.role === role);
  if (!e) { e = { role, mediatorId: m.id, at: now(), status: 'sent' }; t.mediation.push(e); t.log = t.log || []; t.log.push({ at: now(), by: 'system', text: `أُحيل البلاغ إلى ${ROLE[role]}` }); store.save(); }
  return { ok: true, entry: e, wa: `https://wa.me/${m.phone}?text=${encodeURIComponent(inviteText(m, t))}` };
}
// عند وصول البلاغ للإدارة يُدعى الكفيل ثم الشيخ تلقائياً إن كانا معتمدَين (الإرسال يدوي من الإدارة)
function begin(t) { for (const r of ['sponsor', 'elder']) invite(t, r); }

const CAT = () => require('./tickets').CATS.customer;
function casesFor(m) {
  return Object.values(require('./tickets').all()).filter((t) => (t.mediation || []).some((x) => x.mediatorId === m.id)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 40).map((t) => {
    const w = d().workers[t.workerId] || {}; const r = d().requests[t.requestId] || {}; const mine = t.mediation.find((x) => x.mediatorId === m.id);
    return { id: t.id, worker: w.name || '', craft: r.craft || null, category: CAT()[t.category] || t.category, price: r.price || 0, at: t.createdAt, open: ['open_admin', 'open_area', 'open_supervisor'].includes(t.status),
      mine: { status: mine.status, outcome: mine.outcome || null, note: mine.note || '', answeredAt: mine.answeredAt || null } };
  });
}
function answer(m, id, { outcome, note }) {
  if (m.status !== 'active') return { ok: false, error: 'حسابك بانتظار اعتماد الإدارة' };
  const t = require('./tickets').all()[id]; const e = t && (t.mediation || []).find((x) => x.mediatorId === m.id);
  if (!e) return { ok: false, error: 'البلاغ غير موجود' };
  if (!OUTCOMES[outcome]) return { ok: false, error: 'اختر نتيجة' };
  Object.assign(e, { status: 'answered', outcome, note: String(note || '').slice(0, 300), answeredAt: now() });
  t.log = t.log || []; t.log.push({ at: now(), by: m.role, text: `${ROLE[m.role]} ${m.name}: ${OUTCOMES[outcome]}${e.note ? ' — ' + e.note : ''}` });
  if (outcome === 'refused') { const w = d().workers[t.workerId]; if (w) w.mediationRefusals = (w.mediationRefusals || 0) + 1; }
  store.save(); return { ok: true };
}
const approve = (id, yes = true) => { const m = all()[id]; if (!m) return false; m.status = yes ? 'active' : 'rejected'; store.save(); return true; };

// ما تراه الإدارة: بلاغات مفتوحة بسلطاتها وردودها + الوسطاء بانتظار الاعتماد
function adminView() {
  const tk = require('./tickets');
  const cases = Object.values(tk.all()).filter((t) => ['open_admin', 'open_area', 'open_supervisor'].includes(t.status) && t.reporter === 'customer').sort((a, b) => b.createdAt - a.createdAt).slice(0, 60).map((t) => {
    const w = d().workers[t.workerId] || {};
    return { ...tk.row(t), refusals: w.mediationRefusals || 0, chain: chain(w).map((c) => {
      const e = (t.mediation || []).find((x) => x.role === c.role); const m = c.mediatorId && all()[c.mediatorId];
      return { ...c, invited: !!e, answer: e && e.status === 'answered' ? { outcome: OUTCOMES[e.outcome], note: e.note } : null, wa: m && m.status === 'active' ? `https://wa.me/${m.phone}?text=${encodeURIComponent(inviteText(m, t))}` : null };
    }) };
  });
  const pending = Object.values(all()).filter((m) => m.status === 'pending').map((m) => ({ id: m.id, role: m.role, roleName: ROLE[m.role], name: m.name, phone: m.phone, nationality: m.nationality,
    workers: Object.values(d().workers).filter((w) => w.elderId === m.id || w.sponsorMediatorId === m.id).map((w) => w.name) }));
  const active = Object.values(all()).filter((m) => m.status === 'active').map((m) => ({ id: m.id, role: m.role, roleName: ROLE[m.role], name: m.name, phone: m.phone, nationality: m.nationality, link: `${cfg.baseUrl}/m/${m.token}`,
    workers: Object.values(d().workers).filter((w) => w.elderId === m.id || w.sponsorMediatorId === m.id).length }));
  return { cases, pending, active };
}
module.exports = { ROLE, NATIONS, OUTCOMES, byToken, setAuthorities, chain, invite, begin, casesFor, answer, approve, adminView, findOrCreate };
