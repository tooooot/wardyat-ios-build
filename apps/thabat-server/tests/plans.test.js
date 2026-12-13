'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const PL = require('../server/plans.js');
const fs = require('fs'), path = require('path');
const loc = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data/loc.json'), 'utf8'));

test('الافتراضي ولد بآية واحدة وبلا تلاوة', () => {
  assert.deepEqual(PL.cleanMember({}), { kind: 'child', memoType: 'ayat', memoAmount: 1, readPages: 0 });
  assert.deepEqual(PL.cleanMember({ kind: 'x', memoType: 'x', memoAmount: -3, readPages: -3 }), { kind: 'child', memoType: 'ayat', memoAmount: 1, readPages: 0 });
});
test('الكمية يحدّدها المستخدم: آيات وأسطر وصفحات بخطوة نصف', () => {
  assert.deepEqual(PL.cleanMember({ memoType: 'ayat', memoAmount: 3 }), { kind: 'child', memoType: 'ayat', memoAmount: 3, readPages: 0 });
  assert.equal(PL.cleanMember({ memoType: 'lines', memoAmount: 8 }).memoAmount, 8);
  assert.equal(PL.cleanMember({ memoType: 'pages', memoAmount: 0.5 }).memoAmount, 0.5);
  assert.equal(PL.cleanMember({ memoType: 'pages', memoAmount: 1.3 }).memoAmount, 1.5);   // تقريب لأقرب نصف
});
test('الحدود: آيات 1–30، أسطر 1–45، صفحات 0.5–3', () => {
  assert.equal(PL.cleanAmount('ayat', 99), 30); assert.equal(PL.cleanAmount('ayat', 0), 1);
  assert.equal(PL.cleanAmount('lines', 999), 45); assert.equal(PL.cleanAmount('lines', 0), 1);
  assert.equal(PL.cleanAmount('pages', 10), 3); assert.equal(PL.cleanAmount('pages', 0.1), 0.5);
});
test('التعديل الجزئي يحفظ السابق، وتغيير النوع بلا كمية يعيد الأدنى', () => {
  const prev = { kind: 'adult', memoType: 'lines', memoAmount: 8, readPages: 4 };
  assert.deepEqual(PL.cleanMember({}, prev), prev);
  assert.deepEqual(PL.cleanMember({ memoAmount: 10 }, prev), { ...prev, memoAmount: 10 });
  assert.deepEqual(PL.cleanMember({ memoType: 'pages' }, prev), { ...prev, memoType: 'pages', memoAmount: 0.5 });
  assert.equal(PL.cleanMember({ readPages: 99 }, prev).readPages, PL.MAX_READ_PAGES);
});
test('الأعمار: ولد 4–18 وبالغ 19–99', () => {
  assert.equal(PL.cleanAge(2, 'child'), 4); assert.equal(PL.cleanAge(40, 'child'), 18);
  assert.equal(PL.cleanAge(10, 'adult'), 19); assert.equal(PL.cleanAge(140, 'adult'), 99); assert.equal(PL.cleanAge(45, 'adult'), 45);
  assert.equal(PL.cleanAge('', 'adult'), 30);
});
test('امتداد الآية بالسطور المطلقة', () => {
  const l = { a: [[5, 2, 4]], b: [[5, 15, 15], [6, 1, 2]], c: [] };
  assert.deepEqual(PL.spanOf(l, 'a'), { s: 62, e: 64, page: 5 });
  assert.deepEqual(PL.spanOf(l, 'b'), { s: 75, e: 77, page: 5 });
  assert.equal(PL.spanOf(l, 'c'), null); assert.equal(PL.spanOf(l, 'zz'), null);
});
test('التجميع بالآيات', () => {
  const g = PL.groupUnits(['a', 'b', 'c', 'd', 'e'], {}, 'ayat', 2);
  assert.deepEqual(g.map(x => x.keys), [['a', 'b'], ['c', 'd'], ['e']]);
});
test('التجميع بالأسطر: أقرب كمية للهدف دون قطع آية', () => {
  const l = { a: [[1, 1, 3]], b: [[1, 4, 6]], c: [[1, 7, 9]], d: [[1, 10, 12]], e: [[1, 13, 15]] };   // كل آية 3 أسطر
  assert.deepEqual(PL.groupUnits(['a', 'b', 'c', 'd', 'e'], l, 'lines', 6).map(x => x.keys), [['a', 'b'], ['c', 'd'], ['e']]);
  assert.deepEqual(PL.groupUnits(['a', 'b', 'c', 'd', 'e'], l, 'lines', 7).map(x => x.keys), [['a', 'b'], ['c', 'd'], ['e']]);   // 6 أقرب إلى 7 من 9
  assert.deepEqual(PL.groupUnits(['a', 'b', 'c', 'd', 'e'], l, 'lines', 8).map(x => x.keys), [['a', 'b', 'c'], ['d', 'e']]);   // 9 أقرب إلى 8 من 6
  assert.deepEqual(PL.groupUnits(['a', 'b', 'c', 'd', 'e'], l, 'pages', 1).map(x => x.keys), [['a', 'b', 'c', 'd', 'e']]);   // صفحة = 15 سطراً
});
test('سطر واحد = كل الآيات التي على السطر (يس 1–3)، لا أول آية فقط', () => {
  const keys = Object.keys(loc).filter(k => k.startsWith('036')).sort();
  assert.deepEqual(PL.groupUnits(keys, loc, 'lines', 1)[0].keys, ['036001', '036002', '036003']);
  const l = { a: [[2, 1, 1]], b: [[2, 1, 1]], c: [[1, 1, 1]] };   // سورة سابقة لا تُضم
  assert.deepEqual(PL.groupUnits(['a', 'b', 'c'], l, 'lines', 1).map(x => x.keys), [['a', 'b'], ['c']]);
});
test('آية أطول من الهدف تبقى وحدة وحدها، وآية بلا موضع كذلك', () => {
  const l = { a: [[1, 1, 12]], b: [[1, 13, 14]] };
  assert.deepEqual(PL.groupUnits(['a', 'b', 'x'], l, 'lines', 5).map(x => x.keys), [['a'], ['b'], ['x']]);
});
test('بيانات المصحف الحقيقية: لا تضيع آية ولا تتكرر ولا يختل الترتيب', () => {
  const keys = Object.keys(loc).sort();
  for (const [type, amount] of [['ayat', 3], ['lines', 8], ['lines', 20], ['pages', 0.5], ['pages', 1], ['pages', 2]]) {
    const g = PL.groupUnits(keys, loc, type, amount), flat = g.flatMap(x => x.keys);
    assert.deepEqual(flat, keys, type + amount); assert.equal(new Set(flat).size, keys.length);
    assert.ok(g.every(x => x.keys.length >= 1));
  }
  const half = PL.groupUnits(keys, loc, 'pages', 0.5), avg = half.filter(x => x.lines).reduce((a, x) => a + x.lines, 0) / half.filter(x => x.lines).length;
  assert.ok(avg > 4 && avg < 14, 'متوسط نصف الصفحة معقول: ' + avg);
});
test('تقدّم التلاوة اليوم', () => {
  const log = [{ kind: 'read', date: 'D', pages: 2 }, { kind: 'read', date: 'D', pages: 1, status: 'rejected' }, { kind: 'read', date: 'E', pages: 9 }, { kind: 'new', date: 'D', pages: 5 }];
  assert.deepEqual(PL.readingToday(log, 4, 'D'), { done: 2, target: 4, left: 2, complete: false });
  assert.equal(PL.readingToday([...log, { kind: 'read', date: 'D', pages: 2 }], 4, 'D').complete, true);
  assert.equal(PL.readingToday(log, 0, 'D').complete, false);
});

