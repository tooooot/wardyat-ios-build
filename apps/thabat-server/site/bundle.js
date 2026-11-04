'use strict';
// طبقة التضمين: تعمل فقط حين تُخدَّم الواجهة من داخل التطبيق (المضيف localhost).
// - طلبات /api/ تذهب للسيرفر الحقيقي (API_BASE حسب الوحدة: ثبات/كلماتي/انطلاقة)
// - الأصوات الثقيلة تُجلب من السيرفر (تتخزّن في ذاكرة المتصفح)
// - HU(url) يحوّل رابط الوحدة الخارجي إلى مسار محلي /habit/<وحدة>?t=..
// على الويب العادي لا يفعل شيئاً (HU هوية).
(function () {
  if (window.__B) return; window.__B = 1;
  const bundled = location.hostname === 'localhost';
  window.BUNDLED = bundled;
  window.HU = u => u;
  if (!bundled) return;

  const ORIGINS = { ayah: 'https://thabat.wardyat.net', kalimati: 'https://kalimati.wardyat.net', talaqa: 'https://talaqa.wardyat.net' };
  const OVERRIDE = window.__ORIGINS_OVERRIDE || null;   // للاختبارات فقط (addInitScript)
  const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) {} } };
  const mode = () => ss.get('bmode') || 'ayah';
  const origin = m => (OVERRIDE && OVERRIDE[m || mode()]) || ORIGINS[m || mode()];
  window.API_BASE = origin();
  window.bundleMode = mode; window.bundleOrigin = origin;

  const HEAVY = /^\/(audio|audio-ab|audio-sud|syl|wrd|wrd_en)\//;
  const REMOTE_FIRST = /^\/words\.json(\?|$)/;   // كلماتي: النسخة الحيّة تحمل اختيارات الأصوات، والمحلية احتياط
  const rewrite = u => {
    if (typeof u !== 'string') return u;
    if (u.startsWith('/api/') || u === '/api') return origin() + u;
    if (HEAVY.test(u)) return origin() + u;
    if (/^\/(privacy|delete|auth\/start)/.test(u)) return origin() + u;
    return u;
  };
  window.bundleUrl = rewrite;

  const f0 = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string') {
      if (REMOTE_FIRST.test(input)) return f0(origin() + input, init).then(r => { if (!r.ok) throw 0; return r; }).catch(() => f0(input, init));
      return f0(rewrite(input), init);
    }
    return f0(input, init);
  };
  if (navigator.sendBeacon) { const b0 = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, d) => b0(rewrite(u), d); }

  // الصوت: new Audio(url) وa.src = url
  const A0 = window.Audio;
  window.Audio = function (u) { const a = new A0(); if (u !== undefined) a.src = u; return a; };
  window.Audio.prototype = A0.prototype;
  try {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    Object.defineProperty(HTMLMediaElement.prototype, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, rewrite(v)); } });
  } catch (_) {}

  // رابط وحدة (كلماتي/انطلاقة) من ثبات ← مسار محلي
  window.HU = u => {
    try {
      const x = new URL(u), t = x.searchParams.get('t');
      if (t && x.origin === origin('kalimati')) return '/habit/kalimati?t=' + encodeURIComponent(t);
      if (t && x.origin === origin('talaqa')) return '/habit/talaqa?t=' + encodeURIComponent(t);
      if (x.origin === origin('ayah') || /^ayah\./.test(x.hostname)) return x.pathname + x.search;
    } catch (_) {}
    return u;
  };
})();
