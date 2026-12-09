// «الحل المقترح»: جدول القواعد يرتّب الخيارات بالأفضل مع سببها
const test = require('node:test'); const assert = require('node:assert');
const { solve } = require('../lib/solver');

test('أول مرة: إصلاح من الفني نفسه أولاً، وبعد زيارتين فأكثر البديل أولاً', () => {
  assert.equal(solve({ category: 'quality', visits: 1, price: 150 }).order[0], 'redo_same');
  const r = solve({ category: 'quality', visits: 2, price: 150 }); assert.equal(r.order[0], 'replacement'); assert.match(r.why.replacement, /مرات بلا حل/);
});
test('ثلاث زيارات: التعويض يتقدم على إصلاح الفني نفسه والمبلغ نصف السعر', () => {
  const r = solve({ category: 'quality', visits: 3, price: 150 }); assert.ok(r.order.indexOf('compensate') < r.order.indexOf('redo_same')); assert.equal(r.amount, 75);
});
test('لم يحضر أو سلوك غير لائق أو تقييم منخفض: البديل أولاً', () => {
  assert.equal(solve({ category: 'no_show', price: 100 }).order[0], 'replacement');
  assert.equal(solve({ category: 'behavior', price: 100 }).order[0], 'replacement');
  const r = solve({ category: 'quality', visits: 1, price: 100, rating: 3.1, ratingCount: 6, recentComplaints: 2 }); assert.equal(r.order[0], 'replacement'); assert.match(r.why.replacement, /تقييم الفني/);
});
test('خلاف السعر: التعويض أولاً. بلا مبلغ مدفوع لا تعويض ولا استرداد. العميل يرفض الفني: لا إصلاح منه', () => {
  assert.equal(solve({ category: 'price', visits: 1, price: 200 }).order[0], 'compensate');
  const z = solve({ category: 'quality', price: 0 }); assert.ok(!z.order.includes('compensate') && !z.order.includes('refund')); assert.equal(z.amount, 0);
  const n = solve({ category: 'quality', price: 100, noSame: true }); assert.ok(!n.order.includes('redo_same')); assert.equal(n.order[0], 'replacement');
});
test('المبلغ المقترح لا يتجاوز السقف ولا سعر الطلب ولا يقل عن 10', () => {
  assert.equal(solve({ category: 'price', price: 2000, cap: 200 }).amount, 200); assert.equal(solve({ category: 'price', price: 20 }).amount, 10); assert.ok(solve({ category: 'price', price: 8 }).amount <= 8);
});
