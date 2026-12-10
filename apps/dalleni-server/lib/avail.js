// مصدر واحد لـ«فني المحل المتاح لطلب» يستعمله السكرتير والملاحقة معاً (نقد 2026-12-10: كانت ثلاث نسخ بشروط مختلفة)
const store = require('./store');
const d = () => store.data();
const BUSY = ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working'];
const busy = (w) => Object.values(d().requests).some((x) => x.assignedWorkerId === w.id && BUSY.includes(x.status));
/** فنيو المحل pt لطلب r: نفس الحرفة، موثّق، له حساب، غير موقوف ولا مجمّد ولا مشغول، ولا من سُحب منه الطلب بلا مبرر. المتصل أولاً */
function team(pt, r, { except } = {}) {
  const dropped = new Set((r.dropped || []).map((x) => x.workerId).filter((id) => !((r.justify || {})[id])));
  return Object.values(d().workers).filter((w) => w.partnerId === pt.id && w.id !== except && !w.test && !w.partnerRemoved && w.verified && w.userId && !w.suspendedAt && !w.hold
    && (!w.craft || w.craft === r.craft) && !dropped.has(w.id) && !busy(w)).sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
}
module.exports = { team, busy, BUSY };
