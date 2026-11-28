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

  // ذاكرة الصوت المحلية (Capacitor Filesystem): أول استعمال يجلب من السيرفر ويحفظ بالجهاز، وما بعده من الجهاز بلا شبكة
  const f0 = window.fetch.bind(window);
  const FS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
  const CACHED = new Set(); let CBASE = '', queue = [], active = 0; const pending = new Set();
  const flat = u => u.split('?')[0].replace(/^\//, '').replace(/\//g, '__');
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(blob); });
  window.bundleReady = (async () => {
    if (!FS) return;
    try {
      try { await FS.mkdir({ path: 'acache', directory: 'DATA', recursive: true }); } catch (_) {}
      const l = await FS.readdir({ path: 'acache', directory: 'DATA' });
      (l.files || []).forEach(f => CACHED.add(typeof f === 'string' ? f : f.name));
      CBASE = (await FS.getUri({ path: 'acache', directory: 'DATA' })).uri;
    } catch (_) { CBASE = ''; }
  })();
  const pump = () => {
    while (CBASE && active < 3 && queue.length) {
      const [u, name] = queue.shift(); active++;
      f0(origin() + u.split('?')[0]).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => b64(b)).then(d => FS.writeFile({ path: 'acache/' + name, data: d, directory: 'DATA', recursive: true })).then(() => CACHED.add(name))
        .catch(() => {}).finally(() => { active--; pending.delete(name); pump(); });
    }
  };
  const localOf = u => {
    if (!FS || !CBASE) return null;
    const name = flat(u);
    if (CACHED.has(name)) return window.Capacitor.convertFileSrc(CBASE + '/' + name);
    if (!pending.has(name)) { pending.add(name); queue.push([u, name]); setTimeout(pump, 0); }
    return null;
  };
  // ── التحديث الحي: ينزّل الواجهات المتغيّرة في الخلفية ويفعّلها عند التشغيل التالي (WebView.setServerBasePath) ──
  const WV = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.WebView;
  const lsg = k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, lss = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} };
  const sha16 = async buf => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  const fsPath = async rel => (await FS.getUri({ path: rel, directory: 'DATA' })).uri.replace(/^file:\/\//, '');
  window.liveApply = async () => {   // الموجّه يستدعيه أولاً: إن وُجد إصدار جاهز يبدّل جذر الواجهة ويُعيد true (الصفحة ستُعاد)
    if (!FS || !WV) return false;
    const rdy = lsg('live_ready'); if (!rdy) return false;
    try {
      const cur = ((await WV.getServerBasePath()) || {}).path || '';
      if (cur.endsWith('/live/' + rdy)) {   // نعمل منه الآن: ثبّته ونظّف القديم
        if (lsg('live_active') !== rdy) {
          await WV.persistServerBasePath(); lss('live_active', rdy);
          try { const l = await FS.readdir({ path: 'live', directory: 'DATA' }); for (const f of l.files || []) { const n = typeof f === 'string' ? f : f.name; if (n !== rdy) await FS.rmdir({ path: 'live/' + n, directory: 'DATA', recursive: true }).catch(() => {}); } } catch (_) {}
        }
        return false;
      }
      if (ss.get('live_try') === rdy) return false;   // مرة واحدة لكل جلسة: لا حلقة
      ss.set('live_try', rdy);
      await WV.setServerBasePath({ path: await fsPath('live/' + rdy) }); return true;
    } catch (_) { return false; }
  };
  window.liveCheck = async () => {
    if (!FS || !WV || !CBASE || !navigator.onLine) return 'skip';
    try {
      const m = await (await f0(origin('ayah') + '/live/manifest.json?_=' + Date.now(), { cache: 'no-store' })).json();
      if (!m.enabled) return 'disabled';
      const here = await (await f0('/bver.json', { cache: 'no-store' })).json();
      if (m.version === here.version || m.version === lsg('live_ready')) return 'current';
      const dir = 'live/' + m.version; await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }).catch(() => {});
      const names = Object.keys(m.files); let i = 0, bad = 0;
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (i < names.length && !bad) {
          const p = names[i++], same = here.files && here.files[p] === m.files[p];
          const r = await f0(same ? '/' + p : origin('ayah') + '/live/f/' + p, same ? undefined : { cache: 'no-store' });
          if (!r.ok) { bad++; return; }
          const buf = await r.arrayBuffer(); if (await sha16(buf) !== m.files[p]) { bad++; return; }
          await FS.writeFile({ path: dir + '/' + p, data: await b64(new Blob([buf])), directory: 'DATA', recursive: true });
        }
      }));
      if (!bad) await FS.writeFile({ path: dir + '/bver.json', data: await b64(new Blob([JSON.stringify({ version: m.version, files: m.files })])), directory: 'DATA', recursive: true });
      if (bad) { await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }).catch(() => {}); return 'failed'; }
      lss('live_ready', m.version); return 'ready:' + m.version;
    } catch (e) { return 'error'; }
  };
  // فحص التحديث: عند التشغيل، وإعادة المحاولة إن فشل، وكلما عاد التطبيق من الخلفية (كل 10 دقائق كحدّ أدنى)؛ والنتيجة تُسجَّل في التشخيص لنعرف ما يجري على كل جهاز
  let lastCheck = 0;
  const runCheck = async () => {
    lastCheck = Date.now(); let r = 'error';
    try { await window.bundleReady; r = await window.liveCheck(); } catch (_) {}
    try { window.diag && window.diag('live_' + String(r).split(':')[0], String(r)); } catch (_) {}
    return r;
  };
  setTimeout(async () => { const r = await runCheck(); if (r === 'failed' || r === 'error') setTimeout(runCheck, 60000); }, 6000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastCheck > 600000) runCheck(); });
  // ── تنزيل صوت انطلاقة وكلماتي في الخلفية: بلا إزعاج (بعد 25 ثانية من التشغيل، بخيطين، ويستأنف في كل تشغيل، ويتوقف إن انقطع الاتصال أو وُفّر البيانات) ──
  const prefetch = async () => {
    try {
      await window.bundleReady; if (!FS || !CBASE || !navigator.onLine) return;
      const c = navigator.connection; if (c && (c.saveData || c.type === 'cellular')) return;
      const last = +lsg('pf_ok') || 0; if (Date.now() - last < 7 * 864e5) return;
      let todo = [];
      for (const m of ['talaqa', 'kalimati']) {
        try { const l = await (await f0(origin(m) + '/api/audio-list', { cache: 'no-store' })).json(); (l.files || []).forEach(u => { const n = flat('/' + u); if (!CACHED.has(n)) todo.push([origin(m) + '/' + u, n]); }); } catch (_) { return; }
      }
      let i = 0, fail = 0, got = 0;
      await Promise.all([0, 1].map(async () => {
        while (i < todo.length && fail < 20) {
          if (!navigator.onLine) { fail = 99; return; }
          const [url, name] = todo[i++]; if (CACHED.has(name)) continue;
          try { const r = await f0(url); if (!r.ok) throw 0; await FS.writeFile({ path: 'acache/' + name, data: await b64(await r.blob()), directory: 'DATA', recursive: true }); CACHED.add(name); got++; }
          catch (_) { fail++; }
          await new Promise(r => setTimeout(r, 120));
        }
      }));
      if (fail < 20 && i >= todo.length) { lss('pf_ok', String(Date.now())); }
      try { window.diag && window.diag('prefetch', got + '/' + todo.length + ' fail' + fail); } catch (_) {}
    } catch (_) {}
  };
  setTimeout(prefetch, 25000);
  window.prefetchAudio = () => { lss('pf_ok', null); return prefetch(); };
  window.audioCacheStats = () => ({ files: CACHED.size, pending: pending.size, enabled: !!(FS && CBASE) });

  const HEAVY = /^\/(audio|audio-ab|audio-ab2|audio-sud|syl|wrd|wrd_en)\//;
  const REMOTE_FIRST = /^\/words\.json(\?|$)/;   // كلماتي: النسخة الحيّة تحمل اختيارات الأصوات، والمحلية احتياط
  const rewrite = u => {
    if (typeof u !== 'string') return u;
    if (u.startsWith('/api/') || u === '/api') return origin() + u;
    if (HEAVY.test(u)) return localOf(u) || origin() + u;
    if (/^\/(privacy|terms|delete|auth\/start)/.test(u)) return origin() + u;
    return u;
  };
  window.bundleUrl = rewrite;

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
