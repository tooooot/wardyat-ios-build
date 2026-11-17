'use strict';
// غلاف التفريغ الصوتي. الواجهة الوحيدة التي يعرفها التطبيق: Speech.create({onText,onError}) → {start(),stop(),heardWords()}.
// اليوم: SpeechRecognition (المتصفح، أو الإضافة الأصلية عبر native.js في غلاف ثبات بالواجهة نفسها).
// لاحقاً: يُستبدل المحرك الداخلي (مثلاً تسجيل ثم تفريغ سحابي) دون مسّ بقية التطبيق.
const Speech = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = () => !!SR;
  function create({ onText, onError, lang = 'ar-SA' }) {
    let rec = null, running = false, segs = [], cur = '', restarts = 0, errs = 0, last = '';
    const full = () => [...segs, cur].filter(Boolean).join(' ');
    function make() {
      const r = new SR(); r.lang = lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      r.onresult = e => { cur = Engine.joinResults(e.results); const f = full(); if (f !== last) { last = f; onText(f, Date.now()); } };
      r.onerror = e => {
        const k = e && e.error;
        if (k === 'no-speech' || k === 'aborted') return;
        if (k === 'not-allowed' || k === 'service-not-allowed') { running = false; onError('denied', k); return; }
        if (k === 'audio-capture') { running = false; onError('mic', k); return; }
        if (++errs > 4) { running = false; onError('fail', k); }
      };
      r.onend = () => {   // المتعرّف ينقطع عند الصمت الطويل أو بعد زمن؛ نكمل تلقائياً ونحتفظ بما سُمع
        if (cur) { segs.push(cur); cur = ''; }
        if (!running) return;
        if (++restarts > 80) { running = false; onError('fail', 'restarts'); return; }
        setTimeout(() => { if (running) { try { rec = make(); rec.start(); } catch (_) { if (++errs > 4) { running = false; onError('fail', 'restart'); } } } }, 120);
      };
      return r;
    }
    return {
      start() { segs = []; cur = ''; last = ''; restarts = 0; errs = 0; running = true; rec = make(); rec.start(); },
      stop() { running = false; try { rec && rec.stop(); } catch (_) {} },
      pause() { running = false; try { rec && rec.stop(); } catch (_) {} },            // أثناء تشغيل صوت التطبيق: لا نسمع أنفسنا
      resume() { if (running) return; running = true; restarts = 0; try { rec = make(); rec.start(); } catch (_) {} },
      get text() { return full(); },
    };
  }
  return { supported, create };
})();

// تسجيل محلي اختياري على جهاز الولد (IndexedDB) — يُفعَّل بـ ?rec=1 للتجربة؛ لا يُرفع إلى أي خادم. يُحذف بعد 14 يوماً.
const Rec = (() => {
  const DB = 'talaqa-rec', ST = 'recs', DAYS = 14, MAX = 14;
  const enabled = () => { try { return localStorage.getItem('talaqaRec') === '1'; } catch (_) { return false; } };
  try { const q = new URLSearchParams(location.search).get('rec'); if (q === '1' || q === '0') localStorage.setItem('talaqaRec', q); } catch (_) {}
  const open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(ST, mode), rq = f(t.objectStore(ST)); t.oncomplete = () => { db.close(); ok(rq && rq.result); }; t.onerror = () => { db.close(); no(t.error); }; }); };
  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && window.indexedDB);
  const api = {
    enabled, supported,
    async save(meta, blob) { await tx('readwrite', s => s.put({ ...meta, blob })); await api.purge(meta.kid); },
    async last(kid, pid) { const a = ((await tx('readonly', s => s.getAll())) || []).filter(x => x.kid === kid && x.pid === pid).sort((a, b) => b.t - a.t); return a[0] || null; },
    async purge(kid) {
      const all = ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => b.t - a.t), cut = Date.now() - DAYS * 864e5;
      for (const [i, r] of all.entries()) if (r.t < cut || (r.kid === kid && all.filter(x => x.kid === kid).indexOf(r) >= MAX)) await tx('readwrite', s => s.delete(r.id));
    },
    recorder() {
      let stream = null, mr = null, chunks = [], done = null;
      return {
        async start() {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
          mr = new MediaRecorder(stream, { ...(mt ? { mimeType: mt } : {}), audioBitsPerSecond: 32000 }); chunks = [];
          mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
          done = new Promise(res => { mr.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(chunks.length ? new Blob(chunks, { type: mr.mimeType || mt || 'audio/webm' }) : null); }; });
          mr.start(1000);setTimeout(()=>{try{if(mr&&mr.state==='recording')mr.stop()}catch(_){}},180000);
        },
        stop() { try { if (mr && mr.state !== 'inactive') mr.stop(); else if (stream) stream.getTracks().forEach(t => t.stop()); } catch (_) {} return done || Promise.resolve(null); },
      };
    },
  };
  return api;
})();
