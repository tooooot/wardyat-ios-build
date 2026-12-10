// «السكرتير» يلاحق صاحب كل دور بإشعار حتى يؤدي خطوته (طلب المالك 2026-12-10).
// لكل مستلم: أهم مهمة عنده الآن. أول ظهورها إشعار، ثم تذكير كل مدة بحسب أهميتها حتى تُحل، بحد أقصى في اليوم.
// لا إشعارات غير عاجلة ليلاً (11م–7ص بتوقيت السعودية). البديل حين يعجز صاحب الدور يظهر عند من فوقه في سكرتيره (tasks.js).
const store = require('./store');
const H = 3600e3;
const REPEAT = { critical: 1 * H, warn: 4 * H, info: 24 * H };
const MAX_DAY = { critical: 6, warn: 3, info: 1 };
const night = (t) => { const h = new Date(t + 3 * H).getUTCHours(); return h >= 23 || h < 7; };

/** recipients: [{ key, userId, items: () => [...], silentFirst?, type }] · ping(userId, payload) */
function tick(recipients, ping, now = Date.now()) {
  const st = (store.data().secretary = store.data().secretary || {});
  let changed = false; const sent = [];
  for (const rc of recipients) {
    if (!rc.userId) continue;
    let items; try { items = rc.items() || []; } catch (e) { continue; }
    const mine = (st[rc.key] = st[rc.key] || {});
    for (const id of Object.keys(mine)) if (!items.some((t) => t.id === id)) { delete mine[id]; changed = true; }   // حُلّت
    const top = items[0]; if (!top) continue;
    const rec = mine[top.id];
    const sev = REPEAT[top.sev] ? top.sev : 'info';
    if (!rec) {
      mine[top.id] = { first: now, last: now, n: rc.silentFirst ? 0 : 1, day: now }; changed = true;
      if (rc.silentFirst || (night(now) && sev !== 'critical')) { if (!rc.silentFirst) mine[top.id].n = 0; continue; }
    } else {
      if (now - rec.day > 24 * H) { rec.day = now; rec.n = 0; }
      if (now - rec.last < REPEAT[sev] || rec.n >= MAX_DAY[sev] || (night(now) && sev !== 'critical')) continue;
      rec.last = now; rec.n++; changed = true;
    }
    const again = rec ? 'تذكير: ' : '';
    ping(rc.userId, { title: `السكرتير: ${again}${top.what}`.slice(0, 110), body: String(top.todo || '').slice(0, 180), data: { type: rc.type || 'secretary', task: top.id }, tag: `sec-${rc.key}`, urgent: sev === 'critical', badge: items.length });
    sent.push({ key: rc.key, task: top.id });
  }
  if (changed) store.save();
  return sent;
}

module.exports = { tick, REPEAT, MAX_DAY };
