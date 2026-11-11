'use strict';
// تتبع انسيابي للتلاوة: مؤشر عائم d (كلمة.كسر) يتحرك باستمرار بدل القفز من كلمة لأخرى.
// المبدأ: المتعرّف يعطي «مراسي» (عدد الكلمات المؤكَّدة c) متقطعة ومتأخرة؛ بينهما نقدّر موضع القارئ بسرعته الأخيرة (تقدير بالمسافة والزمن)،
// ونقيّده كي لا يسبق المؤكَّد بأكثر مما يقطعه القارئ في ~0.6ث (كلمة وربع إلى 3.5)، ولا يتراجع أبداً، ويلحق بالمراسي بتنعيم أسّي وسقف سرعة (فلا يقفز عند الدفعات).
(function () {
  const CFG = { v0: 2.4, vmin: 0.6, vmax: 6, cap: 1.25, tau: 0.16, maxv: 9, idle: 2.6, win: 4 };
  function create(cfg) { return { c: 0, d: 0, tc: 0, t: 0, v: (cfg || CFG).v0, hist: [], k: Object.assign({}, CFG, cfg) }; }
  // c = عدد الكلمات المؤكَّدة الآن، now = ثوانٍ؛ يرجع الموضع المعروض d
  function step(S, c, now) {
    const k = S.k;
    if (!S.t) { S.t = now; S.tc = now; S.c = c; S.d = Math.max(S.d, c); S.hist = [[now, c]]; return S.d; }
    const dt = Math.max(0, Math.min(0.25, now - S.t)); S.t = now;
    if (c > S.c) {   // مرساة جديدة: نقدّر السرعة من نافذة الثواني الأخيرة
      S.c = c; S.tc = now; S.hist.push([now, c]); while (S.hist.length > 1 && now - S.hist[0][0] > k.win) S.hist.shift();
      const h0 = S.hist[0], dtw = now - h0[0];
      if (dtw > 0.6 && c > h0[1]) S.v = Math.max(k.vmin, Math.min(k.vmax, 0.5 * S.v + 0.5 * ((c - h0[1]) / dtw)));
    } else if (c < S.c) { S.c = c; S.hist = [[now, c]]; S.d = Math.min(S.d, c); S.tc = now; }   // تراجع (أعاد القارئ/صحّح): نعيد الأساس
    const idle = now - S.tc > k.idle;
    // الهدف: المؤكَّد + ما قطعه القارئ منذ آخر مرساة بسرعته، مقيّداً بسقف
    const cap = Math.min(3.5, Math.max(k.cap, 0.5 + 0.6 * S.v));   // القارئ السريع يسبق المؤكَّد بأكثر
    const ahead = idle ? 0.3 : Math.min(cap, S.v * (now - S.tc));
    const target = S.c + ahead;
    if (target > S.d) {
      const move = (target - S.d) * (1 - Math.exp(-dt / k.tau));
      S.d = Math.min(target, S.d + Math.min(move, k.maxv * dt));
    }
    return S.d;
  }
  if (typeof module !== 'undefined') module.exports = { create, step, CFG };
  if (typeof window !== 'undefined') window.TlFlow = { create, step, CFG };
})();
