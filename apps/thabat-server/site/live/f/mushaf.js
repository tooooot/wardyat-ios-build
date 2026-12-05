'use strict';
// صفحة مصحف المدينة (مجمع الملك فهد، 15 سطراً) بخطوط كل صفحة: عرض الآية في مكانها وإخفاء كلماتها فيه
// البيانات: data/pages/p<N>.json (من tools/build_pages.py) + data/loc.json (موضع كل آية)
const Mushaf = (() => {
  const P = {}, F = {};
  let LOC = null, CNT = null, NAMES = null;
  const j = u => fetch(u).then(r => r.json());
  const pageData = n => (P[n] = P[n] || j(`/data/pages/p${n}.json`));
  const fontOf = n => (F[n] = F[n] || new FontFace('QCF' + n, `url(/fonts/p${n}.woff2)`).load().then(f => { document.fonts.add(f); }));
  const vk = key => (+key.slice(0, 3)) + ':' + (+key.slice(3));
  const BISM = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

  async function init() {
    if (LOC) return;
    const ch = await j('/data/chapters.json');   // كل السور (أسماء وعدد الآيات): آخر آية في السورة تُركَّز، ورأس الصفحة باسمها
    LOC = await j('/data/loc.json'); CNT = Object.fromEntries(ch.map(s => [s.n, s.v]));
    NAMES = Object.fromEntries(ch.map(s => [s.n, s.name]));
  }

  // موضع الآية من الصفحة
  function describe(key) {
    if (Array.isArray(key)) key = key[0];
    const seg = LOC && LOC[key]; if (!seg) return null;
    const [page, l1, l2] = seg[0], last = page === 1 ? 8 : 15;
    const frac = last > 1 ? ((l1 + l2) / 2 - 1) / (last - 1) : 0;
    const zone = frac < 0.34 ? 'أعلى' : frac < 0.67 ? 'وسط' : 'أسفل';
    const right = page % 2 === 1; // الفردية على يمين المصحف المفتوح
    return {
      page, l1, l2, last, zone, right, more: seg.length > 1,
      text: `صفحة ${page} (${right ? 'اليمنى' : 'اليسرى'}) · ${l1 === l2 ? 'السطر ' + l1 : `من السطر ${l1} إلى ${l2}`} · ${zone} الصفحة`,
    };
  }

  // شارة صغيرة: ورقة مصغرة عليها شريط في موضع الآية + نص الموضع
  function chip(key) {
    const d = describe(key); if (!d) return el('span');
    const top = ((d.l1 - 1) / d.last) * 100, h = Math.max(((d.l2 - d.l1 + 1) / d.last) * 100, 9);
    return el('div', { class: 'lchip' },
      el('div', { class: 'minipage' }, el('i', { style: `top:${top}%;height:${h}%` })),
      el('div', {}, el('b', {}, `صفحة ${d.page}`), el('div', { class: 'mute' }, d.text.replace(/^صفحة \d+ /, ''))));
  }

  // يرسم الصفحة داخل host. opts.focus = مفتاح آية للتلوين/الإخفاء
  async function render(host, focusKey, opts) {
    await init();
    const d = describe(focusKey), n = (opts && opts.page) || d.page;   // focusKey: آية، أو آيات متتالية من الصفحة نفسها (مقطع اليوم)
    const [data] = await Promise.all([pageData(n), fontOf(n)]);
    const fvk = new Set([].concat(focusKey).map(vk));
    const root = el('div', { class: 'mpage', style: `font-family:'QCF${n}'` });
    const focus = [];
    // رأس الصفحة كالمصحف: الجزء يساراً واسم السورة يميناً
    let firstSurah = null;
    for (let L = 1; L <= data.last && !firstSurah; L++) { const w = (data.lines[L] || [])[0]; if (w) firstSurah = +w[0].split(':')[0]; }
    const juz = n === 1 ? 1 : Math.min(30, Math.floor((n - 2) / 20) + 1);
    root.append(el('div', { class: 'mhead' }, el('span', {}, 'سورة ' + (NAMES[firstSurah] || '')), el('span', {}, 'الجزء ' + juz)));
    for (let L = 1; L <= data.last; L++) {
      const ban = data.banners.find(b => b.line === L);
      if (ban) { root.append(el('div', { class: 'mban' }, el('span', {}, el('b', {}, 'سورة ' + ban.name)))); continue; }
      if (data.bism.includes(L)) { root.append(el('div', { class: 'mbis' }, BISM)); continue; }
      const ws = data.lines[L] || [], line = el('div', { class: 'mline' });
      ws.forEach(w => {
        const f = fvk.has(w[0]);
        const s = el('span', { class: 'mw' + (f ? ' f' : '') + (w[3] ? ' me' : '') }, w[2]);
        if (!w[3]) { const [vs, va] = w[0].split(':'); s.dataset.k = String(vs).padStart(3, '0') + String(va).padStart(3, '0'); s.dataset.i = String(w[1] - 1); }   // للمس: آية الكلمة وترتيبها
        if (f && !w[3]) { focus.push(s); s.addEventListener('click', () => s.classList.toggle('h')); }
        line.append(s);
      });
      const lw = ws[ws.length - 1];
      if (lw && lw[3]) { const [c, a] = lw[0].split(':').map(Number); if (CNT[c] === a) line.classList.add('mc'); } // آخر آية في السورة: سطر مركّز
      root.append(line);
    }
    root.append(el('div', { class: 'mnum' }, el('span', {}, String(n))));
    host.replaceChildren(root);
    // ضبط حجم الخط ليتسع أعرض سطر في عرض الصفحة (أسطر المصحف مضبوطة العرض)
    const lines = [...root.querySelectorAll('.mline')];
    root.style.setProperty('--fs', '100px');
    lines.forEach(l => { l.style.width = 'max-content'; l.style.justifyContent = 'flex-start'; });
    const widest = Math.max(...lines.map(l => l.getBoundingClientRect().width));
    lines.forEach(l => { l.style.width = ''; l.style.justifyContent = ''; });
    const cs = getComputedStyle(root), avail = root.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let fs = Math.min(34, Math.floor((100 * avail * 0.98 / widest) * 10) / 10);
    root.style.setProperty('--fs', fs + 'px');
    for (let i = 0; i < 12 && lines.some(l => l.scrollWidth > l.clientWidth + 0.5); i++) { // تقريب الخط يوسّع الأسطر قليلاً: نصغّر حتى تتسع كلها
      fs = Math.floor(fs * 0.98 * 10) / 10; root.style.setProperty('--fs', fs + 'px');
    }
    if (opts && opts.fit) {   // الصفحة كلها داخل الإطار بلا تمرير: أكبر خط يتسع ارتفاعاً، والعرض يتبعه (الأسطر مضبوطة العرض كالمصحف)
      root.classList.add('fit'); root.style.margin = '0 auto';
      root.style.width = ''; const H = host.clientHeight, pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (root.offsetWidth - root.clientWidth);   // + سُمك الإطار
      if (H > 50) {
        const at = f => { root.style.setProperty('--fs', f + 'px'); root.style.width = Math.min(host.clientWidth, Math.ceil(widest * f / 100 + pad + 6)) + 'px'; return root.getBoundingClientRect().height <= H && host.clientWidth >= Math.ceil(widest * f / 100 + pad + 6); };
        let lo = 6, hi = 60;
        for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (at(mid)) lo = mid; else hi = mid; }
        fs = Math.floor(lo * 10) / 10; at(fs);
        for (let i = 0; i < 12 && lines.some(l => l.scrollWidth > l.clientWidth + 0.5); i++) { fs = Math.floor(fs * 0.98 * 10) / 10; root.style.setProperty('--fs', fs + 'px'); }
      }
    }
    return {
      el: root, words: focus, desc: d,
      // fn(i, total) → true للإخفاء؛ علامة نهاية الآية تبقى ظاهرة كمرساة
      setHidden(fn) { focus.forEach((s, i) => s.classList.toggle('h', !!fn(i, focus.length))); },
      setCur(fn) { focus.forEach((s, i) => s.classList.toggle('cur', !!fn(i))); },
      setDim(fn) { focus.forEach((s, i) => s.classList.toggle('dim', !!fn(i))); },
      setMiss(fn) { focus.forEach((s, i) => s.classList.toggle('miss', !!fn(i))); },
      setHit(fn) { focus.forEach((s, i) => s.classList.toggle('hit', !!fn(i))); },
    };
  }
  // الصفحتان المتقابلتان (الأجهزة العريضة: آيباد وقابل الطي): الفردية يميناً والزوجية يساراً كالمصحف المفتوح.
  // يرجع { c: متحكّم صفحة المفتاح، wrap: العنصر الجامع } وإن لم تتوفر الصفحة المجاورة تُعرض الصفحة وحدها.
  const firstKeyOn = pg => Object.keys(LOC).find(k => LOC[k][0][0] === pg);
  async function spread(host, focusKey) {
    await init();
    const n = describe(focusKey).page, m = n % 2 ? n + 1 : n - 1, mk = m >= 1 && m <= 604 ? firstKeyOn(m) : null;
    const wrap = el('div', { class: 'spread' }), a = el('div', { class: 'sp' }), b = el('div', { class: 'sp' });
    wrap.append(a, b); host.replaceChildren(wrap);
    const mine = n % 2 ? a : b, other = n % 2 ? b : a;   // في RTL: العنصر الأول يميناً
    const c = await render(mine, focusKey);
    let o = null; if (mk) { try { o = await render(other, mk); } catch (_) { o = null; } }
    if (!o) { other.remove(); wrap.classList.add('single'); }
    return { c, other: o, wrap };
  }
  return { init, describe, chip, render, spread };
})();