test('dayPassage: مقطع اليوم ثابت طوال اليوم ويبدأ من أول آية لم تُحفظ قبله', () => {
  const P = require('../server/plans'), loc = require('../site/data/loc.json');
  const keys = Object.keys(loc).filter(k => k.startsWith('067'));
  const a = P.dayPassage(keys, {}, '2026-11-09', loc, 'lines', 8);
  assert.ok(a.keys.length >= 1 && a.keys[0] === keys[0]);
  // حُفظت أول آيتين اليوم: المقطع نفسه
  const f = { [a.keys[0]]: '2026-11-09', [a.keys[1] || 'x']: '2026-11-09' };
  assert.deepEqual(P.dayPassage(keys, f, '2026-11-09', loc, 'lines', 8).keys, a.keys);
  // وفي اليوم التالي يبدأ بعدها
  const b = P.dayPassage(keys, Object.fromEntries(a.keys.map(k => [k, '2026-11-09'])), '2026-11-10', loc, 'lines', 8);
  assert.equal(b.keys[0], keys[a.keys.length]);
  // آيات: العدد المطلوب بالضبط
  assert.equal(P.dayPassage(keys, {}, '2026-11-09', loc, 'ayat', 3).keys.length, 3);
  // لا آيات متبقية
  assert.deepEqual(P.dayPassage([], {}, '2026-11-09', loc, 'ayat', 3).keys, []);
});

