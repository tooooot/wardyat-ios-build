'use strict';
// الأعضاء والخطط (1.3.0): الولد والبالغ (أب/أم/جدة) بخطط مختلفة، والنقاط هي نفسها.
//  • kind: child | adult
//  • memoUnit: وحدة الحفظ الجديد  ayah | half (نصف صفحة) | page (صفحة)
//  • readPages: هدف التلاوة اليومي بالصفحات (0 = لا خطة تلاوة)
const KINDS = ['child', 'adult'], UNITS = ['ayah', 'half', 'page'];
const MAX_READ_PAGES = 20, HALF_LINE = 8;   // مصحف المدينة 15 سطراً: الأسطر 1–8 النصف الأول و9–15 الثاني

function cleanMember(b, prev) {
  b = b || {}; prev = prev || {};
  const kind = KINDS.includes(b.kind) ? b.kind : KINDS.includes(prev.kind) ? prev.kind : 'child';
  const unit = UNITS.includes(b.memoUnit) ? b.memoUnit : UNITS.includes(prev.memoUnit) ? prev.memoUnit : 'ayah';
  const rp = b.readPages !== undefined ? b.readPages : prev.readPages;
  const readPages = Math.max(0, Math.min(MAX_READ_PAGES, Math.round(+rp) || 0));
  return { kind, memoUnit: unit, readPages };
}

// العمر: الولد 4–18، والبالغ 19–99
function cleanAge(age, kind) {
  const a = Math.round(+age);
  if (kind === 'adult') return Math.max(19, Math.min(99, Number.isFinite(a) && a > 0 ? a : 30));
  return Math.max(4, Math.min(18, Number.isFinite(a) && a > 0 ? a : 8));
}

// الصفحة والنصف لآية: من أول موضع لها في loc ({مفتاح: [[صفحة, سطرالبداية, سطرالنهاية], ...]})
function placeOf(loc, key) {
  const l = loc && loc[key]; if (!Array.isArray(l) || !l.length || !Array.isArray(l[0])) return null;
  const [page, line] = l[0]; if (!(page > 0)) return null;
  return { page, half: line <= HALF_LINE ? 1 : 2 };
}

// تجميع مفاتيح الآيات المتتالية (بترتيب الطابور) إلى وحدات حفظ: ayah | half | page
function groupUnits(keys, loc, unit) {
  const out = [];
  if (!UNITS.includes(unit) || unit === 'ayah') return keys.map(k => ({ id: k, keys: [k], page: (placeOf(loc, k) || {}).page || null }));
  for (const k of keys) {
    const p = placeOf(loc, k), id = p ? (unit === 'page' ? 'p' + p.page : 'p' + p.page + 'h' + p.half) : 'k' + k;   // آية بلا موضع تبقى وحدة وحدها
    const last = out[out.length - 1];
    if (last && last.id === id) last.keys.push(k); else out.push({ id, keys: [k], page: p ? p.page : null, half: p && unit === 'half' ? p.half : null });
  }
  return out;
}

// تقدّم التلاوة اليوم: سجل القراءة [{date, kind:'read', pages}] → {done, target, left, complete}
function readingToday(log, readPages, date) {
  const done = (log || []).filter(s => s.kind === 'read' && s.date === date && s.status !== 'rejected').reduce((a, s) => a + Math.max(0, +s.pages || 0), 0);
  return { done, target: readPages, left: Math.max(0, readPages - done), complete: readPages > 0 && done >= readPages };
}

module.exports = { KINDS, UNITS, MAX_READ_PAGES, cleanMember, cleanAge, placeOf, groupUnits, readingToday };
