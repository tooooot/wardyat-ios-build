'use strict';
// تتبع انسيابي للتلاوة: مؤشر عائم d (كلمة.كسر) يتحرك باستمرار بدل القفز من كلمة لأخرى.
// المبدأ: المتعرّف يعطي «مراسي» (عدد الكلمات المؤكَّدة c) متقطعة ومتأخرة؛ بينهما نقدّر موضع القارئ بسرعته الأخيرة (تقدير بالمسافة والزمن)،
// ونقيّده كي لا يسبق المؤكَّد بأكثر مما يقطعه القارئ في ~0.6ث (كلمة وربع إلى 3.5)، ولا يتراجع أبداً، ويلحق بالمراسي بتنعيم أسّي وسقف سرعة (فلا يقفز عند الدفعات).
(function () {
  const CFG = { v0: 2.4, vmin: 0.6, vmax: 6, cap: 1.25, tau: 0.16, maxv: 9, idle: 2.6, win: 4, lead0: 0.8, leadv: 0.35 };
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
    const lead = k.lead0 + k.leadv * S.v;   // التظليل يسبق صوت القارئ ليوجّهه (المؤكَّد يتأخر عن النطق بنحو كلمة)
    const target = S.c + ahead + lead;
    if (target > S.d) {
      const move = (target - S.d) * (1 - Math.exp(-dt / k.tau));
      S.d = Math.min(target, S.d + Math.min(move, k.maxv * dt));
    }
    return S.d;
  }
  // أسطر المصحف: لكل سطر عنصر .fl يُملأ بعرض مستمر بحسب d
  function lines(c, E, mk) {
    return [...c.el.querySelectorAll('.mline')].map(ln => { const sp = [...ln.querySelectorAll('.mw[data-k]')]; const idx = sp.map(x => E.findIndex(e => e.s === x)).filter(i => i >= 0); if (!idx.length) return null; const fl = document.createElement('i'); fl.className = 'fl'; ln.prepend(fl); return { ln, fl, a: Math.min(...idx), b: Math.max(...idx) }; }).filter(Boolean);
  }
  function draw(E, LN, d, mode) {
    if (mode === 'word') return;
    for (const g of LN) {
      const lr = g.ln.getBoundingClientRect(), fe = E[g.a].s, le = E[g.b].s; if (!fe || !le) continue;
      const fr = fe.getBoundingClientRect(), lf = le.getBoundingClientRect();   // الملء من أول كلمة في السطر (لا من حافة السطر: الأسطر المركّزة)
      g.fl.style.right = (lr.right - fr.right).toFixed(1) + 'px';
      let w = 0, cur = false;
      if (d >= g.b + 1) w = fr.right - lf.left;
      else if (d > g.a) {
        const i = Math.min(g.b, Math.floor(d)), sp = E[i] && E[i].s;
        if (sp) { const r = sp.getBoundingClientRect(), nx = i < g.b && E[i + 1].s ? E[i + 1].s.getBoundingClientRect().right : r.left; w = Math.max(0, fr.right - (r.right - (d - i) * (r.right - nx))); }   // المقطع = الكلمة + الفراغ بعدها: لا قفزة عند الحدود
        cur = true;
      }
      g.fl.style.width = w.toFixed(1) + 'px'; g.fl.classList.toggle('cur', cur);
      if (mode === 'focus') g.ln.classList.toggle('curline', cur);
    }
    if (mode === 'focus' && !LN[0].ln.parentNode.querySelector('.curline')) { const g = LN.find(x => d < x.a) || LN[LN.length - 1]; g && g.ln.classList.add('curline'); }
  }
  if (typeof module !== 'undefined') module.exports = { create, step, CFG };
  if (typeof window !== 'undefined') window.TlFlow = { create, step, CFG, lines, draw };
})();
