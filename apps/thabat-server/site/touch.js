'use strict';
// تصحيح باللمس: لمسة على كلمة ← يقرؤها الشيخ فوراً؛ سحب على كلمات ← المقطع؛ ضغطة طويلة ← الآية كاملة.
// الصوت يُحمَّل ويُفكّ ترميزه مسبقاً (Web Audio) فتكون الاستجابة فورية؛ وإن تعذّر يُستعمل عنصر صوت عادي.
const Touch = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const PAD = 2;
  let ctx = null, node = null, plan = {}, fast = true, tm = null, ev = () => {};
  // الآيات خارج الحفظ ليس لها صوت بطيء: تُقرأ بالسريع دائماً
  const isF = k => fast || !((plan[k] || {}).ss), buf = {}, url = k => (isF(k) ? ((plan[k] || {}).ab2 ? '/audio-ab2/' : '/audio-ab/') : '/audio/') + k + '.mp3', tag = k => (isF(k) ? 'f' : 's') + k;
  function ensure() { if (!ctx && AC) { try { ctx = new AC(); } catch (_) {} } if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  function load(k) {
    const t = tag(k); if (buf[t]) return buf[t];
    return (buf[t] = ensure() ? fetch(url(k)).then(r => r.arrayBuffer()).then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).catch(() => null) : Promise.resolve(null));
  }
  function stop() { try { if (node) { node.onended = null; node.stop(); } } catch (_) {} node = null; clearTimeout(tm); }
  // قد يكرّر التوقيت البطيء كلمة (تكرار القارئ): نأخذ من أول ظهور لها إلى آخره
  const seg = (k, i) => {
    const all = (plan[k] || {})[isF(k) ? 'fs' : 'ss'] || [], m = all.filter(x => x[0] === i);
    if (m.length) return [i, m[0][1], m[m.length - 1][2]];
    if (!all.length) return null;
    // كلمة بلا توقيت (فجوة في بيانات المصدر ≈2%): نقدّرها بين نهاية السابقة وبداية اللاحقة
    const before = all.filter(x => x[0] < i).map(x => x[2]), after = all.filter(x => x[0] > i).map(x => x[1]);
    const a = before.length ? Math.max(...before) : 0, b = after.length ? Math.min(...after) : null;
    return b !== null && b > a ? [i, a, b] : null;
  };
  // يشغّل [s, e] من آية فوراً
  async function play(k, s, e) {
    stop(); const b = ensure() ? await buf[tag(k)] : null;
    if (b && ctx) {
      const st = Math.max(0, s - .03), du = (e == null ? b.duration : Math.min(b.duration, e + .06)) - st;
      node = ctx.createBufferSource(); node.buffer = b; node.connect(ctx.destination); node.start(0, st, Math.max(.05, du)); return;
    }
    const a = new Audio(url(k)); a.addEventListener('loadedmetadata', () => { try { a.currentTime = Math.max(0, s - .03); } catch (_) {} a.play().catch(() => {}); if (e != null) tm = setTimeout(() => a.pause(), (e - s + .1) * 1000); }); a.load();
  }
  function attach(root, P, opts) {
    plan = P || {}; ev = (opts && opts.onEvent) || ev;
    const keys = [...new Set([...root.querySelectorAll('.mw[data-k]')].map(x => x.dataset.k).filter(k => plan[k]))];
    root.style.touchAction = 'pan-y'; root.style.userSelect = 'none'; root.style.webkitUserSelect = 'none';
    ensure(); keys.forEach(load);
    let down = null, held = false;
    const wordAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('.mw[data-k]'); };
    const mark = (a, b) => { root.querySelectorAll('.mw.tc').forEach(x => x.classList.remove('tc')); if (!a) return; const ws = [...root.querySelectorAll(`.mw[data-k="${a.dataset.k}"]`)]; ws.forEach(x => { const i = +x.dataset.i; if (i >= Math.min(+a.dataset.i, +b.dataset.i) && i <= Math.max(+a.dataset.i, +b.dataset.i)) x.classList.add('tc'); }); };
    root.addEventListener('pointerdown', e => {
      const w = wordAt(e.clientX, e.clientY); if (!w || !plan[w.dataset.k]) return;
      ensure(); down = { w, last: w, t: performance.now() }; held = false; mark(w, w);
      clearTimeout(down.h); down.h = setTimeout(() => { if (down && down.last === down.w) { held = true; mark(w, w); root.querySelectorAll(`.mw[data-k="${w.dataset.k}"]`).forEach(x => x.classList.add('tc')); play(w.dataset.k, 0, null); ev('ayah'); } }, 450);
    });
    root.addEventListener('pointermove', e => {
      if (!down || held) return; const w = wordAt(e.clientX, e.clientY);
      if (w && w.dataset.k === down.w.dataset.k && w !== down.last) { down.last = w; clearTimeout(down.h); mark(down.w, w); }
    });
    const end = () => {
      if (!down) return; clearTimeout(down.h); const d = down; down = null;
      if (held) { setTimeout(() => mark(null), 900); return; }
      const k = d.w.dataset.k, a = +d.w.dataset.i, b = +d.last.dataset.i, lo = Math.min(a, b), hi = Math.max(a, b);
      // توقيت الكلمة الواحدة قد يخطئ بجزء من الثانية: نقرأ مقطعاً حول الكلمة (كلمتان قبلها وبعدها) فتُسمع الكلمة المقصودة داخله دائماً
      const all = (plan[k] || {}).fs || [], mx = all.length ? Math.max(...all.map(x => x[0])) : hi, pad = lo === hi ? PAD : 0;
      const lo2 = Math.max(0, lo - pad), hi2 = Math.min(mx, hi + pad);
      const s0 = seg(k, lo2) || seg(k, lo), s1 = seg(k, hi2) || seg(k, hi); if (!s0 || !s1) { mark(null); return; }
      if (pad) { root.querySelectorAll('.mw.tc').forEach(x => x.classList.remove('tc')); root.querySelectorAll(`.mw[data-k="${k}"]`).forEach(x => { const i = +x.dataset.i; if (i >= lo2 && i <= hi2) x.classList.add('tc'); }); }
      play(k, s0[1], s1[2]); ev(lo === hi ? 'word' : 'range'); setTimeout(() => mark(null), Math.max(500, (s1[2] - s0[1]) * 1000 + 200));
    };
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', () => { if (down) { clearTimeout(down.h); down = null; mark(null); } });
    return { setFast(v) { fast = !!v; stop(); keys.forEach(load); }, stop, get fast() { return fast; } };
  }
  return { attach };
})();
