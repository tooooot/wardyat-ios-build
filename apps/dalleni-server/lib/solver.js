// «الحل المقترح»: جدول قواعد بسيط يرتّب خيارات الحل بالأفضل مع سببه وأثره. اقتراح لا قرار: القرار لصاحب الدور.
// المدخلات: نوع الشكوى، عدد الزيارات السابقة، تقييم الفني وشكاواه الأخيرة، سعر الطلب، رفض العميل للفني نفسه.
const DAY = 86400e3;

/** يعيد { order: [مفاتيح بالأفضل أولاً], why: {مفتاح: سبب}, amount: مبلغ تعويض مقترح } */
function solve({ category, visits = 1, rating = null, ratingCount = 0, recentComplaints = 0, price = 0, noSame = false, cap = 200 }) {
  const score = { redo_same: 50, replacement: 40, compensate: 20, refund: 15, reject: 0 };
  const why = {};
  const bump = (k, n, w) => { score[k] += n; if (n > 0 && w) why[k] = why[k] ? `${why[k]}؛ ${w}` : w; };
  if (category === 'no_show') { bump('replacement', 40, 'الفني لم يحضر'); bump('redo_same', -30); }
  if (category === 'behavior') { bump('replacement', 50, 'سلوك غير لائق من الفني'); bump('redo_same', -40); }
  if (category === 'price') { bump('compensate', 45, 'خلاف على السعر'); bump('refund', 30, 'خلاف على السعر'); bump('redo_same', -30); }
  if (category === 'quality' || category === 'other' || !category) bump('redo_same', 15, 'أسرع حل وبلا كلفة على العميل');
  if (visits >= 2) { bump('replacement', 25, `زار العميل ${visits} مرات بلا حل`); bump('redo_same', -20); }
  if (visits >= 3) { bump('compensate', 30, 'تكررت الزيارات'); bump('refund', 20, 'تكررت الزيارات'); }
  if (ratingCount >= 3 && rating != null && rating < 4) { bump('replacement', 25, `تقييم الفني ${Math.round(rating * 10) / 10}`); bump('redo_same', -10); }
  if (recentComplaints >= 2) bump('replacement', 20, `${recentComplaints} شكاوى على الفني هذا الشهر`);
  if (noSame) { score.redo_same = -1; bump('replacement', 100, 'العميل لا يريد الفني نفسه'); }
  if (!(price > 0)) { score.compensate = -1; score.refund = -1; }
  const order = Object.keys(score).filter((k) => score[k] >= 0).sort((a, b) => score[b] - score[a]);
  if (!why.redo_same && order.includes('redo_same')) why.redo_same = 'أسرع حل وبلا كلفة على العميل';
  const amount = price > 0 ? Math.max(10, Math.min(cap, price, Math.round(price * (visits >= 3 ? 0.5 : 0.3) / 5) * 5 || 10)) : 0;
  return { order, why, amount };
}

/** سياق الحل من الملف والتذكرة */
function contextOf(d, c, t) {
  const w = d.workers[t.workerId] || {};
  const recent = Object.values(d.tickets || {}).filter((x) => x.id !== t.id && x.workerId === t.workerId && x.reporter === 'customer' && Date.now() - x.createdAt < 30 * DAY).length;
  return { category: t.category, visits: (c.chain || []).filter((r) => r.assignedWorkerId).length, rating: w.rating, ratingCount: w.ratingCount || 0, recentComplaints: recent, price: Number(c.root.price) || 0, noSame: !!t.noSame, cap: Number(process.env.CLAIM_CAP || 200) };
}

module.exports = { solve, contextOf };
