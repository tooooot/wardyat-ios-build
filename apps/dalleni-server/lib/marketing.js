// «انشر اليوم»: خطة محتوى 14 يوماً (marketing_plan.json) لتيك توك وإنستغرام وإكس، بحالة نشر لكل (يوم، منصة).
// المنشور يُحسب «ينتظر» فقط إن حلّ يومه ومادته (صورة/فيديو) موجودة في مجلد مصنع الصور، فلا يطلب الإجراء ما لا يمكن نشره.
// لا نشر آلي: يُنسخ النص وتُنشر المادة بيد المسوّق ثم يُعلَّم «تم النشر».
const fs = require('fs');
const path = require('path');
const store = require('./store');

const PLAN = require('./marketing_plan.json');
const PLATS = [['tt', 'تيك توك'], ['ig', 'إنستغرام'], ['x', 'إكس']];
const PLAT_IDS = PLATS.map((p) => p[0]);
const KEY_RE = /^(\d{1,2}):(tt|ig|x)$/;
// اليوم يبدأ الساعة 8 صباحاً بتوقيت السعودية (+3): فلا يصل إشعار «منشور جديد» في منتصف الليل
const hourKsa = (ms) => new Date(ms + 3 * 3600e3).getUTCHours();
const LATE_HOUR = () => Number(process.env.POST_LATE_HOUR || 20);   // بعد الثامنة مساءً: منشور اليوم غير المنشور يُصعَّد للمدير
const dayNo = (ms) => Math.floor((ms + (3 - 8) * 3600e3) / 86400e3);

// صور مولَّدة معيبة لا تُنشر حتى تُرفع نسخة أحدث بنفس الاسم (يتحقق من تاريخ الملف)
const HOLD = {};   // لا مواد محجوزة الآن (الخطة فيديوهات فقط)

const st = () => { const d = store.data(); return d.marketing || (d.marketing = { done: {} }); };

function view({ adsDir, baseUrl, now = Date.now() }) {
  const s = st(); const started = !!s.startedAt;
  const LAST = Math.max(...PLAN.map((p) => p.d));   // آخر يوم فيه مادة؛ تُضاف فيديوهات كل أسبوع فيطول
  const raw = started ? dayNo(now) - dayNo(s.startedAt) + 1 : 0; const cur = started ? Math.min(LAST, raw) : 0;
  const city = (s.city || '').trim();
  const items = [];
  for (const p of PLAN) {
    const f = path.join(adsDir, p.file);
    let ready = fs.existsSync(f); let held = null;
    const hold = HOLD[p.file];
    if (ready && hold && fs.statSync(f).mtimeMs <= hold.mtimeMs + 1000) { ready = false; held = hold.note; }
    const isVid = /\.mp4$/.test(p.file);
    for (const [pid, pname] of PLATS) {
      const raw = p[pid]; if (!raw) continue;
      const key = `${p.d}:${pid}`; const doneAt = (s.done || {})[key] || null;
      items.push({
        key, day: p.d, platform: pid, platformName: pname, kind: p.k, file: p.file, fmt: p.fmt, ready, held, video: isVid,
        media: ready ? `${baseUrl}/api/ads/${isVid ? 'vid' : 'img'}/${p.file}` : null,
        text: city ? raw.replace(/\{المدينة\}/g, city) : raw, needsCity: !city && /\{المدينة\}/.test(raw),
        done: !!doneAt, doneAt, doneBy: ((s.doneBy || {})[key] || {}).by || null, due: started && p.d <= cur,
      });
    }
  }
  const pending = items.filter((i) => i.due && i.ready && !i.done);
  const late = pending.filter((i) => i.day < cur || hourKsa(now) >= LATE_HOUR());   // متأخر: من يوم سابق، أو منشور اليوم بعد ساعة التصعيد
  return { started, startedAt: s.startedAt || null, day: cur, total: LAST, ahead: started ? Math.max(0, LAST - raw) : null, city, items, pending: pending.length, late: late.length, lateTops: late.slice(0, 3).map((i) => `يوم ${i.day} · ${i.platformName}`),
    waitingMedia: items.filter((i) => i.due && !i.ready && !i.done).length, tops: pending.slice(0, 3).map((i) => `يوم ${i.day} · ${i.platformName}`) };
}

const start = (now = Date.now()) => { const s = st(); if (!s.startedAt) { s.startedAt = now; store.save(); } return s.startedAt; };
const setCity = (c) => { const s = st(); s.city = String(c || '').trim().slice(0, 40); store.save(); return s.city; };
function mark(key, undo, now = Date.now(), by = null) {
  if (!KEY_RE.test(String(key))) return false;
  const [d] = String(key).split(':'); if (!PLAN.some((p) => String(p.d) === d)) return false;
  const s = st(); s.done = s.done || {}; s.doneBy = s.doneBy || {};
  if (undo) { delete s.done[key]; delete s.doneBy[key]; } else { s.done[key] = now; s.doneBy[key] = { by: by ? String(by).slice(0, 40) : null, at: now }; }
  store.save(); return true;
}

module.exports = { view, start, setCity, mark, PLAN, PLAT_IDS };
