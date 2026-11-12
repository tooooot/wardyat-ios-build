const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { liveAlign2, resync } = require('../site/tl2.js');
const { norm } = require('../site/common.js');
const E = s => s.split(' ').map(w => ({ w }));
const H = s => norm(s).split(' ').filter(Boolean);
const fresh = () => ({ pos: 0, used: 0, bad: 0 });
const T = { tol: 1 }, S = { tol: 0 };
const ayah = 'ان الذين كفروا سواء عليهم ءانذرتهم ام لم تنذرهم لا يؤمنون';

test('قراءة صحيحة: بلا خطأ في الوضعين', () => {
  for (const o of [T, S]) { const st = fresh(), r = liveAlign2(E(ayah), st, H(ayah), true, o); assert.equal(r.err, null); assert.equal(st.pos, 11); }
});
test('سرعة: المتعرّف أسقط كلمة واحدة ← يكمل ولا يوقف (متسامح)، ويوقف في الصارم', () => {
  const st = fresh(), r = liveAlign2(E(ayah), st, H('ان الذين كفروا عليهم ءانذرتهم ام لم تنذرهم لا يؤمنون'), true, T);
  assert.equal(r.err, null); assert.equal(st.pos, 11); assert.deepEqual(r.soft, [3]);
  const s2 = fresh(); assert.equal(liveAlign2(E(ayah), s2, H('ان الذين كفروا عليهم ءانذرتهم ام لم تنذرهم لا يؤمنون'), true, S).err, 3);
});
test('سرعة: إسقاط كلمات يُقبل إن أكّدته الكلمة التالية', () => {
  const st = fresh(), r = liveAlign2(E(ayah), st, H('ان الذين كفروا سواء ءانذرتهم ام لم تنذرهم لا يؤمنون'), true, T);   // سقطت «عليهم» فقط
  assert.equal(r.err, null); assert.deepEqual(r.soft, [4]); assert.equal(st.pos, 11);
  const s2 = fresh(), r2 = liveAlign2(E(ayah), s2, H('ان الذين كفروا تنذرهم لا يؤمنون'), true, T);   // سقطت 5 كلمات (3..7) وأكّدتها «لا»
  assert.equal(r2.err, null); assert.equal(s2.pos, 11);
});
test('تخطٍّ حقيقي كبير يبقى خطأ حتى في المتسامح', () => {
  const st = fresh(), r = liveAlign2(E(ayah), st, H('ان الذين كفروا تنذرهم قلم'), true, T);   // «تنذرهم» أمامنا بخمس كلمات لكن التي بعدها لا تؤكّد
  assert.equal(r.err, 3); assert.equal(r.kind, 'skip');
});
test('كلمتان خاطئتان لا تكفيان في المتسامح؛ ثلاث خطأ', () => {
  const st = fresh(), r = liveAlign2(E(ayah), st, H('ان الذين كفروا بيت قلم'), false, T); assert.equal(r.err, null);
  const s2 = fresh(), r2 = liveAlign2(E(ayah), s2, H('ان الذين كفروا بيت قلم شيء باب'), false, T); assert.equal(r2.err, 3); assert.equal(r2.kind, 'wrong');
});
test('التصاق ثلاث كلمات وانقسام كلمة', () => {
  const st = fresh(), r = liveAlign2(E('الم ذلك الكتاب لا ريب فيه'), st, H('الم ذلك الكتاب لاريبفيه'), true, T);
  assert.equal(r.err, null); assert.equal(st.pos, 6);
  const s2 = fresh(), r2 = liveAlign2(E('ذلك الكتاب لا ريب'), s2, H('ذلك ال كتاب لا ريب'), true, T); assert.equal(r2.err, null); assert.equal(s2.pos, 4);
});
test('آخر كلمة معلّقة حتى النهائي، والبسملة اختيارية', () => {
  const st = fresh(); liveAlign2(E(ayah), st, H('ان الذين'), false, T); assert.equal(st.pos, 1);
  const e = [...['بسم', 'الله', 'الرحمن', 'الرحيم'].map(w => ({ w, v: 1 })), ...E('قل هو الله احد')], s2 = fresh();
  assert.equal(liveAlign2(e, s2, H('قل هو الله احد'), true, T).err, null); assert.equal(s2.pos, e.length);
});
test('الصفحة التجريبية موجودة وفيها اختيار السورة وسجل التشخيص', () => {
  const p = fs.readFileSync(path.join(__dirname, '..', 'site', 'tl-test.html'), 'utf8');
  assert.ok(p.includes('liveAlign2') && p.includes("id: 'dbg'") && p.includes("'aria-label': 'السورة'"));
});
test('مزامنة: القارئ سبق المؤشر بأسطر ← قفز للأمام لا للخلف، ولا قفز على كلمات قصيرة', () => {
  const long = 'ان الذين كفروا سواء عليهم ءانذرتهم ام لم تنذرهم لا يؤمنون ختم الله على قلوبهم وعلى سمعهم وعلى ابصارهم غشاوة ولهم عذاب عظيم';
  const e = E(long), st = { pos: 2, used: 0, bad: 0 };
  const r = resync(e, st, H('ختم الله على قلوبهم وعلى سمعهم'), { tol: 1 }); assert.equal(r.j, 14); assert.equal(r.end, 17);   // وعلى سمعهم ← آخر ثلاث
  assert.equal(resync(e, { pos: 20, used: 0 }, H('ان الذين كفروا'), { tol: 1 }), null);   // الخلف لا يُقبل
  assert.equal(resync(e, st, H('لا ام لم'), { tol: 1 }), null);   // قصيرة جداً
});
test('مزامنة بكلمتين طويلتين عند تعذّر الثلاث', () => {
  const e = E('ان الذين كفروا سواء عليهم ءانذرتهم ام لم تنذرهم لا يؤمنون ختم الله على قلوبهم وعلى سمعهم');
  const r = resync(e, { pos: 1, used: 0 }, H('كلام ءانذرتهم تنذرهم'), { tol: 1 }); assert.equal(r, null);   // غير متتاليتين
  const r2 = resync(e, { pos: 1, used: 0 }, H('قلوبهم وعلى سمعهم'), { tol: 1 }); assert.equal(r2.j, 14);
  const r3 = resync(e, { pos: 1, used: 0 }, H('xx قلوبهم وعلى'), { tol: 1 }); assert.ok(r3 && r3.j === 14 && r3.end === 16);
});
test('كلمة مُبدَلة (خالقهم بدل ربهم) تُعلَّم خطأً ويستمر التتبع؛ والمُسقَطة لا تُعلَّم', () => {
  const e = E('على هدى من ربهم واولئك هم المفلحون');
  const st = fresh(), r = liveAlign2(e, st, H('على هدى من خالقهم واولئك هم المفلحون'), true, T);
  assert.equal(r.err, null); assert.deepEqual(r.wrong, [3]); assert.equal(st.pos, 7);
  const s2 = fresh(), r2 = liveAlign2(e, s2, H('على هدى من واولئك هم المفلحون'), true, T);
  assert.deepEqual(r2.wrong, []); assert.deepEqual(r2.soft, [3]);
});
test('تنويع سماع (ربي بدل رب، فانف بدل فانفخ) لا يُعلَّم أحمر؛ الكلمة البعيدة تُعلَّم', () => {
  const e = E('قالت رب اني يكون لي ولد');
  const st = fresh(), r = liveAlign2(e, st, H('قالت ربي اني يكون لي ولد'), true, T); assert.deepEqual(r.wrong, []);
  const e2 = E('على هدى من ربهم واولئك هم المفلحون');
  const s2 = fresh(), r2 = liveAlign2(e2, s2, H('على هدى من خالقهم واولئك هم المفلحون'), true, T); assert.deepEqual(r2.wrong, [3]);
});
test('إعادة تشغيل جلسة حقيقية: لا حمرة كثيرة ولا يتوقف التتبع', () => {
  const { replay } = require('../tools/replay.js'), f = path.join(__dirname, 'fixtures', 'tl_session_p56.json');
  if (!fs.existsSync(f)) return;
  const r = replay(JSON.parse(fs.readFileSync(f)).log); assert.ok(r.reach >= r.n - 3, 'بلغ نهاية الصفحة'); assert.ok(r.red <= 6, 'حمرة قليلة: ' + r.red);
});