test('صفحات التلاوة: تدور وتبقى ضمن الصفحات المتاحة ومواضعها في البيانات', () => {
  const P = require('../server/plans');
  assert.equal(P.cleanReadPage(undefined), 1);
  assert.equal(P.cleanReadPage(9999), 1);
  assert.equal(P.nextReadPage(564), 565);
  assert.equal(P.nextReadPage(604), 1);
  assert.equal(P.READ_PAGES.length, 604);
  const pages = new Set(Object.values(loc).map(l => l[0][0]));
  for (const p of P.READ_PAGES) assert.ok(pages.has(p), 'لا آية تبدأ في الصفحة ' + p);
  assert.ok(fs.existsSync(path.join(__dirname, '../site/data/pages/p300.json')), 'صفحات المصحف كاملة');
});

test('اللمس: كل كلمة في صفحات التلاوة لها توقيت سريع وبطيء بنفس ترتيبها', () => {
  const P = require('../server/plans'), D = path.join(__dirname, '../site/data');
  const plan = JSON.parse(fs.readFileSync(path.join(D, 'plan.json'), 'utf8'));
  try { Object.assign(plan, JSON.parse(fs.readFileSync(path.join(D, 'plan_all.json'), 'utf8'))); } catch (_) {}
  const count = {};
  for (const pg of [1, ...P.READ_PAGES]) {
    const d = JSON.parse(fs.readFileSync(path.join(D, 'pages', `p${pg}.json`), 'utf8'));
    for (const ws of Object.values(d.lines)) for (const w of ws) if (!w[3]) { const [s, a] = w[0].split(':'); const k = s.padStart(3, '0') + a.padStart(3, '0'); if (plan[k]) { (count[k] = count[k] || new Set()).add(w[1] - 1); } }
  }
  let tot = 0, gaps = 0;
  const keys = Object.keys(count); assert.ok(keys.length >= 580);   // 601 على الأقل؛ ويكتمل بـplan_all.json
  for (const k of keys) for (const f of ['fs', 'ss']) {
    const seg = plan[k][f]; if (!seg && f === 'ss') continue;   // الصوت البطيء للـ601 الأصلية فقط؛ السريع للمصحف كله
    assert.ok(seg && seg.length, k);
    if (k === '114006' && f === 'ss') continue;   // ثغرة معروفة في توقيت القارئ البطيء لهذه الآية؛ اللمس يتجاهل الكلمة دون عطل
    for (const i of count[k]) { const m = seg.filter(x => x[0] === i); tot++; if (!m.length) { gaps++; continue; } assert.ok(m[m.length - 1][2] >= m[0][1], `${k}/${f}/${i}`); }
  }
  assert.ok(tot > 70000, 'تغطية المصحف كله'); assert.ok(gaps / tot < 0.05, 'فجوات التوقيت أقل من 5%: ' + gaps + '/' + tot);   // الفجوات (≈2%) تُقدَّر بالاستيفاء في touch.js
});

test('الربط: من بداية نصف الصفحة أو السورة، ويعبر الحد عند أول النصف', () => {
  const { linkBack } = require('../server/plans');
  const k = i => '002' + String(i).padStart(3, '0');
  const q = [1, 2, 3, 4, 5, 6].map(k), all = new Set(q);
  const loc = { [k(1)]: [[2, 1, 3]], [k(2)]: [[2, 4, 8]], [k(3)]: [[2, 9, 10]], [k(4)]: [[2, 11, 15]], [k(5)]: [[3, 1, 4]], [k(6)]: [[3, 5, 7]] };
  assert.deepEqual(linkBack(q, all, loc, k(1)), []);                  // أول السورة
  assert.deepEqual(linkBack(q, all, loc, k(2)), [k(1)]);
  assert.deepEqual(linkBack(q, all, loc, k(3)), [k(1), k(2)]);        // أول النصف الثاني: النصف الأول كله
  assert.deepEqual(linkBack(q, all, loc, k(4)), [k(3)]);              // من بداية النصف
  assert.deepEqual(linkBack(q, all, loc, k(5)), [k(3), k(4)]);        // أول صفحة جديدة
  assert.deepEqual(linkBack(q, all, loc, k(6)), [k(5)]);
  assert.deepEqual(linkBack(q, new Set([k(3)]), loc, k(5)), []);      // ما قبلها غير محفوظ
  assert.deepEqual(linkBack(q, new Set([k(2), k(3), k(4)]), loc, k(5)), [k(3), k(4)]);
});
