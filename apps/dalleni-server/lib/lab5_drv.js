// سائق الجوال داخل جوالات الأدوار الخمسة (يُحقن في التطبيق على نطاقات moallem-lab-* فقط).
// يستقبل أوامر من صفحة الجوالات الخمسة وحدها (postMessage): ابحث عن زر باسمه، اضغطه، اكتب، Enter، صورة، نجمة.
// الضغط عبر شجرة الإتاحة (semantics) كما يفعل قارئ الشاشة؛ والموقع يُعاد للصفحة لترسم الإصبع فوقه.
(function () {
  if (window.__lab5) return; window.__lab5 = 1;
  // موقع ثابت للجوالات التجريبية (حي الفيصلية بجدة) بلا طلب إذن من المتصفح: الفني والعميل في المكان نفسه
  try {
    var POS = { coords: { latitude: 21.5433, longitude: 39.1728, accuracy: 8, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() };
    var geo = { getCurrentPosition: function (ok) { setTimeout(function () { POS.timestamp = Date.now(); ok(POS); }, 50); },
      watchPosition: function (ok) { setTimeout(function () { POS.timestamp = Date.now(); ok(POS); }, 50); return 1; }, clearWatch: function () {} };
    Object.defineProperty(navigator, 'geolocation', { get: function () { return geo; }, configurable: true });
    if (navigator.permissions && navigator.permissions.query) { var q = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = function (d) { return d && d.name === 'geolocation' ? Promise.resolve({ state: 'granted', status: 'granted', onchange: null, addEventListener: function () {} }) : q(d); }; }
  } catch (_) {}
  var PARENT = 'https://moallem.wardyat.net';
  var last = null;
  function semOn() {
    var p = document.querySelector('flt-semantics-placeholder'); if (p) p.click();
    if (!document.getElementById('lab5ltr')) { var s = document.createElement('style'); s.id = 'lab5ltr'; s.textContent = 'flt-semantics-host, flt-semantics-host *{direction:ltr !important}'; document.head.appendChild(s); }
  }
  function all() {
    semOn(); var W = innerWidth;
    return Array.prototype.slice.call(document.querySelectorAll('flt-semantics [aria-label], flt-semantics[role], flt-semantics input, flt-semantics textarea')).map(function (e) {
      var r = e.getBoundingClientRect();
      return { e: e, l: String(e.getAttribute('aria-label') || e.textContent || '').replace(/\n/g, ' / ').trim(), role: e.getAttribute('role') || e.tagName, x: r.x + r.width / 2 - W, y: r.y + r.height / 2, w: r.width, h: r.height };
    }).filter(function (o) { return o.w > 0 && o.l && o.x >= 0 && o.x <= W && o.y >= 0 && o.y <= innerHeight; });
  }
  var PRI = { button: 0, tab: 0, INPUT: 0, TEXTAREA: 0 };
  function pick(texts) {
    var es = all();
    for (var i = 0; i < texts.length; i++) {
      var top = texts[i].charAt(0) === '^', tx = top ? texts[i].slice(1) : texts[i];   // «^نص»: الأخير في الشجرة = ورقة التأكيد فوق البطاقة
      var m = es.filter(function (o) { return o.l.indexOf(tx) >= 0; });
      if (top && m.length) { var bt = m.filter(function (o) { return o.role in PRI; }); return (bt.length ? bt : m)[(bt.length ? bt : m).length - 1]; }
      m = m.sort(function (a, b) { return ((a.role in PRI) ? 0 : 1) - ((b.role in PRI) ? 0 : 1) || a.l.length - b.l.length; });
      if (m.length) return m[0];
    }
    return null;
  }
  function wheel(dy) {
    var v = document.querySelector('flutter-view') || document.querySelector('flt-glass-pane') || document.body;
    v.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: innerWidth / 2, clientY: innerHeight * 0.6, bubbles: true, cancelable: true }));
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function find(texts, timeout) {
    var end = Date.now() + (timeout || 30) * 1000, k = 0;
    while (Date.now() < end) {
      var o = pick(texts); if (o) { last = o; return { x: o.x, y: o.y, w: o.w, h: o.h, l: o.l.slice(0, 80) }; }
      k++; if (k % 6 === 0) wheel((k / 6) % 4 ? 320 : -1300);
      await sleep(500);
    }
    return { error: 'لم يظهر: ' + texts.join(' / '), seen: all().map(function (o) { return o.l.slice(0, 30); }).slice(0, 70) };
  }
  function click(o) { var e = o.e; if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') { e.focus(); } e.click(); }
  function setVal(el, v) {
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    try { el.setSelectionRange(v.length, v.length); } catch (_) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function editEl() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') ? a : (last && (last.e.tagName === 'INPUT' || last.e.tagName === 'TEXTAREA') ? last.e : null); }
  async function type(text) {
    var el = editEl(); if (!el) return { error: 'لا خانة كتابة مفعّلة' };
    var v = el.value || '';
    for (var i = 0; i < text.length; i++) { v += text[i]; setVal(el, v); await sleep(90); }
    return { ok: true };
  }
  function enter() {
    var el = editEl() || document.activeElement || document.body;
    ['keydown', 'keyup'].forEach(function (t) { var e = new KeyboardEvent(t, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { get: function () { return 13; } }); Object.defineProperty(e, 'which', { get: function () { return 13; } }); el.dispatchEvent(e); });
    return { ok: true };
  }
  // الكاميرا على الويب = اختيار ملف: نعطيه صورة مرسومة «بعد العمل» بدل نافذة الاختيار
  var photo = null;
  (function () { var c = document.createElement('canvas'); c.width = 600; c.height = 800; var g = c.getContext('2d'); g.fillStyle = '#cfd8dc'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#90a4ae'; g.fillRect(80, 340, 440, 80); g.fillStyle = '#b0bec5'; g.fillRect(280, 420, 40, 300); g.fillStyle = '#4caf50'; g.font = 'bold 60px sans-serif'; g.fillText('✓', 270, 250); c.toBlob(function (b) { photo = new File([b], 'after.jpg', { type: 'image/jpeg' }); }, 'image/jpeg', 0.85); })();
  var origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && window.__lab5file && photo) { var dt = new DataTransfer(); dt.items.add(photo); this.files = dt.files; var me = this; setTimeout(function () { me.dispatchEvent(new Event('change', { bubbles: true })); }, 300); window.__lab5file = false; return; }
    return origClick.apply(this, arguments);
  };
  // نجوم التقييم بلا أسماء: أزرار صفّ العنوان، والأبعد عنه = الخامسة
  function stars(anchor, which) {
    semOn(); var W = innerWidth;
    var el = Array.prototype.slice.call(document.querySelectorAll('flt-semantics')).map(function (e) { var r = e.getBoundingClientRect(); return { e: e, l: (e.getAttribute('aria-label') || e.textContent || '').trim(), role: e.getAttribute('role'), x: r.x + r.width / 2 - W, y: r.y + r.height / 2, w: r.width }; });
    var an = el.filter(function (o) { return o.l.indexOf(anchor) >= 0 && o.w < W; })[0]; if (!an) return null;
    var row = el.filter(function (o) { return o.role === 'button' && !o.l && Math.abs(o.y - an.y) < 20 && o.w < 80; }).sort(function (a, b) { return a.x - b.x; });
    row = row.filter(function (o) { return o.x >= 0 && o.x <= W && o.y > 60 && o.y < innerHeight - 90; });   // داخل الشاشة وفوق شريط التنقل
    return row.length ? (which === 'first' ? row[row.length - 1] : row[0]) : null;
  }
  addEventListener('message', async function (ev) {
    if (ev.origin !== PARENT || !ev.data || !ev.data.lab5) return;
    var d = ev.data, a = d.args || {}, out;
    try {
      if (d.cmd === 'find') out = await find(a.texts, a.timeout);
      else if (d.cmd === 'click') { if (!last) out = { error: 'لا عنصر' }; else { if (a.file) window.__lab5file = true; click(last); out = { ok: true }; } }
      else if (d.cmd === 'type') out = await type(a.text);
      else if (d.cmd === 'enter') out = enter();
      else if (d.cmd === 'star') { var end = Date.now() + (a.timeout || 30) * 1000, s = null; var k = 0; while (!s && Date.now() < end) { s = stars(a.anchor, a.which); if (!s) { k++; if (k > 2) wheel(k % 6 < 4 ? 300 : -1200); await sleep(700); } } if (s) { last = s; out = { x: s.x, y: s.y }; } else out = { error: 'لا نجوم' }; }
      else if (d.cmd === 'go') { out = { ok: true }; try { localStorage.clear(); document.cookie.split(';').forEach(function (c) { document.cookie = c.split('=')[0] + '=;expires=Thu,01 Jan 1970 00:00:00 GMT;path=/'; }); } catch (_) {} setTimeout(function () { location.href = a.url; }, 50); }
      else if (d.cmd === 'back') { out = { ok: true }; history.back(); }
      else if (d.cmd === 'ping') out = { ok: true, ready: !!document.querySelector('flt-semantics-placeholder, flt-semantics-host') };
      else out = { error: 'أمر غير معروف' };
    } catch (e) { out = { error: String(e) }; }
    ev.source.postMessage({ lab5r: 1, id: d.id, out: out }, ev.origin);
  });
})();
