'use strict';
// الأعضاء والخطط (1.3.0): الولد والبالغ (أب/أم/جدة) بخطط مختلفة، والنقاط هي نفسها.
//  • kind: child | adult
//  • memoType + memoAmount: كمية الحفظ اليومية يحدّدها المستخدم من الإعدادات: ayat (آيات) | lines (أسطر) | pages (صفحات بخطوة نصف). تُقصّ عند نهاية آية دائماً.
//  • readPages: هدف التلاوة اليومي بالصفحات (0 = لا خطة تلاوة)
const KINDS = ['child', 'adult'], TYPES = ['ayat', 'lines', 'pages'];
const RANGE = { ayat: [1, 30, 1], lines: [1, 45, 1], pages: [0.5, 3, 0.5] };   // [أدنى، أعلى، خطوة]
const LINES_PER_PAGE = 15;
const MAX_READ_PAGES = 20;

function cleanAmount(type, v) {
  const [lo, hi, st] = RANGE[type], n = Math.round((+v || lo) / st) * st;
  return Math.max(lo, Math.min(hi, n));
}
function cleanMember(b, prev) {
  b = b || {}; prev = prev || {};
  const kind = KINDS.includes(b.kind) ? b.kind : KINDS.includes(prev.kind) ? prev.kind : 'child';
  const memoType = TYPES.includes(b.memoType) ? b.memoType : TYPES.includes(prev.memoType) ? prev.memoType : 'ayat';
  const memoAmount = cleanAmount(memoType, b.memoAmount !== undefined ? b.memoAmount : memoType === prev.memoType ? prev.memoAmount : undefined);   // تغيير النوع بلا كمية يعيد الحدّ الأدنى
  const rp = b.readPages !== undefined ? b.readPages : prev.readPages;
  const readPages = Math.max(0, Math.min(MAX_READ_PAGES, Math.round(+rp) || 0));
  return { kind, memoType, memoAmount, readPages };
}

// العمر: الولد 4–18، والبالغ 19–99
function cleanAge(age, kind) {
  const a = Math.round(+age);
  if (kind === 'adult') return Math.max(19, Math.min(99, Number.isFinite(a) && a > 0 ? a : 30));
  return Math.max(4, Math.min(18, Number.isFinite(a) && a > 0 ? a : 8));
}

// امتداد الآية على المصحف بسطور مطلقة (صفحة×15+سطر): من أول موضع إلى آخر موضع. null إن لم يُعرف
function spanOf(loc, key) {
  const l = loc && loc[key]; if (!Array.isArray(l) || !l.length || !Array.isArray(l[0])) return null;
  const abs = (pg, ln) => (pg - 1) * LINES_PER_PAGE + ln, f = l[0], e = l[l.length - 1];
  if (!(f[0] > 0)) return null;
  return { s: abs(f[0], f[1]), e: abs(e[0], e[2]), page: f[0] };
}

// تجميع مفاتيح الآيات المتتالية (بترتيب الطابور) إلى وحدات حفظ بالكمية المطلوبة؛ لا تُقطع آية.
function groupUnits(keys, loc, type, amount) {
  type = TYPES.includes(type) ? type : 'ayat'; amount = cleanAmount(type, amount);
  const out = [];
  if (type === 'ayat') {
    for (let i = 0; i < keys.length; i += amount) { const ks = keys.slice(i, i + amount); out.push({ id: ks[0], keys: ks, page: (spanOf(loc, ks[0]) || {}).page || null }); }
    return out;
  }
  const target = type === 'pages' ? amount * LINES_PER_PAGE : amount;
  let cur = null;
  const push = () => { if (cur) { out.push({ id: cur.keys[0], keys: cur.keys, page: cur.page, lines: cur.e - cur.s + 1 }); cur = null; } };
  for (const k of keys) {
    const sp = spanOf(loc, k);
    if (!sp) { push(); out.push({ id: k, keys: [k], page: null, lines: 0 }); continue; }   // آية بلا موضع تبقى وحدها
    if (!cur) { cur = { keys: [k], s: sp.s, e: sp.e, page: sp.page }; continue; }
    const with_ = Math.max(cur.e, sp.e) - cur.s + 1, now = cur.e - cur.s + 1;
    // الأقرب للهدف؛ ولا تُغلق الوحدة عند بلوغه: بقية الآيات القصيرة على السطر نفسه منها. (سورة سابقة في المصحف لا تُضم بعد البلوغ)
    if (Math.abs(with_ - target) <= Math.abs(now - target) && (now < target || sp.s >= cur.s)) { cur.keys.push(k); cur.e = Math.max(cur.e, sp.e); }
    else { push(); cur = { keys: [k], s: sp.s, e: sp.e, page: sp.page }; }
  }
  push(); return out;
}

// مرساة الربط: بداية نصف الصفحة (سطر 1 أو 9) أو بداية السورة أيهما أقرب. ترجع مفاتيح الآيات المحفوظة التي تسبق `key` موصولة.
// إن كانت `key` أول آية في نصفها رجعنا نصفاً كاملاً قبلها، فيبقى الربط عبر الحد بين النصفين.
function linkBack(queueKeys, known, loc, key) {
  const halfOf = k => { const l = loc && loc[k]; return Array.isArray(l) && l.length && l[0][0] > 0 ? l[0][0] * 2 + (l[0][1] > 8 ? 1 : 0) : null; };
  const out = []; let min = halfOf(key), cur = key;
  for (let i = queueKeys.indexOf(key) - 1; i >= 0; i--) {
    const k = queueKeys[i];
    if (k.slice(0, 3) !== key.slice(0, 3) || +k.slice(3) !== +cur.slice(3) - 1 || !known.has(k)) break;
    const h = halfOf(k);
    if (!out.length) { if (h === null || min === null) { out.push(k); break; } if (h < min) min = h; }
    if (h === null || h < min) break;
    out.unshift(k); cur = k;
  }
  return out;
}

// تقدّم التلاوة اليوم: سجل القراءة [{date, kind:'read', pages}] → {done, target, left, complete}
function readingToday(log, readPages, date) {
  const done = (log || []).filter(s => s.kind === 'read' && s.date === date && s.status !== 'rejected').reduce((a, s) => a + Math.max(0, +s.pages || 0), 0);
  return { done, target: readPages, left: Math.max(0, readPages - done), complete: readPages > 0 && done >= readPages };
}

// مقطع حفظ اليوم: من أول آية لم تُحفظ قبل `date` (فتبقى الآيات المحفوظة اليوم ضمنه فيثبت الهدف طوال اليوم)
function dayPassage(queueKeys, firstDates, date, loc, type, amount) {
  const rest = queueKeys.filter(k => !(firstDates[k] && firstDates[k] < date)).slice(0, 120);
  const u = rest.length ? groupUnits(rest, loc, type, amount)[0] : null;
  return { keys: u ? u.keys : [], page: u ? u.page : null, lines: u ? u.lines || null : null };
}

// صفحات التلاوة: المصحف كاملاً (604 صفحة) بترتيب القراءة؛ تدور بعد الأخيرة
const READ_PAGES = Array.from({ length: 604 }, (_, i) => i + 1);
const nextReadPage = p => { const i = READ_PAGES.indexOf(+p); return READ_PAGES[(i + 1) % READ_PAGES.length]; };
const cleanReadPage = p => READ_PAGES.includes(+p) ? +p : READ_PAGES[0];

module.exports = { READ_PAGES, nextReadPage, cleanReadPage, dayPassage, KINDS, TYPES, RANGE, MAX_READ_PAGES, cleanMember, cleanAmount, cleanAge, spanOf, groupUnits, linkBack, readingToday };
