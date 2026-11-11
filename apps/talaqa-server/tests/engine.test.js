'use strict';
// اختبارات خفيفة لمحرك القراءة (تعمل بـ node بلا اعتماديات، ثوانٍ قليلة)
const assert = require('assert'), E = require('../site/engine.js');
const T = 'ذَهَبَ الْوَلَدُ إِلَى الْمَدْرَسَةِ مَعَ أَخِيهِ.'.split(' ');
let ok = 0; const t = (name, f) => { f(); ok++; console.log('✓', name); };

t('norm يزيل التشكيل ويوحّد الألف والتاء المربوطة', () => { assert.strictEqual(E.norm('الْمَدْرَسَةِ'), 'المدرسه'); assert.strictEqual(E.norm('إِلَى'), 'الي'); });
t('محاذاة قراءة صحيحة كاملة', () => {
  const a = E.align(T.map(E.norm), E.norm('ذهب الولد الى المدرسه مع اخيه').split(' '));
  assert.strictEqual(a.frontier, 6); assert.ok(a.st.every(x => x === E.OK));
});
t('كلمة متروكة وسط الجملة', () => {
  const a = E.align(T.map(E.norm), E.norm('ذهب الولد المدرسه مع اخيه').split(' '));
  assert.strictEqual(a.frontier, 6); assert.strictEqual(a.st[2], E.SKIP); assert.strictEqual(a.st[3], E.OK);
});
t('استبدال كلمة', () => {
  const a = E.align(T.map(E.norm), E.norm('ذهب الولد الى المكتبه مع اخيه').split(' '));
  assert.strictEqual(a.st[3], E.SUB);
});
t('قراءة جزئية: التقدّم عند آخر كلمة مسموعة فقط', () => {
  const a = E.align(T.map(E.norm), E.norm('ذهب الولد').split(' '));
  assert.strictEqual(a.frontier, 2);
});
t('كلمات زائدة مسموعة لا تفسد المحاذاة', () => {
  const a = E.align(T.map(E.norm), E.norm('ذهب ذهب الولد الى المدرسه').split(' '));
  assert.strictEqual(a.frontier, 4); assert.ok(a.st.every(x => x === E.OK));
});
t('المتتبّع: تقدّم، توقف، مساعدة، تخطٍّ، إنهاء', () => {
  const tr = E.createTracker(T, { now: 0, helpAfter: 4 });
  assert.strictEqual(tr.tick(60000), null);       // لم يبدأ الكلام بعد: لا مساعدة ولو مرّ وقت طويل
  tr.feed('ذهب الولد', 1000); assert.strictEqual(tr.frontier, 2);
  assert.strictEqual(tr.tick(2000), null);
  assert.strictEqual(tr.tick(5500), 2);            // توقف 4.5 ثوانٍ عند الكلمة الثالثة
  tr.help(2, 5500); assert.strictEqual(tr.tick(6000), null);
  tr.skip(9000); assert.strictEqual(tr.frontier, 3);
  tr.feed('ذهب الولد المدرسه مع اخيه', 12000); assert.strictEqual(tr.frontier, 6);
  const r = tr.finish(13000);
  assert.strictEqual(r.w.length, 6); assert.ok((r.w[2] & E.HELP) && (r.w[2] & 3) === E.SKIP);
  assert.strictEqual(r.w[3] & 3, E.OK);
  const s = E.summarize(r.w, r.secs); assert.strictEqual(s.help, 1); assert.ok(s.acc < 100);
});
t('المتتبّع: يكتشف التردد من فجوة طويلة', () => {
  const tr = E.createTracker(T, { now: 0 });
  tr.feed('ذهب', 800); tr.feed('ذهب الولد', 1500); tr.feed('ذهب الولد الى', 2200);
  tr.feed('ذهب الولد الى المدرسه', 9000);   // 6.8 ثانية قبل «المدرسة»
  tr.feed('ذهب الولد الى المدرسه مع اخيه', 9800);
  const r = tr.finish(10000); assert.ok(r.w[3] & E.HES, 'المدرسة متردَّد فيها'); assert.ok(!(r.w[1] & E.HES));
});
t('المتتبّع: المتعرّف يراجع نصه للخلف فلا يتراجع التقدّم', () => {
  const tr = E.createTracker(T, { now: 0 });
  tr.feed('ذهب الولد الى', 1000); tr.feed('ذهب', 1200); assert.strictEqual(tr.frontier, 3);
});
t('بطء البداية لا يُحسب توقفاً', () => {
  const tr = E.createTracker(T, { now: 0, helpAfter: 6 });
  assert.strictEqual(tr.tick(20000), null);
  tr.feed('ذهب', 9000);                            // بدأ بعد 9 ثوانٍ
  assert.strictEqual(tr.tick(12000), null);        // 3 ثوانٍ فقط منذ آخر كلمة
  assert.strictEqual(tr.tick(15500), 1);           // 6.5 ثوانٍ: الآن يتوقف
});
t('نتائج المتعرّف التراكمية المتكررة (أندرويد) لا تسبّب تقدّماً كاذباً', () => {
  const R = (...x) => x.map(s => [{ transcript: s }]);
  const tr = E.createTracker(T, { now: 0 });
  tr.feed(E.joinResults(R('ذهب', 'ذهب الولد', 'ذهب')), 1000);   // مراجعة للخلف
  assert.ok(tr.frontier <= 2 && tr.frontier >= 1);
});
t('تقطيع المقاطع', () => {
  assert.deepStrictEqual(E.syllabify('الْمَدْرَسَةِ'), ['الْمَدْ', 'رَ', 'سَ', 'ةِ']);
  assert.deepStrictEqual(E.syllabify('كِتَابٌ'), ['كِ', 'تَا', 'بٌ']);
  assert.strictEqual(E.syllabify('الْمَلْعَبْ').join(''), 'الْمَلْعَبْ');
});
t('السمات والخلط بين الحروف', () => {
  assert.ok(E.features('الْمَدْرَسَةِ').includes('long') && E.features('الْمَدْرَسَةِ').includes('al'));
  assert.ok(E.features('قِطَّةْ').includes('shadda'));
  assert.deepStrictEqual(E.confusion('سمك', 'شمك'), ['سش']);
  assert.deepStrictEqual(E.confusion('كتاب', 'كتابه'), []);
});
t('joinResults لا يكرر النتائج التراكمية', () => {
  const R = (...x) => x.map(s => [{ transcript: s }]);
  assert.strictEqual(E.joinResults(R('ذهب', 'ذهب الولد', 'ذهب الولد الى')), 'ذهب الولد الى');
});
t('الإنجليزية: تطبيع وأرقام واختصارات', () => {
  assert.strictEqual(E.norm("I can't go, it's 7 o'clock."), 'i cant go its seven oclock');
  assert.ok(E.isEn('Hello') && !E.isEn('مرحبا'));
});
t('الإنجليزية: مطابقة صارمة cat≠cut وسماح بحرف في الكلمات الطويلة', () => {
  assert.ok(!E.isMatch('cat', 'cut') && !E.isMatch('bake', 'cake'));
  assert.ok(E.isMatch('neighborhood', 'neighbourhood') && E.isMatch('seven', 'seven'));
});
t('الإنجليزية: محاذاة قراءة مع كلمة متروكة', () => {
  const T2 = 'the cat sat on a mat'.split(' ');
  const a = E.align(T2.map(E.norm), E.norm('the cat on a mat').split(' '));
  assert.strictEqual(a.st[2], E.SKIP); assert.strictEqual(a.frontier, 6);
});
t('الإنجليزية: تقطيع المقاطع', () => {
  assert.deepStrictEqual(E.syllabifyEn('table'), ['ta', 'ble']);
  assert.deepStrictEqual(E.syllabifyEn('cake'), ['cake']);
  assert.deepStrictEqual(E.syllabifyEn('yesterday'), ['yes', 'ter', 'day']);
  assert.deepStrictEqual(E.syllabifyEn('important'), ['im', 'por', 'tant']);
  assert.strictEqual(E.syllabifyEn('neighborhood').join(''), 'neighborhood');
  assert.deepStrictEqual(E.syllabifyEn('neighborhood').slice(0, 2), ['neigh', 'bor']);
  assert.deepStrictEqual(E.syllabify('cat'), ['cat']);
});
t('الإنجليزية: سمات والخلط', () => {
  assert.ok(E.features('thought').includes('digraph') && E.features('beautiful').includes('vowelteam'));
  assert.deepStrictEqual(E.confusion('bed', 'ded'), ['bd']);
});

