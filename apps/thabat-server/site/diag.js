'use strict';
// تشخيص مجهول: بصمة الجهاز + آخر خطوات + الأخطاء. بلا نص ولا صوت ولا بريد. للأب إيقافه (localStorage ayah_diag_off=1).
(function () {
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  if (LS.get('ayah_diag_off') === '1') { window.diag = () => {}; return; }
  let did = LS.get('ayah_did'); if (!did) { did = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); LS.set('ayah_did', did); }
  const T0 = Date.now(), steps = [], events = [], seen = {};
  const ua = navigator.userAgent || '';
  const model = ((/\(Linux; Android [\d.]+; ([^)]+?)(?: Build|\))/.exec(ua) || [])[1] || (/(iPhone|iPad)/.exec(ua) || [])[1] || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad' : '') || (/Windows/.test(ua) ? 'Windows' : '') || '').replace(/;.*/, '');
  const os = (/Android ([\d.]+)/.exec(ua) || /OS ([\d_]+) like/.exec(ua) || [])[1] || '';
  const info = () => ({ ua: ua.slice(0, 220), model, os: os.replace(/_/g, '.'), native: !!window.NATIVE, app: (document.currentScript && /v=(\w+)/.exec(document.currentScript.src) || [])[1] || '', scr: screen.width + 'x' + screen.height + '@' + (devicePixelRatio || 1), lang: navigator.language || '', net: navigator.onLine ? ((navigator.connection || {}).effectiveType || 'on') : 'off', mic: window._micState || '', page: location.pathname.slice(0, 24) });
  const step = (a, x) => { steps.push({ t: Date.now() - T0, a, x: String(x || '').slice(0, 40) }); if (steps.length > 40) steps.shift(); };
  const ev = (k, msg, d) => { const key = k + '|' + String(msg || d || '').slice(0, 60); seen[key] = (seen[key] || 0) + 1; if (seen[key] > 2) return; events.push({ k, t: Date.now() - T0, msg: String(msg || '').slice(0, 200), d: String(d || '').slice(0, 200), at: location.pathname.slice(0, 40) }); step('!', k); schedule(); };
  window.diag = ev;
  let timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(flush, 8000); }
  function flush(final) {
    clearTimeout(timer); if (!events.length) return;
    const body = JSON.stringify({ did, info: info(), events: events.splice(0), steps: steps.slice() });
    try { if (final && navigator.sendBeacon && navigator.sendBeacon('/api/diag', new Blob([body], { type: 'application/json' }))) return; } catch (_) {}
    try { fetch('/api/diag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); } catch (_) {}
  }
  // خطوات: تغيير المسار والنقرات على الأزرار (اسم الزر فقط)
  addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('button,a,.opt,.tile,.vis');
    if (b) { const label = (b.getAttribute('aria-label') || b.id || (b.textContent || '').trim()).slice(0, 24); step('c', label); if (/Google|Apple|جوجل|آبل|ابدأ|دخول/.test(label)) ev('auth_click', label); }
    clicks.push(Date.now()); while (clicks.length && Date.now() - clicks[0] > 2000) clicks.shift();
    if (clicks.length >= 9) { clicks.length = 0; ev('tap_storm', 'نقرات متتابعة بلا تقدم', lastStep()); }
  }, true);
  const clicks = [], lastStep = () => (steps.filter(s => s.a === 'c').slice(-1)[0] || {}).x || '';
  addEventListener('popstate', () => step('p', location.pathname)); addEventListener('hashchange', () => step('h', location.hash));
  addEventListener('error', e => {
    if (e.target && e.target !== window && /^(AUDIO|VIDEO|IMG|SCRIPT|LINK)$/.test(e.target.tagName || '')) { ev(e.target.tagName === 'AUDIO' ? 'audio_error' : 'js_error', 'تحميل ' + e.target.tagName, (e.target.currentSrc || e.target.src || e.target.href || '').slice(-80)); return; }
    ev('js_error', e.message, (e.filename || '').split('/').pop() + ':' + e.lineno);
  }, true);
  addEventListener('unhandledrejection', e => { const r = e.reason || {}, n = r.name || '', m = r.message || String(r); if (n === 'NotAllowedError' && /play|interact|gesture/i.test(m)) ev('audio_blocked', m); else if (/getUserMedia|NotFoundError|NotReadable|Permission/i.test(n + m)) ev('mic_fail', n + ': ' + m); else ev('promise_error', n + ': ' + m); });
  document.addEventListener('error', e => { if (e.target && e.target.tagName === 'AUDIO') ev('audio_error', 'audio', (e.target.currentSrc || '').slice(-80)); }, true);
  // فشل طلبات الخادم
  const f0 = window.fetch;
  if (f0) window.fetch = function (u, o) {
    const url = typeof u === 'string' ? u : (u && u.url) || '';
    return f0.apply(this, arguments).then(r => { if (!r.ok && /\/api\//.test(url) && !/\/api\/diag/.test(url) && r.status >= 500) ev('api_fail', r.status + ' ' + url.split('?')[0].slice(-40)); return r; }, err => { if (/\/api\//.test(url) && !/\/api\/diag/.test(url)) ev('api_fail', 'شبكة ' + url.split('?')[0].slice(-40), err && err.message); throw err; });
  };
  // مسار الصوت بعد فتح الميكروفون (سماعة أذن أم مكبّر؟): نسجّل أجهزة الإخراج المتاحة
  try {
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) {
      const g0 = md.getUserMedia.bind(md);
      md.getUserMedia = function (c) {
        return g0(c).then(s => { window._micState = 'ok'; setTimeout(async () => { try { const ds = await md.enumerateDevices(), o = ds.filter(d => d.kind === 'audiooutput').map(d => (d.label || d.deviceId || '?').slice(0, 24)); ev('audio_route', 'out=' + o.length, o.join(' | ')); } catch (_) {} }, 1200); return s; }, err => { window._micState = (err && err.name) || 'err'; ev('mic_fail', (err && err.name) || 'err', (err && err.message) || ''); throw err; });
      };
    }
  } catch (_) {}
  // حلقة الدخول: شاشة الدخول ظهرت 3 مرات خلال 10 دقائق بلا جلسة
  try {
    if (/^\/app/.test(location.pathname) || location.pathname === '/') {
      const k = 'ayah_si', now = Date.now(), arr = JSON.parse(LS.get(k) || '[]').filter(t => now - t < 600e3);
      setTimeout(() => { if (!LS.get('ayah_session') && document.querySelector('.signin')) { arr.push(now); LS.set(k, JSON.stringify(arr)); if (arr.length >= 3) ev('signin_loop', 'شاشة الدخول ظهرت ' + arr.length + ' مرات', navigator.onLine ? '' : 'بلا شبكة'); } else if (LS.get('ayah_session')) LS.set(k, '[]'); }, 3500);
    }
  } catch (_) {}
  // إشارة يومية خفيفة بوجود الجهاز (للجرد)
  try { const day = new Date().toISOString().slice(0, 10); if (LS.get('ayah_dping') !== day) { LS.set('ayah_dping', day); setTimeout(() => { events.push({ k: 'ping', t: 0, msg: '', d: '', at: location.pathname.slice(0, 40) }); flush(); }, 4000); } } catch (_) {}
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  addEventListener('pagehide', () => flush(true));
})();
