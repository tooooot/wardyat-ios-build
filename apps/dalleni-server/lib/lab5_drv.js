// سائق الجوال داخل جوالات الأدوار الخمسة (يُحقن في التطبيق على نطاقات moallem-lab-* فقط).
// يستقبل أوامر من صفحة الجوالات الخمسة وحدها (postMessage): ابحث عن زر باسمه، اضغطه، اكتب، Enter، صورة، نجمة.
// الضغط عبر شجرة الإتاحة (semantics) كما يفعل قارئ الشاشة؛ والموقع يُعاد للصفحة لترسم الإصبع فوقه.
(function () {
  if (window.__lab5) return; window.__lab5 = 1;
  // موقع ثابت للجوالات التجريبية (حي الفيصلية بجدة) بلا طلب إذن من المتصفح: الفني والعميل في المكان نفسه
  try {
    var POS = { coords: { latitude: 21.5433, longitude: 39.1728, accuracy: 8, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() };
    window.__POS = POS; var geo = { getCurrentPosition: function (ok) { setTimeout(function () { POS.timestamp = Date.now(); ok(POS); }, 50); },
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
    }).filter(function (o) { return o.w > 0 && o.l && o.x >= 0 && o.x <= W && o.y >= 0 && o.y <= innerHeight; }).concat(protoAll(true));
  }

  // الواجهة الجديدة (?shell=3): صفحات النموذج داخل إطارات HTML متداخلة لا تظهر في شجرة الإتاحة، فنقرؤها من DOM مباشرة
  var PSEL = '.btn,.opt2,.tr,.chip,.seg span,[onclick],button,.row,.tab,.c[onclick],.tx,input,.ebd,.sl,[data-l],b,.msg,.h1';
  function protoDocs(doc, ox, oy, out) {
    var fs = doc.querySelectorAll('iframe');
    for (var i = 0; i < fs.length; i++) {
      try { var d = fs[i].contentDocument; if (!d || !d.body) continue; var r = fs[i].getBoundingClientRect();
        out.push({ d: d, ox: ox + r.x, oy: oy + r.y, f: fs[i] }); protoDocs(d, ox + r.x, oy + r.y, out); } catch (_) {}
    }
    return out;
  }
  function geom(o) {
    var docs = protoDocs(document, 0, 0, []), D = null;
    for (var i = 0; i < docs.length; i++) if (docs[i].d === o.e.ownerDocument) D = docs[i];
    if (!D) return null;
    var r = o.e.getBoundingClientRect();
    return { x: D.ox + r.x + r.width / 2, y: D.oy + r.y + r.height / 2, w: r.width, h: r.height, lx: r.x + r.width / 2, ly: r.y + r.height / 2, doc: D };
  }
  function visibleProto(o) {   // ظاهر فعلاً: غير محجوب بعنصر آخر في صفحته، ولا بشاشة أصلية فوق الإطار
    var g = geom(o); if (!g || g.w < 8 || g.h < 8) return null;
    var ovl = o.e.closest && o.e.closest('#dmPg,#prsPg');   // الشاشات الكاملة تغطي شريط التطبيق، فزر رجوعها في الأعلى ظاهر فعلاً
    if (g.x < 0 || g.x > innerWidth || (g.y < 56 && !ovl && o.e.id !== 'gcH' && !(o.e.closest && o.e.closest('#gcH'))) || g.y > innerHeight) return null;
    var t = g.doc.d.elementFromPoint(g.lx, g.ly); if (!t || !(o.e === t || o.e.contains(t) || t.contains(o.e))) return null;
    var top = document.elementFromPoint(g.x, g.y); if (!top || top.tagName !== 'IFRAME') return null;
    return g;
  }
  function protoAll(onlyVisible) {
    var docs = protoDocs(document, 0, 0, []), out = [], seen = [];
    docs.forEach(function (D) {
      Array.prototype.forEach.call(D.d.querySelectorAll(PSEL), function (e) {
        var l = String(e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim(); if (e.tagName === 'INPUT') l = String(e.placeholder || e.value || '').trim(); if (!l || l.length > 120) return;
        if (seen.indexOf(e) >= 0) return; seen.push(e);
        var cs = D.d.defaultView.getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
        var o = { e: e, l: l, role: 'button', proto: true, x: 0, y: 0, w: 1, h: 1 };
        if (onlyVisible) { var g = visibleProto(o); if (!g) return; o.x = g.x; o.y = g.y; o.w = g.w; o.h = g.h; }
        out.push(o);
      });
    });
    return out;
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
    try { protoDocs(document, 0, 0, []).forEach(function (D) { var pg = D.d.getElementById('prsPg'); if (pg) pg.scrollTop += dy; var m = D.d.getElementById('main') || D.d.scrollingElement || D.d.body; m.scrollTop += dy; (D.d.scrollingElement || D.d.body).scrollTop += dy; }); } catch (_) {}
    var v = document.querySelector('flutter-view') || document.querySelector('flt-glass-pane') || document.body;
    v.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: innerWidth / 2, clientY: innerHeight * 0.6, bubbles: true, cancelable: true }));
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function scrollAll(top) { protoDocs(document, 0, 0, []).forEach(function (D) { try { D.d.querySelectorAll('*').forEach(function (e) { if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(D.d.defaultView.getComputedStyle(e).overflowY)) { e.scrollTop = top ? 0 : e.scrollHeight; } }); } catch (_) {} }); }
  async function find(texts, timeout) {
    var end = Date.now() + (timeout || 30) * 1000, k = 0;
    while (Date.now() < end) {
      var o = pick(texts); if (o) { last = o; return { x: o.x, y: o.y, w: o.w, h: o.h, l: o.l.slice(0, 80) }; }
      k++; if (k % 4 === 0) { var q = (k / 4) % 4; if (q === 0) scrollAll(true); else if (q === 3) scrollAll(false); else wheel(500); }
      await sleep(500);
    }
    return { error: 'لم يظهر: ' + texts.join(' / '), seen: all().map(function (o) { return o.l.slice(0, 30); }).slice(0, 70) };
  }
  function click(o) { var e = o.e; if (o.proto) { try { e.scrollIntoView({ block: 'nearest' }); } catch (_) {} if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') e.focus(); e.click(); return; } if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') { e.focus(); } e.click(); }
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
    return { ok: true, value: el.value || '' };
  }
  function enter() {
    var el = editEl() || document.activeElement || document.body;
    ['keydown', 'keyup'].forEach(function (t) { var e = new KeyboardEvent(t, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { get: function () { return 13; } }); Object.defineProperty(e, 'which', { get: function () { return 13; } }); el.dispatchEvent(e); });
    return { ok: true };
  }
  // الكاميرا على الويب = اختيار ملف: نعطيه صورة مرسومة «بعد العمل» بدل نافذة الاختيار
  var photo = null;
  (function () { var c = document.createElement('canvas'); c.width = 600; c.height = 800; var g = c.getContext('2d'); g.fillStyle = '#cfd8dc'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#90a4ae'; g.fillRect(80, 340, 440, 80); g.fillStyle = '#b0bec5'; g.fillRect(280, 420, 40, 300); g.fillStyle = '#4caf50'; g.font = 'bold 60px sans-serif'; g.fillText('✓', 270, 250); c.toBlob(function (b) { photo = new File([b], 'after.jpg', { type: 'image/jpeg' }); }, 'image/jpeg', 0.85); })();
  var bigPhoto = null;   // صورة جوال حقيقية الحجم (3200×2400 بتفاصيل عشوائية ≈ ميغابايتات) لاختبار الضغط والرفع
  (function () { var c = document.createElement('canvas'); c.width = 3200; c.height = 2400; var g = c.getContext('2d'); for (var i = 0; i < 60000; i++) { g.fillStyle = 'rgb(' + (Math.random() * 255 | 0) + ',' + (Math.random() * 255 | 0) + ',' + (Math.random() * 255 | 0) + ')'; g.fillRect((Math.random() * 3200) | 0, (Math.random() * 2400) | 0, 14 + (Math.random() * 30 | 0), 14 + (Math.random() * 30 | 0)); } c.toBlob(function (b) { bigPhoto = new File([b], 'phone.jpg', { type: 'image/jpeg' }); window.__bigSize = b.size; }, 'image/jpeg', 0.95); })();
  var origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && window.__lab5file && photo) { var dt = new DataTransfer(); dt.items.add(window.__lab5big && bigPhoto ? bigPhoto : photo); this.files = dt.files; var me = this; setTimeout(function () { me.dispatchEvent(new Event('change', { bubbles: true })); }, 300); window.__lab5file = false; return; }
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

  /* فحص الأزرار: يضغط عنصراً واحداً (الرقم i) من أزرار الشاشة الحالية ويقيس هل تغيّر شيء (محتوى/صفحة/طلب شبكة/نافذة) */
  function wrapFetch() { protoDocs(document, 0, 0, []).concat([{ d: document }]).forEach(function (D) { try { var w = D.d.defaultView; if (!w.__fc0) { w.__fc0 = 1; var f = w.fetch; w.fetch = function () { window.__fc = (window.__fc || 0) + 1; return f.apply(this, arguments); }; } } catch (_) {} }); }
  function sigAll() { var o = []; protoDocs(document, 0, 0, []).concat([{ d: document }]).forEach(function (D) { try { o.push(D.d.body.innerHTML.length + '|' + (D.d.defaultView.location.href || '') + '|' + D.d.querySelectorAll('#dmPg,#prsPg,#ov.on').length); } catch (_) {} }); return o.join('~'); }
  var SKIP = /خروج|حذف الحساب|احذف حسابي|الكاميرا|التقاط|صورة|معرض|رفع|ملف|اتصال|واتساب|نسخ|مشاركة|أرسل الدعوة|فتح الخريطة|قُد إلى|افتح الخريطة|تحميل|download/;
  async function probe(i) {
    wrapFetch(); var nav = document.querySelector('#nav'), els = [], seen = {};
    protoAll(true).forEach(function (o) {
      if (o.e.tagName === 'INPUT' || o.e.tagName === 'TEXTAREA') return;
      if (o.e.closest && o.e.closest('#nav,.nav')) return;
      var D = null; try { D = o.e.ownerDocument; if (D.getElementById('nav') && D.getElementById('nav').contains(o.e)) return; } catch (_) {}
      var clk = o.e.getAttribute('onclick') || (o.e.closest && o.e.closest('[onclick]')) || /^(BUTTON|A)$/.test(o.e.tagName) || /(^| )(btn|opt2|chip)( |$)/.test(o.e.className || '');
      if (!clk || SKIP.test(o.l) || seen[o.l]) return; seen[o.l] = 1; els.push(o);
    });
    if (i >= els.length) return { n: els.length };
    var el = els[i], before = sigAll(), fc = window.__fc || 0;
    el.e.click(); await new Promise(function (r) { setTimeout(r, 1100); });
    var after = sigAll(), reacted = before !== after || (window.__fc || 0) !== fc;
    return { n: els.length, l: el.l.slice(0, 40), reacted: reacted };
  }
  addEventListener('message', async function (ev) {
    if (ev.origin !== PARENT || !ev.data || !ev.data.lab5) return;
    var d = ev.data, a = d.args || {}, out;
    try {
      if (d.cmd === 'find') out = await find(a.texts, a.timeout);
      else if (d.cmd === 'click') { if (!last) out = { error: 'لا عنصر' }; else { if (a.file) window.__lab5file = true; window.__lab5big = !!a.big; click(last); out = { ok: true }; } }
      else if (d.cmd === 'type') out = await type(a.text);
      else if (d.cmd === 'diag') { var dg = []; protoDocs(document, 0, 0, []).forEach(function (D) { try { var w = D.d.defaultView, e = D.d.getElementById('CmE') || D.d.getElementById('TmE'); dg.push({ rte: w.RTE || null, chip: e ? e.textContent : null, rq: w.RQ ? { st: w.RQ.status, w: w.RQ.worker ? [w.RQ.worker.lat, w.RQ.worker.lng] : null, lat: w.RQ.lat, lng: w.RQ.lng } : null, ap: !!w.AP, rtd: w.__RTD || null, api: w.AP ? w.AP.api : null, L: !!w.L, cmL: !!D.d.getElementById('CmL') }); } catch (_) {} }); out = { dg: dg }; }
      else if (d.cmd === 'pos') { try { window.__POS.coords.latitude = a.lat; window.__POS.coords.longitude = a.lng; out = { ok: true }; } catch (e) { out = { error: String(e) }; } }
      else if (d.cmd === 'flag') { var n = 0; protoDocs(document, 0, 0, []).forEach(function (D) { try { n += D.d.defaultView.__grp || 0; } catch (_) {} }); out = { n: n }; }
      else if (d.cmd === 'reveal') { var rv = 0; protoDocs(document, 0, 0, []).forEach(function (D) { try { var best = null; D.d.querySelectorAll('*').forEach(function (e) { if ((e.textContent || '').indexOf(a.text) > -1 && (!best || (e.textContent || '').length < (best.textContent || '').length)) best = e; }); if (best) { best.scrollIntoView({ block: 'center' }); rv++; } } catch (_) {} }); out = { n: rv }; }
      else if (d.cmd === 'chatscroll') { var cn = 0; protoDocs(document, 0, 0, []).forEach(function (D) { try { D.d.querySelectorAll('*').forEach(function (e) { if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(D.d.defaultView.getComputedStyle(e).overflowY)) { e.scrollTop = a.top ? 0 : e.scrollHeight; cn++; } }); } catch (_) {} }); out = { n: cn }; }
      else if (d.cmd === 'nag') { var ng = { log: [], dot: false, nag: null }; protoDocs(document, 0, 0, []).forEach(function (D) { try { var w = D.d.defaultView; if (w.__nagLog) ng.log = w.__nagLog.slice(); if (w.__nag) ng.nag = JSON.parse(JSON.stringify(w.__nag)); if (D.d.getElementById('gcNag')) ng.dot = true; } catch (_) {} }); out = ng; }
      else if (d.cmd === 'gstate') { var gs = { vm: -1 }; protoDocs(document, 0, 0, []).forEach(function (D) { try { var w = D.d.defaultView; if (w.__gca) { gs = JSON.parse(JSON.stringify(w.__gca)); var f = D.d.getElementById('fg'); gs.fg = f ? f.style.display + '|' + f.style.left + '|' + f.style.top : ''; } } catch (_) {} }); out = gs; }
      else if (d.cmd === 'probe') out = await probe(a.i);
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
