'use strict';
// محاذاة التلاوة الحيّة v2 (نسخة تجريبية): تتحمّل القراءة السريعة (كلمات يسقطها المتعرّف أو يدمجها أو يقسمها)
// بلا إيقاف التتبّع، وتُبقي الكلمة الحمراء للأخطاء الواضحة. opts.tol: 0 صارم (كالسابق تقريباً) | 1 متسامح (الافتراضي).
(function () {
  const lev = (typeof window !== 'undefined' && window.__lev) || function (a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  };
  const mk = tol => (a, b) => {
    if (a === b) return true;
    const m = Math.min(a.length, b.length);
    if (tol) return (m >= 3 && lev(a, b) <= 1) || (m >= 6 && lev(a, b) <= 2) || (m >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2);   // قطع آخر الكلمة عند السرعة
    return (m >= 4 && lev(a, b) <= 1) || (m >= 7 && lev(a, b) <= 2);
  };
  // E = [{w, v?}] بترتيب الصفحة؛ st = {pos, used, bad, soft}؛ H = كلمات المسموع المطبَّعة (تراكمية)
  // يرجع {hits:[فهارس], err, kind, soft:[فهارس افترضنا قراءتها لأن المتعرّف أسقطها]}
  function liveAlign2(E, st, H, final, opts) {
    const tol = !opts || opts.tol === undefined ? 1 : opts.tol, sw = mk(tol);
    const WIN = tol ? 6 : 3, MAXSKIP = tol ? 2 : 0, BADMAX = tol ? 3 : 2;
    const hits = [], soft = [], wrong = []; let err = null, kind = '';
    const lim = final ? H.length : Math.max(st.used, H.length - 1);
    const real = i => E[i] && !E[i].v;
    while (st.used < lim && err === null && st.pos < E.length) {
      const h = H[st.used], e = E[st.pos];
      if (e.v) {   // البسملة الافتراضية: إن لم تُقرأ تُتجاوز
        if (sw(e.w, h)) { st.pos++; st.used++; continue; }
        while (st.pos < E.length && E[st.pos].v) st.pos++;
        continue;
      }
      if (sw(e.w, h)) { hits.push(st.pos); st.pos++; st.used++; st.bad = 0; st.bw = []; continue; }
      // التصاق كلمتين أو ثلاث في كلمة مسموعة واحدة
      let glued = 0;
      for (let g = 2; g <= (tol ? 3 : 2) && real(st.pos + g - 1); g++) { let s = ''; for (let q = 0; q < g; q++) s += E[st.pos + q].w; if (sw(s, h)) { glued = g; break; } }
      if (glued) { for (let q = 0; q < glued; q++) hits.push(st.pos + q); st.pos += glued; st.used++; st.bad = 0; continue; }
      // انقسام كلمة واحدة إلى كلمتين مسموعتين
      if (tol && st.used + 1 < H.length && sw(e.w, h + H[st.used + 1])) { hits.push(st.pos); st.pos++; st.used += 2; st.bad = 0; continue; }
      // بحث أمامي: الكلمة المسموعة تطابق كلمة لاحقة؟
      let k = 0;
      for (let j = 1; j <= WIN && real(st.pos + j); j++) { if (sw(E[st.pos + j].w, h) && (j === 1 || E[st.pos + j].w.length >= 3)) { k = j; break; } }
      if (k) {
        const nx = H[st.used + 1], confirmed = nx !== undefined && real(st.pos + k + 1) && sw(E[st.pos + k + 1].w, nx);   // الكلمة التالية تؤكد أن القارئ فعلاً أمامنا
        if (k <= MAXSKIP || (tol && confirmed)) {   // المتعرّف أسقط كلمات (قراءة سريعة): نعدّها مقروءة ونكمل
          const sub = Math.min(k, st.bad || 0), bw = st.bw || [];
          const far = q => { const x = E[st.pos + q].w, y = bw[bw.length - sub + q] || ''; return ((lev(x, y) >= 3 && lev(x, y) / Math.max(x.length, y.length) >= 0.5) || (lev(x, y) >= 2 && lev(x, y) / Math.max(x.length, y.length) >= 0.6)) && !x.startsWith(y) && !y.startsWith(x) && !x.endsWith(y) && !y.endsWith(x) && y.length >= 3 && (!liveAlign2.vocab || liveAlign2.vocab.has(y)) && (st.pos + q - (st.lastRed === undefined ? -99 : st.lastRed) >= 6); };   // الحمرة فقط إن كانت المسموعة كلمة قرآنية حقيقية (لا خطأ سماع) وبعيدة عن حمرة سابقة   // الحمرة فقط لكلمة مسموعة بعيدة فعلاً (لا تنويع سماع)   // سمعنا كلمة غريبة ثم أتت التالية صحيحة ← القارئ أبدل كلمة (لا أن المتعرّف أسقطها): تُعلَّم خطأً ويستمر التتبع
          for (let q = 0; q < k; q++) { hits.push(st.pos + q); if (q < sub && far(q)) { wrong.push(st.pos + q); st.lastRed = st.pos + q; } else soft.push(st.pos + q); }
          hits.push(st.pos + k); st.pos += k + 1; st.used++; st.bad = 0; st.bw = []; continue;
        }
        err = st.pos; kind = 'skip'; break;
      }
      if (st.pos > 0 && E[st.pos - 1].w && sw(E[st.pos - 1].w, h)) { st.used++; continue; }   // أعاد كلمة قالها
      st.bad = (st.bad || 0) + 1; (st.bw = st.bw || []).push(h); st.used++;
      if (st.bad >= BADMAX) { err = st.pos; kind = 'wrong'; }
    }
    return { hits, err, kind, soft, wrong };
  }
  // إعادة المزامنة: القارئ سبق المؤشر بأسطر (سرعة، أو المتعرّف أسقط كثيراً) ← نبحث في الصفحة كلها (للأمام فقط) عن آخر ثلاث كلمات مسموعة متتالية ونقفز إليها
  function resync(E, st, H, opts) {
    const sw = mk(!opts || opts.tol === undefined ? 1 : opts.tol), n = H.length; if (n < 2) return null;
    for (const m of [3, 2]) {   // ثلاث كلمات متتالية، وإلا كلمتان طويلتان (الاسترسال أهم من الدقة)
      if (H.length < m) continue; const hw = H.slice(-m); if (hw.join('').length < (m === 3 ? 8 : 9)) continue;
      for (let j = st.pos + 1; j + m - 1 < E.length; j++) {
        let ok = true;
        for (let q = 0; q < m && ok; q++) { const e = E[j + q]; ok = e && !e.v && sw(e.w, hw[q]); }
        if (ok) return { j, end: j + m };
      }
    }
    return null;
  }
  liveAlign2.resync = resync;
  if (typeof module !== 'undefined') module.exports = { liveAlign2, resync };
  if (typeof window !== 'undefined') window.liveAlign2 = liveAlign2;
})();
