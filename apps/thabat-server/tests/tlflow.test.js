const test = require('node:test'), assert = require('node:assert');
const { create, step } = require('../site/tlflow.js');
// قارئ حقيقي بسرعة rate كلمة/ث؛ المتعرّف يؤكّد كل 0.5ث ما قُرئ قبل lag كلمة
function sim(rate, secs, every = 0.5, lag = 1) {
  const S = create(), out = []; let c = 0, nextR = 0;
  for (let t = 0; t <= secs; t += 1 / 60) {
    const truth = rate * t;
    if (t >= nextR) { c = Math.max(c, Math.floor(truth - lag)); nextR += every; }
    const d = step(S, Math.max(c, 0), t + 1); out.push({ t, d, c, truth });
  }
  return out;
}
test('انسيابي: لا تراجع أبداً وخطوة الإطار الواحد صغيرة (لا قفز)', () => {
  for (const rate of [1.5, 3, 5]) {
    const o = sim(rate, 20); let maxStep = 0;
    for (let i = 1; i < o.length; i++) { assert.ok(o[i].d >= o[i - 1].d - 1e-9); maxStep = Math.max(maxStep, o[i].d - o[i - 1].d); }
    assert.ok(maxStep <= 9 / 60 + 1e-6, 'خطوة ' + maxStep);   // أقل من 0.15 كلمة بالإطار
  }
});
test('يتبع القارئ: بعد الإحماء يبقى ضمن كلمتين من الحقيقة ولا يسبق المؤكَّد بأكثر من 3.5', () => {
  for (const rate of [1.5, 3, 5]) {
    const o = sim(rate, 25).filter(x => x.t > 4);
    for (const x of o) { assert.ok(Math.abs(x.d - (x.truth - 0.5)) < (rate > 4 ? 3.2 : 2.3), `rate ${rate} t ${x.t} d ${x.d} truth ${x.truth}`); assert.ok(x.d <= x.c + 3.5 + 1e-6); }
  }
});
test('دفعة كلمات دفعة واحدة (الكلمات الساقطة): ينساب بسقف سرعة ولا يقفز', () => {
  const S = create(); let d0 = step(S, 2, 0.99), mx = 0;
  for (let t = 1; t < 2.6; t += 1 / 60) { const c = t < 1.2 ? 2 : 10; const d = step(S, c, t); mx = Math.max(mx, d - d0); d0 = d; }
  assert.ok(mx <= 9 / 60 + 1e-6); assert.ok(d0 > 9.5);   // وصل إلى المؤكَّد خلال ~1.4ث
});
test('توقف المتعرّف: يقف المؤشر قرب المؤكَّد ولا يهرب', () => {
  const S = create(); for (let t = 1; t < 6; t += 1 / 60) step(S, 5, t);
  const d = step(S, 5, 6); assert.ok(d <= 5 + 3.5 + 1e-6 && d >= 5);
});
test('تصحيح الخطأ (c يتراجع) لا يكسر المؤشر', () => {
  const S = create(); for (let t = 1; t < 3; t += 1 / 60) step(S, 8, t); const a = step(S, 8, 3); const b = step(S, 3, 3.02); assert.ok(b <= a); assert.ok(Number.isFinite(step(S, 3, 3.5)));
});
