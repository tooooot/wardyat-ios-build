'use strict';
// سجلّ جلسة التلاوة للاختبار داخل التطبيق: ما سمعه المتعرّف + موضع التتبع + موضع التظليل، يُرفع كل 5ث (بلا صوت: الميكروفون لا يُشارَك مع المتعرّف).
// يعمل فقط إن أدخل صاحب الاختبار المفتاح من زر «اختبار» في قائمة التلاوة.
const TlRec = (() => {
  async function up(r) {
    if (r.busy) return; r.busy = true;
    try { await fetch('/api/tltest/up?key=' + encodeURIComponent(r.key) + '&sid=' + r.sid + '&part=log', { method: 'POST', body: JSON.stringify({ sid: r.sid, log: r.log }) }); r.ok = (r.ok || 0) + 1; } catch (_) { r.fail = (r.fail || 0) + 1; }
    r.busy = false;
  }
  function create(key, tag, meta) {
    const r = { key, t0: performance.now(), log: [], sid: new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + tag };
    r.add = o => { r.log.push(Object.assign({ t: Math.round(performance.now() - r.t0) }, o)); };
    r.add(Object.assign({ k: 'start', noaudio: 1, ua: navigator.userAgent, native: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) }, meta));
    r.iv = setInterval(() => up(r), 5000); return r;
  }
  function finish(r) { if (!r) return; clearInterval(r.iv); r.add({ k: 'end' }); return up(r); }
  return { create, finish };
})();
