const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { liveAlign, norm } = require('../site/common.js');
const E = s => s.split(' ').map(w => ({ w }));
const H = s => norm(s).split(' ').filter(Boolean);
const fresh = () => ({ pos: 0, used: 0, bad: 0 });
test('قراءة صحيحة: كل الكلمات تُسجَّل ولا خطأ، وآخر كلمة معلّقة حتى النهائي', () => {
  const e = E('ان الذين كفروا سواء عليهم'), st = fresh();
  let r = liveAlign(e, st, H('ان الذين كفروا سواء'), false);
  assert.deepEqual(r.hits, [0, 1, 2]); assert.equal(r.err, null);
  r = liveAlign(e, st, H('ان الذين كفروا سواء عليهم'), true);
  assert.deepEqual(r.hits, [3, 4]); assert.equal(st.pos, 5);
});
test('تخطّي كلمة يُكتشف عند الكلمة التالية ويشير إلى الكلمة المتروكة', () => {
  const st = fresh(), r = liveAlign(E('ان الذين كفروا سواء عليهم ءانذرتهم'), st, H('ان الذين كفروا عليهم ءانذرتهم'), false);
  assert.equal(r.err, 3); assert.equal(r.kind, 'skip');
});
test('كلمتان خاطئتان متتاليتان = خطأ، وكلمة واحدة شاذة (لَبس تعرّف) لا تُعدّ خطأ', () => {
  const e = E('ان الذين كفروا سواء عليهم ءانذرتهم'), st = fresh();
  let r = liveAlign(e, st, H('ان الذين كفروا قطقط سواء عليهم ءانذرتهم'), false); assert.equal(r.err, null);   // شاذة ثم تعود للصحيح
  const s2 = fresh(); r = liveAlign(e, s2, H('ان الذين كفروا بيت قلم شيء'), false); assert.equal(r.err, 3); assert.equal(r.kind, 'wrong');
});
test('تسامح التعرّف: فرق حرف في كلمة طويلة مقبول، والتصاق كلمتين مقبول', () => {
  const st = fresh(), r = liveAlign(E('ذلك الكتاب لا ريب فيه'), st, H('ذلك الكتب لاريب فيه'), true);
  assert.equal(r.err, null); assert.equal(st.pos, 5);
});
test('البسملة قبل السورة اختيارية: تُقرأ أو تُترك دون خطأ', () => {
  const e = [...['بسم', 'الله', 'الرحمن', 'الرحيم'].map(w => ({ w, v: 1 })), ...E('قل هو الله احد')];
  let st = fresh(), r = liveAlign(e, st, H('بسم الله الرحمن الرحيم قل هو الله احد'), true); assert.equal(r.err, null); assert.equal(st.pos, e.length);
  st = fresh(); r = liveAlign(e, st, H('قل هو الله احد'), true); assert.equal(r.err, null); assert.equal(st.pos, e.length);
});
test('كلمات المصحف كاملة وتطابق مواضع الصفحات (604 صفحة بلا فجوة)', () => {
  const D = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'data', f), 'utf8')), W = D('words.json');
  assert.equal(Object.keys(W).length, 6236); assert.equal(D('chapters.json').length, 114);
  let miss = 0, tot = 0;
  for (let n = 1; n <= 604; n++) { const p = D('pages/p' + n + '.json'); for (const L of Object.values(p.lines)) for (const w of L) { if (w[3]) continue; tot++; const a = W[w[0]]; if (!a || !a[w[1] - 1]) miss++; } }
  assert.ok(tot > 77000); assert.equal(miss, 0);
});
test('شاشة التلاوة: بلا تعليمات فوق الصفحة، اختيار السورة، وزر الاستماع', () => {
  const k = fs.readFileSync(path.join(__dirname, '..', 'site', 'kid.html'), 'utf8'), v = fs.readFileSync(path.join(__dirname, '..', 'server', 'v2.js'), 'utf8');
  assert.ok(!k.includes('أخطأت؟ المس الكلمة ليقرأها الشيخ'));
  assert.match(k, /fit: true, page/); assert.match(k, /chapters\.json/); assert.match(k, /read-page/); assert.match(k, /liveAlign2\(L\.E/);
  assert.match(v, /sub === 'read-page' && m === 'POST'/);
});
