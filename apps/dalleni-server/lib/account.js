// حذف الحساب بطلب من صاحبه: يُمسح كل ما يعرّف به، وتبقى السجلات المالية مجهولة الهوية
const fs = require('fs');
const path = require('path');
const store = require('./store');
const rt = require('./realtime');
const d = () => store.data();
const ACTIVE = ['open', 'searching', 'waiting', 'assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'];

function blockers(user) {
  const out = [];
  const w = Object.values(d().workers).find((x) => x.userId === user.id);
  const mine = Object.values(d().requests).filter((r) => r.customerId === user.id && ACTIVE.includes(r.status));
  if (mine.length) out.push('لديك طلب جارٍ. أنهِه أو ألغِه أولاً');
  if (w) {
    if (Object.values(d().requests).some((r) => r.assignedWorkerId === w.id && ACTIVE.includes(r.status))) out.push('لديك مهمة جارية. أنهِها أولاً');
    const due = (d().commissions || []).filter((c) => c.workerId === w.id && c.status === 'due').reduce((a, c) => a + c.amount, 0);
    if (due > 0) out.push(`عليك مستحقات ${due} ريال للمنصة والكفيل. سدّدها أولاً`);
    if ((d().payments || []).some((p) => p.workerId === w.id && p.status === 'pending')) out.push('لديك حوالة بانتظار تأكيد الإدارة');
  }
  return out;
}

// ملفات الصوت والصور في مجلد المحادثة: تُمسح مع صاحبها، لا يكفي حذف السطر الذي يشير إليها
const chatDir = () => path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'chat');
function dropFiles(o) {
  for (const k of ['voice', 'photo']) {
    if (!o || !o[k]) continue;
    try { fs.unlinkSync(path.join(chatDir(), path.basename(String(o[k])))); } catch (e) {}
    delete o[k];
  }
  if (o) delete o.sec;
}
// all: طلب العميل المحذوف كله. وإلا فتقرير الفني المحذوف وحده مع محادثة طلبه
function wipe(r, all, workerId) {
  (r.chat || []).forEach(dropFiles); r.chat = [];
  if (r.report && (all || r.report.workerId === workerId)) { dropFiles(r.report); r.report.text = ''; }
  if (all) { (r.notes || []).forEach(dropFiles); delete r.notes; }
}

// by: اسم من حذفه من الإدارة. بلا by فهو صاحب الحساب. logged: كُتب قراره في سجله قبل الحذف
function remove(user, { by = null, logged = false } = {}) {
  const db = d(); const uid = user.id;
  const w = Object.values(db.workers).find((x) => x.userId === uid);
  if (!logged) require('./persons').note({ phone: (w && w.phone) || user.phone, email: user.email, identities: user.identities }, w ? 'worker' : 'customer', by ? 'delete' : 'self_delete', null, by);   // بصمة فقط
  for (const r of Object.values(db.requests)) {
    if (r.customerId === uid) { wipe(r, true); r.customerId = 'deleted'; r.desc = null; r.lat = Math.round(r.lat * 100) / 100; r.lng = Math.round(r.lng * 100) / 100; if (r.review) r.review.comment = ''; (r.disputes || []).forEach((x) => { x.text = ''; }); }
    if (w && r.assignedWorkerId === w.id) wipe(r, false, w.id);
  }
  if (w) { delete db.workers[w.id]; if (db.livetest && db.livetest.worker === w.id) delete db.livetest.worker; }
  if (db.support) delete db.support[uid];   // رسائل الدعم تُحذف مع الحساب
  for (const [t, id] of Object.entries(db.sessions || {})) if (id === uid) delete db.sessions[t];
  for (const [id, wl] of Object.entries(db.waitlist || {})) if (wl && wl.userId === uid) delete db.waitlist[id];
  db.deletions = (db.deletions || []).concat([{ at: Date.now(), role: w ? 'worker' : 'customer' }]).slice(-500);   // سجل مجهول بلا هوية
  try { rt.emit(uid, 'logout', {}); } catch (e) {}
  // المحل والمؤسسة يبقيان بلا صاحب حساب فيُربطان من جديد بدعوة
  for (const p of Object.values(db.partners || {})) if (p.userId === uid) { delete p.userId; p.ownerLeft = Date.now(); }
  for (const e of Object.values(db.establishments || {})) if (e.userId === uid) delete e.userId;
  delete db.users[uid]; store.save();
}
module.exports = { blockers, remove };
