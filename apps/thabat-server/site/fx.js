'use strict';
// احتفال المكافأة: قصاصات + عدّاد نقاط صاعد + نغمة + اهتزاز. Fx.celebrate({emoji,title,sub,pts,pending,btn,onClose}) / Fx.chime()
(function () {
  const css = document.createElement('style');
  css.textContent = `.fxov{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 35%,#2b1d5a,#0e1a3a 70%);color:#fff;text-align:center;padding:24px;animation:fxin .35s ease}
@keyframes fxin{from{opacity:0}to{opacity:1}}
.fxov canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.fxbox{position:relative;max-width:420px;width:100%}
.fxemoji{font-size:5.5rem;display:inline-block;animation:fxpop .9s cubic-bezier(.2,1.6,.4,1) both,fxfloat 2.4s ease-in-out .9s infinite}
@keyframes fxpop{0%{transform:scale(0) rotate(-30deg)}100%{transform:scale(1) rotate(0)}}
@keyframes fxfloat{50%{transform:translateY(-10px) scale(1.05)}}
.fxov h1{font-size:1.9rem;margin:8px 0;animation:fxup .6s .25s both}
.fxsub{opacity:.9;margin:4px 0 14px;animation:fxup .6s .4s both}
@keyframes fxup{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.fxpts{direction:ltr;font-size:3.6rem;font-weight:800;color:#ffd24a;text-shadow:0 0 24px #ffb30088;animation:fxup .6s .5s both}
.fxpts small{font-size:1.1rem;font-weight:600;color:#fff;opacity:.85;display:block}
.fxpend{display:inline-block;margin:10px 0 6px;padding:8px 16px;border-radius:99px;border:2px dashed #ffd24aaa;color:#ffe9a8;animation:fxglow 1.8s ease-in-out infinite;font-weight:600}
@keyframes fxglow{50%{box-shadow:0 0 18px #ffd24a88}}
.fxbtn{margin-top:20px;width:100%;padding:15px;border:0;border-radius:16px;font:inherit;font-size:1.15rem;font-weight:700;background:linear-gradient(#ffd24a,#f3a712);color:#3a2600;animation:fxup .6s .8s both}
.fxstars{letter-spacing:.2em;font-size:1.6rem;animation:fxup .6s .6s both}
.stp{opacity:.55;filter:saturate(.6);animation:fxglow 2s ease-in-out infinite}`;
  document.head.append(css);
  let ac;
  const tone = (f, t0, d, v = .16, type = 'triangle') => { try { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, ac.currentTime + t0); g.gain.linearRampToValueAtTime(v, ac.currentTime + t0 + .02); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t0 + d); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + d + .05); } catch (_) {} };
  const chime = kind => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const seq = kind === 'lock' ? [[784, 0], [1047, .12], [1319, .24], [1568, .36], [2093, .5]] : [[523, 0], [659, .1], [784, .2], [1047, .32], [1319, .46]];
    seq.forEach(([f, t]) => tone(f, t, .35)); tone(kind === 'lock' ? 2093 : 1568, .55, .9, .08, 'sine'); } catch (_) {}
    try { navigator.vibrate && navigator.vibrate(kind === 'lock' ? [40, 40, 40, 40, 120] : [30, 40, 90]); } catch (_) {} };
  function confetti(cv, ms) {
    const ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1; let W, H; const fit = () => { W = cv.width = cv.clientWidth * dpr; H = cv.height = cv.clientHeight * dpr; }; fit();
    const cols = ['#ffd24a', '#ff5d8f', '#4fd1c5', '#7c5cff', '#ff9f43', '#5ee6a8', '#ffffff'];
    const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .2, y: H * .38, vx: (Math.random() - .5) * 16 * dpr, vy: (-Math.random() * 15 - 5) * dpr, g: (.35 + Math.random() * .15) * dpr, s: (5 + Math.random() * 7) * dpr, c: cols[Math.random() * cols.length | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .4, star: Math.random() < .2 }));
    const t0 = performance.now(); let raf;
    const draw = now => { const t = now - t0; ctx.clearRect(0, 0, W, H);
      ps.forEach(p => { p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - t / ms);
        if (p.star) { ctx.font = p.s * 2.2 + 'px sans-serif'; ctx.fillText('★', 0, 0); } else ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.6); ctx.restore(); });
      if (t < ms) raf = requestAnimationFrame(draw); else ctx.clearRect(0, 0, W, H); };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }
  function celebrate(o) {
    o = o || {}; const old = document.querySelector('.fxov'); if (old) old.remove();
    const cv = document.createElement('canvas'), num = document.createElement('div');
    const btn = document.createElement('button'); btn.className = 'fxbtn'; btn.textContent = o.btn || 'يا سلام! 🎉';
    const box = document.createElement('div'); box.className = 'fxbox';
    const mk = (t, c, h) => { const d = document.createElement(t); if (c) d.className = c; if (h != null) d.textContent = h; return d; };
    box.append(mk('div', 'fxemoji', o.emoji || '🌟'), mk('h1', '', o.title || 'ما شاء الله!'));
    if (o.sub) box.append(mk('div', 'fxsub', o.sub));
    if (o.pts) { num.className = 'fxpts'; num.append('+0'); const sm = mk('small', '', o.lock ? 'ثبتت في رصيدك ✓' : 'نقطة'); num.append(sm); box.append(num); }
    box.append(mk('div', 'fxstars', '★ ★ ★'));
    if (o.pending) box.append(mk('div', 'fxpend', '⏳ ' + o.pending));
    box.append(btn);
    const ov = document.createElement('div'); ov.className = 'fxov'; ov.append(cv, box); document.body.append(ov);
    chime(o.lock ? 'lock' : 'win'); const stop = confetti(cv, o.lock ? 3600 : 3000);
    if (o.pts) { const t0 = performance.now(), n = Math.round(o.pts); const step = now => { const k = Math.min(1, (now - t0 - 500) / 1100); const v = Math.round(n * (k < 0 ? 0 : 1 - Math.pow(1 - k, 3))); num.firstChild.textContent = '+' + v; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    btn.onclick = () => { stop(); ov.remove(); o.onClose && o.onClose(); };
    return ov;
  }
  window.Fx = { celebrate, chime };
})();
