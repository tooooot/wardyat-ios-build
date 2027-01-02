// جسر التطبيق الأصلي (Capacitor): إشعارات FCM وتتبع الموقع بالخلفية. يعمل داخل الغلاف فقط، وفي المتصفح لا يفعل شيئاً.
(function () {
  // سجل أعطال العرض من جهاز المستخدم: أخطاء JS وفقدان سياق الرسم (WebGL) الذي قد يُخفي الأزرار فجأة
  var sent = 0;
  function report(kind, text) {
    if (!/^(online-notif|notif-)/.test(kind)) { if (sent >= 12) return; sent++; }
    try { fetch((location.hostname === 'localhost' ? 'https://moallem.wardyat.net' : '') + '/api/client-error', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: kind, text: String(text || '').slice(0, 300), page: location.pathname }) }); } catch (e) {}
  }
  window.addEventListener('error', function (e) {
    var er = e && e.error, det = '';
    try { det = (er && (er.stack || er.message)) || (typeof er === 'object' ? JSON.stringify(er) : String(er)); } catch (x) { det = 'unserializable'; }
    report('js', (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno + ' ' + det);
  });
  window.addEventListener('unhandledrejection', function (e) { report('promise', e.reason); });
  document.addEventListener('webglcontextlost', function () { report('webgl-lost', 'webglcontextlost'); }, true);
  document.addEventListener('webglcontextrestored', function () { report('webgl-restored', 'webglcontextrestored'); }, true);
(function () {
  // تشخيص الجهاز: معرّف ثابت + أحداث (دخول/ربط/أخطاء/شبكة) تُرسل للخادم ليراها المسؤول في صفحة التشخيص. بلا نصوص شاشات ولا رموز.
  var BASE = location.hostname === 'localhost' ? 'https://moallem.wardyat.net' : '';
  var did; try { did = localStorage.getItem('dl_did'); if (!did) { did = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('dl_did', did); } } catch (e) { did = 'dtmp' + Math.random().toString(36).slice(2, 12); }
  var q = [], info = { ver: '', build: '' }, t0 = Date.now();
  try { var ua = navigator.userAgent, mm = ua.match(/Android ([\d.]+); ([^;)]+?)(?: Build|\)|;)/); info.platform = /iPhone|iPad|Macintosh/.test(ua) && !/Android/.test(ua) ? 'ios' : mm ? 'android' : 'web'; if (mm) { info.os = mm[1]; info.model = mm[2]; } else { var im = ua.match(/OS ([\d_]+)/); info.os = im ? im[1].replace(/_/g, '.') : ''; info.model = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : ''; } info.lang = navigator.language; } catch (e) {}
  function mask(x) { return String(x == null ? '' : x).replace(/[a-f0-9]{24,}/g, '#').replace(/([?&](?:token|h|state|id_token|code)=)[^&\s]+/g, '$1#').slice(0, 240); }
  function dg(k, m) { q.push({ t: Date.now(), k: k, m: mask(m) }); if (q.length > 80) q.shift(); }
  function flush(force) {
    if (!q.length && !force) return;
    var ev = q.splice(0, 60);
    try { fetch(BASE + '/api/diag', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-dl-did': did }, body: JSON.stringify({ did: did, info: info, events: ev }) }).catch(function () { q = ev.concat(q).slice(-80); }); } catch (e) {}
  }
  window.dlDiag = dg; window.dlDid = did;
  // كل طلبات واجهة الخادم: ترويسة معرّف الجهاز + تسجيل الفشل (الحالة/سبب الرفض) دون محتوى
  try {
    var of = window.fetch;
    window.fetch = function (input, init) {
      var u = typeof input === 'string' ? input : (input && input.url) || '', isApi = /^\/(api|auth)\//.test(u) || u.indexOf('moallem.wardyat.net') > -1;
      var path = mask(u.replace(/^https?:\/\/[^/]+/, '').split('?')[0]);
      if (isApi && u.indexOf('/api/diag') < 0 && u.indexOf('/api/client-error') < 0) {
        init = init || {}; try { var h = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {}); h.set('x-dl-did', did); init.headers = h; } catch (e) {}
        var meth = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase(), t = Date.now();
        return of.call(this, input, init).then(function (r) {
          if (r.status < 400 && Date.now() - t > 5000) dg('slow', meth + ' ' + path + ' ' + (Date.now() - t) + 'ms');
          if (r.status >= 400 || /auth\/(google|apple)\/callback/.test(path)) { r.clone().text().then(function (b) { var msg = ''; try { msg = JSON.parse(b).error || ''; } catch (e) { msg = b.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100); } dg('api_' + (r.status >= 400 ? 'fail' : 'ok'), meth + ' ' + path + ' ' + r.status + ' ' + (Date.now() - t) + 'ms ' + msg); }).catch(function () {}); }
          return r;
        }, function (e) { dg('api_err', meth + ' ' + path + ' ' + e + ' ' + (Date.now() - t) + 'ms'); throw e; });
      }
      return of.call(this, input, init);
    };
  } catch (e) {}
  // واجهة Flutter تستعمل XMLHttpRequest غالباً: نفس الترويسة ونفس التسجيل
  try {
    var XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (meth, url) {
      var u = String(url || ''); this._dl = null;
      if ((/^\/(api|auth)\//.test(u) || u.indexOf('moallem.wardyat.net') > -1) && u.indexOf('/api/diag') < 0 && u.indexOf('/api/client-error') < 0) this._dl = { m: String(meth).toUpperCase(), p: mask(u.replace(/^https?:\/\/[^/]+/, '').split('?')[0]) };
      var r = XO.apply(this, arguments);
      if (this._dl) { try { this.setRequestHeader('x-dl-did', did); } catch (e) {} }
      return r;
    };
    XMLHttpRequest.prototype.send = function () {
      var x = this, d = x._dl;
      if (d) { var t = Date.now(); x.addEventListener('loadend', function () {
        if (x.status === 0) dg('api_err', d.m + ' ' + d.p + ' network ' + (Date.now() - t) + 'ms');
        else if (x.status < 400 && Date.now() - t > 5000 && !/upload|video|photo|media/.test(d.p)) dg('slow', d.m + ' ' + d.p + ' ' + (Date.now() - t) + 'ms');
        else if (x.status >= 400 || /auth\/(google|apple)\/callback/.test(d.p)) { var msg = ''; try { var b = String(x.responseText || ''); try { msg = JSON.parse(b).error || ''; } catch (e) { msg = b.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100); } } catch (e) {} dg('api_' + (x.status >= 400 ? 'fail' : 'ok'), d.m + ' ' + d.p + ' ' + x.status + ' ' + (Date.now() - t) + 'ms ' + msg); }
      }); }
      return XS.apply(this, arguments);
    };
  } catch (e) {}
  window.addEventListener('error', function (e) { dg('js_err', (e.message || '') + ' @' + String(e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { dg('promise_err', (e.reason && (e.reason.message || e.reason)) || ''); });
  document.addEventListener('visibilitychange', function () { dg(document.hidden ? 'hidden' : 'visible', ''); if (document.hidden) flush(true); });
  window.addEventListener('online', function () { dg('online', ''); }); window.addEventListener('offline', function () { dg('offline', ''); });
  try { var nc = navigator.connection; if (nc && nc.effectiveType) { var sn = function () { info.net = nc.effectiveType + (nc.downlink ? ' ' + nc.downlink + 'Mb' : ''); }; sn(); nc.addEventListener('change', sn); } } catch (e) {}
  window.dlDiagInfo = function (i) { for (var k in i) info[k] = i[k]; };
  dg('open', 'ua=' + String(navigator.userAgent).slice(0, 120) + ' scr=' + screen.width + 'x' + screen.height);
  setInterval(function () { flush(false); }, 6000); setTimeout(function () { flush(true); }, 1500);
})();
  function dg(k, m) { try { if (window.dlDiag) window.dlDiag(k, m); } catch (e) {} }   // تسجيل التشخيص في نطاق الجسر الأصلي (كان غير معرَّف فيفشل الدخول الأصلي بصمت)
  var C = window.Capacitor;
  var native = !!(C && C.isNativePlatform && C.isNativePlatform());
  var watcher = null, watcherKind = '';
  var steps = [];
  function note(x) { steps.push(x); if (steps.length > 20) steps.shift(); }
  note('loaded native=' + native);
  try { note('Plugins=' + Object.keys((C && C.Plugins) || {}).join(',') + ' avail(Push)=' + (C && C.isPluginAvailable && C.isPluginAvailable('PushNotifications')) + ' avail(Geo)=' + (C && C.isPluginAvailable && C.isPluginAvailable('BackgroundGeolocation'))); } catch (e) { note('probe err=' + e); }
  function plugin(n) {
    // 1) البرنامج المسجَّل أصلياً في Capacitor.Plugins  2) registerPlugin  — ونسجّل سبب الفشل
    try { if (C && C.Plugins && C.Plugins[n]) return C.Plugins[n]; } catch (e) { note('Plugins.' + n + ' err=' + e); }
    try { if (C && typeof C.registerPlugin === 'function') return C.registerPlugin(n); note('no registerPlugin; keys=' + Object.keys(C || {}).slice(0, 12).join(',')); } catch (e) { note('registerPlugin(' + n + ') err=' + e); }
    return null;
  }
  window.addEventListener('flutter-first-frame', function () { window.__dlBooted = true; });
  // روابط واتساب الشخصية (/i/ و/j/) تفتح التطبيق: نمرّرها لواجهة Flutter بوسيط ?link= مرة واحدة لكل رابط (حتى لا تتكرر إعادة التحميل)
  (function () {
    function go(u) {
      try {
        var m = String(u || '').match(/^(?:https:\/\/moallem\.wardyat\.net|dalleni:\/)(\/[ijl]\/[a-f0-9]{32}|\/q\/[A-Za-z0-9]{4,8}(?=$|\?))/); if (!m) return;
        if (sessionStorage.getItem('dl_link') === m[1]) return;
        sessionStorage.setItem('dl_link', m[1]);
        // التطبيق لم يُقلع بعد (فتحٌ بارد): نحفظ الرابط لواجهة Flutter فتقرؤه عند إقلاعها بلا إعادة تحميل
        // (إعادة التحميل كانت تعرض شاشة التحميل مرتين وتُظهر الرئيسية لحظة). أما والتطبيق يعمل فنعيد التحميل كما كان.
        if (!window.__dlBooted) { try { localStorage.setItem('flutter.pending_link', JSON.stringify(m[1])); return; } catch (e) {} }
        // والتطبيق يعمل: نرسل الرابط حدثاً لواجهة Flutter بلا إعادة تحميل. إن لم تجب خلال ثانيتين (واجهة قديمة) نعيد التحميل
        try { localStorage.setItem('flutter.pending_link', JSON.stringify(m[1])); } catch (e) {}
        if (window.__dlLinkAck) { window.dispatchEvent(new CustomEvent('dl-link', { detail: m[1] })); return; }
        location.replace('/?link=' + encodeURIComponent(m[1]));
      } catch (e) {}
    }
    try {
      var A = native && plugin('App'); console.log('DLLINK native=' + native + ' app=' + !!A + ' plugins=' + Object.keys((C && C.Plugins) || {}).join(','));
      if (!A) return;
      A.addListener('appUrlOpen', function (e) { console.log('DLLINK open ' + (e && e.url)); dg('link_open', e && e.url); go(e && e.url); });
      try { A.getInfo().then(function (i) { window.dlDiagInfo({ ver: i.version, build: i.build, pkg: i.id }); }).catch(function () {}); A.addListener('appStateChange', function (s) { dg(s && s.isActive ? 'app_active' : 'app_background', ''); }); } catch (e) {}
      if (A.getLaunchUrl) A.getLaunchUrl().then(function (r) { console.log('DLLINK launch ' + JSON.stringify(r)); if (r && r.url) go(r.url); }).catch(function (e) { console.log('DLLINK launch err ' + e); });
    } catch (e) { console.log('DLLINK err ' + e); note('applink err=' + e); }
  })();
  window.dalleniNative = {
    // اختيار جهة اتصال بمنتقي النظام (بلا إذن). يعيد {name, phone} أو {} عند الإلغاء
    pickContact: async function () {
      if (!native) return {};
      try { var P = plugin('ContactPicker'); if (!P) { dg('contact_pick', 'no plugin'); return { error: 'no_plugin' }; } var r = (await P.pick()) || {}; dg('contact_pick', r.error ? 'error=' + r.error + ' handlers=' + (r.handlers || '') : (r.phone ? 'ok' : 'cancel')); return r; } catch (e) { note('pick err=' + e); dg('contact_pick', 'err=' + e); return { error: String(e) }; }
    },
    // دخول Apple الأصلي (iOS فقط): {id_token, user} أو {cancelled:true}؛ null إن لم يتوفر (أندرويد/متصفح) فيُستعمل المتصفح
    appleSignIn: async function (nonce) {
      if (!native) return null;
      try {
        var P = plugin('AppleSignIn'); if (!P) { dg('apple_native_fail', 'no plugin'); return null; }
        dg('apple_native_start', '');
        var r = await P.signIn({ nonce: nonce });
        if (!r || r.cancelled) return { cancelled: true };
        dg('apple_native_ok', r.id_token ? 'token len=' + String(r.id_token).length : 'no token');
        return { id_token: r.id_token, given: r.given || '', family: r.family || '' };
      } catch (e) { note('apple err=' + e); dg('apple_native_fail', 'plugin error: ' + ((e && (e.code ? e.code + ' ' : '')) || '') + ((e && e.message) || e)); return null; }
    },
    // دخول Google الأصلي (أندرويد): قائمة الحسابات فوق التطبيق. null = غير متاح فيُستعمل المتصفح
    googleSignIn: async function (clientId, nonce) {
      if (!native || !C.getPlatform || C.getPlatform() !== 'android') return null;
      try {
        var P = plugin('GoogleSignIn'); if (!P) { dg('google_native_fail', 'no plugin'); return null; }
        dg('google_native_start', 'client=' + String(clientId).slice(0, 12));
        var r = await P.signIn({ serverClientId: clientId, nonce: nonce });
        if (r && r.cancelled) { dg('google_native_cancel', ''); return { cancelled: true }; }
        dg(r && r.id_token ? 'google_native_ok' : 'google_native_fail', r && r.id_token ? 'token len=' + String(r.id_token).length : 'no token');
        return r && r.id_token ? { id_token: r.id_token } : null;
      } catch (e) { note('google err=' + e); dg('google_native_fail', 'plugin error: ' + ((e && (e.code ? e.code + ' ' : '')) || '') + ((e && e.message) || e)); return null; }
    },
    // نافذة دخول داخل التطبيق (iOS): تُغلق نفسها عند العودة إلى dalleni://
    canSheet: function () { return !!(native && C.getPlatform && C.getPlatform() === 'ios' && (!C.isPluginAvailable || C.isPluginAvailable('WebAuth'))); },
    webAuth: async function (url) {
      try {
        var P = plugin('WebAuth'); if (!P) return null;
        var r = await P.open({ url: url, scheme: 'dalleni' });
        dg('webauth_' + ((r && r.cancelled) ? 'cancel' : 'done'), '');
        return { done: !(r && r.cancelled) };
      } catch (e) { note('webauth err=' + e); dg('webauth_fail', String((e && e.message) || e)); return null; }
    },
    appInfo: async function () {
      if (!native) return null;
      try { var A = plugin('App'); var r = await A.getInfo(); return { id: String(r.id || ''), version: String(r.version || '') }; } catch (e) { note('info err=' + e); return null; }
    },
    // يشارك ملفاً من داخل التطبيق (مقطع أو PDF) مع نص إلى واتساب (أندرويد). false = غير متاح
    shareFile: async function (asset, text, phone) {
      if (!native || !C.getPlatform || C.getPlatform() !== 'android') return false;
      try { var P = plugin('WaShare'); if (!P) return false; var r = await P.share({ asset: asset, text: text, phone: phone }); return !!(r && r.sent); } catch (e) { note('share err=' + e); return false; }
    },
    // إذن الشاشة الكاملة لتنبيه الملاحقة (أندرويد 14+): open=false يعيد 'granted' أو 'denied'، وopen=true يفتح صفحة الإذن. '' = غير متاح (ويب، آيفون، نسخة قديمة)
    fullScreen: async function (open) {
      if (!native || !C.getPlatform || C.getPlatform() !== 'android') return '';
      try { var P = plugin('FullScreen'); if (!P) return ''; if (open) { await P.open(); return 'opened'; } var r = await P.status(); return r && r.granted ? 'granted' : 'denied'; } catch (e) { note('fullscreen err=' + e); return ''; }
    },
    // مرجع التثبيت من Google Play (أندرويد): رابط الدعوة يحمل رمزها مع التثبيت. يعيد النص الخام أو ''
    installReferrer: async function () {
      if (!native || !C.getPlatform || C.getPlatform() !== 'android') return '';
      try { var P = plugin('InstallReferrer'); if (!P) return ''; var r = await P.get(); return String((r && r.referrer) || ''); } catch (e) { note('referrer err=' + e); return ''; }
    },
    // مواصفات الجهاز العامة للربط المؤجّل (بلا عنوان شبكة): نفس حقول صفحة الدعوة
    deviceFp: async function () {
      try {
        var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), and = /Android/.test(ua);
        if (!ios && !and) return {};
        var m = (ua.match(/Android [\d.]+; ([^;)]+)/) || [])[1] || '', o = ((ua.match(/(?:OS|Android) (\d+)/) || [])[1]) || '';
        try { if (and && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) { var v = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']); m = v.model || m; o = String(v.platformVersion || o).split('.')[0]; } } catch (e) {}
        return { plat: ios ? 'ios' : 'android', model: m, os: o, scr: screen.width + 'x' + screen.height + '@' + (window.devicePixelRatio || 1), lang: navigator.language || '', tz: (Intl.DateTimeFormat().resolvedOptions().timeZone) || '' };
      } catch (e) { return {}; }
    },
    // تسجيل شاشة برضا المستخدم: نظام أندرويد يعرض نافذته الخاصة التي لا يملك التطبيق تجاوزها. '' = غير متاح (ويب، آيفون)
    screenRecAvail: function () { return !!(native && C.getPlatform && C.getPlatform() === 'android'); },
    screenRecStart: async function () {
      if (!native || !C.getPlatform || C.getPlatform() !== 'android') return 'unavailable';
      try { var P = plugin('ScreenRecord'); if (!P) return 'unavailable'; await P.start(); return 'recording'; } catch (e) { return e && e.message === 'declined' ? 'declined' : 'error'; }
    },
    screenRecStop: async function (url, token) {
      if (!native) return { ok: false };
      try { var P = plugin('ScreenRecord'); if (!P) return { ok: false }; return await P.stop({ url: url, token: token }); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    },
    available: function () { return native; },
    diag: function () { return 'notify=' + (window.__nres || 'never') + ' | ' + steps.slice(-8).join(' | '); },
    initPush: async function (onToken, onTap) {
      if (!native) return false;
      try {
        var P = plugin('PushNotifications'); note('plugin=' + !!P); if (!P) return false;
        P.addListener('registration', function (t) { note('token'); onToken(t.value); });
        P.addListener('registrationError', function (e) { note('regError=' + JSON.stringify(e)); });
        P.addListener('pushNotificationActionPerformed', function (a) { try { onTap(JSON.stringify((a.notification && a.notification.data) || {})); } catch (e) {} });
        try { await P.createChannel({ id: 'urgent', name: 'طلبات وتنبيهات عاجلة', importance: 5, sound: 'default', vibration: true }); } catch (e) {}
        var perm = await P.requestPermissions();
        note('perm=' + perm.receive);
        if (perm.receive !== 'granted') return false;
        await P.register(); note('registered-call'); return true;
      } catch (e) { note('err=' + e); return false; }
    },
    // إشعار محلي فوري (شريط الإشعارات + صوت + اهتزاز) على قناة «urgent» عالية الأهمية، لأن FCM لا يعرض شيئاً والتطبيق مفتوح
    notify: async function (title, body) {
      window.__nres = 'called vis=' + document.visibilityState;
      if (!native) return false;   // (document.visibilityState يعيد hidden داخل غلاف الأندرويد حتى والتطبيق أمامك، فلا يُعتمد عليه)
      try {
        var L = plugin('LocalNotifications'); if (!L) { note('notify: no LocalNotifications'); return false; }
        if (!window.__lnPerm) { var p = await L.requestPermissions(); window.__lnPerm = p && p.display === 'granted' ? 1 : -1; }
        if (window.__lnPerm < 0) return false;
        var r = await L.schedule({ notifications: [{ id: Math.floor(Date.now() % 2147483000), title: title, body: body, channelId: 'urgent', isExactNotification: false }] });
        window.__nres = 'scheduled ' + JSON.stringify(r);
        return true;
      } catch (e) { window.__nres = 'ERR ' + e; note('notify err=' + e); return false; }
    },
    // إشعار دائم (ongoing) لا يمكن إزالته بالسحب ما دام الفني متصلاً: يظهر دائماً أياً كان سلوك إشعار إضافة الموقع على الجهاز
    showOnline: async function (kind) {
      try {
        // الويب: إشعار المتصفح يبقى ظاهراً (requireInteraction) ما دامت الصفحة مفتوحة
        if (!native) {
          if (typeof Notification === 'undefined') return false;
          var perm = Notification.permission;
          if (perm === 'default') perm = await Notification.requestPermission();
          if (perm !== 'granted') { report('online-notif-fail', 'web permission=' + perm); return false; }
          if (window.__onlineNote) { try { window.__onlineNote.close(); } catch (e) {} }
          window.__onlineNote = new Notification('معلم — أنت متصل', { body: 'تظهر للعملاء القريبين. أبقِ هذه الصفحة مفتوحة لتصلك الطلبات', tag: 'dalleni-online', requireInteraction: true, icon: '/icons/Icon-192.png' });
          report('online-notif', 'shown web');
          return true;
        }
        // أندرويد: إشعار دائم لا يُزال بالسحب. iOS: آبل لا تسمح بإشعار دائم فيظهر تنبيهاً عادياً مرة واحدة
        var L = plugin('LocalNotifications'); if (!L) { if (!(C.getPlatform && C.getPlatform() === 'ios')) report('online-notif-fail', 'no LocalNotifications plugin'); return false; }   // آيفون بلا الإضافة عمداً: لا إشعار دائم ولا بلاغ عطل
        var cp = await L.checkPermissions(), first = cp && cp.display;
        if (cp && cp.display !== 'granted') cp = await L.requestPermissions();
        var en = null; try { if (L.areEnabled) en = (await L.areEnabled()).value; } catch (e) {}
        report('notif-perm', 'before=' + first + ' after=' + (cp && cp.display) + ' areEnabled=' + en);
        if (!cp || cp.display !== 'granted' || en === false) { window.dalleniNative.guideNotif(); return false; }
        var android = C.getPlatform && C.getPlatform() === 'android';
        if (android) { try { await L.createChannel({ id: 'online2', name: 'حالة الاتصال', description: 'يظهر ما دمت متصلاً لتلقي الطلبات', importance: 4, vibration: false, visibility: 1 }); } catch (e) {} }
        var n = { isExactNotification: false, id: 7001, title: 'معلم — أنت متصل', body: kind === 'bg' ? 'مشاركة موقعك مع العميل أثناء اتصالك' : 'تظهر للعملاء القريبين. أبقِ التطبيق مفتوحاً ليصلك موقعك' };
        if (android) { n.channelId = 'online2'; n.ongoing = true; n.autoCancel = false; }
        await L.schedule({ notifications: [n] });
        var shown = '?'; try { if (L.getDeliveredNotifications) shown = JSON.stringify((await L.getDeliveredNotifications()).notifications.map(function (x) { return [x.id, x.channelId || '', x.title]; })); } catch (e) {}
        report('online-notif', 'shown ' + (android ? 'android' : 'ios') + ' delivered=' + shown);
        return true;
      } catch (e) { report('online-notif-fail', e); return false; }
    },
    // نافذة إرشادية بهوية معلم حين تكون الإشعارات مغلقة (مرة واحدة في كل جلسة)
    guideNotif: function () {
      if (window.__guideNotif || document.getElementById('dl-guide')) return; window.__guideNotif = 1;
      var d = document.createElement('div'); d.id = 'dl-guide';
      d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:24px;font-family:inherit');
      d.innerHTML = '<div dir="rtl" style="background:#fff;border-radius:18px;max-width:360px;width:100%;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.4);text-align:right">'
        + '<div style="background:#0B2A4A;padding:14px 18px;display:flex;align-items:center;gap:10px"><img src="/assets/brand/logo.png" alt="" style="width:34px;height:34px;border-radius:8px;background:#fff"><b style="color:#fff;font-size:16px">الإشعارات مغلقة</b></div>'
        + '<div style="padding:18px;color:#222;font-size:14px;line-height:1.8">أنت الآن متصل، لكن الإشعار الدائم لا يظهر لأن إشعارات معلم مغلقة في هاتفك.<br><b>لتفعيلها:</b><br>الإعدادات ← التطبيقات ← معلم ← الإشعارات ← تشغيل.<br><span style="color:#666;font-size:12px">إن كان الزر رمادياً فاحذف التطبيق وثبّته من جديد ثم اضغط «سماح».</span></div>'
        + '<div style="padding:0 18px 18px"><button id="dl-guide-x" style="width:100%;border:0;border-radius:12px;background:#FF7043;color:#fff;font-size:15px;padding:12px">حسناً</button></div></div>';
      document.body.appendChild(d);
      document.getElementById('dl-guide-x').onclick = function () { d.remove(); };
      report('notif-guide', 'shown');
    },
    hideOnline: async function () {
      try { if (window.__onlineNote) { window.__onlineNote.close(); window.__onlineNote = null; } } catch (e) {}
      try { var L = plugin('LocalNotifications'); if (native && L) await L.cancel({ notifications: [{ id: 7001 }] }); } catch (e) {}
    },
    startTracking: async function (url, token) {
      if (!native) { return !!(await window.dalleniNative.showOnline('web')); }
      if (watcher != null) return true;
      function post(lat, lng) {
        try { fetch(url, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ lat: lat, lng: lng }) }); } catch (e) {}
      }
      try {
        // نجرّب إضافة الخلفية أولاً (نسخ أندرويد القديمة وiOS)؛ إن لم تكن مضمّنة في التطبيق نتتبع والتطبيق مفتوح فقط
        try {
          var B = plugin('BackgroundGeolocation');
          if (B) {
            // إشعار أندرويد 13+ الدائم لا يظهر بلا إذن الإشعارات: نطلبه صراحةً قبل بدء الخدمة
            try { var LN = plugin('LocalNotifications'); if (LN) { var cp = await LN.checkPermissions(); if (cp && cp.display !== 'granted') await LN.requestPermissions(); } } catch (e) { note('notif perm err=' + e); }
            var gotFix = false;
            watcher = await B.addWatcher({ backgroundTitle: 'معلم', backgroundMessage: 'مشاركة موقعك مع العميل أثناء اتصالك', requestPermissions: true, stale: false, distanceFilter: 15 },
              function (loc, err) {
                // أخطاء الإضافة (رفض الإذن، الموقع مطفأ) كانت تُبتلع بصمت؛ نسجّلها الآن
                if (err) { note('geo err=' + (err.code || '') + ' ' + (err.message || '')); report('geo-err', (err.code || '') + ' ' + (err.message || '')); return; }
                if (!loc) return;
                if (!gotFix) { gotFix = true; report('geo-ok', 'first fix acc=' + loc.accuracy); }
                post(loc.latitude, loc.longitude);
              });
            watcherKind = 'bg';
            report('geo-start', 'bg watcher id=' + watcher);
            window.dalleniNative.showOnline('bg');
            return true;
          }
        } catch (e) { watcher = null; note('bg unavailable: ' + e); report('geo-fail', 'addWatcher threw: ' + e); }
        if (!navigator.geolocation) return false;
        watcher = navigator.geolocation.watchPosition(function (p) { post(p.coords.latitude, p.coords.longitude); }, function () {}, { enableHighAccuracy: true, maximumAge: 10000 });
        watcherKind = 'web';
        window.dalleniNative.showOnline('web');
        return true;
      } catch (e) { watcher = null; return false; }
    },
    stopTracking: async function () {
      window.dalleniNative.hideOnline();
      if (watcher == null) return;
      try {
        if (watcherKind === 'web') navigator.geolocation.clearWatch(watcher);
        else { var B = plugin('BackgroundGeolocation'); if (B) await B.removeWatcher({ id: watcher }); }
      } catch (e) {}
      watcher = null;
    }
  };
})();

// (زر «اقتراح» العائم أُزيل: صار «اقتراح» في قائمة ⋮ داخل التطبيق)
