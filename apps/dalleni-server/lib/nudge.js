// تنبيه التأخر: إن مرّت 15 دقيقة على دور بلا إجراء يُذكَّر صاحب الدور ويُنبَّه من فوقه. لا نقل تلقائي للدور (قرار المالك).
const store = require('./store');
const MINUTES = () => Number(process.env.TURN_NUDGE_MIN || 15);
const ABOVE = { open_supervisor: 'area', open_area: 'owner', open_admin: 'owner' };
const HOLDER = { open_supervisor: 'shop', open_area: 'area', open_admin: 'owner' };

/** يعيد التنبيهات المستحقة الآن ويعلّم كل مرحلة مرة واحدة */
function due(now = Date.now()) {
  const out = [];
  for (const t of Object.values(store.data().tickets || {})) {
    if (!HOLDER[t.status] || t.reporter === 'worker') continue;
    const start = t.status === 'open_supervisor' ? (t.reopenedAt || t.createdAt) : (t.escalatedAt || t.createdAt);
    if (!start || now - start < MINUTES() * 60000) continue;
    t.nudged = t.nudged || {}; if (t.nudged[t.status] && t.nudged[t.status] >= start) continue;
    t.nudged[t.status] = now; out.push({ ticket: t, status: t.status, holder: HOLDER[t.status], above: ABOVE[t.status], mins: Math.round((now - start) / 60000) });
  }
  if (out.length) store.save();
  return out;
}
module.exports = { due, MINUTES };
