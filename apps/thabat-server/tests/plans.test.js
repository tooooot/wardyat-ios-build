'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const PL = require('../server/plans.js');
const fs = require('fs'), path = require('path');
const loc = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data/loc.json'), 'utf8'));

test('الافتراضي ولد بوحدة آية وبلا تلاوة', () => {
  assert.deepEqual(PL.cleanMember({}), { kind: 'child', memoUnit: 'ayah', readPages: 0 });
  assert.deepEqual(PL.cleanMember({ kind: 'x', memoUnit: 'x', readPages: -3 }), { kind: 'child', memoUnit: 'ayah', readPages: 0 });
});
test('البالغ ونصف الصفحة و٤ صفحات', () => {
  assert.deepEqual(PL.cleanMember({ kind: 'adult', memoUnit: 'half', readPages: 4 }), { kind: 'adult', memoUnit: 'half', readPages: 4 });
});
test('التعديل الجزئي يحفظ السابق ويحدّ الصفحات بعشرين', () => {
  const prev = { kind: 'adult', memoUnit: 'page', readPages: 4 };
  assert.deepEqual(PL.cleanMember({ readPages: 99 }, prev), { kind: 'adult', memoUnit: 'page', readPages: PL.MAX_READ_PAGES });
  assert.deepEqual(PL.cleanMember({}, prev), prev);
});
test('الأعمار: ولد 4–18 وبالغ 19–99', () => {
  assert.equal(PL.cleanAge(2, 'child'), 4); assert.equal(PL.cleanAge(40, 'child'), 18);
  assert.equal(PL.cleanAge(10, 'adult'), 19); assert.equal(PL.cleanAge(140, 'adult'), 99); assert.equal(PL.cleanAge(45, 'adult'), 45);
  assert.equal(PL.cleanAge('', 'adult'), 30);
});
test('موضع الآية: صفحة ونصف من أول موضع', () => {
  const l = { a: [[5, 2, 2]], b: [[5, 8, 9], [6, 1, 2]], c: [[5, 9, 12]] };
  assert.deepEqual(PL.placeOf(l, 'a'), { page: 5, half: 1 });
  assert.deepEqual(PL.placeOf(l, 'b'), { page: 5, half: 1 });   // الحدّ: السطر 8 ضمن النصف الأول
  assert.deepEqual(PL.placeOf(l, 'c'), { page: 5, half: 2 });
  assert.equal(PL.placeOf(l, 'zz'), null);
});
test('التجميع: آية ونصف وصفحة', () => {
  const l = { a: [[5, 1, 3]], b: [[5, 5, 8]], c: [[5, 9, 12]], d: [[6, 1, 4]] }, keys = ['a', 'b', 'c', 'd'];
  assert.equal(PL.groupUnits(keys, l, 'ayah').length, 4);
  const h = PL.groupUnits(keys, l, 'half'); assert.deepEqual(h.map(x => x.keys), [['a', 'b'], ['c'], ['d']]); assert.deepEqual(h.map(x => x.half), [1, 2, 1]);
  const p = PL.groupUnits(keys, l, 'page'); assert.deepEqual(p.map(x => x.keys), [['a', 'b', 'c'], ['d']]);
});
test('كل آية في الطابور تنتمي لوحدة واحدة فقط، وتحفظ الترتيب (بيانات حقيقية)', () => {
  const keys = Object.keys(loc).sort();
  for (const unit of ['half', 'page']) {
    const g = PL.groupUnits(keys, loc, unit), flat = g.flatMap(x => x.keys);
    assert.deepEqual(flat, keys); assert.equal(new Set(flat).size, keys.length);
    assert.ok(g.length < keys.length, unit + ' يجمع آيات');
  }
  const pages = new Set(keys.map(k => PL.placeOf(loc, k).page)).size;
  assert.ok(PL.groupUnits(keys, loc, 'page').length >= pages);   // آية عابرة لصفحتين قد تفصل بعد وحدة؛ لا تقل عن عدد الصفحات
});
test('تقدّم التلاوة اليوم', () => {
  const log = [{ kind: 'read', date: 'D', pages: 2 }, { kind: 'read', date: 'D', pages: 1, status: 'rejected' }, { kind: 'read', date: 'E', pages: 9 }, { kind: 'new', date: 'D', pages: 5 }];
  assert.deepEqual(PL.readingToday(log, 4, 'D'), { done: 2, target: 4, left: 2, complete: false });
  assert.equal(PL.readingToday([...log, { kind: 'read', date: 'D', pages: 2 }], 4, 'D').complete, true);
  assert.equal(PL.readingToday(log, 0, 'D').complete, false);
});
