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
  const open = (raw, launch) => {
    try {
      let seen = ''; try { seen = sessionStorage.getItem('ayah_lu') || ''; } catch (_) {}
      if (launch && seen === raw) return;   // رابط الإطلاق يبقى متاحاً طوال عمر التطبيق: لا نعالجه مرتين وإلا دخلنا حلقة لا تنتهي
      try { sessionStorage.setItem('ayah_lu', raw); } catch (_) {}
      const u = new URL(raw);
      if (u.protocol === 'thabat:' && (u.hostname === 'i' || u.hostname === 'r') && /^\/[\w-]+$/.test(u.pathname)) { location.href = '/' + u.hostname + u.pathname; return; }   // «افتح في التطبيق» من صفحة الدعوة (ولو فُتح الرابط داخل متصفح واتساب)
      if (u.protocol === 'thabat:') { location.href = '/auth/done?t=' + encodeURIComponent(u.searchParams.get('t') || ''); return; }
      if (/^\/[ir]\/[\w-]+$/.test(u.pathname) || u.pathname === '/auth/done') location.href = u.pathname + u.search;
    } catch (_) {}
  };
  if (P.App) {
    P.App.addListener('appUrlOpen', e => open(e.url));   // ضغطة من المستخدم: تُعالج دائماً ولو تكرر الرابط
    P.App.getLaunchUrl && P.App.getLaunchUrl().then(r => { if (r && r.url) open(r.url, true); }).catch(() => {});
  }
  window.nativeBrowser = u => { const full = new URL(u, window.BUNDLED ? window.bundleOrigin('ayah') : location.origin).href; if (P.Browser) P.Browser.open({ url: full }); else location.href = full; };
  window.closeNativeBrowser = () => { try { P.Browser && P.Browser.close(); } catch (_) {} };
  // WebView لا يدعم Web Speech API: نحوّل SpeechRecognition إلى إضافة التعرّف الأصلية (أندرويد/iOS) بالواجهة نفسها
  const SRP = P.SpeechRecognition;
  if (!window.__srlog) { window.__srlog = o => { try { window.diag && window.diag('sr', o.s, JSON.stringify(o).slice(0, 160)); } catch (_) {} }; window.__srlog.__def = 1; }   // تشخيص المتعرّف على الجهاز الحقيقي (يصل لسجل التشخيص)
  const lg = o => { try { window.__srlog && window.__srlog(Object.assign({ k: 'shim' }, o)); } catch (_) {} };   // تشخيص خطوات المتعرّف الأصلي (يُسجَّل في جلسة الاختبار)
  // ── محرك التعرّف المستمر على الجهاز (Vosk): نلتقط الميكروفون بأنفسنا فلا تنتهي الجلسة عند الوقفات ──
  const VK = P.VoskStt, VURL = (window.BUNDLED && window.bundleOrigin ? window.bundleOrigin('ayah') : location.origin) + '/models/vosk-small-ar-0.3.zip', VSHA = '8696c91f39ec67a08c513845cfac26dbd4e81937be4fba25233e6c5435c18ca9';
  window.__voskReady = false;
  // ── التفريغ المتصل الموحّد (LiveStt): أندرويد وآيفون. مفتاح الإيقاف عن بُعد: window.LIVESTT_ON=false في الحزمة الحيّة ──
  const LS = P.LiveStt; window.LIVESTT_ON = window.LIVESTT_ON !== false; window.__liveFail = 0;
  window.__sttMute = on => { try { LS && LS.mute({ on: !!on }); } catch (_) {} };   // يكتم الميكروفون أثناء تشغيل مقطع صوتي من التطبيق
  if (VK && /Android/.test(navigator.userAgent) && !(LS && window.LIVESTT_ON)) {   // لا نزيّل نموذج Vosk (50MB) إن كان المحرك الموحّد متاحاً
    const vd = (k, m) => { try { window.diag && window.diag('vosk:' + k, String(m || '').slice(0, 120)); } catch (_) {} };
    VK.status().then(st => {
      window.__voskReady = !!(st && st.ready); vd('status', st && st.ready ? 'ready' : 'absent'); if (window.__voskReady) { try { VK.warm(); } catch (_) {} }
      if (window.__voskReady) return;
      setTimeout(async () => {   // التنزيل بعد 20 ثانية من الفتح، وليس على بيانات الجوال
        const c = navigator.connection; if (c && (c.saveData || c.type === 'cellular')) { vd('skip', 'cellular'); return; }
        try { VK.addListener('prepareProgress', d => { if (d && d.pct % 20 === 0) vd('dl', d.pct + '%'); }); } catch (_) {}
        try { const r = await VK.prepare({ url: VURL, sha256: VSHA }); window.__voskReady = !!(r && r.ready); vd('prepared', r && r.ready ? 'ready' : 'no'); if (window.__voskReady) { try { VK.warm(); } catch (_) {} } } catch (e) { vd('prep_fail', (e && e.message) || e); }
      }, 20000);
    }).catch(e => vd('status_fail', (e && e.message) || e));
  }
  if (SRP) {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      constructor() { this.lang = 'ar-SA'; this.continuous = true; this.interimResults = true; this.maxAlternatives = 3; this._live = false; }
      async start() {
        this._ls = false; this._vosk = false;
        if (LS && window.LIVESTT_ON && window.__liveFail < 2) { if (await this._startLive()) return; }
        if (window.__voskReady && VK) { if (await this._startVosk()) return; }
        return this._startAndroid();
      }
      async _startLive() {
        this._live = true; this._hs = []; this._got = 0; this._ls = true; this._t0 = Date.now();
        try {
          this._hs.push(await LS.addListener('sttText', d => { if (!this._live) return; const t = String((d && d.text) || ''); if (!t) return; this._got++; this._ok = 1; window.__srEver = 1; window.__liveFail = 0; lg({ s: 'ltext', n: t.split(' ').length, tx: t.slice(-30) }); this.onresult && this.onresult({ results: [[{ transcript: t }]] }); }));
          this._hs.push(await LS.addListener('sttError', d => { lg({ s: 'lerror', m: String(d && d.error).slice(0, 80) }); window.__liveFail = (window.__liveFail || 0) + 1; if (String(d && d.error) === 'not-allowed') { this.onerror && this.onerror({ error: 'not-allowed' }); } try { LS.stop(); } catch (_) {} if (this._live) this._end(); }));
          await LS.start({ lang: this.lang || 'ar-SA' }); lg({ s: 'lstarted', l: this.lang });
          return true;
        } catch (e) {
          lg({ s: 'lthrow', m: String((e && e.message) || e).slice(0, 100) }); window.__liveFail = (window.__liveFail || 0) + 1; this._live = false; this._ls = false;
          (this._hs || []).forEach(h => { try { h.remove(); } catch (_) {} }); this._hs = [];
          if (e && e.message === 'not-allowed') { this.onerror && this.onerror({ error: 'not-allowed' }); this.onend && this.onend(); return true; }
          return false;   // نرجع للمحرك القديم في هذه الجلسة
        }
      }
      async _startVosk() {
        this._live = true; this._hs = []; this._got = 0; this._vosk = true; this._t0 = Date.now();
        try {
          this._hs.push(await VK.addListener('sttText', d => { if (!this._live) return; const t = String((d && d.text) || ''); if (!t) return; this._got++; this._ok = 1; window.__srEver = 1; lg({ s: 'vtext', n: t.split(' ').length, tx: t.slice(-30) }); this.onresult && this.onresult({ results: [[{ transcript: t }]] }); }));
          this._hs.push(await VK.addListener('sttError', d => { lg({ s: 'verror', m: String(d && d.error).slice(0, 80) }); window.__voskReady = false; try { VK.stop(); } catch (_) {} if (this._live) this._end(); }));   // عطل المحرك: يعيد التطبيق التشغيل بمتعرّف أندرويد
          const g = window.__srGrammar && window.__srGrammar.length ? JSON.stringify(window.__srGrammar.concat(['[unk]'])) : null;
          lg({ s: 'vstart', g: g ? window.__srGrammar.length : 0 });
          await VK.start({ grammar: g }); lg({ s: 'vstarted' });
          return true;
        } catch (e) {
          lg({ s: 'vthrow', m: String((e && e.message) || e).slice(0, 100) }); window.__voskReady = false; this._live = false; this._vosk = false;
          (this._hs || []).forEach(h => { try { h.remove(); } catch (_) {} }); this._hs = [];
          return false;   // نعود لمتعرّف أندرويد في هذه الجلسة
        }
      }
      async _startAndroid() {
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
      stop() { if (this._ls && LS) { try { LS.stop(); } catch (_) {} setTimeout(() => { try { LS.audio().then(a => { if (a && a.b64 && window.__onVoxAudio) window.__onVoxAudio(a.b64); }).catch(() => {}); } catch (_) {} }, 400); setTimeout(() => this._end(), 60); return; }
        if (this._vosk && VK) { try { VK.stop(); } catch (_) {} setTimeout(() => { try { VK.audio().then(a => { if (a && a.b64 && window.__onVoxAudio) window.__onVoxAudio(a.b64); }).catch(() => {}); } catch (_) {} }, 1800); setTimeout(() => this._end(), 60); return; } try { SRP.stop(); } catch (_) {} setTimeout(() => this._end(), 150); }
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
    try { await LN.createChannel({ id: 'daily_quiet', name: 'التذكير اليومي (صامت)', importance: 2, vibration: true, visibility: 1 }); } catch (_) {}   // iOS بلا قنوات، وإشعاره صامت ما لم يُحدَّد صوت
    await LN.schedule({ notifications: [{ id: 1, channelId: 'daily_quiet', title: 'ثبات', body: 'حان وقت عاداتك اليوم 🌙', schedule: { on: { hour: h, minute: m }, allowWhileIdle: true } }] });
    try { localStorage.setItem('ayah_rem', hhmm); localStorage.setItem('ayah_rem_quiet', '1'); } catch (_) {}
    return true;
  };
  // تذكير ضُبط قبل أن يصير صامتاً: يُعاد جدولته مرة واحدة، وفقط إن كان ما زال مجدولاً
  (async () => {
    try {
      const LN = P.LocalNotifications, t = localStorage.getItem('ayah_rem');
      if (!LN || !t || localStorage.getItem('ayah_rem_quiet')) return;
      if (((await LN.getPending()).notifications || []).some(n => n.id === 1)) await window.setDailyReminder(t);
    } catch (_) {}
  })();
})();
