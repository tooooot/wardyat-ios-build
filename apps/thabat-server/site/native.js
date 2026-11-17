'use strict';
// جسر التطبيق (Capacitor): يتذكّر رابط الولد/الأب على الجهاز، ويفتح الروابط العميقة، ويشغّل تذكيراً يومياً محلياً.
// في المتصفح العادي لا يفعل شيئاً سوى التذكّر.
(function () {
  const C = window.Capacitor, native = !!(C && C.isNativePlatform && C.isNativePlatform());
  window.NATIVE = native;
  try {
  } catch (_) {}
  if (!native) { window.nativeBrowser = u => { location.href = u; }; return; }
  const P = C.Plugins || {};
  const open = raw => {
    try {
      let seen = ''; try { seen = localStorage.getItem('ayah_lu') || ''; } catch (_) {}
      if (seen === raw) return;   // رابط الإطلاق يبقى متاحاً طوال عمر التطبيق: لا نعالجه مرتين وإلا دخلنا حلقة لا تنتهي
      try { localStorage.setItem('ayah_lu', raw); } catch (_) {}
      const u = new URL(raw);
      if (u.protocol === 'thabat:' && (u.hostname === 'i' || u.hostname === 'r') && /^\/[\w-]+$/.test(u.pathname)) { location.href = '/' + u.hostname + u.pathname; return; }   // «افتح في التطبيق» من صفحة الدعوة (ولو فُتح الرابط داخل متصفح واتساب)
      if (u.protocol === 'thabat:') { location.href = '/auth/done?t=' + encodeURIComponent(u.searchParams.get('t') || ''); return; }
      if (/^\/[ir]\/[\w-]+$/.test(u.pathname) || u.pathname === '/auth/done') location.href = u.pathname + u.search;
    } catch (_) {}
  };
  if (P.App) {
    P.App.addListener('appUrlOpen', e => open(e.url));
    P.App.getLaunchUrl && P.App.getLaunchUrl().then(r => { if (r && r.url) open(r.url); }).catch(() => {});
  }
  window.nativeBrowser = u => { const full = new URL(u, window.BUNDLED ? window.bundleOrigin('ayah') : location.origin).href; if (P.Browser) P.Browser.open({ url: full }); else location.href = full; };
  window.closeNativeBrowser = () => { try { P.Browser && P.Browser.close(); } catch (_) {} };
  // WebView لا يدعم Web Speech API: نحوّل SpeechRecognition إلى إضافة التعرّف الأصلية (أندرويد/iOS) بالواجهة نفسها
  const SRP = P.SpeechRecognition;
  if (!window.__srlog) { window.__srlog = o => { try { window.diag && window.diag('sr', o.s, JSON.stringify(o).slice(0, 160)); } catch (_) {} }; window.__srlog.__def = 1; }   // تشخيص المتعرّف على الجهاز الحقيقي (يصل لسجل التشخيص)
  const lg = o => { try { window.__srlog && window.__srlog(Object.assign({ k: 'shim' }, o)); } catch (_) {} };   // تشخيص خطوات المتعرّف الأصلي (يُسجَّل في جلسة الاختبار)
  if (SRP) {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      constructor() { this.lang = 'ar-SA'; this.continuous = true; this.interimResults = true; this.maxAlternatives = 3; this._live = false; }
      async start() {
        try {
          lg({ s: 'start_called' }); const perm = window.__srPerm ? { speechRecognition: 'granted' } : await SRP.requestPermissions(); if (perm && perm.speechRecognition === 'granted') window.__srPerm = 1; lg({ s: 'perm', p: perm && perm.speechRecognition });
          if (perm.speechRecognition !== 'granted') { this.onerror && this.onerror({ error: 'not-allowed' }); this.onend && this.onend(); return; }
          this._live = true; this._hs = []; this._got = 0;
          try { await Promise.race([SRP.stop(), new Promise(r => setTimeout(r, 300))]); } catch (_) {}   /* لا ننتظر ردّ الإيقاف: قد لا يأتي أبداً */    // نُنظّف جلسة سابقة عالقة قبل البدء
          this._hs.push(await SRP.addListener('partialResults', d => { this._got++;
            const m = (d && d.matches) || []; this._ok = 1; if (m.length && String(m[0] || '').trim()) window.__srEver = 1; lg({ s: 'partial', n: m.length, live: this._live, tx: String(m[0] || '').slice(0, 40) }); if (!m.length || !this._live) return;
            this.onresult && this.onresult({ results: [m.slice(0, 3).map(t => ({ transcript: t }))] });
          }));
          this._hs.push(await SRP.addListener('listeningState', s => { if (s && s.status === 'started') this._ok = 1; if (s && s.status === 'stopped') window.__srLastErr = (s.error === undefined ? 0 : s.error); lg({ s: 'state', v: s && s.status, e: s && s.error }); if (s && s.status === 'stopped') this._end(); }));
          const LNG = ['ar-SA', 'ar-AE', 'ar'], li = (window.__srLi || 0) % 3; this.lang = LNG[li]; this._t0 = Date.now(); lg({ s: 'lang', v: this.lang });
          lg({ s: 'listeners_ok' }); if (window.__srBackoff) await new Promise(r => setTimeout(r, window.__srBackoff)); const r0 = await SRP.start({ language: this.lang, maxResults: 3, partialResults: true, popup: false, segmented: window.__srSeg !== false }); lg({ s: 'started', r: JSON.stringify(r0 || null).slice(0, 80) });
          setTimeout(() => { if (this._live && !this._ok) { lg({ s: 'watchdog' }); try { SRP.stop(); } catch (_) {} this._end(); } }, 8000);   // لم يبدأ الاستماع: نعيد المحاولة بدل الصمت
        } catch (e) { lg({ s: 'throw', m: String((e && e.message) || e).slice(0, 120) }); this.onerror && this.onerror({ error: 'audio-capture' }); this._end(); }
      }
      stop() { try { SRP.stop(); } catch (_) {} setTimeout(() => this._end(), 150); }
      _end() { lg({ s: 'end', live: this._live, got: this._got });
        if (this._live) { const code = window.__srLastErr || 0, benign = code === 0 || code === 6 || code === 7, quick = Date.now() - (this._t0 || 0) < 2500;   // 6/7: صمت أو لا تطابق (طبيعي)
          if (this._got) { window.__srFail = 0; window.__srBackoff = 0; }
          else if (!benign && quick) { window.__srFail = (window.__srFail || 0) + 1; window.__srBackoff = (code === 8 || code === 5) ? 800 : 300;
            if (window.__srFail === 3 && window.__srSeg !== false) { window.__srSeg = false; lg({ s: 'seg_off', e: code }); }
            if (window.__srFail >= 7) { lg({ s: 'give_up', e: code }); window.__srFail = 0; this._live = false; (this._hs || []).forEach(h => { try { h.remove(); } catch (_) {} }); this.onerror && this.onerror({ error: 'audio-capture' }); return; } }
          window.__srLastErr = 0; } if (!this._live) return; if (!this._got && !window.__srEver && Date.now() - (this._t0 || 0) < 4000) window.__srLi = (window.__srLi || 0) + 1; /* انتهت سريعاً بلا نتائج: نجرّب لغة أخرى */ this._live = false; (this._hs || []).forEach(h => { try { h.remove(); } catch (_) {} }); this.onend && this.onend(); }
    };
  }
  // تذكير يومي محلي بلا خادم
  window.setDailyReminder = async hhmm => {
    const LN = P.LocalNotifications; if (!LN) return false;
    const perm = await LN.requestPermissions(); if (perm.display !== 'granted') return false;
    await LN.cancel({ notifications: [{ id: 1 }] });
    const [h, m] = hhmm.split(':').map(Number);
    await LN.schedule({ notifications: [{ id: 1, title: 'ثبات', body: 'حان وقت عاداتك اليوم 🌙', schedule: { on: { hour: h, minute: m }, allowWhileIdle: true } }] });
    try { localStorage.setItem('ayah_rem', hhmm); } catch (_) {}
    return true;
  };
})();