// ───── القراءة الموجَّهة (بلا زر «انتهيت») ─────
t('موجَّه: لمسة مبكرة لا تُحتسب ولا قفز على كلمة', () => {
  const g = E.createGuided(T, { now: 0 });
  assert.strictEqual(g.tap(100).ok, false); assert.strictEqual(g.frontier, 0);
  assert.strictEqual(g.tap(g.minMs(0) + 1).ok, true); assert.strictEqual(g.frontier, 1);
  assert.strictEqual(g.tap(g.minMs(0) + 50).ok, false, 'الكلمة التالية تحتاج زمنها');
});
t('موجَّه: الكلمة الأطول تحتاج زمناً أطول', () => {
  const g = E.createGuided(['و', 'الْمُسْتَشْفَيَاتِ'], { now: 0 });
  assert.ok(g.minMs(1) > g.minMs(0)); assert.ok(g.minMs(1) <= 2500);
});
t('موجَّه: يمرّ على كل الكلمات تسلسلياً وينتهي تلقائياً بزمن كل كلمة', () => {
  const g = E.createGuided(T, { now: 0 }); let now = 0, last;
  for (let i = 0; i < T.length; i++) { now += g.minMs(i) + 200; last = g.tap(now); assert.strictEqual(last.ok, true); }
  assert.strictEqual(last.done, true); assert.strictEqual(g.frontier, T.length);
  const r = g.finish(now); assert.strictEqual(r.w.length, T.length); assert.ok(r.w.every(c => (c & 3) === E.OK));
  assert.ok(r.g.every(x => x > 0), 'زمن كل كلمة محفوظ'); assert.ok(r.secs >= 1);
  assert.strictEqual(g.tap(now + 5000).ok, false, 'بعد النهاية لا شيء');
});
t('موجَّه: التعثّر (زمن طويل) يُعلَّم والمساعدة تظهر مرة واحدة عند التوقف', () => {
  const g = E.createGuided(T, { now: 0, helpAfter: 5 }); let now = 0;
  now += g.minMs(0) + 100; g.tap(now);
  now += g.minMs(1) + 100; g.tap(now);
  assert.strictEqual(g.tick(now + 1000), null);
  assert.strictEqual(g.tick(now + 5100), 2, 'توقف 5 ثوانٍ عند الكلمة 2');
  g.help(2); assert.strictEqual(g.tick(now + 9000), null, 'لا تتكرر المساعدة');
  now += 9000; g.tap(now);                                    // تعثّر طويل عند الكلمة 2
  for (let i = 3; i < T.length; i++) { now += g.minMs(i) + 100; g.tap(now); }
  const r = g.finish(now);
  assert.ok(r.w[2] & E.HES, 'الكلمة المتعثَّر بها'); assert.ok(r.w[2] & E.HELP, 'وطُلبت لها مساعدة'); assert.strictEqual(r.w[1] & E.HES, 0);
});
t('موجَّه: قراءة ناقصة (خرج قبل النهاية) تُعدّ الباقي متروكاً', () => {
  const g = E.createGuided(T, { now: 0 }); g.tap(g.minMs(0) + 10);
  const r = g.finish(5000); assert.strictEqual(r.w[0], E.OK); assert.strictEqual(r.w[1] & 3, E.SKIP); assert.strictEqual(E.summarize(r.w, r.secs).skipped, T.length - 1);
});
console.log(`\n${ok} اختبارات نجحت`);
