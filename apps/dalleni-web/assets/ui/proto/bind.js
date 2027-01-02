function __H(){var w=window;try{while(w!==w.parent&&w.parent.location.origin===w.location.origin)w=w.parent}catch(e){}return w}
/* ربط بيانات البروتوتايب بالخادم الحقيقي (وضع التطبيق فقط).
   كود البروتوتايب لا يُعدَّل: نستبدل مصفوفاته (TH, ORD, ORC, FE, CDIR) ثم نعيد الرسم. ما لم يُربط بعد يبقى كما في البروتوتايب. */
(function () {
  if (!window.APP) return;
  var A = window.APP;
  function get(p) { return fetch(A.api + p, { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var DIG = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { if (String(n) === '0') return '0'; return String(n).replace(/\d/g, function (d) { return DIG[d]; }); }
  function when(at) {
    if (!at) return '';
    var d = new Date(+at), n = new Date();
    if (d.toDateString() === n.toDateString()) { var h = d.getHours() % 12 || 12, m = ('0' + d.getMinutes()).slice(-2); return ar(h + ':' + m) + (d.getHours() < 12 ? ' ص' : ' م'); }
    var y = new Date(n - 864e5); if (d.toDateString() === y.toDateString()) return 'أمس';
    return ar(d.getDate() + '/' + (d.getMonth() + 1));
  }
  var AV = { c: '👤', t: '👷', s: '🏪', a: '👨‍💼', m: '👨‍💼', e: '🏢' };
  var CRAFT = {};
  var STAT = { open: 'n', searching: 'n', waiting: 'n', assigned: 'p', enroute: 'p', arrived: 'p', inspecting: 'p', quoted: 'w', awaiting_payment: 'w', done: 'd', disputed: 'c', cancelled: 'c', rejected: 'c', frozen: 'c' };
  var STT = { open: 'بانتظار عروض', searching: 'نبحث لك عن حرفي', waiting: 'مسجّل ونتابعه', scheduled: 'زيارة الضمان محجوزة', assigned: 'تم قبول الفني', enroute: 'الفني في الطريق', arrived: 'وصل الفني', inspecting: 'يعاين العطل', quoted: 'فاتورة بانتظارك', awaiting_payment: 'بانتظار الدفع', done: 'اكتمل', disputed: 'شكوى', cancelled: 'ملغى', rejected: 'مرفوض', frozen: 'مجمّد' };
  function typingNow() { return Array.prototype.some.call(document.querySelectorAll('input,textarea'), function (x) { return x.value && x.type !== 'file'; }); }
  function redraw(n) { if (typingNow() && (n || 0) < 20) { setTimeout(function () { redraw((n || 0) + 1); }, 2500); return; } try { draw(); } catch (e) {} }
  function reqRow(x, i) {
    var cn = x.craftName || CRAFT[x.craft] || 'طلب';
    var st = STAT[x.status] || 'p';
    return { id: x.id || i + 1, t: cn + (x.desc ? ' · ' + String(x.desc).slice(0, 40) : ''), a: (x.complaint ? '⚠ شكوى مفتوحة · ' : '') + (x.statusText || STT[x.status] || '') + (x.price ? ' · ' + ar(x.price) + ' ريال' : ''), s: st, real: x };
  }
  function setOrders(items) {
    var rows = items.map(reqRow);
    if (A.role === 'cust') { ORC.length = 0; rows.forEach(function (r) { ORC.push(r); }); }
    else { if (window.__GLN == null) window.NCUST = rows.length; ORD.length = 0; rows.forEach(function (r) { ORD.push(r); }); }
  }
  function ordersPath() {
    var tok = A.shopToken;
    if (A.role === 'cust') return ['/api/requests', function (j) { return (j.items || []).map(function (x) { x.desc = x.workerName ? 'الفني ' + x.workerName : ''; return x; }); }];
    if (A.role === 'tech') return ['/api/worker/requests', function (j) { return j.assigned || []; }];
    if (A.role === 'shop' && tok) return ['/api/partner/' + tok + '/orders', function (j) { return j.items || []; }];
    if (A.role === 'sup' || A.role === 'own') return ['/api/admin/requests', function (j) { return j.items || []; }];
    return null;
  }
  get('/api/config').then(function (c) { (c.crafts || []).forEach(function (x) { CRAFT[x.id] = x.name; }); }).catch(function () {}).then(function () {
    // الرسائل
    get('/api/me/inbox').then(function (j) {
      TH.length = 0;
      (j.items || []).forEach(function (it) {
        var p = String(it.party || '').split('.')[0];
        TH.push({ id: String(it.key), av: it.pinned ? '🎧' : (AV[p] || '👤'), n: it.title || '', l: it.sub || '', t: when(it.at), u: it.unread || 0, pin: it.pinned ? 1 : 0, m: [['o', it.sub || '']], sub: '', real: it });
      });
      if (TAB === 'msg') redraw();
    }).catch(function () {});
    // الطلبات
    var op = ordersPath();
    if (op) get(op[0]).then(function (j) { setOrders(op[1](j)); redraw(); }).catch(function () {});
    // دليل العميل: مشرف الحي ومسؤولو الحرف
    if (A.role === 'cust') get('/api/me/directory').then(function (d) {
      CDIR.length = 0;
      if (d.sup) CDIR.push(['👨‍💼', 'مشرف حيّك · ' + d.sup.name]);
      (d.leads || []).forEach(function (l) { CDIR.push(['🛠️', 'مسؤول ' + l.craftName + ' · ' + (l.shop && l.shop.name || '')]); });
      if (TAB === 'msg') redraw();
    }).catch(function () {});
    // المالية (الفني)
    if (A.role === 'tech') get('/api/worker/statement').then(function (s) {
      FE.length = 0;
      (s.items || []).forEach(function (x) { FE.push({ t: (CRAFT[x.craft] || 'طلب'), a: +x.collected || 0, s: 'done' }); });
      redraw();
    }).catch(function () {});
  });

  /* ===== ملفي: الخطوات الحقيقية والأرقام وصفوف الحساب (بدل صفوف التجربة) ===== */
  function host(t) { try { var o = { type: t }; if (String(t).indexOf('order:') === 0) o = { type: 'order', id: String(t).slice(6) }; __H().postMessage(JSON.stringify(o), '*'); } catch (e) {} }
  function pickImg(path, max) {
    var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'stepFile'; f.style.display = 'none';
    var o = document.getElementById('stepFile'); if (o) o.remove(); document.body.appendChild(f);
    f.onchange = function () {
      var file = f.files && f.files[0]; if (!file) return;
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        tsay('جارٍ الرفع…');
        tapi(path, { method: 'POST', body: JSON.stringify({ image: c.toDataURL('image/jpeg', 0.8) }) }).then(function () { tsay('وصلت الصورة'); setTimeout(function () { location.reload(); }, 800); }).catch(function (e) { tsay(e.message); });
      };
      img.onerror = function () { tsay('تعذّر قراءة الصورة'); };
      img.src = url;
    };
    f.click();
  }
  window.stepDo = function (i) {
    var t = (PS[i] || {}).t || '';
    if (/هويتك|صورتك/.test(t)) return window.myProfile();
    if (/أسعار/.test(t)) { TAB = 'pr'; return draw(); }
    if (/زميل|دعوة|شجرتك/.test(t)) { TAB = 'team'; return draw(); }
    TAB = 'prof'; draw();   // لا «ملفي» القديمة
  };
  var CLM = false, TRB = false;
  window.clmToggle = function () { CLM = !CLM; draw(); if (window.setRe) setRe(); };
  window.trbToggle = function () { TRB = !TRB; draw(); if (window.setRe) setRe(); };
  window.clmSend = function () {
    var v = ((document.getElementById('clmP') || {}).value || '').trim();
    if (!v) { tsay('اكتب رقم الجوال'); return; }
    tapi('/api/me/invite-claim', { method: 'POST', body: JSON.stringify({ phone: v }) }).then(function (j) { CLM = false; tsay(j.message || 'وصل طلبك'); draw(); }).catch(function (e) { tsay(e.message); });
  };
  window.tryAs = function (r) { try { __H().postMessage(JSON.stringify({ type: 'tryas', as: r }), '*'); } catch (e) {} };
  var USR = null, UQ = '', UK = '';
  var UKN = { customer: 'عميل', worker: 'فني', shop: 'محل', supervisor: 'مشرف', area: 'مشرف منطقة', est: 'مؤسسة', staff: 'إدارة', owner: 'مالك', marketer: 'مسوّق', finance: 'مالية' };
  function uesc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uDate(t) { if (!t) return ''; var d = new Date(t); return ar(d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear()); }
  function uDraw() {
    var o = document.getElementById('usrPg'); if (!o) return;
    var all = USR || [], q = UQ.trim().toLowerCase(), cnt = {};
    all.forEach(function (u) { var k = u.kind || u.appRole || 'customer'; cnt[k] = (cnt[k] || 0) + 1; });
    var list = all.filter(function (u) { var k = u.kind || u.appRole || 'customer'; return (!UK || k === UK) && (!q || ((u.name || '') + ' ' + (u.phone || '') + ' ' + (u.email || '')).toLowerCase().indexOf(q) >= 0); });
    var chips = '<span onclick="usrK(\'\')" style="padding:8px 14px;border-radius:16px;margin:3px;display:inline-block;font-size:15px;font-weight:700;background:' + (UK ? '#eee' : '#233d7b') + ';color:' + (UK ? '#333' : '#fff') + '">الكل ' + ar(all.length) + '</span>';
    Object.keys(cnt).forEach(function (k) { chips += '<span onclick="usrK(\'' + k + '\')" style="padding:8px 14px;border-radius:16px;margin:3px;display:inline-block;font-size:15px;font-weight:700;background:' + (UK === k ? '#233d7b' : '#eee') + ';color:' + (UK === k ? '#fff' : '#333') + '">' + (UKN[k] || k) + ' ' + ar(cnt[k]) + '</span>'; });
    var rows = list.slice(0, 300).map(function (u) {
      var k = u.kind || u.appRole || 'customer';
      return '<div style="background:#fff;border-radius:12px;padding:14px 14px;margin:8px 0;box-shadow:0 1px 4px #0002;border-right:5px solid #233d7b"><div style="display:flex;justify-content:space-between"><b style="font-size:18px">' + uesc(u.name || 'بلا اسم') + '</b><span style="font-size:14px;font-weight:700;color:#233d7b">' + (UKN[k] || k) + '</span></div>' +
        '<div style="font-size:14px;color:#445;margin-top:5px;line-height:1.6">' + (u.phone ? ar(uesc(u.phone)) + ' · ' : '') + (u.email ? uesc(u.email) + ' · ' : '') + 'انضم ' + uDate(u.createdAt) + '</div>' +
        (u.ownsShop ? '<div style="font-size:14px;color:#c46a00">محله: ' + uesc(u.ownsShop) + '</div>' : '') + (u.via ? '<div style="font-size:14px;color:#2e7d32">' + uesc(u.via) + '</div>' : '') + '</div>';
    }).join('');
    o.innerHTML = '<div style="padding:12px;direction:rtl"><div style="display:flex;align-items:center;gap:10px"><span onclick="usrClose()" style="font-size:30px;cursor:pointer;padding:0 6px">→</span><b style="font-size:22px">كل المسجّلين</b></div>' +
      '<input id=usrQ placeholder="ابحث بالاسم أو الجوال أو البريد" value="' + uesc(UQ) + '" oninput="usrQ(this.value)" style="width:100%;box-sizing:border-box;margin:10px 0;padding:13px;border:1px solid #bbb;border-radius:12px;font-size:16px">' +
      '<div>' + chips + '</div><div data-l=1 style="font-size:14px;color:#445;margin:8px 0">يظهر ' + ar(list.length) + ' من ' + ar(all.length) + '</div>' + (rows || '<div class=sub>لا أحد</div>') + '</div>';
  }
  window.usrK = function (k) { UK = k; uDraw(); };
  window.usrQ = function (v) { UQ = v; var pos = v.length; uDraw(); var i = document.getElementById('usrQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } };
  window.usrClose = function () { var o = document.getElementById('usrPg'); if (o) o.remove(); };
  window.usrOpen = function () {
    usrClose(); var o = document.createElement('div'); o.id = 'usrPg';
    o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:'+(window.__navBottom?window.__navBottom():0)+'px;z-index:9999;background:#f4f5f9;overflow:auto'; document.body.appendChild(o);
    o.innerHTML = '<div style="padding:30px;text-align:center">جارٍ التحميل…</div>';
    tapi('/api/admin/users').then(function (j) { USR = (j && j.items) || []; UQ = ''; UK = ''; uDraw(); }).catch(function (e) { o.innerHTML = '<div style="padding:30px;text-align:center"><div>تعذّر التحميل: ' + uesc(e.message) + '</div><div onclick="usrClose()" style="margin-top:12px;color:#233d7b">رجوع</div></div>'; });
  };
  var SR = 'idle';   // idle | recording | uploading
  // نقر الإشعار (من التطبيق): يفتح قروب الطلب أو الرسائل في الواجهة الجديدة، لا الصفحات القديمة
  window.addEventListener('message', function (ev) {
    try { var p0 = JSON.parse(ev.data); if (p0.type !== 'push') return; var pd = p0.data || {}, pt = String(pd.type || ''), pid = String(pd.id || '');
      if (/^(support|team|dm|chat|tchat)$/.test(pt) && !(pt === 'chat' && pid && /^r/.test(pid))) { TAB = 'msg'; FL = 0; NB = 0; PP = null; return draw(); }
      if (pid && window.openReal && !/^(shop|area|dues|payment|collect|actions|alerts)$/.test(pt)) return window.openReal(pid);
      if (/^(dues|payment|collect)$/.test(pt)) { TAB = 'fin'; return draw(); }
    } catch (e) {}
  });
  window.addEventListener('message', function (ev) {
    try {
      var d0 = JSON.parse(ev.data);
      if (d0.type !== 'screenrec') return;
      var st = d0.state;
      if (st === 'recording') { SR = 'recording'; }
      else if (st === 'declined') { SR = 'idle'; say('لم يُمنح إذن تسجيل الشاشة'); }
      else if (st === 'unavailable') { SR = 'idle'; say('تسجيل الشاشة غير متاح على هذا الجهاز'); }
      else if (st === 'error') { SR = 'idle'; say('تعذّر بدء التسجيل'); }
      else if (st === 'uploaded') { SR = 'idle'; say('تم رفع التسجيل، شكراً'); }
      else if (st === 'upload-failed') { SR = 'idle'; say('تعذّر رفع التسجيل'); }
      window.setRe && window.setRe();
    } catch (e) {}
  });
  window.srGo = function () {
    if (SR === 'recording') { SR = 'uploading'; setRe(); __H().postMessage(JSON.stringify({ type: 'screenrec', cmd: 'stop' }), '*'); return; }
    SR = 'recording'; setRe();
    __H().postMessage(JSON.stringify({ type: 'screenrec', cmd: 'start' }), '*');
  };
  window.acctRows = function () {
    function row(t, fn, red) { return '<div class=tr onclick="' + fn + '" style="cursor:pointer"><div class=tx' + (red ? ' style="color:#c62828"' : '') + '>' + t + '</div><span>‹</span></div>'; }
    var h = '<div class=c>';
    if (window.__srOn) h += '<div class=tr onclick="srGo()" style="cursor:pointer"><div class=tx' + (SR === 'recording' ? ' style="color:#c62828;font-weight:800"' : '') + '>' + (SR === 'idle' ? '🔴 سجّل شاشتك وأرسلها للدعم (يطلب إذن أندرويد)' : SR === 'recording' ? '⏹ إيقاف التسجيل ورفعه' : '⏳ جارٍ الرفع…') + '</div><span>‹</span></div>';
    if (A.role === 'own') {
      h += row('👥 كل المسجّلين: العملاء والفنيون والمحلات', 'usrOpen()');
      h += row('🧪 بيئة التجربة: جرّب أي دور بحساب معزول', 'trbToggle()');
      if (TRB) h += '<div style="padding:4px 0 8px">' + [['customer', 'عميل'], ['worker', 'فني'], ['shop', 'محل'], ['supervisor', 'مشرف مهنة'], ['area', 'مشرف منطقة'], ['finance', 'المالية']].map(function (r) { return '<div class="btn blue" style="margin-bottom:6px" onclick="tryAs(\'' + r[0] + '\')">جرّب كـ ' + r[1] + '</div>'; }).join('') + '<div class=sub>حساب تجريبي معزول. ترجع من «ملفي» ← «عودة لحساب المالك»</div></div>';
    }
    if (/[?&]try=1/.test(location.search)) h += row('↩ عودة لحساب المالك', "host('tryback')");
    if (A.role === 'tech' || A.role === 'shop' || A.role === 'sup') h += row('ما انربط حسابي بالدعوة؟', 'clmToggle()');
    if (CLM) h += '<div style="padding:4px 0 8px"><div class=sub style="margin-bottom:6px">اكتب رقم الجوال الذي وصلتك عليه الدعوة، فيصل طلبك لمن دعاك</div><input id=clmP type=tel placeholder="05xxxxxxxx" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #d9dde7;border-radius:12px;margin-bottom:8px;font:inherit;direction:ltr"><div class="btn wa" onclick="clmSend()">أرسل طلب الربط</div></div>';
    return h + row('تسجيل الخروج', "host('logout')") + row('حذف حسابي', "host('delete')", 1) + '</div>';
  };
  /* ملفي ← صفان فقط: ملفي الشخصي (الصورة والمعرض والسيارة والهوية) والإعدادات (الحساب) */
  window.acctCard = function () {
    return '<div class=c><div class=tr onclick="myProfile()" style="cursor:pointer"><div class=tx><b>👤 ملفي الشخصي</b><small style="display:block">الصورة والمعرض والسيارة والهوية</small></div><span>‹</span></div>' +
      '<div class=tr onclick="setOpen()" style="cursor:pointer"><div class=tx><b>⚙️ الإعدادات</b><small style="display:block">الحساب والدخول</small></div><span>‹</span></div></div>';
  };
  window.setRe = function () { var o = document.getElementById('setPg'); if (o) { var b = o.querySelector('.sbody'); if (b) b.innerHTML = window.acctRows(); } };
  window.setOpen = function () {
    var o = document.getElementById('setPg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'setPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:'+(window.__navBottom?window.__navBottom():0)+'px;z-index:9998;background:#f4f5f9;overflow:auto;direction:rtl';
    o.innerHTML = '<div style="position:sticky;top:0;background:#233d7b;color:#fff;padding:14px 16px;display:flex;gap:10px"><span onclick="document.getElementById(\'setPg\').remove()" style="cursor:pointer;font-weight:800">‹ رجوع</span><b style="flex:1;text-align:center">الإعدادات</b></div><div class=sbody style="padding:12px 14px">' + window.acctRows() + '</div>';
    document.body.appendChild(o);
  };
  window.host = host;
  var PST = { jobs: 0, earned: 0, rating: '—' };
  window.pstTiles = function () {
    return '<div><b>' + ar(PST.jobs) + '</b><small>اليوم</small></div><div><b>' + ar(PST.earned) + '</b><small>ريال</small></div><div><b>' + ar(PST.rating) + '</b><small>تقييمك</small></div>';
  };
  if (A.role === 'tech') {
    Promise.all([get('/api/me'), get('/api/worker/requests').catch(function () { return {}; }), get('/api/worker/team/invites').catch(function () { return {}; })]).then(function (r) {
      var w = (r[0] && r[0].worker) || {}, today = (r[1] && r[1].today) || {}, items = (r[2] && r[2].items) || [];
      PST.jobs = today.jobs || 0; PST.earned = today.earned || 0;
      PST.rating = (w.ratingCount > 0 && typeof w.rating === 'number') ? w.rating.toFixed(1) : '—';
      var idOk = w.idStatus === 'approved', priced = w.prices && Object.keys(w.prices).length > 0; window.REAL = window.REAL || {}; window.REAL.priced = !!priced; window.REAL.shopName = w.shopName || (w.shop && w.shop.name) || ''; window.REAL.nearer = (w.shop && w.shop.nearer) || null; if (w.radiusKm) { window.PRG = w.radiusKm; }
      var invited = items.some(function (i) { return i.status !== 'new'; }), joined = items.some(function (i) { return i.status === 'linked'; });
      PS.length = 0;
      [['🪪', 'اعتمد هويتك', idOk ? 'موثّقة' : 'ارفع صورة هويتك', 'ارفع', idOk],
       ['💰', 'حدّد أسعارك', priced ? 'محدّدة' : 'كشف مجاني وسعر كل بند', 'حدّد', priced],
       ['📷', 'صورتك الشخصية', w.photo ? 'ظاهرة للعملاء' : 'يراها العميل قبل أن تصل', 'أضف', !!w.photo],
       ['📨', 'أرسل أول دعوة لزميل', invited ? 'أُرسلت' : 'من فريقي', 'ادعُ', invited],
       ['👥', 'صار زميلك في شجرتك', joined ? 'انضم' : 'ينتظر تسجيله', 'تابع', joined]].forEach(function (x, i) {
        PS.push({ i: x[0], t: x[1], s: x[2], b: x[3] }); if (x[4]) PD[i] = 1; else delete PD[i];
      });
      var f = PS.findIndex(function (x, i) { return !PD[i]; }); PC = f >= 0 ? f : 0;
      if (TAB === 'prof') redraw();
    }).catch(function () {});
  }

  /* ===== محل أقرب لك: العرض الحقيقي بدل شاشة الإعدادات القديمة ===== */
  window.nrAns = function (mv) {
    tapi('/api/worker/nearer', { method: 'POST', body: JSON.stringify({ move: !!mv }) }).then(function () { tsay(mv ? 'انتقلت للمحل الجديد' : 'تبقى مع محلك'); PAC = ''; location.reload(); }).catch(function (e) { tsay(e.message); });
  };
  (function () {
    var d1 = window.draw;
    window.draw = function () {
      var r = d1.apply(this, arguments);
      try {
        var m = document.getElementById('tpMove'), R0 = window.REAL;
        if (m && R0) {
          var n = R0.nearer;
          m.innerHTML = n
            ? '<b>🏪 محل أقرب لك: ' + n.name.replace(/[<>&]/g, '') + ' · ' + ar(n.km) + ' كم</b><small style="display:block;margin:3px 0">بعد الانتقال تتوقف طلباتك حتى يقبلك المحل الجديد</small><div style="display:flex;gap:8px"><button class="go sm" id=tpMoveGo onclick="nrAns(true)">اطلب الانتقال</button><button class="go sm" style="background:#9aa0ae" onclick="nrAns(false)">أبقى مع محلي</button></div>'
            : '<b>🏪 ' + (R0.shopName ? 'محلك: ' + R0.shopName.replace(/[<>&]/g, '') : 'لم تُربط بمحل بعد') + '</b><small style="display:block;margin:3px 0">لا يوجد محل أقرب لك الآن. إن ظهر محل أقرب فسيصلك إشعار هنا</small>';
        }
      } catch (e) {}
      return r;
    };
  })();

  /* ===== فريقي: الحملة من دعواتك الحقيقية ===== */
  var TMD = null, TMI = [], TMADD = false, TMNEWEST = false, TMHIRE = null;
  window.teamHire = function (h) { TMHIRE = h; TMADD = true; window.TV = 'camp'; window.RCON = 0; window.FL = 0; window.TAB = 'team'; window.RCSCR = 0; TMCAND = null; draw(); };
  var TMCAND = null;
  function tmCand() {
    if (!TMHIRE || !TMHIRE.districtId || A.role === 'shop' || A.role === 'tech') return '';
    if (TMCAND === null) { TMCAND = []; tapi('/api/admin/districts/' + TMHIRE.districtId + '/candidates?craft=' + encodeURIComponent(TMHIRE.craft || '')).then(function (j) { TMCAND = (j && j.items) || []; draw(); }).catch(function () { TMCAND = []; }); return '<div class=sub>جارٍ تحميل مرشّحي الحي…</div>'; }
    if (!TMCAND.length) return '<div class=sub>لا مرشّحين جاهزين في هذا الحي: اكتب رقماً</div>';
    return '<div style="font-weight:800;margin:6px 0">مرشّحو الحي (من خرائط Google)' + (TMHIRE.kind == 'supervisor' ? ' · اختر محلاً ليكون مشرفاً' : '') + '</div>' + TMCAND.map(function (c, i) { return '<div class=l style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #eee"><span>' + uesc(c.name) + ' · <small>' + ar(c.km) + ' كم</small></span><b onclick="teamCandAdd(' + i + ')" style="color:#1a9d55;cursor:pointer">ادعُه</b></div>'; }).join('');
  }
  window.teamCandAdd = function (i) { var c = TMCAND && TMCAND[i]; if (!c || !c.phone) return; TMST.push({ name: c.name, phone: c.phone }); TMCAND.splice(i, 1); window.teamAddAll(); };
  window.teamHireOff = function () { TMHIRE = null; draw(); };
  function teamState(i) { if (i.status === 'linked') return 3; var n = (i.stg && i.stg.n != null) ? +i.stg.n : 1; return n >= 4 ? 3 : n >= 3 ? 2 : n === 2 ? 1 : 0; }
  window.tmOrders = function (r) { return TMD && TMD.orders != null ? ar(TMD.orders) : ar(r * 3); };
  window.tmEarn = function (r, p) { return TMD && TMD.earned != null ? ar(TMD.earned) : ar(r * 3 * p); };
  window.tmLbl = function (e) { return TMD ? (e ? '' : 'طلباً أنجزوها') : (e ? ' (مثال)' : 'طلباً (مثال)'); };
  function tapi(p, o) {
    o = o || {}; o.headers = { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' };
    return fetch(A.api + p, o).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  }
  function tsay(t) { try { __H().postMessage(JSON.stringify({ type: 'toast', text: t }), '*'); } catch (e) {} }
  function tmPaths() {
    if (A.role === 'tech') return { add: '/api/worker/team/invites', sent: function (id) { return '/api/worker/team/invites/' + id + '/sent'; }, extra: {} };
    if (A.role === 'shop') return { add: '/api/partner/' + A.shopToken + '/invites', sent: function (id) { return '/api/partner/' + A.shopToken + '/invites/' + id + '/sent'; }, extra: {} };
    return { add: '/api/admin/invites', sent: function (id) { return '/api/admin/invites/' + id + '/sent'; }, extra: TMHIRE && TMHIRE.kind == 'supervisor' ? { type: 'supervisor', district: TMHIRE.districtId } : { type: A.role === 'own' ? TMTYPE : 'shop' } };
  }
  function tmReload() { if (window.__tmLoad) window.__tmLoad(); }
  /* بطاقة الحملة: مراحل الدعوة الستّ كما في الخادم: الرسالة ← فيديو التعريف بالتطبيق ← ينتظر تسجيله ← فيديو المهام ← ينتظر بدء العمل ← نشط (2026-12-25) */
  var TMASK = false;
  var stageN = function (it) { return (it.stg && it.stg.n) || (it.status === 'linked' ? 6 : 1); };
  var waText = function (u) { try { return decodeURIComponent((String(u || '').split('text=')[1] || '')); } catch (e) { return ''; } };
  var htm = function (t) { return String(t).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }).replace(/\n/g, '<br>'); };
  var SEND = { 1: ['intro', 'أرسل الرسالة', 'wa'], 2: ['video', 'أرسل الفيديو', 'videoWa'], 3: ['intro', 'أعد إرسال الرسالة', 'wa'], 4: ['tasks', 'أرسل فيديو المهام', 'tasksWa'] };
  window.tmCard = function (i) {
    var it = TMI[i]; if (!it) return '';
    var n = stageN(it), nm = uesc((it.name || '').split(' (')[0] || 'المدعو');
    var STG = ['الرسالة', 'فيديو التعريف بالتطبيق', 'ينتظر تسجيله', 'فيديو المهام', 'ينتظر بدء العمل'], cur0 = n >= 6 ? 5 : n - 1, steps = '';
    STG.forEach(function (t, k) { steps += '<span class="' + (k < cur0 ? 'done' : k == cur0 ? 'on' : '') + '">' + (k + 1) + '. ' + t + '</span>'; });
    var live = it.live || {}, pf = it.profile || null, miss = [];
    if (pf) { if (!pf.photo) miss.push('صورة'); if (!pf.id) miss.push('هوية'); if (!pf.vehicle) miss.push('سيارة'); }
    var idle = n == 6 && miss.length, rest = n == 6 && !miss.length && it.type == 'worker' && !live.online && !live.jobs;
    var CH = { 1: ['لم تراسله بعد', '#9aa3b5'], 2: ['وصلته الرسالة ولم يصله فيديو التعريف', '#e8a600'], 3: ['وصلته الدعوة والفيديو ولم يسجّل', '#8a5cf6'], 4: ['سجّل ولم تُرسل له المهام', '#2b6cb0'], 5: ['سجّل ولم يفعّل: لم يبدأ العمل بعد', '#2b6cb0'], 6: idle ? ['سجّل ولم يفعّل: ينقصه ' + miss.join(' و'), '#c77d00'] : rest ? ['سجّل وأكمل ملفه ولم يبدأ العمل', '#2b6cb0'] : [live.online ? 'سجّل ونشط · متصل' : 'سجّل ونشط · غير متصل', live.online ? '#1f7a4d' : '#7a8794'] }[n];
    var h = '<div class=c style="padding:16px"><span class=pt>' + (A.role === 'tech' ? 'زميل' : 'مدعو') + ' من جهات اتصالك</span><div style="font-size:19px;font-weight:800;margin:8px 0 4px">' + uesc(it.name || 'بلا اسم') + '</div>' +
      '<div id=tmChip data-l=1 style="display:inline-block;padding:5px 12px;border-radius:99px;color:#fff;font-weight:800;font-size:13px;background:' + CH[1] + '">' + CH[0] + '</div><div class=stp style="margin-top:8px">' + steps + '</div>';
    var sd = SEND[n];
    if (sd) {
      var txt = waText(it[sd[2]]) || (n == 4 ? '' : waText(it.wa));
      h += (n == 3 ? '<div class=wait>وصلته الدعوة. ينتظر أن يسجّل بالرابط.</div>' : n == 2 ? '<div class=wait style="background:#e3edff">وصلته الرسالة الأولى. الخطوة التالية: فيديو التعريف بالتطبيق.</div>' : n == 4 ? '<div class=wait style="background:#e3f6ea">سجّل ✓ الخطوة التالية: أرسل له فيديو المهام.</div>' : '') + (txt ? '' : '<div class=wait>لا فيديو مهام بلغته بعد.</div>');
      if (txt) h += TMASK ? '<div class=c style="border:2px solid #e8a600;background:#fff8e1;margin:8px 0"><b>هل أرسلتها لـ ' + nm + ' من واتساب؟</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn style="flex:1;margin:0;background:#1f7a4d" onclick="teamSendYes()">نعم</div><div class=btn style="flex:1;margin:0;background:#9aa3b5" onclick="teamSendNo()">لا</div></div></div>' : '<div class="btn wa" onclick="teamSend()">' + sd[1] + '</div>';
    } else if (n == 5) h += '<div class=wait>سجّل بالرابط ووصلته المهام. ينتظر أن ينضم ويبدأ العمل.</div>';
    else if (idle) h += '<div class=wait style="background:#fff3dc">سجّل لكنه لم يكمل ملفه. ينقصه: ' + miss.join('، ') + '. ذكّره من «مراسلة خاصة» بعد انضمامه.</div>';
    else h += '<div class=thanks>' + nm + ' نشط في شجرتك ✓' + (live.jobs != null ? '<br>' + ar(live.jobs) + ' عملاً' + (live.rating ? ' · ★ ' + ar(live.rating) : '') : '') + '<br>ربحك منه سيصلك مع أول طلب له.</div>';
    return h + '</div>';
  };
  window.teamSend = function () {
    var it = TMI[cur]; if (!it) { TMADD = true; draw(); return; }
    var sd = SEND[stageN(it)]; if (!sd) return;
    try { window.open(it[sd[2]] || it.wa, '_blank'); } catch (e) {}
    TMASK = true; draw();
  };
  window.teamSendNo = function () { TMASK = false; draw(); };
  window.teamSendYes = function () {
    var it = TMI[cur]; TMASK = false; if (!it) return draw();
    var sd = SEND[stageN(it)] || SEND[1];
    tapi(tmPaths().sent(it.id), { method: 'POST', body: JSON.stringify({ kind: sd[0] }) }).then(tmReload).catch(function (e) { tsay(e.message); draw(); });
  };
  window.teamAdd = function () {
    if (TMST.length) return window.teamAddAll();
    var n = (document.getElementById('tmN') || {}).value || '', p = (document.getElementById('tmP') || {}).value || '';
    if (!p.trim()) { tsay('اكتب رقم الجوال'); return; }
    var P = tmPaths(), b = Object.assign({ items: [{ name: n.trim(), phone: p.trim() }] }, P.extra, TMHIRE ? { hire: { rid: TMHIRE.rid, craft: TMHIRE.craft, district: TMHIRE.district } } : {});
    tapi(P.add, { method: 'POST', body: JSON.stringify(b) }).then(function (j) {
      if (j && j.failed && j.failed.length) { tsay('تعذّر: ' + (j.failed[0].error || '')); return; }
      TMADD = false; ['tmN', 'tmP'].forEach(function (k) { var e = document.getElementById(k); if (e) e.value = ''; }); tmReload();
    }).catch(function (e) { tsay(e.message); });
  };
  window.teamOpenAdd = function () { TMADD = true; draw(); };
  function tmReal(h) {
    try { var it = TMI[cur], t = it && decodeURIComponent((it.wa.split('text=')[1] || '')); if (t) h = h.replace(/<div class=msg>[\s\S]*?<\/div>/, '<div class=msg>' + String(t).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }).replace(/\n/g, '<br>') + '</div>'); } catch (e) {}
    return h;
  }
  var TMST = [];
  window.TMSTN = function () { return TMST.length; };
  function tmStaged() {
    if (!TMST.length) return '';
    return '<div style="margin:10px 0 4px;font-weight:800">القائمة (' + ar(TMST.length) + ')</div>' + TMST.map(function (x, i) { return '<div class=l style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee"><span>' + uesc(x.name || 'بلا اسم') + ' · <small style="direction:ltr;display:inline-block">' + uesc(x.phone) + '</small></span><b onclick="teamUnstage(' + i + ')" style="color:#c62828;cursor:pointer">✕</b></div>'; }).join('') + '<div class="btn wa" onclick="teamAddAll()" style="margin-top:8px">أضِف الكل (' + ar(TMST.length) + ')</div>';
  }
  window.teamUnstage = function (i) { TMST.splice(i, 1); draw(); };
  window.teamPick = function () {
    function add(c) { if (!c || !c.phone) return false; if (!TMST.some(function (x) { return x.phone === c.phone; })) TMST.push({ name: c.name || '', phone: c.phone }); return true; }
    try {
      if (navigator.contacts && navigator.contacts.select) {
        navigator.contacts.select(['name', 'tel'], { multiple: true }).then(function (r) { (r || []).forEach(function (c) { add({ name: (c.name || [])[0], phone: (c.tel || [])[0] }); }); draw(); }).catch(function () { tsay('تعذّر فتح جهات الاتصال'); });
        return;
      }
      var N = window.parent && window.parent.dalleniNative;
      if (N && N.pickContact) { N.pickContact().then(function (c) { if (c && c.error) { tsay(c.error === 'no_contacts_app' ? 'لا يوجد تطبيق جهات اتصال في جوالك: اكتب الاسم والرقم' : 'تعذّر فتح جهات الاتصال: اكتب الاسم والرقم'); return; } if (!add(c)) tsay('لم تُختر جهة'); else { tsay('أُضيف · اختر غيره أو اضغط «أضِف الكل»'); } draw(); }); return; }
    } catch (e) {}
    tsay('اختيار جهات الاتصال غير متاح هنا: اكتب الاسم والرقم');
  };
  window.teamAddAll = function () {
    var n = (document.getElementById('tmN') || {}).value || '', p = (document.getElementById('tmP') || {}).value || '';
    var list = TMST.slice(); if (p.trim()) list.push({ name: n.trim(), phone: p.trim() });
    if (!list.length) { tsay('اختر أو اكتب رقماً'); return; }
    var P = tmPaths(), b = Object.assign({ items: list }, P.extra, TMHIRE ? { hire: { rid: TMHIRE.rid, craft: TMHIRE.craft, district: TMHIRE.district } } : {});
    tapi(P.add, { method: 'POST', body: JSON.stringify(b) }).then(function (j) {
      var f = (j && j.failed) || [], a = (j && j.added) || [];
      TMST = f.length ? list.filter(function (x) { return f.some(function (y) { return (y.name || '') === (x.name || x.phone); }); }) : [];
      tsay('أُضيف ' + ar(a.length) + (f.length ? ' · تعذّر ' + ar(f.length) + ': ' + (f[0].error || '') : ''));
      if (!f.length) TMADD = false; ['tmN', 'tmP'].forEach(function (k) { var e = document.getElementById(k); if (e) e.value = ''; }); tmReload(); draw();
    }).catch(function (e) { tsay(e.message); });
  };
  var TMTYPE = 'supervisor';
  window.tmType = function (t) { TMTYPE = t; draw(); };
  function tmForm() {
    return (A.role === 'own' && !TMHIRE ? '<div class=c style="margin-bottom:8px"><b>من تدعو؟</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn onclick="tmType(\'supervisor\')" style="flex:1;margin:0;background:' + (TMTYPE == 'supervisor' ? '#233d7b' : '#9aa3b5') + '">مشرف حي' + (TMTYPE == 'supervisor' ? ' ✓' : '') + '</div><div class=btn onclick="tmType(\'shop\')" style="flex:1;margin:0;background:' + (TMTYPE == 'shop' ? '#233d7b' : '#9aa3b5') + '">محل' + (TMTYPE == 'shop' ? ' ✓' : '') + '</div></div></div>' : '') + (TMHIRE ? '<div class=c style="background:#fff3cf;border:2px solid #c99700;padding:12px;margin-bottom:8px"><b>حملة توظيف لهذا الطلب</b><div style="margin-top:4px">التخصص: ' + uesc(TMHIRE.craftName || '') + (TMHIRE.district ? ' · الحي: ' + uesc(TMHIRE.district) : '') + '</div><div class=sub style="margin-top:4px">' + (A.role === 'shop' ? 'اكتب أرقام جهات الاتصال التي تعرفها: ليس عندك قائمة جاهزة' : 'اختر من مرشّحي الحي أو اكتب رقماً') + '</div>' + tmCand() + '<div onclick="teamHireOff()" style="color:#c62828;cursor:pointer;margin-top:6px">إلغاء الحملة</div></div>' : '') + '<div class=c style="padding:16px"><div style="font-size:19px;font-weight:800;margin:4px 0 10px">' + (A.role === 'tech' ? 'ادعُ زميلاً' : A.role === 'shop' ? 'ادعُ فنياً' : TMHIRE && TMHIRE.kind == 'supervisor' ? 'ادعُ مشرفاً للحي' : 'ادعُ محلاً') + '</div><input id=tmN placeholder="الاسم" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #d9dde7;border-radius:12px;margin-bottom:8px;font:inherit"><input id=tmP type=tel placeholder="05xxxxxxxx" dir=ltr style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #d9dde7;border-radius:12px;margin-bottom:10px;font:inherit"><div class="btn wa" onclick="teamAdd()">أضِف</div>' + tmStaged() + '<div class="btn blue" onclick="teamPick()" style="margin-top:8px">📇 اختر من جهات الاتصال (واحداً بعد آخر)</div></div><div style="height:260px"></div>';
  }
  document.addEventListener('focusin', function (e) {   // لوحة المفاتيح لا تغطي زر «أضِف»: يُرفع إلى أعلى الشاشة عند الكتابة
    if (!e.target || (e.target.id !== 'tmN' && e.target.id !== 'tmP')) return;
    setTimeout(function () { var b = document.querySelector('[onclick="teamAdd()"]'); if (b) { b.style.scrollMarginTop = '150px'; b.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 400);
  });
  var _pTeam = window.pTeam;
  window.pTeam = function () {
    if (TMD && !NM.length) {
      var seg = '<div class=seg><span class="' + (TV == 'camp' ? 'on' : '') + '" onclick="TV=\'camp\';draw()">الحملة</span><span class="' + (TV == 'tree' ? 'on' : '') + '" onclick="TV=\'tree\';draw()">شجرة فريقي</span></div>';
      if (TV == 'tree') return seg + '<div class=c style="text-align:center;color:#223;padding:26px 14px"><div style="font-size:44px">🌱</div><div style="font-size:19px;font-weight:800;margin:8px 0 4px">لا أحد في شجرتك بعد</div><div style="font-size:16px;color:#445;line-height:1.6">اضغط «الحملة» ثم ادعُ أول شخص، وسيظهر هنا باسمه مع عدد من جلبهم.</div></div>';
      return seg + '<div class=imp><div><b>0</b><span>دعوت</span></div><div><b>0</b><span>سجّل</span></div></div>' + tmForm();
    }
    if (TMD && TMADD) return '<div class=seg><span class=on>الحملة</span></div>' + tmForm();
    return TMD ? tmReal(_pTeam()) + (TV == 'tree' ? '' : '<div class="btn blue" onclick="teamOpenAdd()">+ ادعُ شخصاً آخر</div>') : _pTeam();
  };
  /* شجرة فريقي الحقيقية: اللون = حالة الاتصال، والضغط على العقدة يفتح ملفه (تقييماته وآراء العملاء والأوسمة والاتصال) */
  var PPR = {};
  var _lvOf = window.lvOf;
  window.lvOf = function (i) {
    var it = TMI[i]; if (!TMD || !it || !window.APP) return _lvOf(i);
    if (window.FRZ && window.FRZ[i]) return 'frozen';
    if (tst[i] >= 3) return it.live && it.live.online ? 'hot' : 'cold';
    return _lvOf(i);
  };
  try { window.LV.hot[1] = 'متصل'; window.LV.warm[1] = 'متصل'; window.LV.cold[1] = 'غير متصل'; } catch (e) {}
  function prLoad(id) { tapi('/api/me/person/' + id).then(function (j) { PPR[id] = j; draw(); }).catch(function (e) { PPR[id] = { err: e.message }; draw(); }); }
  window.prBadge = function (id, label) { tapi('/api/me/person/' + id + '/badge', { method: 'POST', body: JSON.stringify({ label: label }) }).then(function () { prLoad(id); }).catch(function (e) { tsay(e.message); }); };
  var _treeProf = window.treeProf;
  window.treeProf = function (i) {
    var it = TMI[i]; if (!TMD || !it || !window.APP) return _treeProf(i);
    var back = '<div class=btn style="background:#eef0f6;color:#233d7b;margin:0 0 10px" onclick="TPF=-1;draw()">‹ رجوع للشجرة</div>';
    var P = PPR[it.id];
    if (!P) { prLoad(it.id); return '<div style="padding:12px">' + back + '<div class=sub style="text-align:center;margin-top:30px">جارٍ التحميل…</div></div>'; }
    if (P.err) return '<div style="padding:12px">' + back + '<div class=c style="text-align:center;color:#c62828">' + uesc(P.err) + '</div></div>';
    var w = P.worker, ph = String((w && w.phone) || it.phone || '').replace(/\D/g, '');
    var h = '<div style="padding:12px">' + back + '<div class=c style="text-align:center"><div style="width:68px;height:68px;border-radius:50%;background:' + (w && w.online ? '#2e9e5b' : '#9aa3b5') + ';color:#fff;font-size:30px;line-height:68px;margin:0 auto 8px">' + uesc(String(it.name || '؟').charAt(0)) + '</div><b style="font-size:19px">' + uesc(it.name || '') + '</b><div class=sub>' + (w ? uesc(w.craft || '') + (w.shop ? ' · ' + uesc(w.shop) : '') + ' · ' + (w.online ? '🟢 متصل' : '⚪ غير متصل') : 'لم يسجّل بعد') + '</div></div>';
    if (w) {
      h += '<div class=imp style="margin:10px 0"><div><b>' + (w.rating != null ? ar(w.rating) : '—') + '</b><span>تقييمه (' + ar(w.ratingCount || 0) + ')</span></div><div><b>' + ar(w.jobs || 0) + '</b><span>طلباً</span></div></div>';
      var bd = w.badges || [];
      h += '<div class=c><b>🏅 الأوسمة</b><div style="margin-top:8px">' + (P.allBadges || []).map(function (b) {
        var has = bd.some(function (x) { return x.label === b; });
        return '<span ' + (P.canBadge ? 'onclick="prBadge(\'' + it.id + '\',\'' + b + '\')" ' : '') + 'style="display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;font-size:13px;cursor:' + (P.canBadge ? 'pointer' : 'default') + ';background:' + (has ? '#fff3cf' : '#eef0f6') + ';color:' + (has ? '#8a6100' : '#99a') + ';font-weight:' + (has ? 800 : 500) + '">' + (has ? '🏅 ' : '') + uesc(b) + '</span>';
      }).join('') + '</div>' + (P.canBadge ? '<div class=sub style="margin-top:6px">اضغط وساماً لمنحه أو سحبه</div>' : '') + '</div>';
      h += '<div class=c><b>💬 آراء العملاء</b>' + ((w.reviews || []).length ? w.reviews.map(function (r) { return '<div style="border-top:1px solid #eee;padding:8px 0"><div>' + '★'.repeat(Math.max(0, Math.min(5, Math.round(r.rating || 0)))) + ' <small style="color:#778">' + uesc(r.customer || 'عميل') + ' · ' + uesc(r.craft || '') + '</small></div>' + (r.comment ? '<div>' + uesc(r.comment) + '</div>' : '') + (r.reply ? '<div class=sub>ردّه: ' + uesc(r.reply) + '</div>' : '') + '</div>'; }).join('') : '<div class=sub style="margin-top:6px">لا آراء بعد</div>') + '</div>';
    }
    if (ph) h += '<a href="tel:' + ph + '" style="display:block;text-align:center;text-decoration:none;color:#fff;font-weight:800;padding:14px;border-radius:14px;margin:8px 0;background:#1f7a4d">📞 اتصال</a><a href="https://wa.me/' + ph + '" target="_blank" style="display:block;text-align:center;text-decoration:none;color:#fff;font-weight:800;padding:14px;border-radius:14px;margin:8px 0;background:#25a244">💬 واتساب</a>';
    return h + '</div>';
  };
  (window.__tmLoad = function () {
    var path = null, filt = function (x) { return x; };
    if (A.role === 'tech') path = '/api/worker/team';
    else if (A.role === 'shop' && A.shopToken) { path = '/api/partner/' + A.shopToken + '/invites'; filt = function (x) { return x.filter(function (i) { return i.type === 'worker'; }); }; }
    else if (A.role === 'sup' || A.role === 'own') path = '/api/admin/invites';
    if (!path) return;
    get(path).then(function (j) {
      var items = filt(j.items || []);
      NM.length = 0; tst.length = 0; TMI = items.slice();
      items.forEach(function (i) { NM.push((i.name || 'بلا اسم') + (i.craft && CRAFT[i.craft] ? ' (' + CRAFT[i.craft] + ')' : '')); tst.push(teamState(i)); });
      TMD = { orders: j.stats ? j.stats.orders : null, earned: j.stats ? j.stats.earned : null };
      window.TMREAL = true;
      if (items.length) cur = tst.findIndex(function (v) { return v < 2; });
      if (cur < 0) cur = 0;
      if (TAB === 'team') redraw();
    }).catch(function () {});
  })();

  /* مالية المالك الحقيقية (قراءة) */
  if (A.role === 'own' && typeof pFinOwn === 'function') {
    var FINR = null;
    pFinOwn = function () {
      if (!FINR) return FINF >= 2 ? '<div style="text-align:center;margin:40px 16px"><b>تعذّر تحميل المالية</b><div class=sub style="margin:6px 0 12px">تحقق من الاتصال. نعيد المحاولة تلقائياً.</div><div class=btn onclick="__finRetry()">أعد المحاولة</div></div>' : '<div class=sub style="text-align:center;margin-top:40px">جارٍ التحميل…</div>';
      function n(v) { return ar(Math.round((v || 0) * 100) / 100); }
      var rows = [['طلبات بعمولة', FINR.orders], ['محصّل من الفنيين (ريال)', FINR.collectedFromWorkers], ['مستحق على المحلات والفنيين (ريال)', FINR.dueFromWorkers], ['حصة المنصة (ريال)', FINR.platformShare], ['حصص الكفلاء المستحقة (ريال)', FINR.sponsorAccrued], ['حصص الكفلاء المعلّقة (ريال)', FINR.sponsorHeld], ['حصص الكفلاء المدفوعة (ريال)', FINR.sponsorPaid]];
      var h = '<div class=hero style="margin:12px"><small>مستحق على المحلات والفنيين (ريال)</small><b>' + n(FINR.dueFromWorkers) + ' ريال</b></div><div class=c>';
      rows.forEach(function (r) { h += '<div class=tr><div class=tx>' + r[0] + '</div><b>' + n(r[1]) + '</b></div>'; });
      h += '</div>';   // «الشاشة المالية الكاملة» القديمة أُزيلت (لا صفحات قديمة)
      return h;
    };
    var FINF = 0, FINT = 0;
    var finLoad = function () { clearTimeout(FINT); fetch(A.api + '/api/admin/finance', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); }).then(function (j) { FINR = j; FINF = 0; redraw(); }).catch(function () { FINF++; if (FINF >= 2) redraw(); FINT = setTimeout(finLoad, Math.min(30000, 2500 * FINF)); }); };
    window.__finRetry = function () { FINF = 0; redraw(); finLoad(); };
    finLoad();
  }

  if (A.role === 'shop' && A.shopToken) {
    fetch(A.api + '/api/partner/' + A.shopToken + '/menu', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) { window.REAL = window.REAL || {}; window.REAL.shopPriced = Object.keys(j.menu || {}).length > 0; redraw(); }).catch(function () {});
  }

  /* خطوات المحل الحقيقية بدل خطوات التجربة */
  if (A.role === 'shop' && A.shopToken) {
    PS.length = 0; Object.keys(PD).forEach(function (k) { delete PD[k]; }); PS.push({ i: '⏳', t: 'نحمّل خطواتك', s: 'لحظات', b: '…' });
    Promise.all([get('/api/me'), get('/api/partner/' + A.shopToken + '/invites'), get('/api/partner/' + A.shopToken + '/menu')]).then(function (r) {
      var u = r[0].user || {}, items = (r[1].items || []).filter(function (i) { return i.type === 'worker'; }), priced = Object.keys(r[2].menu || {}).length > 0;
      var invited = items.some(function (i) { return i.status !== 'new'; }), joined = items.some(function (i) { return i.status === 'linked'; });
      PS.length = 0;
      [['📷', 'صورتك الشخصية', u.photo ? 'ظاهرة' : 'تظهر لفنييك وعملائك', 'أضف', !!u.photo],
       ['💰', 'أسعار فريقك', priced ? 'محدّدة' : 'سعر كل خدمة لفنييك', 'حدّد', priced],
       ['📨', 'أرسل أول دعوة لفني', invited ? 'أُرسلت' : 'من فريقي', 'ادعُ', invited],
       ['👥', 'صار فني في شجرتك', joined ? 'انضم' : 'ينتظر تسجيله', 'تابع', joined]].forEach(function (x, i) {
        PS.push({ i: x[0], t: x[1], s: x[2], b: x[3] }); if (x[4]) PD[i] = 1; else delete PD[i];
      });
      var f = PS.findIndex(function (x, i) { return !PD[i]; }); PC = f >= 0 ? f : 0;
      if (TAB === 'prof') draw();
    }).catch(function () {});
  }

  /* المؤسسة: عمالها وبلاغاتها الحقيقية (shopToken هنا = رمز المؤسسة) */
  if (A.role === 'est' && A.shopToken) {
    fetch(A.api + '/api/est/' + A.shopToken + '/state', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) {
      var ws = j.workers || [], tk = j.tickets || [];
      ORE.length = 0;
      tk.forEach(function (t, k) { ORE.push({ id: k + 1, t: (t.category || 'بلاغ') + (t.craft ? ' · ' + t.craft : ''), a: (t.worker || '') + ' · على إقامتكم', s: t.open ? 'c' : 'p' }); });
      pEstTeam = function () {
        return '<div style="padding:0 14px"><div class=hero style="margin:12px 0"><small>عمال على إقامتكم</small><b>' + ar(ws.length) + '</b></div>' +
          (ws.length ? ws.map(function (w) {
            var off = w.paused, col = off ? '#d33' : '#2e9e5b';
            return '<div class=opt2 style="border-right:6px solid ' + col + '"><span class=ms>engineering</span><div><b>' + w.name + ' (' + (w.craft || '') + ')</b><small>' + (off ? 'موقوف' : w.busy ? 'في طلب الآن' : w.online ? 'متصل' : 'غير متصل') + ' · ' + ar(w.jobs || 0) + ' طلب</small></div><span class=pt style="background:' + col + '22;color:' + col + '">' + (off ? 'متوقف' : 'نشط') + '</span></div>';
          }).join('') : '<div class=sub style="text-align:center;margin-top:30px">لا عمال على إقامتكم بعد</div>') +
          '<div class=sub style="text-align:center;margin-top:8px">الإيقاف والتوظيف من محل العامل.</div></div>';
      };
      redraw();
    }).catch(function () {});
  }

  /* «فريق»: بلاغات فنيّيك (المُبلِّغ فني) من الخادم؛ «عميل»: عدد الطلبات الحقيقية */
  if (A.role === 'shop' || A.role === 'sup' || A.role === 'own') {
    var tu = A.role === 'shop' ? (A.shopToken ? '/api/partner/' + A.shopToken + '/tickets' : null) : '/api/admin/tickets?status=all';
    if (tu) fetch(A.api + tu, { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) {
      var w = (j.items || []).filter(function (t) { return t.reporter === 'worker'; });
      var isOpen = function (t) { return /^open/.test(t.status); };
      window.TKW = w;
      window.tcn = tcn = function () { return window.__TCN || 0; };
      window.__pTCbase = function () {
        var h = '<div class=sub style="text-align:center;margin:10px 0">بلاغات فنيّيك وكل ما يخصّهم هنا. شكاوى العملاء في «الطلبات».</div>';
        if (!w.length) h += '<div class=sub style="text-align:center;margin-top:30px">لا بلاغات من فنيّيك بعد</div>';
        w.slice().sort(function (a, b) { return isOpen(b) - isOpen(a); }).forEach(function (t) {
          var c = isOpen(t) ? '#c62828' : '#2e9e5b';
          h += '<div class=opt2 style="border-right:6px solid ' + c + '" onclick="try{openReal(\'' + (t.requestId || '') + '\')}catch(e){}"><span class=ms>flag</span><div><b>' + (t.workerName || 'فني') + '</b><small>' + (t.categoryName || '') + (t.text ? ' · ' + String(t.text).slice(0, 50) : '') + '</small></div><span class=pt style="background:' + c + '22;color:' + c + '">' + (isOpen(t) ? 'ينتظر قرارك' : 'مغلق') + '</span></div>';
        });
        return '<div style="padding:0 14px">' + h + '</div>';
      };
      redraw();
    }).catch(function () {});
  }

  /* العين: ما يجري داخل صفحات البروتوتايب يصل التطبيق ليُسجَّل كبقية الشاشات */
  (function () {
    function eye(o) { try { __H().postMessage(JSON.stringify(Object.assign({ type: 'eye' }, o)), '*'); } catch (e) {} }
    var last = '';
    var d0 = window.draw;
    window.draw = function () {
            var r = d0.apply(this, arguments);
      try { var tt = (window.NB || window.PP) ? 'panel' : TAB; var s = 'p_' + A.role + '_' + tt + (window.FL ? '_flow' + FL : ''); if (s !== last) { last = s; eye({ screen: s }); eye({ type: 'tab', tab: tt }); } } catch (e) {}
      return r;
    };
    /* ما لا يُرى: أخطاء JS، طلبات فاشلة، وضغطة لم يتغيّر بعدها شيء ولم يخرج طلب (ضغطة ميتة) */
    var NF = 0;
    try { var _fx = window.fetch; if (_fx) window.fetch = function () { NF++; var a = arguments, p = String((a[0] && a[0].url) || a[0] || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0].replace(/[0-9a-f]{8,}/g, ':id').slice(0, 40); return _fx.apply(this, a).then(function (r) { if (r.status >= 400) eye({ api: r.status + ' ' + p }); return r; }, function (e) { eye({ api: 'net ' + p }); throw e; }); }; } catch (e) {}
    window.addEventListener('error', function (ev) { eye({ err: String(ev.message || 'error').slice(0, 40) + ' @' + (ev.lineno || '') }); });
    window.addEventListener('unhandledrejection', function (ev) { eye({ err: 'rej ' + String((ev.reason && ev.reason.message) || ev.reason || '').slice(0, 40) }); });
    function sigOf() { try { return (document.body.innerText || '').length + '|' + document.querySelectorAll('[id]').length + '|' + (window.FL || '') + (window.TAB || '') + (window.MV2 || '') + '|' + document.querySelectorAll('div').length; } catch (e) { return ''; } }
    document.addEventListener('click', function (ev) {
      var el = ev.target && ev.target.closest ? ev.target.closest('[id],.btn,.nav div,.opt2,.tr') : null;
      if (!el) return;
      var k = el.id || (el.className && String(el.className).split(' ')[0]) || el.tagName;
      var nm = 'p_' + k.replace(/[0-9]+/g, '');
      eye({ tap: nm });
      try { if (el.matches('.btn,.tr,.opt2,.nav div') && !(ev.target.closest && ev.target.closest('input,textarea,select'))) { var s0 = sigOf(), n0 = NF; setTimeout(function () { if (sigOf() === s0 && NF === n0) eye({ dead: nm }); }, 1500); } } catch (e) {}
    }, true);
  })();
})();

/* نطاق عمل الفني: يُحفظ في الخادم (٥–٢٥ كم) من صفحة النموذج نفسها بدل شاشة الإعدادات القديمة */
(function () { var T; window.rgSave = function () { clearTimeout(T); T = setTimeout(function () { var P = window.APP; if (!P || P.role !== 'tech') return; fetch(P.api + '/api/worker/settings', { method: 'POST', headers: { authorization: 'Bearer ' + P.token, 'content-type': 'application/json' }, body: JSON.stringify({ radiusKm: window.PRG }) }).catch(function () {}); }, 600); }; })();

/* ===== صفحة الطلب بأسلوب البروتوتايب (ev + fsh) من بيانات الطلب الحقيقية؛ لا شاشة Flutter قديمة =====
   مصدر البيانات: ملف الطلب في الخادم (تاريخ كامل + إجراءات الدور + الشكوى صندوقاً داخله) + الملاحقة داخل الطلب نفسه */
(function () {
  var RC = {}, RCH = {}, RCID = null, TM = null; window.RCCAT = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // الزائر (بلا حساب): أي عمل يحتاج حساباً يفتح شاشة الدخول داخل التطبيق
  window.__askLogin = function () { var n = Date.now(); if (window.__alT && n - window.__alT < 1500) return; window.__alT = n; try { __H().postMessage(JSON.stringify({ type: 'login' }), '*'); } catch (e) {} };
  document.addEventListener('click', function (e) {
    if (!window.APP || window.APP.token) return; var nv = e.target && e.target.closest && e.target.closest('#nav > div'); if (!nv) return;
    if (/الرئيسية/.test(nv.innerText || '')) return; e.preventDefault(); e.stopPropagation(); window.__askLogin();
  }, true);
  function api(p, o) {
    var P = window.APP; o = o || {};
    if (!P || !P.token) { if (o.method && o.method !== 'GET') window.__askLogin(); return Promise.reject(new Error('سجّل الدخول أولاً')); }   // التحميل في الخلفية لا يفتح نافذة الدخول؛ فعل المستخدم فقط o.headers = { authorization: 'Bearer ' + P.token, 'content-type': 'application/json' };
    return fetch(P.api + p, o).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
  }
  function say(t) { try { __H().postMessage(JSON.stringify({ type: 'toast', text: t }), '*'); } catch (e) {} }
  function typing() { var a = document.activeElement; return a && a.id === 'rcTx' && a.value; }
  function load() {
    if (!RCID) return; var id = RCID;
    api('/api/me/case/' + id).then(function (j) { RC[id] = j; }).catch(function () {}).then(function () {
      return api('/api/chase/mine').then(function (j) { RCH[id] = ((j && j.items) || []).filter(function (x) { return String(x.id) === id; })[0] || null; }).catch(function () { RCH[id] = null; });
    }).then(function () { if (window.FL == 7 && RCID === id && !typing()) draw(); });
  }
  window.RC_READY = function () { return !!RC[RCID]; };
  window.openReal = function (id) { window.__grp = (window.__grp || 0) + 1; window.RCAF = null; window.RCAFC = -1; window.RCCAT = null; window.RCMORE = 0; window.RCSCR = 1;
    RCID = String(id); window.RCCAT = null; window.OVI = RCID; window.RCON = 1; window.TAB = (window.R == 'shop' || window.R == 'sup' || window.R == 'own') ? 'trip' : 'req'; window.FL = 7; clearInterval(TM);
    TM = setInterval(function () { if (window.FL == 7 && RCID) load(); else clearInterval(TM); }, 6000); load(); draw();
  };
  function box(h) { return '<div class=c style="border:2px solid #c62828;background:#fff5f5;margin:8px 0"><b>⚠️ شكوى على هذا الطلب</b>' + h + '</div>'; }
  window.rcRcpt = function (e) { say(e.getAttribute('data-t') || ''); };
  var NC = ['#1f7aec', '#d6336c', '#7048e8', '#e8590c', '#0b7285', '#2b8a3e', '#c2255c', '#5f3dc4'];
  function nc(n) { var h = 0; n = String(n || ''); for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return NC[h % NC.length]; }
  function hmws(t) { if (!t) return ''; var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2); }
  function hmw(t) { if (!t) return ''; var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function dayw(t) { var d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return 'اليوم'; var y = new Date(n.getTime() - 864e5); if (d.toDateString() === y.toDateString()) return 'أمس'; return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); }
  window.__wa = { nc: nc, hm: hmw, day: dayw };
  var AVC = { c: '#7b3fb4', t: '#1b9e8a', s: '#e07b12', a: '#2e7d32', m: '#233d7b' };
  function avc(side, name) {
    if (!AVC[side]) return '';
    var pp = null; try { var dd = RC[RCID]; pp = dd && dd.people && dd.people[side] && dd.people[side].photo; } catch (e) {}
    var bg = pp ? 'background:url(' + esc(pp) + ') center/cover' : 'background:' + AVC[side];
    return '<span class=avc onclick="event.stopPropagation();rcPerson(\'' + side + '\')" data-l="ملف ' + (ROLE[side] || '') + '" style="' + bg + '">' + (pp ? '<i style="font-size:0">' + esc(String(name || '؟').charAt(0)) + '</i>' : esc(String(name || '؟').charAt(0))) + '</span>';
  }
  function sideOf(it) { return (it.actor && it.actor.side) || ({ customer: 'c', worker: 't', shop: 's', area: 'a', supervisor: 'a', owner: 'm', admin: 'm' })[it.from] || ''; }
  function wb(kind, who, body, at, sub, side) { var h = wb0(kind, who, body, at, sub); return (side && kind !== 'me') ? '<div class="wr wl">' + h + avc(side, who || ROLE[side]) + '</div>' : h; }
  function wb0(kind, who, body, at, sub) { return '<div class="wb msg ' + kind + '">' + (kind === 'ot' && who ? '<span class=wn style="color:' + nc(who) + '">' + who + '</span>' : '') + (sub ? '<span class=wn style="color:#8696a0;font-weight:500">' + sub + '</span>' : '') + body + '<span class=wt>' + (kind === 'me' ? '<i>✓</i>' : '') + hmw(at) + '</span></div>'; }
  /* بطاقات الطلب: لكل نوع حدث شكله، وكل بطاقة تحت صاحبها (اسمه ودوره) كفقاعة واتساب */
  var ST = { wend: ['🛡️', 'انتهى الضمان'], enroute: ['🚗', 'في الطريق'], arrived: ['📍', 'وصل الفني'], inspecting: ['🔍', 'بدأ الكشف'], working: ['🛠️', 'بدأ العمل'], awaiting_payment: ['⏳', 'بانتظار الدفع'], done: ['✅', 'أُنجز الطلب'], sat: ['🙂', 'رضا العميل'], 'bill-rejected': ['↩️', 'رُفضت الفاتورة'], reassigned: ['🔁', 'تغيّر الفني'], expired: ['⌛', 'انتهت المهلة'], assigned: ['🧑‍🔧', 'تم تعيين الفني'], scheduled: ['📅', 'موعد الزيارة'] };
  var ROLE = { c: 'العميل', t: 'الفني', s: 'المحل', a: 'مشرف الحي', m: 'الإدارة' };
  function members0(d) { var c = '', its = d.items || []; for (var i = 0; i < its.length; i++) if (its[i].type == 'msg' && its[i].from == 'customer' && its[i].name) { c = its[i].name; break; } return { c: c || 'العميل' }; }
  window.__cdo = window.__cdo || {};
  window.rcCd = function (id) { window.__cdo[id] = !window.__cdo[id]; window.draw(); };
  function ccard(d, it, o) {
    var id = String(it.id || it.at), open = !!window.__cdo[id], side = o.side || '', mine = side && d.role == side, col = nc(o.who || ROLE[side] || '');
    var av = mine ? '' : (ROLE[side] ? avc(side, o.who || ROLE[side]) : '<span class=avc style="background:#6b7a90">م</span>');
    var head = '<span class=wn' + (ROLE[side] ? ' onclick="rcPerson(\'' + side + '\')" style="cursor:pointer;color:' : ' style="color:') + col + '">' + esc(o.who || ROLE[side] || '') + (ROLE[side] ? ' <em class=cdr>' + ROLE[side] + '</em>' : '') + '</span>';
    var body = '<div class="cdx cd-' + o.k + '"' + (o.more ? ' onclick="rcCd(\'' + id.replace(/[^\w-]/g, '') + '\')" role=button' : '') + '><div class=cdh><span class=cdi>' + o.ic + '</span><b>' + o.t + '</b>' + (o.more ? '<span class=cdc>' + (open ? '▴' : '▾') + '</span>' : '') + '</div>' + (o.big ? '<div class=cdb>' + o.big + '</div>' : '') + (o.body ? '<div class=cdt>' + o.body + '</div>' : '') + (o.more && open ? '<div class=cdm>' + o.more + '</div>' : '') + '</div>';
    var bub = '<div class="wb msg cdw ' + (mine ? 'cdme' : 'cdot') + '">' + head + body + '<span class=wt>' + (it.at ? hmw(it.at) : '') + '</span></div>';
    return mine ? bub : '<div class="wr wl cw">' + bub + av + '</div>';
  }
  function lines(d) {
    var h = '', fb = '', last = '';
    (d.items || []).forEach(function (it) {
      var txt = esc(it.text || ''), who = esc(it.name || '');
      if (it.flag) { fb += '<div class=sub style="margin:4px 0;color:#222">• ' + txt + (it.actor ? ' — ' + esc(it.actor.name) : '') + '</div>'; return; }
      if (fb) { h += box(fb); fb = ''; }
      if (it.at) { var dd = dayw(it.at); if (dd !== last) { last = dd; h += '<div class=wdt>' + dd + '</div>'; } }
      if (it.type == 'msg' || it.type == 'note') h += wb(it.mine ? 'me' : 'ot', who, txt || (it.photo ? '📷 صورة' : it.voice ? '🎤 رسالة صوتية' : ''), it.at, it.type == 'note' ? 'ملاحظة' : '', it.mine ? d.role : sideOf(it));
      else if (it.type == 'offer') h += ccard(d, it, { k: 'offer', ic: '💰', t: 'عرض سعر', big: ar(it.price || 0) + ' ريال', body: it.chosen ? '✔ اختاره العميل' : (it.shopName ? esc(it.shopName) : ''), more: '<div class=cdl><span>المحل</span><b>' + esc(it.shopName || '—') + '</b></div><div class=cdl><span>التقييم</span><b>' + (it.rating ? '★ ' + ar(it.rating) + ' (' + ar(it.ratingCount || 0) + ')' : 'جديد') + '</b></div><div class=cdl><span>أعمال سابقة</span><b>' + ar(it.jobs || 0) + '</b></div>', who: who || 'الفني', side: 't' });
      else if (it.type == 'report') h += ccard(d, it, { k: 'report', ic: '📋', t: 'تقرير الزيارة', body: txt + (it.photo ? '<div class=cdp>📷 صورة بعد الإصلاح</div>' : '') + '<div class=sub>اضغط للتفاصيل</div>', more: '<div class=cdl><span>النتيجة</span><b>' + esc(it.resultName || 'تم الإصلاح') + '</b></div><div class=cdt style="white-space:pre-wrap">' + esc(it.text || '') + '</div>' + (it.photo ? '<div class=cdp>📷 صورة بعد الإصلاح مرفقة في الطلب</div>' : ''), who: who || 'الفني', side: 't' });
      else if (it.type == 'money' && it.split) h += ccard(d, it, { k: 'split', ic: '💰', t: 'مالية الطلب', big: ar(it.split.price || it.split.total) + ' ريال', body: 'عمولة الطلب ' + ar(it.split.total) + ' يدفعها الفني · المحل ' + ar(it.split.shopGross) + ' · المنصة ' + ar(it.split.platform) + ' · ' + (it.split.collected ? '✅ تم التحصيل' : '⏳ بانتظار التحصيل'), who: 'المنصة', side: 'm', more: '<div class=cdl><span>سعر الخدمة</span><b>' + ar(it.split.price) + ' ريال</b></div><div class=cdl><span>عمولة الطلب (يدفعها الفني)</span><b>' + ar(it.split.total) + ' ريال</b></div><div class=cdl><span>حصة المحل</span><b>' + ar(it.split.shopGross) + ' ريال</b></div>' + (it.split.recruiter ? '<div class=cdl><span>منها للفني الجالب</span><b>' + ar(it.split.recruiter) + ' ريال</b></div>' : '') + '<div class=cdl><span>حصة المنصة</span><b>' + ar(it.split.platform) + ' ريال</b></div>' + (it.split.supervisor ? '<div class=cdl><span>منها لمشرف الحي</span><b>' + ar(it.split.supervisor) + ' ريال</b></div>' : '') + '<div class=cdl><span>صافي المنصة</span><b>' + ar(it.split.platformNet) + ' ريال</b></div>' });
      else if (it.type == 'money' && it.receipt) h += ccard(d, it, { k: 'receipt', ic: '🧾', t: 'إيصال ' + esc(it.receipt.no), big: ar(it.receipt.amount || 0) + ' ريال', body: esc(it.receipt.method) + ' · استلمه ' + esc(it.receipt.by), who: it.receipt.by, side: 't', more: '<div class=cdl><span>رقم الإيصال</span><b>' + esc(it.receipt.no) + '</b></div><div class=cdl><span>المبلغ</span><b>' + ar(it.receipt.amount || 0) + ' ريال</b></div><div class=cdl><span>طريقة الدفع</span><b>' + esc(it.receipt.method) + '</b></div><div class=cdl><span>استلمه</span><b>' + esc(it.receipt.by) + '</b></div>' + (it.receipt.items || []).map(function (x) { return '<div class=cdl><span>' + esc(x.name) + ' × ' + ar(x.qty) + '</span><b>' + ar(x.price * x.qty) + '</b></div>'; }).join('') });
      else if (it.type == 'money') h += ccard(d, it, { k: 'cash', ic: '💵', t: 'الدفع', body: txt, who: (it.actor && it.actor.name) || '', side: (it.actor && it.actor.side) || 'c' });
      else if (it.type == 'sys' && /^الزيارة/.test(it.text || '')) h += '<div class=cdv><span>' + txt + '</span></div>';
      else if (it.type == 'sys' && it.ev == 'review') h += ccard(d, it, { k: 'stars', ic: '⭐', t: 'تقييم', big: '★'.repeat(it.stars || 5) + '☆'.repeat(5 - (it.stars || 5)), body: txt.replace(/^قيّم /, '') + '<div class=sub>اضغط للتفاصيل</div>', more: '<div class=cdt style="white-space:pre-wrap">' + esc(it.text || '') + '</div>', who: (it.actor && it.actor.name) || '', side: 'c' });
      else if (it.type == 'sys' && it.ev == 'quoted') h += ccard(d, it, { k: 'invoice', ic: '🧾', t: 'فاتورة', big: ar(it.amount || 0) + ' ريال', body: 'اضغط لعرض التفاصيل', who: (it.actor && it.actor.name) || 'الفني', side: 't', more: (it.bill || []).map(function (x) { return '<div class=cdl><span>' + esc(x.name) + ' × ' + ar(x.qty) + '</span><b>' + ar(x.price * x.qty) + ' ريال</b></div>'; }).join('') + '<div class="cdl tot"><span>الإجمالي</span><b>' + ar(it.amount || 0) + ' ريال</b></div>' });
      else if (it.type == 'sys' && it.ok != null && /انحلت|ما انحلت/.test(it.text || '')) h += ccard(d, it, { k: it.ok ? 'ok' : 'no', ic: it.ok ? '✅' : '⚠️', t: it.ok ? 'انحلت المشكلة' : 'لم تنحلّ', body: '', who: members0(d).c, side: 'c' });
      else if (it.type == 'sys' && ST[it.ev]) h += ccard(d, it, { k: 'st cd-st-' + it.ev, ic: ST[it.ev][0], t: ST[it.ev][1], body: txt + '<div class=cdt style="font-weight:800;margin-top:4px">🕒 ' + hmws(it.at) + (it.place ? ' · 📍 ' + esc(it.place) : '') + '</div>', who: (it.actor && it.actor.name) || '', side: (it.actor && it.actor.side) || '' });
      else h += '<div class="wsy msg">' + txt + (it.actor ? ' · ' + esc(it.actor.name) : '') + '</div>';
    });
    if (fb) h += box(fb);
    return h;
  }
  /* أعضاء القروب: كل طلب قروب فيه العميل والفني والمحل والمشرف والمالك، وتظهر فيه كل الإجراءات لهم */
  window.__rcCur = function () { return { d: RC[RCID], id: RCID }; };
  window.__bh = { api: api, say: say, esc: esc, ar: ar };
  window.rcPerson = function (k) {
    var d = RC[RCID], p = d && d.people && d.people[k]; if (!p) return;
    var o = document.getElementById('prsPg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'prsPg'; o.style.cssText = 'position:fixed;inset:0;z-index:9998;background:#f4f5f9;overflow:auto;direction:rtl';
    var ph = String(p.phone || '').replace(/\D/g, ''), wa = ph ? ('https://wa.me/' + (ph.indexOf('0') === 0 ? '966' + ph.slice(1) : ph)) : '';
    var btn = 'display:block;text-align:center;text-decoration:none;color:#fff;font-weight:800;padding:14px;border-radius:14px;margin:8px 0;';
    var stats = '';
    if (k == 't' || p.jobs != null) stats = '<div class=imp style="margin:10px 0"><div><b>' + (p.rating != null ? ar(p.rating) : 'جديد') + '</b><span>' + (p.rating != null ? 'تقييمه (' + ar(p.ratingCount || 0) + ')' : 'بلا تقييم بعد') + '</span></div><div><b>' + ar(p.jobs || 0) + '</b><span>طلباً</span></div>' + (k == 't' ? '<div><b>' + (p.online ? '🟢' : '⚪') + '</b><span>' + (p.online ? 'متصل' : 'غير متصل') + '</span></div>' : '') + '</div>';
    o.innerHTML = '<div style="padding:14px"><div onclick="document.getElementById(\'prsPg\').remove()" style="font-size:15px;color:#233d7b;font-weight:800;cursor:pointer;margin-bottom:10px">‹ رجوع للطلب</div>' +
      '<div class=c style="text-align:center"><div style="width:68px;height:68px;border-radius:50%;background:#233d7b;color:#fff;font-size:30px;line-height:68px;margin:0 auto 8px">' + esc(String(p.name || '؟').charAt(0)) + '</div><b style="font-size:19px">' + esc(p.name || '') + '</b><div class=sub>' + esc(p.role || '') + (p.shop ? ' · ' + esc(p.shop) : '') + '</div></div>' + stats +
      (ph ? '<a href="tel:' + ph + '" style="' + btn + 'background:#1f7a4d">📞 اتصال</a><a href="' + wa + '" target="_blank" style="' + btn + 'background:#25a244">💬 واتساب</a>' : '<div class=c style="text-align:center;color:#778">لا يتوفر رقم للاتصال بهذا العضو</div>') + '</div>';
    document.body.appendChild(o);
  };
  function members(d) {
    var items = d.items || [], cust = '', shop = '';
    items.forEach(function (it) { if (!cust && it.type == 'msg' && it.from == 'customer' && it.name) cust = it.name; if (!shop && it.type == 'sys' && /^الزيارة/.test(it.text || '')) { var m = String(it.text).split(' · '); if (m.length > 2) shop = m[2]; } });
    var tech = (d.team && d.team[0] && d.team[0].name) || '';
    var M = [['c', 'ع', '#7b3fb4', 'العميل', cust], ['t', 'ف', '#1b9e8a', 'الفني', tech], ['s', 'م', '#e07b12', 'المحل', shop], ['a', 'ش', '#2e7d32', 'مشرف الحي', ''], ['m', '!', '#233d7b', 'المالك', 'إدارة معلم']];
    return '<div style="display:flex;justify-content:space-around;margin:4px 0 10px;padding:8px 4px;background:#fff;border-radius:14px;box-shadow:0 1px 4px #0002">' + M.map(function (x) {
      var me = d.role == x[0];
      return '<div data-l="صورة '+x[3]+'" onclick="rcPerson(\''+x[0]+'\')" style="text-align:center;width:19%;cursor:pointer"><div style="width:38px;height:38px;border-radius:50%;background:' + x[2] + ';color:#fff;font-weight:800;font-size:17px;line-height:38px;margin:0 auto;' + (me ? 'outline:3px solid #e8a600;outline-offset:2px' : '') + '">' + x[1] + '</div><div style="font-size:11px;font-weight:800;margin-top:3px">' + x[3] + (me ? ' (أنت)' : '') + '</div><div style="font-size:10px;color:#667;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(x[4] || '') + '</div></div>';
    }).join('') + '</div>';
  }
  var LAD = [['worker', 'الفني'], ['open', 'البدلاء'], ['shop', 'المحل'], ['supervisor', 'المشرف'], ['owner', 'المالك']];
  function chaseCard(c) {
    var ci = LAD.map(function (x) { return x[0]; }).indexOf(c.level);
    var lad = '<div style="display:flex;gap:4px;margin:8px 0">' + LAD.map(function (x, i) { return '<div style="flex:1;text-align:center"><div style="height:6px;border-radius:3px;background:' + (i <= ci ? (i == ci ? '#e8a600' : '#233d7b') : '#d7dbe6') + '"></div><div style="font-size:11px;margin-top:3px;font-weight:' + (i == ci ? 800 : 500) + '">' + x[1] + '</div></div>'; }).join('') + '</div>';
    var b = '<div class=c style="border:2px solid #e8a600;background:#fffdf5"><small style="color:#889">إجراء التصعيد على هذا الطلب</small><div><b>⚠️ ' + esc(c.title) + '</b></div><div class=sub>' + esc(c.body) + '</div>' + lad;
    var ch = c.choices && typeof c.choices == 'object' ? c.choices : null;
    if (window.RCL && ch) {
      b += '<div class=sub style="font-weight:800;margin-bottom:6px">' + esc(ch.title || 'اختر') + '</div>' + (ch.items || []).map(function (it) { return '<div class=btn style="background:#233d7b;margin-bottom:6px" onclick="rcChase(\'' + ch.kind + '\',\'' + it.id + '\',\'إرسال الطلب إلى ' + esc(it.name).replace(/'/g, '') + '؟\')">' + esc(it.name) + (it.sub ? ' · ' + esc(it.sub) : '') + '</div>'; }).join('') + '<div class=sub style="text-align:center;cursor:pointer" onclick="RCL=0;draw()">رجوع</div>';
    } else (c.btns || []).forEach(function (x) {
      var col = x.color == 'green' ? '#1e8e3e' : x.color == 'red' ? '#c5392b' : '#233d7b';
      var oc = x.kind == 'tel' ? 'window.open(\'https://wa.me/' + String(x.phone).replace(/\D/g, '') + '\',\'_blank\')' : x.kind == 'open' ? (x.id == 'list' ? 'RCL=1;draw()' : '') : 'rcChase(\'' + x.id + '\',\'' + (x.arg || '') + '\',\'' + String(x.confirm || '').replace(/'/g, '') + '\')';
      b += '<div class=btn style="background:' + col + ';margin-bottom:8px" onclick="' + oc + '">' + (x.kind == 'tel' ? '📞 ' : '') + esc(x.label) + '</div>';
    });
    return b + '</div>';
  }
  window.rcChase = function (a, arg, cf) {
    var c = RCH[RCID]; if (!c) return; if (cf && !confirm(cf)) return;
    var body = { t: c.t, a: a }; if (arg) body.arg = arg;
    api('/api/chase/act', { method: 'POST', body: JSON.stringify(body) }).then(function (j) { if (j && j.msg) say(j.msg); }).catch(function (e) { say(e.message); }).then(function () { window.RCL = 0; load(); });
  };
  var CATS = { quality: 'العمل غير مكتمل أو عاد الخلل', no_show: 'لم يحضر الفني', price: 'خلاف على السعر', behavior: 'سلوك غير لائق', other: 'أخرى' };
  window.rcAct = function (k) {
    var d = RC[RCID]; if (!d) return; var a = (d.acts || []).filter(function (x) { return x.key == k; })[0]; if (!a) return;
    if (a.confirm && window.RCCONF !== k) { window.RCCONF = k; draw(); return; }
    window.RCCONF = null;
    var post = function (body) { api(a.endpoint, { method: 'POST', body: JSON.stringify(body || a.body || {}) }).then(function () { load(); }).catch(function (e) { say(e.message); }); };
    if (a.open == 'af') { api('/api/me/af/' + RCID).then(function (f) { window.RCAF = f; window.RCSCR = 1; draw(); }).catch(function (e) { say(e.message); }); return; }
    if (a.open == 'team') { window.teamHire(Object.assign({ rid: RCID }, a.team || {})); return; }
    if (a.open == 'photo') {
      var HD = (function () { var w = window; try { while (w !== w.parent && w.parent.location.origin === w.location.origin) w = w.parent; } catch (e) {} return w.document; })(); var inp = HD.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.style.display = 'none'; HD.body.appendChild(inp);
      inp.onchange = function () { var f = inp.files && inp.files[0]; inp.remove(); if (!f) return; var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); post({ image: c.toDataURL('image/jpeg', 0.72) }); }; im.src = fr.result; }; fr.readAsDataURL(f); };
      inp.click(); return;
    }
    if (a.open == 'complain') { window.RCCAT = { kind: 'c', cats: CATS }; window.RCSCR = 1; draw(); return; }
    if (a.open == 'wreport') { window.RCCAT = { kind: 'w', cats: d.reportCats || {}, ep: a.endpoint }; draw(); return; }
    if (a.open == 'loc' && a.endpoint) { var g = (typeof GEO == 'function') ? GEO() : navigator.geolocation; var b0 = a.body || {}; if (g) g.getCurrentPosition(function (p) { post(Object.assign({}, b0, { lat: p.coords.latitude, lng: p.coords.longitude })); }, function () { post(b0); }, { timeout: 4000 }); else post(b0); return; }
    if (a.endpoint && !a.open) { post(); return; }
    say('هذا الإجراء يُنفَّذ من صفحة العمل في «الرئيسية»');
  };
  window.rcAfRun = function (i, yes) {
    var f = window.RCAF, o = f && f.now && f.now.options[i]; if (!o) return;
    if (!yes) { window.RCAFC = i; draw(); return; }   // القانون ٩: كل زر قرار يسأل «نعم» داخل الصفحة
    window.RCAFC = -1;
    var body = Object.assign({}, o.body || {});
    if (o.needs == 'worker') { var ws = o.workers || []; if (!ws.length) return say('لا فني متاح'); var k = ws.length == 1 ? 0 : (parseInt(prompt('اختر الفني:\n' + ws.map(function (w, j) { return (j + 1) + ' ' + w.name; }).join('\n'), '1'), 10) || 1) - 1; body.workerId = ws[Math.max(0, Math.min(ws.length - 1, k))].id; }
    if (o.needs == 'amount' && o.suggestAmount) body.amount = o.suggestAmount;   // المبلغ المقترح يظهر في سؤال «نعم» (نافذة prompt لا تعمل في التطبيق)
    else if (o.needs == 'amount' || (o.optionalAmount && !body.amount)) { var n = parseInt(prompt('المبلغ' + (o.max ? ' (حتى ' + o.max + ')' : '') + ':', ''), 10); if (n) body.amount = n; else if (o.needs == 'amount') return; }
    api(o.endpoint, { method: 'POST', body: JSON.stringify(body) }).then(function () { window.RCAF = null; load(); say('تم، وأُبلغ من عليه الدور'); }).catch(function (e) { say(e.message); });
  };
  window.rcPick = function (key) {
    var d = RC[RCID], c = window.RCCAT; window.RCCAT = null; if (!d || !c) return;
    var req = c.kind == 'c' ? api('/api/requests/' + d.complainId + '/complain', { method: 'POST', body: JSON.stringify({ category: key, text: c.cats[key] }) }) : api(c.ep, { method: 'POST', body: JSON.stringify({ category: key, text: c.cats[key] }) });
    req.then(function () { load(); }).catch(function (e) { say(e.message); }); draw();
  };
  window.rcSend = function () {
    var i = document.getElementById('rcTx'), t = i && i.value.trim(); if (!t) return;
    api('/api/me/case/' + RCID + '/msg', { method: 'POST', body: JSON.stringify({ text: t }) }).then(function () { i.value = ''; load(); }).catch(function (e) { say(e.message); });
  };
  var _fv = window.flowView;
  window.flowView = function () {
    if (!window.APP || !RCID) return _fv();
    var d = RC[RCID];
    if (!d) return fsh('الطلب', '<div class=sub style="text-align:center;margin:30px 0">جارٍ التحميل…</div>');
    var body = '', hd = d.header || {};
    body += members(d);
    body += '<div class=sub style="margin:0 0 6px">' + ar(hd.visits || 0) + ' زيارة · ' + ar(hd.techs || 0) + ' فني · اليوم ' + ar(hd.days || 1) + (hd.complaint ? ' · <b style="color:#c62828">' + esc(hd.complaint) + '</b>' : '') + '</div>';
    if (hd.revisit) body += '<div class=c style="border:2px solid #2e9e5b;background:#eefaf2;margin:8px 0"><b>📅 موعد الزيارة الثانية</b><div style="font-size:20px;font-weight:800;margin:4px 0">'+esc(hd.revisit.label)+'</div><div class=sub>الفني نفسه · بلا كلفة عليك</div></div>';
    if (d.turn && d.turn.text) body += '<div class=c style="border-right:5px solid ' + (d.turn.hot ? '#e8a600' : '#2e9e5b') + '"><b>' + esc(d.turn.who || '') + '</b> ' + esc(d.turn.text) + '</div>';
    /* التتبع والوجهة داخل التطبيق على الخريطة (لا زر خرائط خارجي) */
    if (RCH[RCID]) body += chaseCard(RCH[RCID]);
    body += lines(d);
    var CAT = window.RCCAT;
    if (CAT) body += '<div class=c id=rcCatBox style="border:2px solid #c62828;background:#fff5f5;margin:8px 0"><b>⚠️ ما المشكلة؟</b>' + Object.keys(CAT.cats).map(function (k) { return '<div class=opt2 onclick="rcPick(\'' + k + '\')"><span class=ms>flag</span><div><b>' + esc(CAT.cats[k]) + '</b></div></div>'; }).join('') + '<div class="btn line sm" onclick="RCCAT=null;draw()">إلغاء</div></div>';
    var AF = window.RCAF;
    if (AF && AF.now) body += '<div class=c style="border:2px solid #c62828;background:#fff5f5;margin:8px 0"><b>⚠️ ' + esc(AF.title || 'الشكوى') + '</b><div class=sub style="margin:4px 0">' + esc((AF.turn && AF.turn.text) || '') + '</div><div class=sub><b>' + esc(AF.now.who || '') + '</b> يقرّر الآن:</div>' + AF.now.options.map(function (o, j) { if (window.RCAFC === j) return '<div style="border:2px solid #e8a600;background:#fff8e1;border-radius:12px;padding:10px;margin:6px 0"><b style="font-size:14px">' + esc(o.confirm || (o.label + (o.needs == 'amount' && o.suggestAmount ? ' ' + o.suggestAmount + ' ريال' : '') + '؟' + (o.effect ? ' ' + o.effect : ''))) + '</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn style="flex:1;margin:0" onclick="rcAfRun(' + j + ',1)">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="RCAFC=-1;draw()">رجوع</div></div></div>'; return '<div class=opt2 onclick="rcAfRun(' + j + ')"><span class=ms>flag</span><div><b>' + esc(o.label) + '</b><div class=sub>' + esc(o.sub || o.effect || '') + '</div></div></div>'; }).join('') + '<div class="btn line sm" onclick="RCAF=null;draw()">إخفاء</div></div>';
    var f = '';
    var comp = '';
    if ((d.canSend || d.canNote) || (hd && hd.complaint)) comp = '<div class=wacp><div class=wainp><span>🙂</span><input id=rcTx placeholder="اكتب رسالة…" onkeydown="if(event.key==\'Enter\')rcSend()"><span>📎</span></div><div class=wasend onclick="rcSend()"><span class=ms>send</span><em>إرسال</em></div></div>';
    var AC = (d.acts || []), PK = AC.filter(function (a) { return /^rv_pick/.test(a.key); }); AC = AC.filter(function (a) { return !/^rv_pick/.test(a.key); });
    var main = AC.filter(function (a) { return a.kind == 'primary'; })[0] || null, rest = AC.filter(function (a) { return a !== main; });
    var cfA = window.RCCONF && (d.acts || []).filter(function (a) { return a.key == window.RCCONF; })[0];
    if (cfA) f += '<div style="border:2px solid #e8a600;background:#fff8e1;border-radius:12px;padding:10px;margin:4px 0"><b style="font-size:14px">' + esc(cfA.confirm) + '</b><div style="display:flex;gap:8px;margin-top:8px"><div class="btn" style="flex:1;margin:0" onclick="rcAct(\'' + cfA.key + '\')">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="RCCONF=null;draw()">رجوع</div></div></div>';
    else {
    if (PK.length) f += '<div style="font-size:11px;color:#8a7a50;margin:0 4px 3px">اختر الموعد الذي يناسبك (المحل اقترحها بالتنسيق مع الفني)</div>' + PK.map(function (a) { return '<div class="btn" onclick="rcAct(\'' + a.key + '\')">' + esc(a.label) + '</div>'; }).join('');
    if (main) f += '<div style="font-size:11px;color:#8a7a50;margin:0 4px 3px">الإجراء المناسب الآن' + (d.turn && d.turn.hot ? ' · الوقت مناسب للتدخل' : '') + '</div><div class="btn" onclick="rcAct(\'' + main.key + '\')">' + esc(main.label) + '</div>';
    if (rest.length) { if (window.RCMORE) rest.forEach(function (a) { f += '<div class="btn ' + (a.kind == 'danger' ? '' : 'line') + '" ' + (a.kind == 'danger' ? 'style="background:#c62828" ' : '') + 'onclick="RCMORE=0;rcAct(\'' + a.key + '\')">' + esc(a.label) + '</div>'; }); else f += '<div class="btn line" onclick="RCMORE=1;draw()">خيارات أخرى (' + ar(rest.length) + ')</div>'; }
    }
    if (!comp) comp = '<div class=sub style="text-align:center;padding:8px">للقراءة فقط الآن</div>';
    var pn = ((d.people && ['c', 't', 's', 'a', 'm'].map(function (k) { return d.people[k] && d.people[k].name; }).filter(Boolean)) || []).join('، ');
    var CI = { 'سباكة': '🚰', 'كهرباء': '💡', 'مكيفات': '❄️', 'تكييف': '❄️', 'دهان': '🎨', 'نجارة': '🪚' };
    return '<div class="flow wa"><div class=wah><span style="position:relative;display:flex" onclick="FL=0;draw()"><span class=ms>arrow_forward</span><em style="position:absolute;opacity:0;font-size:1px;font-style:normal">رجوع</em></span><div class=waav>' + (CI[d.craft] || '🧰') + '</div><div class=wat><b>' + esc(d.title || 'الطلب') + '</b><small>' + esc(pn || 'العميل، الفني، المحل، المشرف، المالك') + '</small></div></div><div class=wab>' + body + '</div><div class=waf>' + (f ? '<div class=waact>' + f + '</div>' : '') + comp + '</div></div>';
  };
})();

/* أثناء صفحة الطلب: لا تُرسم صفحات الرحلة (trip) فوقها */
(function () { var _tv = window.tripView; window.tripView = function () { if (window.RCON && window.FL == 7) return null; return _tv.apply(this, arguments); }; })();

/* العميل: صفحة الطلب (القروب) بدل قائمة طلباته الشكلية عند فتح طلب حقيقي */
(function () { var _pc = window.pCust; if (!_pc) return; window.pCust = function () { if (window.RCON && window.FL == 7) return window.flowView(); return _pc.apply(this, arguments); }; })();

/* ===== «الطلبات» = قروبات واتساب: صف لكل طلب باسمه وآخر حدث ووقته وما عليك ===== */
(function () {
  var GL = null, GT = null;
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ICON = { سباكة: '🚰', كهرباء: '💡', تكييف: '❄️', دهان: '🎨', نجارة: '🪚', مكيفات: '❄️' };
  var STEP = { open: 'بانتظار العروض', searching: 'نبحث عن فني', waiting: 'مسجّل ونتابعه', assigned: 'تم اختيار الفني', enroute: 'الفني في الطريق', arrived: 'وصل الفني', inspecting: 'الكشف', quoted: 'الفاتورة', working: 'العمل', awaiting_payment: 'الدفع', done: 'منتهٍ', cancelled: 'ملغي' };
  function whenTxt(t) { if (!t) return ''; var d = new Date(t), n = new Date(); var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); return d.toDateString() == n.toDateString() ? hm : d.getDate() + '/' + (d.getMonth() + 1); }
  var GF = 0; function pull() { if (!window.APP || !window.APP.token) return; fetch(APP.api + '/api/me/groups', { headers: { authorization: 'Bearer ' + APP.token } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); }).then(function (j) { GF = 0; var sig = JSON.stringify(j.items || []); if (sig === GT) return; var ae = document.activeElement; if (GL !== null && ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.value) return; GT = sig; GL = j.items || []; window.NCUST = GL.length; window.__GLN = GL.length; window.GRPN = GL.filter(function (g) { return g.needs; }).length; try { window.draw(); } catch (e) {} try { var f = document.getElementById('tf'); if (f && f.contentWindow && f.contentWindow.draw) f.contentWindow.draw(); } catch (e) {} }).catch(function () { GF++; if (GL === null) { if (GF >= 2) { try { window.draw(); } catch (e) {} } if (!window.__grpRT) window.__grpRT = setTimeout(function () { window.__grpRT = 0; pull(); }, 2500); } }); }
  window.__grpRetry = function () { GF = 0; try { window.draw(); } catch (e) {} pull(); };
  setTimeout(function () { pull(); setInterval(pull, 7000); }, 1200);
  window.groupsHtml = function () {
    if (GL === null) return GF >= 2 ? '<div style="text-align:center;margin:40px 16px"><b>تعذّر تحميل الطلبات</b><div class=sub style="margin:6px 0 12px">تحقق من الاتصال. نعيد المحاولة تلقائياً.</div><div class=btn onclick="__grpRetry()">أعد المحاولة</div></div>' : '<div class=sub style="text-align:center;margin-top:40px">جارٍ التحميل…</div>';
    if (!GL.length) return '<div style="text-align:center;margin:40px 16px"><div style="font-size:44px">📭</div><b style="font-size:17px">لا طلبات بعد</b><div class=sub style="margin-top:6px">حين يصل طلب جديد من عميل يظهر هنا قروباً كاملاً فيه العميل والفني والمحل والمشرف. ستصلك نغمة وإشعار.</div></div>';
    return '<div style="margin:0 -4px">' + GL.map(function (g) {
      var ic = ICON[String(g.title).split(' · ')[0]] || '🛠️', hot = g.needs, TN = { red: ['#fde3e1', '#c62828'], orange: ['#ffe9d0', '#d9731a'], yellow: ['#fff3cf', '#c99700'], green: ['#e3f6e8', '#1a9d55'], purple: ['#efe6fb', '#7b4fc2'], blue: ['#fff', '#2c6cd6'], grey: ['#f1f1f1', '#9aa4b2'] }[g.tone || 'blue'] || ['#fff', '#2c6cd6'];
      return '<div class=grow onclick="try{window.parent.' + (/^(done|cancelled|expired)$/.test(g.status) || g.grp || ((window.APP || {}).role !== 'cust' && (window.APP || {}).role !== 'tech') ? 'openReal' : 'openCycle') + '(\'' + esc(g.id) + '\')}catch(e){}" style="display:flex;gap:10px;align-items:center;padding:11px 8px;border-bottom:1px solid #e6e1d8;background:' + TN[0] + ';border-right:6px solid ' + TN[1] + ';cursor:pointer">' +
        '<div style="width:46px;height:46px;border-radius:50%;background:' + (g.complaint ? '#fde3e1' : '#e8edf8') + ';display:flex;align-items:center;justify-content:center;font-size:23px;flex:none">' + ic + '</div>' +
        '<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(g.title) + '</b><span style="font-size:11px;color:' + (hot ? '#1a9d55' : '#889') + ';flex:none">' + whenTxt(g.at) + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:3px"><span style="font-size:13px;color:#667;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (g.complaint ? '⚠ ' : '') + esc(g.last || STEP[g.status] || '') + '</span>' +
        (hot ? '<span style="background:#25d366;color:#fff;border-radius:99px;min-width:20px;height:20px;padding:0 6px;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none">!</span>' : '') + '</div>' +
        '<div style="font-size:11px;margin-top:2px"><b style="color:' + TN[1] + '">' + esc(g.why || '') + '</b> · <span style="color:#8a7a50">' + esc(STEP[g.status] || '') + (g.turn && g.turn.text ? ' · ' + esc(g.turn.who || '') + ': ' + esc(g.turn.text) : '') + '</span></div></div></div>';
    }).join('') + '</div>';
  };
})();

/* واتساب: يفتح القروب على آخر حدث */
(function () { var _d = window.draw; if (!_d) return; window.draw = function () { var r = _d.apply(this, arguments); try { if (window.RCON && window.FL == 7 && window.RCSCR && window.RC_READY()) { var fb = document.querySelector('.wab,.fb'); if (fb) { fb.scrollTop = fb.scrollHeight; window.RCSCR = 0; } } if (window.RCON && window.RCCAT) { var cb = document.getElementById('rcCatBox'); if (cb && cb.scrollIntoView) cb.scrollIntoView({ block: 'center' }); } } catch (e) {} return r; }; })();

/* دليل «الإصبع»: خطوات التوظيف الحقيقية للمحل والفني (جهات الاتصال ← أضف) تُحقن قبل «أرسل الرسالة» */
(function () {
  var _g = window.gcSteps; if (!_g) return;
  var val = function () { var e = document.getElementById('tmN'); return e ? e.value : ''; };
  var MSG = ['اختر من جهات اتصالك من تدعوه', 'يظهر اسمه وجواله، وتضيف غيره إن شئت', 'يُحفظ ويصير في قائمة دعواتك'];
  window.gcSteps = function () {
    var st = _g.apply(this, arguments);
    if (!window.APP || (window.R != 'shop' && window.R != 'tech')) return st;
    st.forEach(function (x) { if (/^غيّر سعراً/.test(x[0])) { var d0 = x[2]; x[1] = ['i', 'gcPlus']; x[2] = function () { try { var d = document.getElementById('tf').contentDocument; if (!d.getElementById('gcPlus')) { var bs = Array.from(d.querySelectorAll('button,[onclick]')).filter(function (e) { return /shopSetPrice\(.*,5,/.test(e.getAttribute('onclick') || ''); }); if (bs[0]) { bs[0].id = 'gcPlus'; window.__gcPx = 0; bs[0].addEventListener('click', function () { window.__gcPx = 1; }); } } } catch (e) {} return !!window.__gcPx || d0(); }; } });
    var at = -1; st.forEach(function (x, i) { if (at < 0 && /أرسل الرسالة/.test(x[0])) at = i; });
    if (at < 0) return st;
    var f = false;
    st.splice(at, 0,
      ['اضغط «اختر من جهات الاتصال»', ['o', '📇 اختر من جهات الاتصال'], function () { var ok = window.TMSTN() > 0 || !!val(); if (ok && val() && !window.__tmv) { var n0 = val(), pe = document.getElementById('tmP'); window.__tmv = [n0, pe ? pe.value : '']; setTimeout(function () { var n = document.getElementById('tmN'), p = document.getElementById('tmP'); if (n && !n.value && window.__tmv) { n.value = window.__tmv[0]; if (p) p.value = window.__tmv[1]; } window.__tmv = null; }, 400); } return ok; }, function () { if (!document.getElementById('tmN') && window.teamOpenAdd) window.teamOpenAdd(); }],
      ['اضغط «أضِف»', ['o', 'أضِف'], function () { if (window.TMSTN() > 0 || val()) { f = true; return false; } return f; }]
    );
    return st;
  };
  var gm = window.GM; if (gm) ['sh', 'tt'].forEach(function (k) { var i = (gm[k] || []).findIndex(function (m) { return /دعوة جاهزة/.test(m); }); if (i > 0) gm[k].splice.apply(gm[k], [i, 0].concat(MSG.slice(0, 2))); });
})();

/* قائمة الأدلة: زر «🧭» يعرض مهام الدور، كل مهمة إصبع يقود خطوة خطوة (بنمط «دليلك») */
(function () {
  var _start = window.gcStart, _tog = window.gcToggle; if (!_start || !_tog) return;
  var flag = function (k) { return function () { return !!window['__gc_' + k]; }; };
  var hook = function (fn, k) { var o = window[fn]; if (o && !o.__gcw) { window[fn] = function () { window['__gc_' + k] = 1; return o.apply(this, arguments); }; window[fn].__gcw = 1; } };
  var G = {
    tree: { t: '👁️ راقب شجرتك وادعم غير المتصل', roles: ['shop', 'tech'],
      st: function () { var nm = (window.NM && NM[0] ? NM[0].split(' (')[0] : '');
        return [
          ['اضغط «فريقي»', ['n', 'فريقي'], function () { return window.TAB == 'team'; }, function () { window.__gc_badge = 0; window.__gc_badge2 = 0; }],
          ['اضغط «شجرة فريقي»', ['o', 'شجرة فريقي'], function () { return window.TV == 'tree'; }],
          ['اضغط اسم أحد فنييك', ['o', nm || 'فني'], function () { return window.TPF >= 0; }],
          ['اضغط وساماً لتمنحه', ['o', 'ملتزم بمواعيده'], function () { hook('prBadge', 'badge'); if (window.__gc_badge) return true; var m = document.getElementById('main'), t = m ? m.innerText : ''; return window.TPF >= 0 && t.indexOf('جارٍ التحميل') < 0 && t.indexOf('🏅') < 0; }],
          ['اضغط «رجوع للشجرة»', ['o', 'رجوع للشجرة'], function () { return window.TPF < 0; }]]; },
      mn: ['فريقك كله في مكان واحد', 'اللون يخبرك: أخضر متصل، رمادي غير متصل', 'ملفه فيه تقييمه وآراء عملائه واتصال وواتساب لتدعمه', 'الوسام يرفع ثقة العملاء به', 'غير المتصل: راسله من الملف ليعود'] }
  };
  G.money = { t: '💰 حصّل مبالغك', roles: ['shop'],
    st: function () { return [
      ['اضغط «المالية»', ['n', 'المالية'], function () { return window.TAB == 'fin' || window.TAB == 'payments'; }],
      ['اضغط «وصلتني» إن وصلك مبلغ', ['o', 'وصلتني'], function () { var e = null; try { e = dmFind('وصلتني'); } catch (x) {} return !e; }]]; },
    mn: ['كل طلب مدفوع فيه حصة لمحلك، والمجموع هنا', 'المالك يصرف حصتك شهرياً، وعند وصولها اضغط «وصلتني». إن لم يصلك شيء فلا تضغط'] };
  var cmpOpen = function () { try { return !!dmFind('شكوى مفتوحة'); } catch (e) { return false; } };
  var curActs = function () { var c = window.__rcCur ? window.__rcCur() : {}; return ((c.d && c.d.acts) || []).map(function (a) { return a.key; }); };
  G.problem = { t: '🛠️ تعامل مع مشكلة في طلب', roles: ['shop'],
    st: function () {
      var open = ['o', 'خيارات أخرى'], since = 0;
      return [
      ['اضغط «الطلبات»', ['n', 'الطلبات'], function () { window.__gc_act = 0; return window.TAB == 'trip' || window.RCON == 1; }],
      ['اضغط الطلب الذي عليه ⚠ «شكوى مفتوحة»', ['o', 'شكوى مفتوحة'], function () {
        if (window.RCON == 1 && window.FL == 7) return curActs().indexOf('af') >= 0;
        if (cmpOpen()) { since = 0; return false; }
        since = since || Date.now();
        if (Date.now() - since > 8000) { since = 0; gcEnd(); window.__bh.say('لا شكوى مفتوحة الآن. عند وصولها تظهر على الطلب بعلامة ⚠'); }
        return false; }],
      ['افتح الحلول', open, function () { try { open[1] = dmFind('اختر الحل') ? 'اختر الحل' : 'خيارات أخرى'; } catch (e) {} return !!window.RCAF; }],
      ['اختر الحل المناسب: إصلاح مجاني، أو فني بديل، أو تعويض', ['o', 'إصلاح مجاني'], function () { hook('rcAfRun', 'act'); hook('rcAct', 'act'); return !!window.__gc_act; }]]; },
    mn: ['طلباتك وشكاواها في مكان واحد', 'الشكوى تظهر عليها علامة، افتحها', 'هنا كل الحلول المتاحة لك', 'اختر ما يناسب. إن سكتّ ٤ ساعات تصعد الشكوى للمشرف'] };
  window.gcGuides = G;
  window.gcStartKey = function (k) {
    var g = G[k]; if (!g) return _start();
    _start(); if (!window.GC) return;
    window.GC.st = g.st(); window.GC.mn = g.mn.slice(); window.GC.i = -1; window.GC.b = window.gcSum ? gcSum() : 0; gcNext(1);
  };
  window.gcToggle = function () {
    if (!window.APP || (window.R != 'shop' && window.R != 'tech')) return _tog.apply(this, arguments);
    if (window.GC) return _tog.apply(this, arguments);
    var o = document.getElementById('gcMenu'); if (o) { o.remove(); return; }
    var d = document.createElement('div'); d.id = 'gcMenu';
    d.style.cssText = 'position:absolute;z-index:80;left:10px;right:10px;top:70px;background:#fff;border-radius:16px;box-shadow:0 8px 30px #0005;padding:12px';
    d.innerHTML = '<b style="display:block;margin-bottom:8px">🧭 ماذا تريد أن تتعلم؟</b><div class=btn id=gcM0 style="margin:6px 0" onclick="document.getElementById(\'gcMenu\').remove();gcStart()">➕ رشّح فنياً من جهات اتصالك</div>' +
      Object.keys(G).filter(function (k) { return G[k].roles.indexOf(window.R) >= 0; }).map(function (k, i) { return '<div class=btn id=gcM' + (i + 1) + ' style="margin:6px 0" onclick="document.getElementById(\'gcMenu\').remove();gcStartKey(\'' + k + '\')">' + G[k].t + '</div>'; }).join('');
    document.getElementById('app').appendChild(d);
  };
})();

/* ===== مرشدك v2 (2026-12-26): إصبع نابض + حلقة حول الزر الحقيقي + جملة صوتية قصيرة لكل خطوة. الإصبع ينتظر ضغطة المستخدم ولا يضغط عنه.
   لا نص يغطي الأزرار: الترجمة صغيرة في الأعلى وتُشغَّل/تُطفأ بـ📝، وإعادة الجملة بـ🔊. الخطوات من guide_v2.json والصوت من voice/guide.json ===== */
(function () {
  if (!window.APP || !window.gcGuides) return;
  var G = window.gcGuides, A = window.APP, say0 = function (m) { try { window.__bh.say(m); } catch (e) {} };
  var LABV = (function () { try { return /\/lab5\//.test((window.top || window).location.pathname); } catch (e) { return false; } })();
  var VM = {}, AU = null, GV = null;
  var ld = function (u, cb) { fetch(u).then(function (r) { return r.json(); }).then(cb).catch(function () {}); };
  ld('voice/guide.json', function (j) { VM = j; });
  var css = document.createElement('style'); css.textContent = '#fg{z-index:10002!important}#gcRing{display:none!important}'; document.head.appendChild(css);
  /* البحث داخل النوافذ المفتوحة فوق التطبيق (الملف الشخصي، المحادثة، القوائم) */
  var _df = window.dmFind;
  window.dmFind = function (spec) {
    var ov = document.getElementById('prSheet') || document.getElementById('dmPg') || document.getElementById('prsPg');
    if (ov && String(spec).indexOf('nav:') !== 0 && spec !== '🔔') {
      var best = null, bl = 1e9, all = ov.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) { var e = all[i]; if (!e.getAttribute('onclick') && !e.onclick) continue; var t = e.innerText || ''; if (t.indexOf(spec) < 0) continue; var r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; if (t.length < bl) { bl = t.length; best = e; } }
      if (best) return best;
    }
    return _df(spec);
  };
  var FL = {};
  var hook = function (fn) { var o = window[fn]; if (typeof o !== 'function' || o.__gv2) return; window[fn] = function () { FL[fn] = 1; return o.apply(this, arguments); }; window[fn].__gv2 = 1; };
  var doneFn = function (spec) {
    var m = String(spec).match(/^(\w+):([\s\S]*)$/), k = m[1], v = m[2];
    var body = function () { var ov = ['prSheet', 'dmPg', 'prsPg'].map(function (i) { return document.getElementById(i); }).filter(Boolean)[0], e = ov || document.getElementById('app'); return e ? e.innerText || '' : ''; };
    if (k === 'tab') return function () { return window.TAB == v; };
    if (k === 'tv') return function () { return window.TV == v; };
    if (k === 'el') return function () { return !!document.getElementById(v); };
    if (k === 'noel') return function () { return !document.getElementById(v); };
    if (k === 'txt') return function () { return body().indexOf(v) >= 0; };
    if (k === 'notxt') return function () { return body().indexOf(v) < 0; };
    if (k === 'sel') return function () { return !!document.querySelector(v); };
    if (k === 'call') { var fns = v.split(','); return function () { fns.forEach(hook); return fns.some(function (f) { return FL[f]; }); }; }
    return function () { return false; };
  };
  var reset = function (spec) { var m = String(spec).match(/^call:([\s\S]*)$/); if (m) m[1].split(',').forEach(function (f) { FL[f] = 0; hook(f); }); };
  var build = function (g) {
    return { t: g.t, roles: g.roles, st: function () { return g.steps.map(function (s) { return [s.say, s.find, doneFn(s.done), function () { reset(s.done); }]; }); }, mn: g.steps.map(function (s) { return s.mn; }) };
  };
  ld('guide_v2.json', function (j) { GV = j; Object.keys(j.tasks).forEach(function (k) { G['v2_' + k] = build(j.tasks[k]); }); delete G.tree; });
  /* الصوت والترجمة */
  var cap = function () { var c = document.getElementById('gcCap'); return c; };
  var subOn = function () { return localStorage.getItem('gcSub') !== '0'; };
  /* صوت المرشد: عنصر صوت واحد يُفتح بأول لمسة (الجوال يمنع التشغيل التلقائي)؛ وإن مُنع يحمرّ زر 🔊 فيضغطه المستخدم ليسمع */
  var ST = window.__gca = { vm: 0, sent: 0, ok: 0, blk: 0, miss: 0 };
  var aud = function () { if (!AU) { AU = new Audio(); AU.preload = 'auto'; } return AU; };
  var hint = function (on) { var p = document.getElementById('gcPill'); if (p && p.firstChild) p.firstChild.style.background = on ? '#d92d20' : '#233d7b'; };
  var unl = function () {
    var f = Object.keys(VM).map(function (k) { return VM[k]; })[0]; if (!f) return;
    ['pointerdown', 'touchend', 'click'].forEach(function (e) { document.removeEventListener(e, unl, true); });
    try { var a = aud(); a.src = 'voice/' + f; a.muted = true; var pr = a.play(); var back = function () { try { a.pause(); } catch (x) {} a.muted = false; }; if (pr && pr.then) pr.then(back).catch(back); else back(); } catch (e) {}
  };
  ['pointerdown', 'touchend', 'click'].forEach(function (e) { document.addEventListener(e, unl, true); });
  var speak = function (text) {
    try {
      ST.vm = Object.keys(VM).length; var f = VM[text]; if (!f) { ST.miss++; return; }
      ST.sent++; var a = aud(); a.pause(); a.muted = false; a.src = 'voice/' + f; var pr = a.play();
      if (pr && pr.then) pr.then(function () { ST.ok++; hint(0); }).catch(function () { ST.blk++; hint(1); });
    } catch (e) { ST.blk++; hint(1); }
  };
  var paintCap = function () {
    var c = document.getElementById('gcCap'), p = document.getElementById('gcPill');
    if (!window.GC) { if (c) c.remove(); if (p) p.remove(); return; }
    if (!p) { p = document.createElement('div'); p.id = 'gcPill'; p.style.cssText = 'position:fixed;left:8px;bottom:84px;z-index:10003;display:flex;gap:6px;direction:ltr'; p.innerHTML = '<span data-l=1 onclick="gcReplay()" style="width:38px;height:38px;border-radius:50%;background:#233d7b;color:#fff;text-align:center;line-height:38px;font-size:18px;box-shadow:0 2px 6px #0005;cursor:pointer">🔊</span><span data-l=1 onclick="gcSubToggle()" style="width:38px;height:38px;border-radius:50%;background:#233d7b;color:#fff;text-align:center;line-height:38px;font-size:18px;box-shadow:0 2px 6px #0005;cursor:pointer">📝</span>'; document.body.appendChild(p); }
    if (!subOn()) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.id = 'gcCap'; c.style.cssText = 'position:fixed;top:58px;left:50%;transform:translateX(-50%);max-width:70%;z-index:10003;background:#233d7bee;color:#fff;border-radius:12px;padding:3px 10px;font-size:11.5px;font-weight:700;text-align:center;direction:rtl;pointer-events:none'; document.body.appendChild(c); }
    var n = window.GC.st.length, d = ''; for (var i = 0; i < n; i++) d += (window.GC.done || i < window.GC.i ? '●' : i == window.GC.i ? '◉' : '○');
    c.innerHTML = '<span style="font-size:8px;letter-spacing:1px;opacity:.8;direction:ltr;unicode-bidi:isolate">' + d + '</span> <bdi>' + (window.GC.t1 || '') + '</bdi>';
  };
  window.gcReplay = function () { if (window.GC && window.GC.t1) speak(window.GC.t1 + '. ' + (window.GC.t2 || '')); };
  window.gcSubToggle = function () { localStorage.setItem('gcSub', subOn() ? '0' : '1'); paintCap(); };
  window.gcHead = function () { var GC = window.GC; if (!GC) return; var k = document.getElementById('gcSk'); if (k) k.style.visibility = GC.done ? 'hidden' : 'visible'; paintCap(); };
  window.gcBubble = function (t, m, fin) {
    var GC = window.GC; if (!GC) return; GC.t1 = t; GC.t2 = m;
    var s = GC.st[GC.i]; if (s && typeof s[3] === 'function') { try { s[3](); } catch (e) {} }
    window.gcHead(); if (fin) { clearTimeout(window.__gcEnd); window.__gcEnd = setTimeout(function () { if (window.GC && window.GC.done) window.gcEnd(); }, 7000); } clearTimeout(window.__gcST); window.__gcST = setTimeout(function () { if (window.GC && window.GC.t1 === t) speak(t + '. ' + (m || '')); }, 150);
  };
  var _end = window.gcEnd; window.gcEnd = function () { try { if (AU) AU.pause(); } catch (e) {} _end.apply(this, arguments); paintCap(); };
  /* قائمة المهام لكل دور (بدل قائمة الفني والمحل القديمة) */
  var _tog = window.gcToggle;
  window.gcToggle = function () {
    if (window.GC && window.GC.done) window.gcEnd();
    if (window.GC) return _tog.apply(this, arguments);
    var ks = Object.keys(G).filter(function (k) { return (G[k].roles || []).indexOf(window.R) >= 0 && /^v2_/.test(k); });
    if (!ks.length) return _tog.apply(this, arguments);
    var o = document.getElementById('gcMenu'); if (o) { o.remove(); return; }
    var others = Object.keys(G).filter(function (k) { return (G[k].roles || []).indexOf(window.R) >= 0 && !/^v2_/.test(k); });
    var d = document.createElement('div'); d.id = 'gcMenu'; d.style.cssText = 'position:absolute;z-index:80;left:10px;right:10px;top:70px;background:#fff;border-radius:16px;box-shadow:0 8px 30px #0005;padding:12px;max-height:70%;overflow:auto';
    d.innerHTML = '<b style="display:block;margin-bottom:4px">🧭 مرشدك</b><div class=sub data-l=1 style="margin-bottom:6px">الإصبع يريك أين تضغط وصوتٌ يشرح. أنت من يضغط.</div>' + ks.concat(others).map(function (k, i) { return '<div class=btn id=gcM' + i + ' style="margin:6px 0" onclick="document.getElementById(\'gcMenu\').remove();gcStartKey(\'' + k + '\')">' + G[k].t + '</div>'; }).join('');
    document.getElementById('app').appendChild(d);
  };
})();

/* ملف العضو في قروب الطلب: آراء العملاء والأوسمة + «مراسلة خاصة» (قرار المالك 2026-12-21) */
(function () {
  var _p = window.rcPerson; if (!_p) return;
  var api = function () { return window.__bh.api.apply(null, arguments); }, say = function () { return window.__bh.say.apply(null, arguments); }, esc = function (x) { return window.__bh.esc(x); };
  var KP = { c: 'c', t: 't.', s: 's', a: 'a', m: 'm' };
  window.rcPerson = function (k) {
    _p(k);
    var cu = window.__rcCur ? window.__rcCur() : {}, d = cu.d, p = d && d.people && d.people[k], o = document.getElementById('prsPg'); if (!p || !o) return;
    var box = o.firstChild, h = '';
    if (k == 't' || k == 's') {
      if ((p.badges || []).length) h += '<div class=c><b>🏅 أوسمته</b><div style="margin-top:8px">' + p.badges.map(function (b) { return '<span style="display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;background:#fff3c4;font-size:13px">' + esc(b) + '</span>'; }).join('') + '</div></div>';
      h += '<div class=c><b>💬 آراء العملاء</b>' + ((p.reviews || []).length ? p.reviews.map(function (r) { return '<div style="border-top:1px solid #eee;padding:8px 0"><div>' + '★'.repeat(Math.max(0, Math.min(5, Math.round(r.rating || 0)))) + ' <small>' + esc(r.customer || '') + '</small></div>' + (r.comment ? '<div>' + esc(r.comment) + '</div>' : '') + (r.reply ? '<div class=sub style="margin-top:4px">↩ رد الفني: ' + esc(r.reply) + '</div>' : '') + '</div>'; }).join('') : '<div class=sub>لا آراء بعد</div>') + '</div>';
    }
    h += '<div class=c><b>📞 الرقم</b><div dir=ltr style="text-align:right;font-size:17px;margin-top:4px">' + (p.phone ? esc(p.phone) : 'غير متاح') + '</div></div>';
    if (k != (d.me || '')) h += '<div class=c id=prMedia><b>🖼️ الوسائط والمراسلة بيننا</b><div class=sub id=prMediaB>جارٍ التحميل…</div></div>';
    if (k != (d.me || '') ) h += '<div class=btn id=prDmBtn style="background:#233d7b;margin:8px 0" onclick="rcDmOpen(\'' + k + '\')">💬 مراسلة خاصة</div>';
    var x = document.createElement('div'); x.innerHTML = h; var tl = box.querySelector('a[href^="tel"]'); if (tl) box.insertBefore(x, tl); else box.appendChild(x);
    if (document.getElementById('prMediaB')) {
      var rid = cu.id, pre = KP[k];
      api('/api/me/case/' + rid + '/dm').then(function (j) {
        var pe = (j.people || []).filter(function (q) { return String(q.party).indexOf(pre) === 0; })[0], mb = document.getElementById('prMediaB'); if (!mb) return;
        if (!pe) { mb.textContent = 'لا مراسلة خاصة بينكما بعد'; return; }
        return api('/api/me/case/' + rid + '/dm/' + encodeURIComponent(pe.party)).then(function (v) {
          var ms = v.msgs || [], ph = ms.filter(function (m) { return m.photo; }), vo = ms.filter(function (m) { return m.voice; }), tx = ms.filter(function (m) { return m.text; });
          var chip = function (a2, b2) { return '<b style="display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;background:#eef0f6;font-size:13px;font-weight:600">' + a2 + ' ' + ar(b2) + '</b>'; };
          mb.className = ''; mb.innerHTML = chip('💬 رسائل', tx.length) + chip('📷 صور', ph.length) + chip('🎤 صوتيات', vo.length) +
            (ph.length ? '<div style="margin-top:6px">' + ph.slice(-4).map(function (m) { return /^(data:|https?:|\/)/.test(String(m.photo)) ? '<img src="' + esc(m.photo) + '" style="width:64px;height:64px;object-fit:cover;border-radius:10px;margin:3px">' : '<span style="display:inline-block;width:64px;height:64px;line-height:64px;text-align:center;border-radius:10px;background:#e6e9f2;margin:3px">📷</span>'; }).join('') + '</div>' : '') +
            (tx.length ? '<div style="margin-top:6px">' + tx.slice(-3).map(function (m) { return '<div style="padding:5px 9px;margin:3px 0;border-radius:10px;background:' + (m.mine ? '#dcf8c6' : '#f1f1f1') + ';font-size:13px">' + esc(m.text) + '</div>'; }).join('') + '</div>' : '<div class=sub style="margin-top:6px">لا رسائل نصية بعد</div>');
        });
      }).catch(function () { var mb = document.getElementById('prMediaB'); if (mb) mb.textContent = 'تعذّر تحميل المراسلة'; });
    }
  };
  window.rcDmOpen = function (k) {
    var id = window.__rcCur && window.__rcCur().id; if (!id) return;
    api('/api/me/case/' + id + '/dm').then(function (j) {
      var pre = KP[k], pe = (j.people || []).filter(function (q) { return String(q.party).indexOf(pre) === 0; })[0];
      if (!pe) { say('لا مراسلة خاصة مع هذا الشخص'); return; }
      if (pe.uid && window.rcChatOpen) window.rcChatOpen(pe.uid, pe.name, pe.role, { order: id }); else window.rcDmShow(pe.party);
    }).catch(function (e) { say(e.message); });
  };
  var DMT = null;
  window.rcDmShow = function (party) {
    var id = window.__rcCur().id, o = document.getElementById('dmPg'); if (o) o.remove(); clearInterval(DMT);
    o = document.createElement('div'); o.id = 'dmPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:' + window.__navBottom() + 'px;z-index:9999;background:#f4f5f9;display:flex;flex-direction:column;direction:rtl';
    o.innerHTML = '<div style="padding:14px;background:#233d7b;color:#fff"><span onclick="clearInterval(window.__dmT);document.getElementById(\'dmPg\').remove()" style="cursor:pointer;font-weight:800">‹ رجوع</span> &nbsp; <b id=dmTt></b><div class=sub id=dmSb style="color:#d6e4ff"></div></div><div id=dmBn style="font-size:12px;background:#fff8e1;padding:8px 12px;color:#665"></div><div id=dmMs style="flex:1;overflow:auto;padding:12px"></div><div style="display:flex;gap:8px;padding:10px;background:#fff"><input id=dmTx placeholder="اكتب رسالة خاصة…" style="flex:1;padding:12px;border:1px solid #cfd5e3;border-radius:12px;font:inherit"><div class=btn id=dmSend style="margin:0;padding:12px 18px">إرسال خاص</div></div>';
    document.body.appendChild(o);
    var draw2 = function (v) {
      document.getElementById('dmTt').textContent = v.title || ''; document.getElementById('dmSb').textContent = v.sub || ''; document.getElementById('dmBn').textContent = v.banner || '';
      var m = document.getElementById('dmMs'), near = m.scrollHeight - m.scrollTop - m.clientHeight < 80;
      m.innerHTML = (v.msgs || []).length ? v.msgs.map(function (x) { return '<div style="display:flex;justify-content:' + (x.mine ? 'flex-start' : 'flex-end') + ';margin:6px 0"><div class=msg style="max-width:78%;padding:9px 12px;border-radius:14px;background:' + (x.mine ? '#dcf8c6' : '#fff') + ';box-shadow:0 1px 2px #0002">' + esc(x.text || (x.photo ? '📷 صورة' : x.voice ? '🎤 رسالة صوتية' : '')) + (x.mine ? '<div style="font-size:11px;color:#778;text-align:left">' + (x.read ? '✓✓' : '✓') + '</div>' : '') + '</div></div>'; }).join('') : '<div class=sub style="text-align:center;margin-top:30px">لا رسائل بعد، اكتب أول رسالة</div>';
      if (near || !window.__dmFirst) { m.scrollTop = m.scrollHeight; window.__dmFirst = 1; }
      var ro = v.readOnly; document.getElementById('dmTx').disabled = !!ro; if (ro) document.getElementById('dmTx').placeholder = (v.level === 'closed' ? 'أُغلقت المشكلة بقرار · لا يلزمك أي إجراء' : (v.banner || 'المراسلة مقفلة'));
    };
    var load2 = function () { api('/api/me/case/' + id + '/dm/' + encodeURIComponent(party)).then(draw2).catch(function (e) { say(e.message); }); };
    window.__dmFirst = 0; load2(); window.__dmT = DMT = setInterval(load2, 5000);
    document.getElementById('dmSend').onclick = function () {
      var i = document.getElementById('dmTx'), t = i.value.trim(); if (!t) return;
      api('/api/me/case/' + id + '/dm/' + encodeURIComponent(party), { method: 'POST', body: JSON.stringify({ text: t }) }).then(function (v) { i.value = ''; window.__dmFirst = 0; draw2(v); }).catch(function (e) { say(e.message); });
    };
  };
})();

/* خط أحمر (المالك 2026-12-22): لا شيء يضغط أو يرسل أو يعتمد بالنيابة عن المستخدم. مشغّل العرض الآلي معطّل في التطبيق الحقيقي، والدليل يشير بالإصبع وينتظر ضغطة المستخدم */
(function () {
  if (!window.APP) return;
  window.dmStart = window.dmRun = window.dmGo = window.dmMenu = function () { try { window.__bh.say('العرض الآلي غير متاح؛ استخدم «دليلك» ليشير لك أين تضغط'); } catch (e) {} };
  window.dmStep = async function () {};
})();

/* ===== دخل المشرف (بطاقة «دخلك» فقط). قائمة «مهامك الآن» حُذفت بأمر المالك 2026-12-22 ===== */
(function () {
  var A = window.APP; if (!A || A.role !== 'sup') return;
  var INC = null;
  function loadInc() { api('/api/me/network').then(function (j) { var n = j && j.supervisor && j.supervisor.income; if (n && JSON.stringify(n) !== JSON.stringify(INC)) { INC = n; paint(); } }).catch(function () {}); }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function due(I) { var d = Math.round(((I.total || 0) - (I.paid || 0)) * 100) / 100; return d > 0 ? 'مستحق لك ' + String(d).replace(/\d/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'[c]; }) + ' ريال' : 'لا مستحقات متبقية'; }
  function arn(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function api(p, o) { o = o || {}; o.headers = { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }; return fetch(A.api + p, o).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); }); }
  function paint() { try { draw(); } catch (e) {} try { var f = document.getElementById('tf'); if (f && f.contentWindow && f.contentWindow.draw) f.contentWindow.draw(); } catch (e) {} }
  window.actHtml = function () { return INC ? '<div class=c style="border-right:5px solid #2e9e5b"><b>💰 دخلك</b><div class=sub>استلمت ' + arn(Math.round((INC.paid || 0) * 100) / 100) + ' ريال · ' + due(INC) + ' · عن ' + arn(INC.orders || 0) + ' طلباً</div></div>' : ''; };
  var _pf = window.pFin;
  window.pFin = function () {
    if (A.role !== 'sup') return _pf.apply(this, arguments);
    var I = INC || { paid: 0, total: 0, orders: 0 }, r = function (x) { return arn(Math.round((x || 0) * 100) / 100); };
    return '<div class=hero style="margin:12px"><small>استلمتَ حصتك</small><b>' + r(I.paid) + ' ريال</b><small>' + due(I) + ' · عن ' + arn(I.orders || 0) + ' طلباً</small></div>' + window.actHtml();
  };
  setTimeout(loadInc, 1800); setInterval(loadInc, 4000);
})();

/* الشريط السفلي لا يختفي: الشاشات الكاملة (محادثة، دورة الطلب) تنتهي فوقه */
window.__navBottom = function () { try { var n = document.getElementById('nav'); if (!n) return 0; var r = n.getBoundingClientRect(); return Math.max(0, Math.round(innerHeight - r.top)); } catch (e) { return 0; } };
/* ===== الرسائل الحقيقية (2026-12-22، بلاغ المالك: «المراسلة على الخاص من تبويب الرسائل لا ترسل»):
   كان فتح محادثة من تبويب «الرسائل» يعرض نموذجاً ثابتاً بخانة كتابة مرسومة وأزرار ردود سريعة لا تُرسل شيئاً.
   الآن: الخاص يفتح شاشة المراسلة الحقيقية، والطلب يفتح قروبه، و«راسلنا» تفتح محادثة الدعم الحقيقية ===== */
(function () {
  if (!window.APP) return;
  var api = function () { return window.__bh.api.apply(null, arguments); }, say = function () { return window.__bh.say.apply(null, arguments); }, esc = function (x) { return window.__bh.esc(x); };
  var CT = null, PHC = null;
  function hm(t) { if (!t) return ''; var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function chatShow(cfg) {
    var o = document.getElementById('dmPg'); if (o) o.remove(); clearInterval(window.__dmT); clearInterval(CT); window.__sumOpen = undefined;
    o = document.createElement('div'); o.id = 'dmPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:' + window.__navBottom() + 'px;z-index:9999;background:#f4f5f9;display:flex;flex-direction:column;direction:rtl';
    o.innerHTML = '<div class=wah><span id=dmBk onclick="void 0" style="display:flex;align-items:center;cursor:pointer;position:relative"><span class=ms>arrow_forward</span><em style="position:absolute;opacity:0;font-size:1px;font-style:normal">رجوع</em></span><div class=waav id=dmAv>؟</div><div class=wat><b id=dmTt></b><small id=dmSb></small></div></div><div id=dmBn style="font-size:11.5px;background:#fff5c4;padding:6px 12px;color:#54656f;text-align:center"></div><div id=dmMs class=wab></div><div id=dmBox></div><div id=dmEmo style="display:none;background:#fff;border-top:1px solid #e4e7ee;padding:6px;text-align:center;font-size:24px;line-height:1.5"></div><div class=waf><div class=wacp><div class=wainp><span id=dmEm data-l=1 style="cursor:pointer">🙂</span><input id=dmTx placeholder="' + esc(cfg.ph || 'اكتب رسالة…') + '"><span id=dmClip data-l=1 style="cursor:pointer">📎</span></div><div class=wasend id=dmSend onclick="void 0"><span class=ms>send</span><em>' + esc(cfg.btn || 'إرسال') + '</em></div></div></div>';
    document.body.appendChild(o);
    document.getElementById('dmBk').onclick = function () { clearInterval(CT); o.remove(); };
    var setHead = function (t, sb, bn) { document.getElementById('dmTt').textContent = t || ''; document.getElementById('dmSb').textContent = sb || ''; document.getElementById('dmBn').textContent = bn || ''; document.getElementById('dmBn').style.display = bn ? '' : 'none'; document.getElementById('dmAv').textContent = String(t || '؟').charAt(0); };
    setHead(cfg.title, cfg.sub, cfg.banner);
    var first = 1;
    var draw = function (v) {
      var m = document.getElementById('dmMs'); if (!m) return; if (v.title) setHead(v.title, v.sub, v.banner);
      var near = m.scrollHeight - m.scrollTop - m.clientHeight < 80, W = window.__wa, last = '', h = '', sumH = '';
      (v.msgs || []).forEach(function (x) {
        if (x.at && W) { var dd = W.day(x.at); if (dd !== last) { last = dd; h += '<div class=wdt>' + dd + '</div>'; } }
        if (x.sys && /^📋/.test(x.text || '')) { var ln = String(x.text).split('\n'); if (window.__sumOpen === undefined) window.__sumOpen = !!v.mine; sumH = '<div style="position:sticky;top:0;z-index:3;max-height:36vh;overflow:auto;background:#fff5c4;border-radius:10px;padding:6px 10px;margin:0 0 6px;box-shadow:0 1px 3px #0003;font-size:12.5px;white-space:pre-wrap;text-align:right"><div style="font-weight:800;cursor:pointer" onclick="window.__sumOpen=!window.__sumOpen;this.nextSibling.style.display=window.__sumOpen?\'block\':\'none\'">' + esc(ln[0]) + ' ▾</div><div style="display:' + (window.__sumOpen ? 'block' : 'none') + '">' + esc(ln.slice(1).join('\n')) + '</div></div>'; return; }
        if (x.sys) { h += '<div class="wsy msg" style="white-space:pre-wrap;text-align:right;max-width:94%">' + esc(x.text) + '</div>'; return; }
        var tick = x.mine ? '<i class="' + (x.read ? 'rd' : '') + '">' + (x.read ? '✓✓' : '✓') + '</i>' : '';
        h += '<div class="wb msg ' + (x.mine ? 'me' : 'ot') + '" style="white-space:pre-wrap">' + (x.tag ? '<b style="display:block;font-size:10.5px;color:#8a5cf6;margin-bottom:2px">📋 ' + esc(x.tag) + '</b>' : '') + (x.who && !x.mine && !cfg.photoUrl ? '<b style="display:block;font-size:11px;color:#1f6feb;margin-bottom:2px">' + esc(x.who) + '</b>' : '') + (x.photo && cfg.photoUrl ? '<img data-ph="' + esc(cfg.photoUrl(x.photo)) + '" style="display:block;max-width:100%;width:210px;border-radius:10px;margin-bottom:4px;background:#ddd;min-height:60px">' : '') + esc(x.text || (x.photo && !cfg.photoUrl ? '📷 صورة' : x.voice ? '🎤 رسالة صوتية' : '')) + '<span class=wt>' + tick + (W && x.at ? W.hm(x.at) : '') + '</span></div>';
      });
      m.innerHTML = sumH + (h || (sumH ? '' : '<div class="wsy msg">لا رسائل بعد. اكتب أول رسالة</div>'));
      m.querySelectorAll('img[data-ph]').forEach(function (im) { var u = im.getAttribute('data-ph'); PHC = window.__phc = window.__phc || {}; if (PHC[u]) { im.src = PHC[u]; return; } fetch(window.APP.api + u, { headers: { authorization: 'Bearer ' + window.APP.token } }).then(function (r) { return r.blob(); }).then(function (b) { PHC[u] = URL.createObjectURL(b); im.src = PHC[u]; }).catch(function () {}); });
      if (near || first) { m.scrollTop = m.scrollHeight; first = 0; }
      var tx = document.getElementById('dmTx'); if (tx && v.readOnly) { tx.disabled = true; tx.placeholder = (v.level === 'closed' ? 'أُغلقت المشكلة بقرار · لا يلزمك أي إجراء' : (v.banner || 'المراسلة مقفلة')); }
      BOX = v.box || []; drawBox();
    };
    var BOX = [], ASKB = -1, BBUSY = 0;
    var drawBox = function () {
      var b = document.getElementById('dmBox'); if (!b) return;
      if (!BOX.length) { b.innerHTML = ''; return; }
      var h = '<div style="padding:6px 10px;background:#fff;border-top:1px solid #e4e7ee"><div style="font-size:11.5px;color:#54656f;margin-bottom:4px">قرارك</div>';
      BOX.forEach(function (a, i) {
        if (ASKB === i) h += '<div style="border:2px solid #e8a600;background:#fff8e1;border-radius:12px;padding:8px;margin:4px 0"><b style="font-size:13px">' + esc(a.confirm || a.label) + '</b><div style="display:flex;gap:8px;margin-top:8px"><div class="btn" style="flex:1;margin:0" onclick="__dmBoxGo(' + i + ',1)">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="__dmBoxAsk(-1)">رجوع</div></div></div>';
        else h += '<div class="btn' + (i ? ' line' : '') + '" style="margin:4px 0" onclick="__dmBoxAsk(' + i + ')">' + esc(a.label) + '</div>';
      });
      b.innerHTML = h + '</div>';
    };
        window.__dmBoxAsk = function (i) { var a = BOX[i];
      if (a && a.photo) {
        var HD = (function () { var w = window; try { while (w !== w.parent && w.parent.location.origin === w.location.origin) w = w.parent; } catch (e) {} return w.document; })(); var inp = HD.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.style.display = 'none'; HD.body.appendChild(inp);
        inp.onchange = function () { var f = inp.files && inp.files[0]; inp.remove(); if (!f) return; var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); a.body = { image: c.toDataURL('image/jpeg', 0.72) }; window.__dmBoxGo(i, 1); }; im.src = fr.result; }; fr.readAsDataURL(f); };
        inp.click(); return;
      } if (i >= 0 && a && a.needsText) { var tx = document.getElementById('dmTx'); if (!tx || !tx.value.trim()) { say('اكتب قرارك في الخانة أولاً'); return; } } ASKB = i; drawBox(); };
    window.__dmBoxGo = function (i, ok) {
      var a = BOX[i]; if (!a || BBUSY) return; var tx = document.getElementById('dmTx'), t = tx ? tx.value.trim() : '';
      if (a.needsText && !t) { say('اكتب قرارك في الخانة أولاً'); ASKB = -1; drawBox(); return; }
      BBUSY = 1; ASKB = -1;
      (cfg.box ? cfg.box(a, t) : Promise.reject(new Error('غير متاح'))).then(function (r) { BBUSY = 0; if (tx && a.needsText) tx.value = ''; say(a.done || 'تم'); first = 1; load(); }).catch(function (e) { BBUSY = 0; say(e.message || 'تعذّر'); drawBox(); });
    };
    var load = function () { cfg.load().then(draw).catch(function (e) { say(e.message); }); };
    load(); CT = setInterval(load, 5000);
    var go = function () {
      var i = document.getElementById('dmTx'), t = i.value.trim(); if (!t) return;
      var b = document.getElementById('dmSend'); b.style.opacity = '.5';
      cfg.send(t).then(function () { i.value = ''; first = 1; try { var em0 = document.getElementById('dmEmo'); if (em0) em0.style.display = 'none'; } catch (e) {} load(); })   // بعد الإرسال تُغلق لوحة الإيموجي.catch(function (e) { say(e.message || 'تعذّر الإرسال'); }).then(function () { b.style.opacity = ''; });
    };
    document.getElementById('dmSend').onclick = go;
    document.getElementById('dmTx').onkeydown = function (e) { if (e.key === 'Enter') go(); };
    var EM = '😀 😂 😍 🙏 👍 👌 ❤️ 🌹 😊 🤝 😅 😢 😡 👏 🔧 🚰 ⚡ ✅ ⏰ 📍 🚗 💰 🙌 😉'.split(' '), emo = document.getElementById('dmEmo');
    emo.innerHTML = EM.map(function (e) { return '<span data-l=1 style="display:inline-block;padding:2px 6px;cursor:pointer" onclick="__dmEmo(\'' + e + '\')">' + e + '</span>'; }).join('');
    document.getElementById('dmEm').onclick = function () { emo.style.display = emo.style.display === 'none' ? 'block' : 'none'; };
    window.__dmEmo = function (e) { var i = document.getElementById('dmTx'); if (!i || i.disabled) return; i.value += e; i.focus(); };
    document.getElementById('dmClip').onclick = function () {
      if (!cfg.sendPhoto) { say('الصور غير متاحة في هذه المحادثة'); return; }
      var HD = (function () { var w = window; try { while (w !== w.parent && w.parent.location.origin === w.location.origin) w = w.parent; } catch (e) {} return w.document; })(); var inp = HD.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none'; HD.body.appendChild(inp);
      inp.onchange = function () { var f = inp.files && inp.files[0]; inp.remove(); if (!f) return; var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cfg.sendPhoto(c.toDataURL('image/jpeg', 0.72)).then(function () { first = 1; load(); }).catch(function (e) { say(e.message || 'تعذّر إرسال الصورة'); }); }; im.src = fr.result; }; fr.readAsDataURL(f); };
      inp.click();
    };
  }
  /* محادثة خاصة واحدة لكل شخصين: كل رسائلهما (الفريق وكل طلب) في صفحة واحدة بتصميم محادثة الطلب */
  window.rcChatOpen = function (uid, name, sub, ctx) {
    ctx = ctx || {}; var base = '/api/me/chat/' + encodeURIComponent(uid);
    chatShow({ title: name || '', sub: sub || '', banner: '', ph: 'اكتب رسالة خاصة…', btn: 'إرسال خاص',
      load: function () { return api(base + (ctx.order ? '?order=' + encodeURIComponent(ctx.order) : '')); },
      send: function (t) { return api(base, { method: 'POST', body: JSON.stringify({ text: t, order: ctx.order || '' }) }); },
      sendPhoto: function (u) { return api(base, { method: 'POST', body: JSON.stringify({ photo: u, order: ctx.order || '' }) }); },
      photoUrl: function (n) { return base + '/file/' + encodeURIComponent(n); } });
  };
  window.rcChatShow = chatShow;
  window.rcDmShow = function (party) {
    var id = window.__rcCur().id, base = '/api/me/case/' + id + '/dm/' + encodeURIComponent(party);
    chatShow({ title: '', sub: '', banner: '', ph: 'اكتب رسالة خاصة…', btn: 'إرسال خاص',
      load: function () { return api(base); }, send: function (t) { return api(base, { method: 'POST', body: JSON.stringify({ text: t }) }); },
      sendPhoto: function (ph) { return api(base, { method: 'POST', body: JSON.stringify({ photo: ph }) }); },
      photoUrl: function (n) { return '/api/me/case/' + id + '/file/' + encodeURIComponent(n); } });
  };
  function openThread(it) {
    var k = it.kind;
    if (k === 'dm') {
      var base = '/api/me/case/' + it.requestId + '/dm/' + encodeURIComponent(it.party);
      return chatShow({ title: it.title, sub: it.tag || 'محادثة خاصة', banner: 'محادثة خاصة بينكما فقط. إن فُتحت شكوى على هذا الطلب يطّلع عليها من يقرر فيها.', ph: 'اكتب رسالة خاصة…', btn: 'إرسال خاص',
        load: function () { return api(base); }, send: function (t) { return api(base, { method: 'POST', body: JSON.stringify({ text: t }) }); },
        sendPhoto: function (ph) { return api(base, { method: 'POST', body: JSON.stringify({ photo: ph }) }); },
        photoUrl: function (n) { return '/api/me/case/' + it.requestId + '/file/' + encodeURIComponent(n); } });
    }
    if (k === 'person') return window.rcChatOpen(it.uid, it.title, it.tag);
    if (k === 'request') return window.openReal(it.requestId);
    if (k === 'support') {
      return chatShow({ title: 'راسلنا', sub: 'فريق الدعم يرد عليك هنا', banner: '', ph: 'اكتب رسالتك للدعم…',
        load: function () { return api('/api/support').then(function (j) { return { msgs: (j.messages || []).map(function (m) { return { mine: m.from === 'user', text: m.text, photo: m.photo, at: m.at }; }) }; }); },
        send: function (t) { return api('/api/support', { method: 'POST', body: JSON.stringify({ text: t }) }); },
        sendPhoto: function (u) { return api('/api/support', { method: 'POST', body: JSON.stringify({ photo: u }) }); },
        photoUrl: function (n) { return '/api/support/file/' + encodeURIComponent(n); } });
    }
    if (k === 'support-user') {
      var u = encodeURIComponent(it.userId);
      return chatShow({ title: it.title, sub: 'راسلنا · ردّك يصله إشعاراً', banner: '', ph: 'اكتب ردّك…',
        load: function () { return api('/api/admin/support/' + u).then(function (j) { return { msgs: (j.messages || []).map(function (m) { return { mine: m.from !== 'user', text: m.text, photo: m.photo, at: m.at }; }) }; }); },
        send: function (t) { return api('/api/admin/support/' + u, { method: 'POST', body: JSON.stringify({ text: t }) }); },
        sendPhoto: function (ph) { return api('/api/admin/support/' + u, { method: 'POST', body: JSON.stringify({ photo: ph }) }); },
        photoUrl: function (n) { return '/api/admin/support/' + u + '/file/' + encodeURIComponent(n); } });
    }
    say('لا يمكن فتح هذه المحادثة');
  }
  window.rcOpenThread = openThread;
  // قائمة الرسائل: المحادثات الخاصة تظهر بجانب محادثة الطلب بدل أن تبقى مخفية داخلها
  var _load = function () { api('/api/me/inbox').then(function (j) {
    var AVk = { dm: '💬', request: '🧰', support: '🎧', 'support-user': '🎧' };
    TH.length = 0;
    (j.items || []).forEach(function (it) {
      TH.push({ id: String(it.key), av: AVk[it.kind] || '👤', n: it.title || '', l: it.sub || '', t: hm(it.at), u: it.unread || 0, pin: it.pinned ? 1 : 0, m: [['o', it.sub || '']], sub: '', real: it });
    });
    (j.persons || []).forEach(function (x) { TH.push({ id: String(x.key), av: '💬', n: x.title + ' · ' + (x.tag || ''), l: x.sub || '', t: hm(x.at), u: x.unread || 0, pin: 0, m: [['o', x.sub || '']], sub: '', real: x }); });
    if (window.TAB === 'msg') try { window.draw(); } catch (e) {}
  }).catch(function () {}); };
  setTimeout(_load, 2500); setInterval(_load, 20000);
  // فتح الصف = فتح المحادثة الحقيقية (لا النموذج الثابت)
  var _pm = window.pMsgs;
  if (typeof _pm === 'function') window.pMsgs = function () {
    try { if (window.MV2) { var x = window.TH.filter(function (y) { return y.id == window.MV2; })[0]; if (x && x.real) { window.MV2 = null; openThread(x.real); } } } catch (e) {}
    return _pm.apply(this, arguments);
  };
})();

/* ===== دورة الطلب لمن يتابعها (محل/مشرف/مالك): مراحل الطلب والفني والوقت المتوقع ومراسلة خاصة. القروب مرجع يُفتح عند المشكلة أو للتاريخ ===== */
(function () {
  if (!window.APP) return;
  var api = function () { return window.__bh.api.apply(null, arguments); }, esc = function (x) { return window.__bh.esc(x); }, ar = function (n) { return window.__bh.ar(n); };
  var STEPS = ['بحث عن فني', 'اختيار الفني', 'في الطريق', 'وصل وفحص', 'عمل وفاتورة', 'دفع', 'تقييم'];
  var IDX = { scheduled: 1, open: 0, searching: 0, waiting: 0, assigned: 1, enroute: 2, arrived: 3, inspecting: 3, quoted: 4, working: 4, awaiting_payment: 5, done: 6 };
  var CT = null, CUR = null;
  function stop() { clearInterval(CT); var o = document.getElementById('cyPg'); if (o) o.remove(); CUR = null; }
  function paint(d) {
    var o = document.getElementById('cyPg'); if (!o) return;
    var tr = d.track || {}, i = IDX[tr.status] != null ? IDX[tr.status] : 0, hd = d.header || {};
    var st = STEPS.map(function (n, k) {
      var on = k <= i, cur = k === i;
      return '<div style="display:flex;gap:10px;align-items:center;margin:9px 0"><span style="width:26px;height:26px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:13px;font-weight:800;background:' + (on ? '#2e9e5b' : '#e3e6ee') + ';color:' + (on ? '#fff' : '#889') + '">' + (on && !cur ? '✓' : k + 1) + '</span><span style="font-size:15px;' + (cur ? 'font-weight:800;color:#233d7b' : on ? '' : 'color:#99a') + '">' + n + '</span></div>';
    }).join('');
    var tech = tr.tech ? '<div class=c><b>🧑‍🔧 ' + esc(tr.tech) + '</b>' + (tr.min && /^(assigned|enroute)$/.test(tr.status) ? '<div style="margin-top:6px;font-size:16px;font-weight:800;color:#1f6feb">🚗 يصل خلال ' + ar(tr.min) + ' دقيقة · ' + String(ar(tr.km)).replace('.', '٫') + ' كم</div>' : '') + '</div>' : '';
    var pe = d.people || {}, ks = ['c', 't', 's', 'a', 'm'].filter(function (k) { return pe[k] && k !== d.role; });
    var dms = ks.map(function (k) { return '<div class="btn line" style="margin:5px 0" onclick="cyDm(\'' + k + '\')">✉️ مراسلة خاصة · ' + esc(pe[k].role || pe[k].name) + '</div>'; }).join('');
    window.__cyActs = d.acts || [];
    var rvH = '';
    o.innerHTML = '<div style="background:#233d7b;color:#fff;padding:14px 12px;display:flex;align-items:center;gap:10px"><span id=cyBk style="position:relative;cursor:pointer;display:flex"><span class=ms>arrow_forward</span><em style="position:absolute;opacity:0;font-size:1px;font-style:normal">رجوع</em></span><b style="flex:1;font-size:18px">' + esc(d.title || 'الطلب') + '</b></div>' +
      '<div style="flex:1;overflow:auto;padding:12px 14px">' + rvH + tech + '<div class=c><b>مراحل الطلب</b>' + st + '</div>' +
      (hd.complaint ? '<div class=c style="border:2px solid #c62828;background:#fff5f5"><b>⚠️ ' + esc(hd.complaint) + '</b></div>' : '') + '<div class=sub style="margin:10px 4px 2px">رسائل خاصة داخل هذا الطلب</div>' + dms + '</div>' +
      '<div style="padding:8px 12px 12px;background:#fff;border-top:1px solid #e6e8ee"><div class="btn line" style="margin:0 0 6px" onclick="cyGroup()">🧾 سجل الطلب (القروب)</div><div class="btn" style="margin:0;background:#c62828" onclick="cyGroup()">⚠️ مشكلة أو تصعيد</div></div>';
    document.getElementById('cyBk').onclick = stop;
  }
  function load() { if (!CUR) return; api('/api/me/case/' + CUR.id).then(function (d) { CUR.d = d; paint(d); }).catch(function () {}); }
  window.openCycle = function (id) {
    stop(); CUR = { id: String(id), d: null };
    var o = document.createElement('div'); o.id = 'cyPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:' + window.__navBottom() + 'px;z-index:9990;background:#f4f5f9;display:flex;flex-direction:column;direction:rtl';
    o.innerHTML = '<div class=sub style="text-align:center;margin:60px 0">جارٍ التحميل…</div>'; document.body.appendChild(o);
    load(); CT = setInterval(load, 6000);
  };
  window.cyRepaint = function () { if (CUR && CUR.d) paint(CUR.d); };
  window.cyRv = function (k) { window.__cyRvK = k; window.cyRepaint(); };
  window.cyRvGo = function () {
    var a = (window.__cyActs || []).filter(function (x) { return x.key == window.__cyRvK; })[0]; window.__cyRvK = null; if (!a) return;
    api(a.endpoint, { method: 'POST', body: JSON.stringify(a.body || {}) }).then(function () { load(); }).catch(function (e) { window.__bh.say(e.message); load(); });
  };
  window.__cyStop = function () { clearInterval(CT); CUR = null; };
  window.cyGroup = function () { var id = CUR && CUR.id; stop(); if (id) window.openReal(id); };
  window.cyDm = function (k) {
    if (!CUR) return; var id = CUR.id, pre = { c: 'c', t: 't.', s: 's', a: 'a', m: 'm' }[k];
    api('/api/me/case/' + id + '/dm').then(function (j) {
      var pe = (j.people || []).filter(function (q) { return String(q.party).indexOf(pre) === 0; })[0]; if (!pe) { window.__bh.say('لا مراسلة خاصة مع هذا الشخص'); return; }
      if (pe.uid && window.rcChatOpen) { window.rcChatOpen(pe.uid, pe.name, pe.role, { order: id }); return; }
      var base = '/api/me/case/' + id + '/dm/' + encodeURIComponent(pe.party);
      window.rcChatShow({ title: '', sub: '', banner: '', ph: 'اكتب رسالة خاصة…', btn: 'إرسال خاص', load: function () { return api(base); }, send: function (t) { return api(base, { method: 'POST', body: JSON.stringify({ text: t }) }); } });
    }).catch(function (e) { window.__bh.say(e.message); });
  };
})();

/* ===== حفظ موضع التمرير عند إعادة الرسم (بلاغ المالك 2026-12-22: الشات والطلبات يقفزان للأعلى أثناء التمرير للأسفل)
   كل تحديث دوري كان يعيد بناء الصفحة فيرجع التمرير للصفر. الآن يُحفظ موضع كل منطقة تمرير ويُستعاد إن بقيت الشاشة نفسها ===== */
(function () {
  if (window.__scrFix || typeof window.draw !== 'function') return; window.__scrFix = 1;
  function key(e) { return (e.id || '') + '.' + (e.className && e.className.baseVal === undefined ? String(e.className) : '') + '.' + e.tagName; }
  function snap() {
    var o = {}, all = document.querySelectorAll('body *');
    for (var i = 0; i < all.length; i++) {
      var e = all[i]; if (e.scrollTop > 0 && e.scrollHeight > e.clientHeight) { var k = key(e), n = 0; while (o[k + '#' + n] != null) n++; o[k + '#' + n] = e.scrollTop; }
    }
    return o;
  }
  function back(o) {
    var all = document.querySelectorAll('body *'), seen = {};
    for (var i = 0; i < all.length; i++) {
      var e = all[i], k = key(e); var n = seen[k] || 0; seen[k] = n + 1;
      var v = o[k + '#' + n]; if (v != null && e.scrollHeight > e.clientHeight) e.scrollTop = v;
    }
  }
  var _d = window.draw;
  window.draw = function () {
    var sk = [window.TAB, window.FL, window.RCID || '', window.S && window.S.pc || ''].join('|'), same = window.__scrKey === sk, o = same && !window.RCSCR ? snap() : null;
    var r = _d.apply(this, arguments); window.__scrKey = sk;
    if (o) back(o);
    return r;
  };
})();

/* ضغط تبويب في الشريط السفلي يغلق شاشات الدورة والمحادثة المفتوحة فوق التطبيق (الشريط ظاهر دائماً، فيجب أن يعمل) */
document.addEventListener('click', function (e) {
  try {
    if (!e.target.closest || !e.target.closest('#nav')) return;
    ['cyPg', 'dmPg', 'prsPg'].forEach(function (id) { var o = document.getElementById(id); if (o) o.remove(); });
    if (typeof window.__cyStop === 'function') window.__cyStop();
  } catch (x) {}
}, true);

/* ===== المالك: «صرف حصص الشهر» في المالية. ضغطتان: الأولى تعرض التأكيد، الثانية تسجّل (لا شيء يُنفَّذ بلا ضغطة المالك) ===== */
(function () {
  var A = window.APP; if (!A || A.role !== 'own' || typeof window.pFinOwn !== 'function') return;
  var ASK = 0, BUSY = 0;
  function say(t) { try { window.__bh.say(t); } catch (e) {} }
  window.ownPayAsk = function (v) { ASK = v; window.draw(); };
  window.ownPayGo = function () {
    if (BUSY) return; BUSY = 1;
    fetch(A.api + '/api/admin/payouts/settle', { method: 'POST', headers: { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'تعذّر'); return j; }); })
      .then(function (j) { BUSY = 0; ASK = 0; say('سُجّل صرف ' + j.entries + ' حصة (' + j.sum + ' ريال)'); window.draw(); })
      .catch(function (e) { BUSY = 0; ASK = 0; say(e.message); window.draw(); });
  };
  var PW = [], PBUSY = 0, PASKW = null;
  function pullPW() { fetch(A.api + '/api/admin/finance', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) { var l = j.pendingPayments || [], k = l.map(function (x) { return x.id; }).join(','); if (k !== PW.map(function (x) { return x.id; }).join(',')) { PW = l; window.draw(); } }).catch(function () {}); }
  setInterval(pullPW, 5000); pullPW();
  window.ownPayW = function (id, v) {
    if (PBUSY) return; PBUSY = 1;
    fetch(A.api + '/api/admin/payments/' + id + '/' + v, { method: 'POST', headers: { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }, body: v === 'reject' ? JSON.stringify({ note: 'لم يصل المبلغ إلى الحساب' }) : '{}' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'تعذّر'); }); })
      .then(function () { PBUSY = 0; PASKW = null; say(v === 'confirm' ? 'تأكدت الحوالة وأُبلغ الفني' : 'رُفضت الحوالة'); pullPW(); })
      .catch(function (e) { PBUSY = 0; say(e.message); });
  };
  window.ownPayWAsk = function (id, v) { PASKW = id ? { id: id, v: v } : null; window.draw(); };
  function pwCards() {
    return PW.map(function (x) {
      if (PASKW && PASKW.id === x.id) return '<div class=c style="border:2px solid #e8a600;background:#fff8e1"><b>' + (PASKW.v === 'confirm' ? 'تأكيد وصول الحوالة' : 'رفض الحوالة') + '</b><div class=sub style="margin:6px 0">' + (PASKW.v === 'confirm' ? 'تأكدتَ أن المبلغ وصل لحسابك.' : 'يُبلَّغ الفني ليرفع إيصالاً صحيحاً.') + '</div><div style="display:flex;gap:8px"><div class="btn" style="flex:1;margin:0" onclick="ownPayW(\'' + x.id + '\',\'' + PASKW.v + '\')">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="ownPayWAsk(0)">رجوع</div></div></div>';
      return '<div class=c style="border:2px solid #1f6feb"><b>حوالة ' + (x.amount || '') + ' ريال من ' + window.__bh.esc(x.worker || 'فني') + '</b><div class=sub style="margin:4px 0 8px">' + window.__bh.esc(x.ref || '') + ' · تأكد من وصولها لحسابك البنكي</div><div style="display:flex;gap:8px"><div class="btn" style="flex:1;margin:0" onclick="ownPayWAsk(\'' + x.id + '\',\'confirm\')">وصل المبلغ، أكّده</div><div class="btn line" style="flex:1;margin:0" onclick="ownPayWAsk(\'' + x.id + '\',\'reject\')">لم يصل</div></div></div>';
    }).join('');
  }
  var _f = window.pFinOwn;
  window.pFinOwn = function () {
    var c = pwCards() + (ASK
      ? '<div class=c style="border:2px solid #e8a600;background:#fff8e1"><b>تأكيد صرف حصص الشهر</b><div class=sub style="margin:6px 0">لا يحوّل التطبيق مالاً. اضغط «سجّلتُ التحويل» بعد أن تحوّل حصص المحلات والمشرفين من بنكك، فيُسجَّل الصرف ويصلهم إشعار «هل وصلت؟».</div><div style="display:flex;gap:8px"><div class="btn" style="flex:1;margin:0" onclick="ownPayGo()">سجّلتُ التحويل</div><div class="btn line" style="flex:1;margin:0" onclick="ownPayAsk(0)">إلغاء</div></div></div>'
      : '<div class=c><b>💸 صرف حصص الشهر</b><div class=sub style="margin:4px 0 8px">حصص المحلات والمشرفين عن الشهر الماضي</div><div class="btn" style="margin:0" onclick="ownPayAsk(1)">اصرف حصص الشهر</div></div>');
    return c + _f.apply(this, arguments);
  };
})();



/* ===== المالك: تحصيل الشهر من المحلات (المحل يحصّل عمولة كل طلب من فنيّه ويحوّل للمالك شهرياً) ===== */
(function () {
  var A = window.APP; if (!A || A.role !== 'own' || typeof window.pFinOwn !== 'function') return;
  var SO = [], ASKP = null, BZ = 0;
  function say(t) { try { window.__bh.say(t); } catch (e) {} }
  function pull() { fetch(A.api + '/api/admin/shop-owes', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) { var l = j.items || []; if (JSON.stringify(l) !== JSON.stringify(SO) && !ASKP) { SO = l; window.draw(); } }).catch(function () {}); }
  setInterval(pull, 5000); pull();
  window.ownRemitAsk = function (id) { ASKP = id || null; window.draw(); };
  window.ownRemitGo = function () {
    if (BZ || !ASKP) return; BZ = 1; var id = ASKP;
    fetch(A.api + '/api/admin/partners/' + id + '/remit', { method: 'POST', headers: { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'تعذّر'); return j; }); })
      .then(function (j) { BZ = 0; ASKP = null; say('سُجّل استلام ' + j.amount + ' ريال من المحل'); SO = []; pull(); })
      .catch(function (e) { BZ = 0; ASKP = null; say(e.message); window.draw(); });
  };
  var _g = window.pFinOwn;
  window.pFinOwn = function () {
    var h = '', B = window.__bh;
    var rows = SO.filter(function (x) { return x.orders; });
    if (rows.length) {
      h += '<div class=c style="border:2px solid #1f6feb"><b>🏪 تحصيل الشهر من المحلات</b><div class=sub style="margin:4px 0 8px">كل محل حصّل عمولات فنييه ويحوّل لك الباقي شهرياً</div>';
      rows.forEach(function (x) {
        h += '<div class=tr><div class=tx>' + B.esc(x.name) + '<small style="display:block;color:#778">' + ar(x.orders) + ' طلب' + (x.dueNow > 0 ? ' · مستحق الآن ' + ar(x.dueNow) : ' · الشهر لم يُقفل') + '</small></div><b>' + ar(x.amount) + '</b></div>';
        if (ASKP === x.id) h += '<div style="background:#fff8e1;border-radius:12px;padding:10px;margin:6px 0"><b>وصلتك حوالة ' + B.esc(x.name) + ' (' + ar(x.amount) + ' ريال) في حسابك؟</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn style="flex:1;margin:0" onclick="ownRemitGo()">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="ownRemitAsk(0)">رجوع</div></div></div>';
        else h += '<div class="btn line" style="margin:4px 0 10px" onclick="ownRemitAsk(\'' + x.id + '\')">وصلت حوالته</div>';
      });
      h += '</div>';
    }
    return h + _g.apply(this, arguments);
  };
})();

/* ===== قروب المشكلة (قانون ٩): قائمة قروبات واتساب في «الطلبات»، وكل مشكلة قروب بأعضائها المسؤولين ===== */
(function () {
  var A = window.APP; if (!A) return;
  var ROWS = [], TYPES = null, FORM = null, WSEG = 0, LOADED = 0;
  var esc = function (x) { return window.__bh.esc(x == null ? '' : x); }, say = function (t) { try { window.__bh.say(t); } catch (e) {} }, ar = function (x) { return window.__bh.ar(x); };
  function base() { return A.role === 'cust' ? '/api/me/pgroups' : A.role === 'tech' ? '/api/worker/pgroups' : A.role === 'shop' ? (A.shopToken ? '/api/partner/' + A.shopToken + '/pgroups' : null) : '/api/admin/pgroups'; }
  function J(path, o) { o = o || {}; if (o.body && typeof o.body !== 'string') o.body = JSON.stringify(o.body); return window.__bh.api(path, o); }
  function pull() {
    var b = base(); if (!b) return;
    J(b).then(function (j) {
      var k = JSON.stringify((j.items || []).map(function (x) { return [x.id, x.at, x.level, x.last]; }));
      TYPES = j.types || TYPES; LOADED = 1;
      if (k !== window.__PGK) { window.__PGK = k; ROWS = j.items || []; window.__TCN = ROWS.filter(function (x) { return x.mine && !x.closed; }).length; if (typeof window.draw === 'function' && !FORM && !document.getElementById('dmPg')) window.draw(); }
    }).catch(function () {});
  }
  setInterval(pull, 6000); setTimeout(pull, 400);
  window.pgOpen = function (id) {
    var b = base(); if (!b) return;
    window.rcChatShow({ title: '', sub: '', banner: '', ph: 'اكتب رسالتك للمجموعة…', btn: 'إرسال',
      load: function () { return J(b + '/' + id); },
      send: function (t) { return J(b + '/' + id + '/msg', { method: 'POST', body: { text: t } }); },
      box: function (a, t) { return a.path ? J(a.path, { method: 'POST', body: a.body || {} }) : J(b + '/' + id + '/act', { method: 'POST', body: { act: a.act, text: t } }); } });
  };
  function rowsHtml() {
    if (!LOADED) return '<div class=sub style="text-align:center;margin-top:30px">…</div>';
    if (!ROWS.length) return '<div class=sub style="text-align:center;margin-top:30px">لا مشاكل مفتوحة. أي مشكلة تُنشئ قروباً مع المسؤولين</div>';
    var W = window.__wa;
    return '<div style="margin:0 -4px">' + ROWS.map(function (x) {
      var hot = x.mine && !x.closed;
      return '<div class=grow onclick="pgOpen(\'' + esc(x.id) + '\')" style="display:flex;gap:10px;align-items:center;padding:11px 8px;border-bottom:1px solid #e6e1d8;background:' + (hot ? '#fff3cf' : '#fff') + ';cursor:pointer' + (x.closed ? ';opacity:.7' : '') + '">' +
        '<div style="width:46px;height:46px;border-radius:50%;background:#e8edf8;display:flex;align-items:center;justify-content:center;font-size:23px;flex:none">💬</div>' +
        '<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(x.title) + '</b><span style="font-size:11px;color:' + (hot ? '#1a9d55' : '#889') + ';flex:none">' + (W && x.at ? W.hm(x.at) : '') + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:3px"><span style="font-size:13px;color:#667;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(x.last || '') + '</span>' + (hot ? '<span style="background:#25d366;color:#fff;border-radius:99px;min-width:20px;height:20px;padding:0 6px;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none">!</span>' : '') + '</div>' +
        '<div style="font-size:11px;color:#8a7a50;margin-top:2px">' + (x.closed ? 'مُغلقة' : x.mine ? '<b style="color:#c62828">عليك الدور</b>' : 'عند ' + esc(x.turn || '')) + '</div></div></div>';
    }).join('') + '</div>';
  }
  var canNew = function () { return (A.role === 'tech' || A.role === 'shop') && base(); };
  function newBtn() { return canNew() ? '<div class="btn" style="margin:8px 0" onclick="pgNew()">إنشاء طلب جديد</div>' : ''; }
  var REQS = [];
  function loadReqs() {
    var u = A.role === 'tech' ? '/api/worker/requests' : A.role === 'shop' && A.shopToken ? '/api/partner/' + A.shopToken + '/orders' : null; if (!u) return;
    J(u).then(function (j) { var l = A.role === 'tech' ? (j.assigned || []) : (j.items || []); REQS = l.filter(function (x) { return x && typeof x.id === 'string'; }).slice(0, 15).map(function (x) { return { id: x.id, t: (x.craftName || (window.CRAFT && window.CRAFT[x.craft]) || 'طلب') + (x.statusText ? ' · ' + x.statusText : '') }; }); var ta0 = document.getElementById('pgTx'); if (FORM && !(ta0 && (ta0.value || FORM.text))) window.draw(); }).catch(function () {});
  }
  window.pgNew = function () { FORM = { type: '', req: '', text: '', busy: 0 }; loadReqs(); window.draw(); };
  /* أي إعادة رسم أثناء الكتابة (استطلاع في الخلفية) تُرجع التركيز للخانة ومعه ما كُتب: لا يضيع النص ولا يُسحب الكيبورد */
  var _pgDraw = window.draw;
  window.draw = function () {
    var ae = document.activeElement, had = !!(FORM && ae && ae.id === 'pgTx');
    var ta1 = FORM && document.getElementById('pgTx'); if (FORM && ta1 && (had || ta1.value || FORM.text) && !window.__pgForce) return;   // أثناء الكتابة لا تُعاد رسم الصفحة (استطلاعات الخلفية كانت تقطع الكتابة)
    var r = _pgDraw.apply(this, arguments);
    if (had) { var n = document.getElementById('pgTx'); if (n && document.activeElement !== n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) {} } }
    return r;
  };
  window.pgNewSet = function (k, v) { if (!FORM) return; FORM[k] = v; if (k === 'type') { window.__pgForce = 1; try { window.draw(); } finally { window.__pgForce = 0; } } };
  window.pgNewCancel = function () { FORM = null; window.draw(); };
  window.pgNewSend = function (txt) {
    if (!FORM || FORM.busy) return; var ta = document.getElementById('pgTx'); FORM.text = (typeof txt === 'string' && txt) ? txt : (ta && ta.value ? ta.value : FORM.text);   // النص المحفوظ بـ oninput لا يُمحى إن أُعيد رسم الخانة
    if (!FORM.type) { say('اختر نوع المشكلة'); return; }
    FORM.busy = 1;
    J(base(), { method: 'POST', body: { type: FORM.type, requestId: FORM.req || null, text: FORM.text } }).then(function (r) { var id = r.id; FORM = null; window.__PGK = ''; pull(); window.draw(); window.pgOpen(id); }).catch(function (e) { FORM.busy = 0; say(e.message || 'تعذّر'); });
  };
  function formHtml() {
    var ty = TYPES || {}, h = '<div class=c style="margin:8px 0"><b>إنشاء طلب جديد</b><div class=sub style="margin:4px 0 8px">اختر النوع واكتب سطراً؛ الباقي يملؤه النظام ويصل للمسؤولين في قروب</div><div style="display:flex;flex-wrap:wrap;gap:6px">';
    Object.keys(ty).forEach(function (k) { h += '<span onclick="pgNewSet(\'type\',\'' + k + '\')" style="padding:7px 12px;border-radius:18px;font-size:13px;background:' + (FORM.type === k ? '#1f6feb;color:#fff' : '#eef1f6') + '">' + esc(ty[k]) + '</span>'; });
    h += '</div>';
    var rows = REQS;
    if (rows.length) { h += '<select onchange="pgNewSet(\'req\',this.value)" style="width:100%;margin:10px 0 4px;padding:9px;border-radius:10px;border:1px solid #d5dae3"><option value="">لا يخص طلباً بعينه</option>' + rows.map(function (x) { return '<option value="' + esc(x.id) + '"' + (FORM.req == x.id ? ' selected' : '') + '>' + esc(x.t) + '</option>'; }).join('') + '</select>'; }
    h += '<input id=pgTx placeholder="اشرح بسطر (اختياري)" value="' + esc(FORM.text) + '" style="width:100%;margin:6px 0;padding:11px;border-radius:10px;border:1px solid #d5dae3;box-sizing:border-box;font:inherit" oninput="pgNewSet(\'text\',this.value)">';
    h += '<div style="display:flex;gap:8px"><div class="btn" style="flex:1;margin:0;' + (FORM.busy ? 'opacity:.5' : '') + '" onclick="pgNewSend()">أنشئ القروب</div><div class="btn line" style="flex:1;margin:0" onclick="pgNewCancel()">إلغاء</div></div></div>';
    return h;
  }
  window.__pgForm = function () { return !!FORM; }; window.pgBodyHtml = function () { return body(); };
  function body() { return (FORM ? formHtml() : newBtn()) + rowsHtml(); }
  if (A.role === 'shop' || A.role === 'sup' || A.role === 'own') {
    window.__pTCbase = null;
    window.pTC = function () { return '<div style="padding:0 14px"><div class=sub style="text-align:center;margin:10px 0">كل مشكلة قروب مع المسؤولين عن حلها</div>' + body() + '</div>'; };
  }
  if (A.role === 'tech') {   // نظام داخلي: مشاكل الفريق بلا عملاء
    var _o = window.pOrders;
    window.pOrders = function () {
      if (window.FL) return _o.apply(this, arguments);
      return _o.apply(this, arguments);   // بلا تبويبات: طلبات العملاء فقط (قرار المالك 2026-12-27)
    };
    window.WSEGSET = function (v) { WSEG = v; window.draw(); };
  }
})();

/* ===== المالك: تعويضات العملاء تنتظر الصرف (قرّر المحل تعويض عميل من حصته؛ المالك يحوّل المبلغ ثم يضغط «صُرف») ===== */
(function () {
  var A = window.APP; if (!A || A.role !== 'own' || typeof window.pFinOwn !== 'function') return;
  var CP = [], ASKC = null, BZ = 0;
  function say(t) { try { window.__bh.say(t); } catch (e) {} }
  function hd() { return { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }; }
  function pull() { fetch(A.api + '/api/admin/compensations', { headers: hd() }).then(function (r) { return r.json(); }).then(function (j) { var l = j.items || []; if (JSON.stringify(l) !== JSON.stringify(CP) && !ASKC) { CP = l; window.draw(); } }).catch(function () {}); }
  setInterval(pull, 5000); pull();
  window.ownCompAsk = function (id) { ASKC = id || null; window.draw(); };
  window.ownCompGo = function () {
    if (BZ || !ASKC) return; BZ = 1; var id = ASKC;
    fetch(A.api + '/api/admin/compensations/' + id + '/paid', { method: 'POST', headers: hd(), body: '{}' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'تعذّر'); return j; }); })
      .then(function () { BZ = 0; ASKC = null; say('سُجّل صرف التعويض'); CP = []; pull(); window.draw(); })
      .catch(function (e) { BZ = 0; ASKC = null; say(e.message); window.draw(); });
  };
  var _g = window.pFinOwn;
  window.pFinOwn = function () {
    var h = '', B = window.__bh;
    if (CP.length) {
      h += '<div class=c style="border:2px solid #7a4fd6"><b>🎁 تعويضات تنتظر الصرف</b><div class=sub style="margin:4px 0 8px">قرّر المحل تعويض العميل من حصته؛ حوّل المبلغ للعميل ثم سجّل الصرف</div>';
      CP.forEach(function (x) {
        h += '<div class=tr><div class=tx>' + B.esc(x.customer || 'عميل') + '<small style="display:block;color:#778">من حصة ' + B.esc(x.partner || 'المحل') + '</small></div><b>' + ar(x.amount) + ' ريال</b></div>';
        if (ASKC === x.ticketId) h += '<div style="background:#f3edff;border-radius:12px;padding:10px;margin:6px 0"><b>هل حوّلت ' + ar(x.amount) + ' ريال لـ' + B.esc(x.customer || 'العميل') + '؟</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn style="flex:1;margin:0" onclick="ownCompGo()">نعم</div><div class="btn line" style="flex:1;margin:0" onclick="ownCompAsk(0)">رجوع</div></div></div>';
        else h += '<div class="btn line" style="margin:4px 0 10px" onclick="ownCompAsk(\'' + x.ticketId + '\')">حوّلته، صُرف</div>';
      });
      h += '</div>';
    }
    return h + _g.apply(this, arguments);
  };
})();


/* صفحة ملف واحدة لكل الناس: ملف غيرك وملفي نفس التصميم، وفي ملفي أزرار التعديل (2026-12-25) */
(function () {
  var B = window.__bh; if (!B || !window.rcPerson) return;
  var KP = { c: 'c', t: 't.', s: 's', a: 'a', m: 'm' }, COL = { c: '#7b3fb4', t: '#1b9e8a', s: '#e07b12', a: '#2e7d32', m: '#233d7b' };
  var esc = function (x) { return B.esc(x); }, api = function () { return B.api.apply(null, arguments); }, say = function () { return B.say.apply(null, arguments); };
  var sec = function (t, inner, id) { return '<div' + (id ? ' id=' + id : '') + ' style="background:#fff;margin:8px 0;padding:12px 16px;box-shadow:0 1px 2px #0001"><b style="color:#075e54;font-size:14px;display:block;margin-bottom:6px">' + t + '</b>' + inner + '</div>'; };
  var round = function (ic, lb, on, href, bg) { var st = 'display:flex;flex-direction:column;align-items:center;gap:4px;text-decoration:none;color:#075e54;font-size:13px;font-weight:700;cursor:pointer;flex:1'; var c = '<span style="width:56px;height:56px;border-radius:50%;background:' + bg + ';color:#fff;font-size:25px;line-height:56px;text-align:center;display:block">' + ic + '</span>' + lb; return '<div onclick="' + (href ? 'location.href=\'' + href + '\'' : on) + '" style="' + st + '">' + c + '</div>'; };
  var upImg = function (max, q, cb, cam) {
    var HD = (function () { var w = window; try { while (w !== w.parent && w.parent.location.origin === w.location.origin) w = w.parent; } catch (e) {} return w.document; })(); var inp = HD.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none'; if (cam) inp.setAttribute('capture', 'environment'); HD.body.appendChild(inp);
    inp.onchange = function () { var f = inp.files && inp.files[0]; inp.remove(); if (!f) return; var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', q)); }; im.src = fr.result; }; fr.readAsDataURL(f); };
    inp.click();
  };
  var ISTECH = false;
  var after = function () { return function () { say('تم'); window.myProfile(); }; };
  /* رفع حقيقي بقياس: الحجم بالكيلوبايت ومدة الرفع بالثواني تظهر في ملفي بعد كل رفع */
  var UPS = window.__upStat = window.__upStat || {};
  var toTop = function () { [300, 900, 1600].forEach(function (ms) { setTimeout(function () { [document.getElementById('app'), document.body, document.documentElement, document.getElementById('prsPg')].forEach(function (a) { if (!a) return; a.scrollTop = 0; a.querySelectorAll('*').forEach(function (e) { if (e.scrollTop > 0) e.scrollTop = 0; }); }); }, ms); }); };
  var send = function (kind, path, obj, u) {
    var t0 = Date.now(), kb = Math.round(u.length * 0.75 / 1024);
    api(path, { method: 'POST', body: JSON.stringify(obj) }).then(function () { UPS[kind] = { kb: kb, sec: Math.max(0.1, Math.round((Date.now() - t0) / 100) / 10) }; window.myProfile(); say('تم الرفع'); toTop(); }).catch(function (e) { say(e.message); });
  };
  var upLine = function (kind) { var x = UPS[kind]; return x ? '<div class=sub data-l=1 id=up_' + kind + ' style="font-weight:700;color:#075e54">⬆️ آخر رفع: ' + ar(x.kb) + ' كيلوبايت في ' + ar(x.sec) + ' ثانية</div>' : ''; };
  window.rcMyPhoto = function () { upImg(700, 0.8, function (u) { send('photo', ISTECH ? '/api/worker/photo' : '/api/me/photo', { image: u }, u); }); };
  window.rcMyGal = function () { upImg(800, 0.75, function (u) { api('/api/worker/gallery', { method: 'POST', body: JSON.stringify({ image: u }) }).then(after()).catch(function (e) { say(e.message); }); }); };
  window.rcMyGalDel = function (k, u) { api('/api/worker/gallery', { method: 'POST', body: JSON.stringify({ remove: u }) }).then(after()).catch(function (e) { say(e.message); }); };
  window.rcMyId = function () { upImg(1400, 0.8, function (u) { send('id', ISTECH ? '/api/worker/identity' : '/api/me/identity', { image: u }, u); }); };
  window.rcGuide = function () { var o = document.getElementById('prsPg'); if (o) o.remove(); setTimeout(function () { window.gcToggle(); }, 100); };
  window.rcCarFocus = function () { var e = document.getElementById('mcT'); if (e) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(function () { try { e.focus(); } catch (x) {} }, 400); } };
  window.rcMyCar = function () {
    var g = function (i) { return ((document.getElementById(i) || {}).value || '').trim(); }, type = g('mcT'), color = g('mcC'), plate = g('mcP');
    if (!type) { say('اكتب نوع السيارة'); return; }
    upImg(900, 0.75, function (u) { send('vehicle', ISTECH ? '/api/worker/vehicle' : '/api/me/vehicle', { type: type, color: color, plate: plate, image: u }, u); });
  };
  window.rcImg = function (u) { var v = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#000e;display:flex;align-items:center;justify-content:center'; v.onclick = function () { v.remove(); }; v.innerHTML = '<img src="' + esc(u) + '" style="max-width:96%;max-height:92%;border-radius:8px"><b style="position:absolute;top:14px;right:18px;color:#fff;font-size:30px">✕</b>'; document.body.appendChild(v); };
  var inp = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #d9dde7;border-radius:10px;margin:4px 0;font:inherit';
  var obtn = function (t, on) { return '<div class=btn onclick="' + on + '" style="margin:8px 0 0;background:#075e54">' + t + '</div>'; };
  function gal(p, me) {
    var g = p.gallery || []; if (!g.length && !(me && ISTECH)) return '';
    return sec('🖼️ معرض الأعمال', (g.length ? '<div>' + g.map(function (u) { return '<span style="position:relative;display:inline-block"><img onclick="rcImg(\'' + esc(u) + '\')" src="' + esc(u) + '" style="width:84px;height:84px;object-fit:cover;border-radius:10px;margin:3px;cursor:pointer">' + (me ? '<b onclick="rcMyGalDel(0,\'' + esc(u) + '\')" style="position:absolute;top:0;left:0;background:#c62828;color:#fff;border-radius:50%;width:22px;height:22px;line-height:22px;text-align:center;font-size:12px;cursor:pointer">✕</b>' : '') + '</span>'; }).join('') + '</div>' : '<div class=sub>لا صور بعد</div>') + (me && g.length < 6 ? obtn('＋ أضف صورة إلى معرضي', 'rcMyGal()') : ''));
  }
  function veh(p, me) {
    if (!p.vehicle && !me) return '';
    var v = p.vehicle, st = v ? ({ verified: '✅ معتمدة', pending: '⏳ بانتظار الاعتماد', rejected: '❌ مرفوضة' })[v.status] || '' : '';
    return sec('🚗 بيانات السيارة', (v ? '<b style="font-weight:500;display:block;padding:4px 0">' + esc(v.type) + (v.color ? ' · ' + esc(v.color) : '') + (v.plate ? ' · <span dir=ltr>' + esc(v.plate) + '</span>' : '') + ' <small>' + st + '</small></b>' : '<div class=sub>لم تُضف بعد</div>') +
      (me ? '<input id=mcT placeholder="نوع السيارة" value="' + esc(v ? v.type : '') + '" style="' + inp + '"><input id=mcC placeholder="اللون" value="' + esc(v ? v.color : '') + '" style="' + inp + '"><input id=mcP placeholder="رقم اللوحة" dir=ltr value="' + esc(v ? v.plate : '') + '" style="' + inp + '">' + obtn('📷 احفظ وأرفق صورة السيارة', 'rcMyCar()') + upLine('vehicle') : ''));
  }
  function idSec(p, me) {
    if (!me) return '';
    var ok = p.idStatus == 'verified' || p.idStatus == 'approved', pend = p.idStatus && p.idStatus != 'none' && !ok;
    return sec('🪪 التوثيق (الهوية)', '<div class=sub data-l=1>' + (ok ? '✅ معتمدة' : pend ? '⏳ أُرسلت وتنتظر الاعتماد' : 'لم تُرفع بعد') + ' · لا يراها غيرك والإدارة</div>' + (ok ? '' : obtn('🪪 ارفع صورة الهوية', 'rcMyId()')) + upLine('id'));
  }
  /* ما ينقص ملفي: خطوة واحدة بنقطة حمراء */
  function nextStep(p) {
    if (!p.photo) return ['📷 أضف صورتك', 'rcMyPhoto()'];
    if (!(p.idStatus == 'verified' || p.idStatus == 'approved' || (p.idStatus && p.idStatus != 'none'))) return ['🪪 ارفع صورة هويتك', 'rcMyId()'];
    if (!p.vehicle) return ['🚗 أضف بيانات سيارتك', 'rcCarFocus()'];
    if (ISTECH && !(p.gallery || []).length) return ['🖼️ أضف صورة إلى معرضك', 'rcMyGal()'];
    return null;
  }

  var LABV = (function () { try { return /\/lab5\//.test((window.top || window).location.pathname); } catch (e) { return false; } })();
  var ST_AR = { done: 'مكتمل', cancelled: 'ملغي' };
  var dtf = function (at) { try { return new Date(at).toLocaleDateString('ar-SA', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
  var mon = function (at) { try { return new Date(at).toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  /* قائمة صورتي (مثل واتساب): التقاط، من المعرض، حذف */
  var sheet = function (inner) { var o = document.getElementById('prSheet'); if (o) o.remove(); o = document.createElement('div'); o.id = 'prSheet'; o.style.cssText = 'position:fixed;inset:0;z-index:10001;background:#0007;display:flex;align-items:flex-end;direction:rtl'; o.onclick = function (e) { if (e.target === o) o.remove(); }; o.innerHTML = '<div style="background:#fff;width:100%;border-radius:18px 18px 0 0;padding:14px 16px 22px">' + inner + '</div>'; document.body.appendChild(o); };
  var sbtn = function (t, on, bg) { return '<div class=btn data-l=1 onclick="' + on + '" style="margin:8px 0 0;background:' + (bg || '#233d7b') + '">' + t + '</div>'; };
  window.rcSheetClose = function () { var o = document.getElementById('prSheet'); if (o) o.remove(); };
  window.rcPhotoMenu = function () {
    api('/api/me').then(function (j) { var has = !!(((j.worker || {}).photo) || (j.user || {}).photo);
      sheet('<b style="font-size:17px">صورة الملف الشخصي</b>' + sbtn('📷 التقاط صورة', 'rcPhotoPick(1)') + sbtn('🖼️ من المعرض', 'rcPhotoPick(0)') + (has ? sbtn('🗑️ حذف الصورة', 'rcPhotoDelAsk()', '#c62828') : '') + sbtn('إلغاء', 'rcSheetClose()', '#9aa3b5'));
    });
  };
  window.rcPhotoPick = function (cam) { window.rcSheetClose(); upImg(700, 0.8, function (u) { send('photo', ISTECH ? '/api/worker/photo' : '/api/me/photo', { image: u }, u); }, cam); };
  window.rcPhotoDelAsk = function () { sheet('<b style="font-size:17px">حذف صورتك؟</b><div class=sub style="margin-top:6px">ستظهر الحرف الأول من اسمك بدل الصورة</div>' + sbtn('نعم، احذفها', 'rcPhotoDel()', '#c62828') + sbtn('لا', 'rcSheetClose()', '#9aa3b5')); };
  window.rcPhotoDel = function () { window.rcSheetClose(); api(ISTECH ? '/api/worker/photo' : '/api/me/photo', { method: 'POST', body: JSON.stringify({ remove: true }) }).then(function () { say('حُذفت الصورة'); window.myProfile(); }).catch(function (e) { say(e.message); }); };
  /* الاسم والنبذة بقلم ✏️ داخل الصفحة */
  var editBox = function (id, val, ph, max, save) { var h = document.getElementById(id); if (!h) return; h.innerHTML = '<input id=' + id + 'In value="' + esc(val || '') + '" placeholder="' + ph + '" maxlength=' + max + ' style="' + inp + ';text-align:center"><div style="display:flex;gap:8px"><div class=btn data-l=1 onclick="' + save + '" style="flex:1;margin:4px 0">' + (id == 'prBio' ? 'حفظ النبذة' : 'حفظ الاسم') + '</div><div class="btn line" data-l=1 onclick="myProfile()" style="flex:1;margin:4px 0">إلغاء</div></div>'; var i2 = document.getElementById(id + 'In'); if (i2) i2.focus(); };
  window.rcEditName = function () { api('/api/me').then(function (j) { editBox('prNm', (j.user || {}).name, 'اسمك', 40, 'rcSaveName()'); }); };
  window.rcEditBio = function () { api('/api/me').then(function (j) { editBox('prBio', (j.user || {}).bio, 'نبذة قصيرة عنك', 140, 'rcSaveBio()'); }); };
  var saveProf = function (obj, inId) { var i2 = document.getElementById(inId); if (!i2) return; var o2 = {}; o2[obj] = i2.value; api('/api/me/profile', { method: 'POST', body: JSON.stringify(o2) }).then(function () { say('تم الحفظ'); window.myProfile(); toTop(); }).catch(function (e) { say(e.message); }); };
  window.rcSaveName = function () { saveProf('name', 'prNmIn'); };
  window.rcSaveBio = function () { saveProf('bio', 'prBioIn'); };
  /* التقييم: ملخّص ثم بطاقات رأي ورد جذابة. صاحب الملف يراها ويردّ */
  var revCards = function (p, me) {
    var rs = p.reviews || [];
    if (!rs.length) return me && ISTECH ? sec('⭐ تقييمات عملائك', '<div class=sub>لا تقييمات بعد. تظهر هنا بعد أول طلب مكتمل ويمكنك الرد عليها</div>') : '';
    var dist = p.dist || null, tot = dist ? dist.reduce(function (a, b) { return a + b; }, 0) : 0;
    var head = (p.rating != null ? '<div style="display:flex;gap:14px;align-items:center;margin-bottom:10px"><div style="text-align:center;min-width:84px"><div style="font-size:42px;font-weight:800;color:#233d7b;line-height:1">' + ar(p.rating) + '</div><div style="color:#f5b301;letter-spacing:2px">★★★★★</div><small style="color:#667">' + ar(p.ratingCount || rs.length) + ' تقييم</small></div>' + (dist ? '<div style="flex:1">' + [5, 4, 3, 2, 1].map(function (st, ix) { var c = dist[ix] || 0, w = tot ? Math.round(100 * c / tot) : 0; return '<div style="display:flex;align-items:center;gap:6px;font-size:12px;margin:2px 0"><span style="width:10px">' + ar(st) + '</span><div style="flex:1;height:7px;background:#eef0f6;border-radius:4px"><i style="display:block;height:7px;width:' + w + '%;background:#f5b301;border-radius:4px"></i></div><span style="width:20px;color:#667">' + ar(c) + '</span></div>'; }).join('') + '</div>' : '') + '</div>' : '');
    var cards = rs.map(function (r) {
      var rp = r.reply && typeof r.reply === 'object' ? r.reply.text : r.reply, nm = String(r.customer || 'عميل');
      return '<div style="padding:10px 0;border-top:1px solid #eef0f6"><div style="display:flex;align-items:center;gap:8px"><span style="width:34px;height:34px;border-radius:50%;background:#7b3fb4;color:#fff;text-align:center;line-height:34px;font-weight:800">' + esc(nm.charAt(0)) + '</span><div style="flex:1"><b>' + esc(nm) + '</b><div style="color:#f5b301;font-size:14px">' + '★'.repeat(Math.max(0, Math.min(5, Math.round(r.rating || 0)))) + '<span style="color:#d9dde7">' + '★'.repeat(5 - Math.max(0, Math.min(5, Math.round(r.rating || 0)))) + '</span></div></div><small style="color:#889">' + (r.at ? dtf(r.at) : '') + '</small></div>' +
        (r.comment ? '<div data-l=1 style="background:#f4f5f9;border-radius:14px;padding:9px 12px;margin-top:6px">' + esc(r.comment) + '</div>' : '') +
        (rp ? '<div style="background:#e7f5ec;border-right:3px solid #25a244;border-radius:12px;padding:8px 11px;margin:6px 24px 0 0"><small style="color:#1f7a4d;font-weight:800">↩ رد ' + esc(String(p.name || '').split(' ')[0]) + '</small><div data-l=1>' + esc(rp) + '</div></div>' : (me && r.id ? '<div id=rvr_' + esc(r.id) + ' style="margin:6px 0 0"><span data-l=1 onclick="rcReplyOpen(\'' + esc(r.id) + '\')" style="color:#233d7b;font-weight:800;cursor:pointer">✍️ ردّ على هذا الرأي</span></div>' : '')) + '</div>';
    }).join('');
    return sec('⭐ ' + (me ? 'تقييمات عملائك' : 'آراء العملاء'), head + cards);
  };
  window.rcReplyOpen = function (id) { var h = document.getElementById('rvr_' + id); if (h) h.innerHTML = '<input id=rvrIn_' + id + ' placeholder="اكتب ردّك بلطف" maxlength=300 style="' + inp + '"><div class=btn data-l=1 onclick="rcReplySend(\'' + id + '\')" style="margin:4px 0">إرسال الرد</div>'; };
  window.rcReplySend = function (id) { var i2 = document.getElementById('rvrIn_' + id), t = i2 && i2.value.trim(); if (!t) { say('اكتب ردّك'); return; } api('/api/worker/reviews/' + id + '/reply', { method: 'POST', body: JSON.stringify({ text: t }) }).then(function () { say('وصل ردّك للعميل'); window.myProfile(); }).catch(function (e) { say(e.message); }); };
  /* معلومات الشخص حسب دوره */
  var infoSec = function (p, me) {
    var r = [];
    if (p.craftName) r.push(['🛠️', 'التخصص', p.craftName]);
    if (p.shop) r.push(['🏪', 'المحل', p.shop]);
    if (p.workers != null) r.push(['👥', 'فنيو المحل', ar(p.workers)]);
    if (p.jobs != null && !p.craftName) r.push(['✅', 'طلبات مكتملة', ar(p.jobs)]);
    if (p.since) r.push(['📅', 'عضو منذ', mon(p.since)]);
    return r.length ? sec('ℹ️ معلومات', r.map(function (x) { return '<div style="display:flex;gap:8px;padding:5px 0"><span>' + x[0] + '</span><span style="color:#667">' + x[1] + '</span><b style="margin-right:auto">' + esc(x[2]) + '</b></div>'; }).join('')) : '';
  };
  /* قسم الإدارة: الهوية والسيارة وطلباته والتحكم، من أي مدخل (قروب الطلب أو الشجرة) لمن يملك الصلاحية */
  var ADM = { j: null, p: null, ask: null };
  var admImg = function (uid, which) { fetch(A_API() + '/api/me/team/person/' + uid + '/file/' + which, { headers: { authorization: 'Bearer ' + window.APP.token } }).then(function (r) { if (!r.ok) throw new Error('لا صورة'); return r.blob(); }).then(function (b) { window.rcImg(URL.createObjectURL(b)); }).catch(function (e) { say(e.message); }); };
  var A_API = function () { return window.APP.api; };
  window.rcAdmImg = function (w) { admImg(ADM.p.uid, w); };
  window.rcOrderOpen = function (id) { var o = document.getElementById('prsPg'); if (o) o.remove(); if (window.openReal) window.openReal(id); };
  window.rcAdmAsk = function (q, ep, body, after2) { ADM.ask = { q: q, ep: ep, body: body }; admDraw(); };
  window.rcAdmNo = function () { ADM.ask = null; admDraw(); };
  window.rcAdmYes = function () { var a = ADM.ask; ADM.ask = null; if (!a) return; api(a.ep, { method: 'POST', body: JSON.stringify(a.body || {}) }).then(function () { say('تم'); admLoad(ADM.p); }).catch(function (e) { say(e.message); admDraw(); }); };
  var admDraw = function () {
    var h = document.getElementById('prAdm'); if (!h || !ADM.j) return; var j = ADM.j, p = ADM.p, u = j.uid, o = '';
    var idst = j.idStatus, idok = idst == 'approved' || idst == 'verified';
    o += '<div style="padding:6px 0"><b>🪪 الهوية:</b> ' + (!j.hasId ? 'لم تُرفع' : idok ? '✅ معتمدة' : idst == 'rejected' ? '❌ مرفوضة' : '⏳ تنتظر القرار') + '</div>';
    if (j.hasId) o += sbtn('👁️ عرض صورة الهوية', 'rcAdmImg(\'id\')', '#5b6b8c') + (j.canDecide && !idok ? '<div style="display:flex;gap:8px">' + sbtn('✅ اعتمد الهوية', 'rcAdmAsk(\'اعتماد هوية ' + esc(String(p.name || '').replace(/\'/g, '')) + '؟\',\'/api/me/team/person/' + u + '/approve\',{what:\'id\'})', '#1f7a4d') + sbtn('❌ ارفض', 'rcAdmAsk(\'رفض الهوية وطلب إعادة رفعها؟\',\'/api/me/team/person/' + u + '/reject\',{what:\'id\'})', '#c62828') + '</div>' : '');
    if (j.vehicle) { var vs = j.vehicle.status; o += '<div style="padding:10px 0 0"><b>🚗 السيارة:</b> ' + esc(j.vehicle.type || '') + (j.vehicle.color ? ' · ' + esc(j.vehicle.color) : '') + (j.vehicle.plate ? ' · <span dir=ltr>' + esc(j.vehicle.plate) + '</span>' : '') + ' ' + (vs == 'verified' ? '✅ معتمدة' : vs == 'rejected' ? '❌ مرفوضة' : '⏳ تنتظر القرار') + '</div>' + (j.vehicle.hasImage ? sbtn('👁️ عرض صورة السيارة', 'rcAdmImg(\'car\')', '#5b6b8c') : '') + (j.canDecide && vs != 'verified' ? '<div style="display:flex;gap:8px">' + sbtn('✅ اعتمد السيارة', 'rcAdmAsk(\'اعتماد سيارة ' + esc(String(p.name || '').replace(/\'/g, '')) + '؟\',\'/api/me/team/person/' + u + '/approve\',{what:\'car\'})', '#1f7a4d') + sbtn('❌ ارفض', 'rcAdmAsk(\'رفض صورة السيارة؟\',\'/api/me/team/person/' + u + '/reject\',{what:\'car\'})', '#c62828') + '</div>' : ''); }
    var c = j.ctl; if (c && !p.tdm) { o += '<div style="padding:10px 0 0"><b>⚙️ التحكم</b></div>' + (c.kind == 'worker' ? (c.state == 'paused' ? sbtn('▶ شغّله', 'rcAdmAsk(\'تشغيل ' + esc(String(p.name || '').replace(/\'/g, '')) + ' من جديد؟\',\'/api/me/team/worker/' + c.id + '/resume\',{})', '#1f7a4d') : sbtn('⏸ أوقفه عن العمل', 'rcAdmAsk(\'إيقاف ' + esc(String(p.name || '').replace(/\'/g, '')) + ' عن العمل؟ لن تصله طلبات حتى تعيده.\',\'/api/me/team/worker/' + c.id + '/pause\',{})', '#c62828')) + (c.due ? sbtn('💰 ذكّره بالتحصيل (' + ar(c.due) + ' ريال)', 'rcAdmAsk(\'إرسال تذكير بالتحصيل؟\',\'/api/me/team/worker/' + c.id + '/remind\',{})', '#e8a600') : '') : (c.state == 'paused' ? sbtn('▶ شغّل المحل', 'rcAdmAsk(\'تشغيل المحل من جديد؟\',\'/api/me/team/shop/' + c.id + '/resume\',{})', '#1f7a4d') : sbtn('⏸ أوقف المحل', 'rcAdmAsk(\'إيقاف المحل؟ لن تصله طلبات.\',\'/api/me/team/shop/' + c.id + '/pause\',{})', '#c62828'))); }
    if (ADM.ask) o += '<div style="border:2px solid #e8a600;background:#fff8e1;border-radius:12px;padding:10px;margin-top:10px"><b>' + esc(ADM.ask.q) + '</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn data-l=1 onclick="rcAdmYes()" style="flex:1;margin:0">نعم</div><div class="btn line" data-l=1 onclick="rcAdmNo()" style="flex:1;margin:0">لا</div></div></div>';
    h.innerHTML = sec('🛡️ للإدارة', o) + sec('📋 طلباته (' + ar((j.orders || []).length) + ')', (j.orders || []).length ? j.orders.map(function (x) { return '<div class=tr data-l=1 onclick="rcOrderOpen(\'' + esc(x.id) + '\')" style="cursor:pointer;display:flex;gap:8px;align-items:center;padding:8px 0;border-top:1px solid #eef0f6"><div style="flex:1"><b>' + esc(x.craft || 'طلب') + '</b><div class=sub>' + esc(x.customer) + (x.price ? ' · ' + ar(x.price) + ' ريال' : '') + (x.at ? ' · ' + dtf(x.at) : '') + '</div></div><span style="padding:3px 9px;border-radius:99px;background:' + (x.status == 'done' ? '#e7f5ec' : x.status == 'cancelled' ? '#fde8e8' : '#fff3c4') + ';font-size:12px;font-weight:700">' + (ST_AR[x.status] || 'جارٍ') + '</span><span>‹</span></div>'; }).join('') : '<div class=sub>لا طلبات</div>');
  };
  var admLoad = function (p) { ADM.p = p; api('/api/me/team/person/' + p.uid).then(function (j) { ADM.j = j; admDraw(); }).catch(function () { /* ليس ضمن صلاحيتك: لا يظهر القسم */ }); };
  function view(p, k, me, cu) {
    var o = document.getElementById('prsPg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'prsPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:'+(window.__navBottom?window.__navBottom():0)+'px;z-index:9998;background:#f4f5f9;overflow:auto;direction:rtl';
    var ph = String(p.phone || '').replace(/\D/g, '');
    var stat = [];
    if (p.rating != null && (p.ratingCount == null || p.ratingCount > 0 || me)) stat.push('★ ' + ar(p.rating) + (p.ratingCount != null ? ' (' + ar(p.ratingCount) + ')' : ''));
    if (p.jobs != null) stat.push(ar(p.jobs) + ' عملاً');
    var revs = (p.reviews || []).map(function (r) { return '<div style="border-top:1px solid #eee;padding:8px 0"><div style="color:#e0a400">' + '★'.repeat(Math.max(0, Math.min(5, Math.round(r.rating || 0)))) + ' <small style="color:#667">' + esc(r.customer || '') + '</small></div>' + (r.comment ? '<div>' + esc(r.comment) + '</div>' : '') + (r.reply ? '<div class=sub style="margin-top:4px">↩ رد: ' + esc(r.reply) + '</div>' : '') + '</div>'; }).join('');
    var badges = (p.badges || []).length ? sec('🏅 الأوسمة', p.badges.map(function (b) { return '<span style="display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;background:#fff3c4;font-size:13px">' + esc(b) + '</span>'; }).join('')) : '';
    var ns = me ? nextStep(p) : null;
    var back = (me || p.tdm) ? 'رجوع' : 'رجوع للطلب';
    o.innerHTML = '<div style="position:sticky;top:0;z-index:3;background:#233d7b;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px"><span onclick="' + (p.tdm ? 'tcClose()' : 'document.getElementById(\'prsPg\').remove()') + '" style="cursor:pointer;font-weight:800;font-size:15px">‹ ' + back + '</span><b style="flex:1;text-align:center">' + (me ? 'الملف الشخصي' : 'بيانات الشخص') + '</b></div>' +
      '<div style="background:#fff;text-align:center;padding:22px 16px 14px"><div style="position:relative;width:120px;margin:0 auto 10px"><div style="width:120px;height:120px;border-radius:50%;' + (p.photo ? 'background:url(' + esc(p.photo) + ') center/cover' : 'background:' + (COL[k] || '#233d7b')) + ';color:#fff;font-size:56px;line-height:120px;box-shadow:0 2px 8px #0003' + (me ? ';cursor:pointer' : '') + '"' + (me ? ' onclick="rcPhotoMenu()"' : '') + '>' + (p.photo ? '' : esc(String(p.name || '؟').charAt(0))) + '</div>' +
      (me ? '<span id=prPen data-l=1 onclick="rcPhotoMenu()" style="position:absolute;bottom:0;left:0;width:38px;height:38px;border-radius:50%;background:#233d7b;color:#fff;line-height:38px;font-size:18px;cursor:pointer;box-shadow:0 1px 4px #0004;border:2px solid #fff">✏️<em style="position:absolute;opacity:0;font-size:1px;font-style:normal">تغيير الصورة</em></span>' : '') + '</div>' +
      '<div id=prNm><b style="font-size:24px">' + esc(p.name || '') + '</b>' + (me ? ' <span data-l=1 onclick="rcEditName()" style="cursor:pointer;font-size:14px;color:#233d7b;font-weight:700">✏️ تعديل الاسم</span>' : '') + '</div><div class=sub data-l=1>' + esc(p.role || '') + (p.shop ? ' · ' + esc(p.shop) : '') + (p.online != null ? ' · ' + (p.online ? '🟢 متصل' : '⚪ غير متصل') : '') + (p.stTxt ? ' · ' + esc(p.stTxt) : '') + '</div>' +
      '<div id=prBio style="margin:8px auto 0;max-width:300px;color:#445;font-size:14px">' + (p.bio ? esc(p.bio) : '') + (me ? (p.bio ? ' ' : '') + '<span data-l=1 onclick="rcEditBio()" style="cursor:pointer;color:#233d7b;font-weight:700">' + (p.bio ? '✏️' : '✏️ أضف نبذة عنك') + '</span>' : '') + '</div>' + (stat.length ? '<div style="margin-top:6px;font-weight:800;color:#233d7b"><b>' + stat.join(' · ') + '</b></div>' : '') + (me && LABV ? upLine('photo') : '') +
      (me ? '' : '<div style="display:flex;gap:6px;margin-top:16px">' + (ph ? round('📞', 'اتصال', '', 'tel:' + ph, '#1f7a4d') : '') + round('💬', 'مراسلة خاصة', p.tdm ? 'rcChatOpen(\'' + p.uid + '\',\'' + esc(String(p.name || '')).replace(/'/g, '') + '\',\'' + esc(String(p.role || '')).replace(/'/g, '') + '\')' : 'rcDmOpen(\'' + k + '\')', '', '#233d7b') + '</div>') + '</div>' +
      (ns ? '<div class=btn onclick="' + ns[1] + '" style="margin:8px 12px;background:#233d7b;position:relative">' + ns[0] + '<i style="position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#f5b700;border:2px solid #fff"></i></div>' : '') +
      (p.extra || '') + '' + '<div id=prAdm></div>' + infoSec(p, me) + (me ? '' : (p.phone ? sec('الرقم', '<b dir=ltr style="font-weight:700">' + esc(p.phone) + '</b>') : '')) + badges + gal(p, me) + (me && !ISTECH && (window.APP || {}).role === 'cust' ? '' : veh(p, me) + idSec(p, me)) +
      ((me || p.tdm) ? '' : sec('🖼️ الوسائط والمراسلة بيننا', '<div class=sub id=prMediaB>جارٍ التحميل…</div>', 'prMediaS')) + revCards(p, me) + '<div style="height:30px"></div>';
    document.body.appendChild(o);
    if (!me && p.uid) admLoad(p);
    if (me || p.tdm) return;
    var rid = cu.id, pre = KP[k], gone = function () { var s2 = document.getElementById('prMediaS'); if (s2) s2.remove(); };
    api('/api/me/case/' + rid + '/dm').then(function (j) {
      var pe = (j.people || []).filter(function (q) { return String(q.party).indexOf(pre) === 0; })[0], mb = document.getElementById('prMediaB'); if (!mb) return;
      if (!pe) { gone(); return; }
      return api('/api/me/case/' + rid + '/dm/' + encodeURIComponent(pe.party)).then(function (v) {
        var ms = v.msgs || [], phs = ms.filter(function (m) { return m.photo; }), vo = ms.filter(function (m) { return m.voice; }), tx = ms.filter(function (m) { return m.text; });
        if (!ms.length) { gone(); return; }
        var chip = function (a2, b2) { return b2 ? '<b style="display:inline-block;margin:3px;padding:6px 11px;border-radius:99px;background:#eef0f6;font-size:13px;font-weight:600">' + a2 + ' ' + ar(b2) + '</b>' : ''; };
        mb.className = ''; mb.innerHTML = chip('💬 رسائل', tx.length) + chip('📷 صور', phs.length) + chip('🎤 صوتيات', vo.length) +
          (phs.length ? '<div style="margin-top:6px">' + phs.slice(-4).map(function (m) { return /^(data:|https?:|\/)/.test(String(m.photo)) ? '<img onclick="rcImg(\'' + esc(m.photo) + '\')" src="' + esc(m.photo) + '" style="width:64px;height:64px;object-fit:cover;border-radius:10px;margin:3px;cursor:pointer">' : '<span style="display:inline-block;width:64px;height:64px;line-height:64px;text-align:center;border-radius:10px;background:#e6e9f2;margin:3px">📷</span>'; }).join('') + '</div>' : '') +
          (tx.length ? '<div style="margin-top:6px">' + tx.slice(-3).map(function (m) { return '<div style="padding:5px 9px;margin:3px 0;border-radius:10px;background:' + (m.mine ? '#dcf8c6' : '#f1f1f1') + ';font-size:13px">' + esc(m.text) + '</div>'; }).join('') + '</div>' : '');
      });
    }).catch(function () { gone(); });
  }
  window.rcTeamProfile = function (p) { ISTECH = false; view(p, p.k || 't', false, {}); };
  window.rcPerson = function (k) {
    var cu = window.__rcCur ? window.__rcCur() : {}, d = cu.d, p = d && d.people && d.people[k]; if (!p) return;
    if (k == (d.me || '')) return window.myProfile();
    ISTECH = k == 't'; view(p, k, false, cu);
  };
  var RN = { tech: 'فني', worker: 'فني', shop: 'محل', partner: 'محل', sup: 'مشرف', supervisor: 'مشرف', area: 'مشرف الحي', own: 'المالك', owner: 'المالك', cust: 'عميل', customer: 'عميل', staff: 'الإدارة' };
  window.myProfile = function () {
    api('/api/me').then(function (j) {
      var u = j.user || {}, w = j.worker || null; ISTECH = !!w;
      var p = { name: u.name || '', role: (u.staff && u.staff.roleName) || (((window.APP || {}).role !== 'cust' && RN[(window.APP || {}).role]) || RN[u.role] || RN[(window.APP || {}).role]) || '', photo: (w && w.photo) || u.photo || null, phone: u.phone || '', rating: w && w.ratingCount > 0 ? w.rating : null, ratingCount: w ? w.ratingCount : null, jobs: w ? w.jobs : null, gallery: w ? w.gallery : [], vehicle: w ? w.vehicle : (u.vehicle || null), idStatus: w ? w.idStatus : (u.idStatus || null), bio: u.bio || '', since: u.since || (w && w.since) || null, craftName: w && w.craftName, reviews: (w && w.reviews) || [], dist: w && w.dist };
      view(p, w ? 't' : 'c', true, {});
    }).catch(function (e) { say(e.message); });
  };
  /* ضغط أي تبويب من الشريط السفلي يغلق ملفي/الإعدادات ويفتح التبويب */
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#nav')) ['prsPg', 'setPg'].forEach(function (i) { var x = document.getElementById(i); if (x) x.remove(); }); }, true);
})();

/* شجرة الفريق: كل فني تحت محله وكل محل تحت مشرفه، بلون الاتصال. الضغط على أي عقدة يفتح صفحته: ملفه وفريقه والتحكم به منها (2026-12-25) */
(function () {
  var B = window.__bh, A = window.APP; if (!B || !A || typeof window.pTeam !== 'function') return;
  var esc = function (x) { return B.esc(x); }, api = function () { return B.api.apply(null, arguments); }, say = function () { return B.say.apply(null, arguments); }, ar = B.ar;
  var MGR = /^(shop|sup|own)$/.test(A.role), TREE = null, NODES = {}, CUR = null, ASK = null, MOVE = false;
  var COL = { on: '#2e9e5b', off: '#9aa3b5', paused: '#d33' }, STX = { on: 'متصل', off: 'غير متصل', paused: 'موقوف' };
  var KIND = { sup: 'مشرف', shop: 'محل', worker: 'فني', group: '' }, KCOL = { sup: '#2e7d32', shop: '#e07b12', worker: '#1b9e8a', group: '#233d7b' };
  var nm = function (x) { return esc(String(x || '')).replace(/'/g, ''); };
  var index = function (n) { NODES[n.id] = n; (n.children || []).forEach(index); };
  var tops = function () { var r = (TREE && TREE.roots) || []; if (A.role === 'shop') return r.length ? r[0].children : []; if (A.role === 'sup') return r.length && r[0].kind === 'sup' ? r[0].children : r; return r; };
  var TRF = 0, TRT = 0;
  var reload = function (then) { if (!MGR) return; clearTimeout(TRT); api('/api/me/team/tree').then(function (j) { TREE = j; TRF = 0; NODES = {}; (j.roots || []).forEach(index); if (then) then(); else if (window.TAB === 'team') window.draw(); }).catch(function () { TRF++; if (!TREE) { if (TRF >= 2 && window.TAB === 'team') { try { window.draw(); } catch (e) {} } TRT = setTimeout(function () { reload(); }, Math.min(30000, 2500 * TRF)); } }); };
  window.__treeRetry = function () { TRF = 0; try { window.draw(); } catch (e) {} reload(); };
  var circle = function (n, sz) { return '<span style="flex:none;width:' + sz + 'px;height:' + sz + 'px;line-height:' + sz + 'px;border-radius:50%;text-align:center;color:#fff;font-weight:800;font-size:' + Math.round(sz * 0.45) + 'px;background:' + (n.photo ? 'url(' + esc(n.photo) + ') center/cover' : KCOL[n.kind]) + ';box-shadow:0 0 0 3px ' + COL[n.state] + '">' + (n.photo ? '' : esc(String(n.name || '؟').charAt(0))) + '</span>'; };
  var unit = { sup: 'محلات', shop: 'فنيين' };
  var row = function (n, lvl) {
    var kids = (n.children || []), line = KIND[n.kind] + (n.kind == 'group' ? '' : ' · ' + STX[n.state]) + (kids.length ? ' · ' + ar(kids.length) + ' ' + (unit[n.kind] || 'محلات') : '') + (n.due ? ' · عليه ' + ar(n.due) + ' ريال' : '');
    return '<div onclick="tcNode(\'' + esc(n.id) + '\')" style="display:flex;align-items:center;gap:10px;margin:6px 0;margin-right:' + (lvl * 30) + 'px;padding:9px 10px;background:#fff;border-radius:12px;border-right:5px solid ' + COL[n.state] + ';cursor:pointer;box-shadow:0 1px 2px #0001">' + circle(n, 40) + '<div style="flex:1;min-width:0"><b>' + esc(n.name) + '</b><div class=sub data-l=1>' + esc(line) + '</div></div></div>' + kids.map(function (k) { return row(k, lvl + 1); }).join('');
  };
  var renderTree = function () {
    var t = tops(), legend = '<div style="display:flex;gap:10px;flex-wrap:wrap;font-size:12px;margin:6px 2px"><span><i style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + COL.on + '"></i> متصل</span><span><i style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + COL.off + '"></i> غير متصل</span><span><i style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + COL.paused + '"></i> موقوف</span></div>';
    if (!TREE) return TRF >= 2 ? '<div style="text-align:center;margin:30px 16px"><b>تعذّر تحميل شجرة الفريق</b><div class=sub style="margin:6px 0 12px">تحقق من الاتصال. نعيد المحاولة تلقائياً.</div><div class=btn onclick="__treeRetry()">أعد المحاولة</div></div>' : '<div class=sub style="text-align:center;margin:30px">جارٍ التحميل…</div>';
    if (!t.length) return '<div class=c style="text-align:center;padding:26px 14px"><div style="font-size:44px">🌱</div><div style="font-size:19px;font-weight:800;margin:8px 0 4px">لا أحد في فريقك بعد</div><div class=sub>من تدعوه من «الحملة» يظهر هنا بعد أن ينضم.</div></div>';
    return '<div class=c style="margin-bottom:0"><b>شجرة فريقي</b><div class=sub data-l=1>كل فني تحت محله وكل محل تحت مشرفه. اضغط أي اسم لفتح صفحته والتحكم به منها</div>' + legend + '</div>' + t.map(function (n) { return row(n, 0); }).join('');
  };
  /* صفحة العقدة: ملفه + فريقه + التحكم به */
  var ask = function () { return ASK ? '<div class=c style="border:2px solid #e8a600;background:#fff8e1;margin:8px 12px"><b>' + esc(ASK.q) + '</b><div style="display:flex;gap:8px;margin-top:8px"><div class=btn style="flex:1;margin:0;background:#1f7a4d" onclick="tcYes()">نعم</div><div class=btn style="flex:1;margin:0;background:#9aa3b5" onclick="tcNo()">لا</div></div></div>' : ''; };
  var bt = function (t, on, bg) { return '<div class=btn onclick="' + on + '" style="margin:6px 0 0;background:' + bg + '">' + t + '</div>'; };
  var secx = function (t, inner) { return '<div style="background:#fff;margin:8px 0;padding:12px 16px;box-shadow:0 1px 2px #0001"><b style="color:#075e54;font-size:14px;display:block;margin-bottom:6px">' + t + '</b>' + inner + '</div>'; };
  var controls = function (n) {
    if (A.role === 'shop' && n.kind !== 'worker') return '';
    var o = '';
    if (n.kind == 'worker') {
      o += n.state == 'paused' ? bt('▶ شغّله', 'tcPause(\'' + n.id + '\',false)', '#1f7a4d') : bt('⏸ أوقفه عن العمل', 'tcPause(\'' + n.id + '\',true)', '#c62828');
      if (n.due) o += '<div class=sub style="margin-top:6px">عليه ' + ar(n.due) + ' ريال مستحقة</div>' + bt('💰 ذكّره بالتحصيل', 'tcRemind(\'' + n.id + '\')', '#e8a600');
    } else if (n.kind == 'shop') {
      o += n.state == 'paused' ? bt('▶ شغّل المحل', 'tcShopPause(\'' + n.id + '\',false)', '#1f7a4d') : bt('⏸ أوقف المحل', 'tcShopPause(\'' + n.id + '\',true)', '#c62828');
      if ((n.children || []).length) o += bt('🔀 انقل عماله إلى محل آخر', 'tcMoveOpen()', '#8a5cf6');
      if (MOVE) { var to = Object.keys(NODES).map(function (k) { return NODES[k]; }).filter(function (x) { return x.kind == 'shop' && x.id != n.id && x.state != 'paused'; }); o += '<div style="margin-top:8px;background:#f3edff;border-radius:10px;padding:8px"><b style="font-size:13px">انقلهم إلى:</b>' + (to.length ? to.map(function (x) { return bt(esc(x.name), 'tcMove(\'' + x.id + '\')', '#233d7b'); }).join('') : '<div class=sub>لا محل نشط آخر في نطاقك</div>') + bt('إلغاء', 'tcNo()', '#9aa3b5') + '</div>'; }
    }
    return o ? secx('⚙️ التحكم به', o) : '';
  };
  window.tcOpen = function () {
    var n = NODES[CUR]; if (!n || !window.rcTeamProfile) return;
    var kids = (n.children || []).length ? secx('👥 فريقه (' + ar(n.children.length) + ')', n.children.map(function (k) { return row(k, 0); }).join('')) : '';
    window.rcTeamProfile({ name: n.name, phone: n.phone, photo: n.photo, rating: n.rating, ratingCount: n.ratingCount, jobs: n.jobs, role: KIND[n.kind], online: n.state == 'paused' ? null : n.state == 'on', stTxt: n.state == 'paused' ? '⏸ موقوف' : '', tdm: n.kind == 'group' ? null : [n.kind, n.id], uid: n.uid, k: n.kind == 'shop' ? 's' : n.kind == 'sup' ? 'a' : 't', extra: ask() + kids + controls(n) });
  };
  window.tcClose = function () { var o = document.getElementById('prsPg'); if (o) o.remove(); CUR = null; reload(); };
  window.tcNode = function (id) { var n = NODES[id]; if (!n || n.kind == 'group') return; CUR = id; ASK = null; MOVE = false; window.tcOpen(); reload(function () { if (CUR === id && NODES[id] && document.getElementById('prsPg')) window.tcOpen(); }); };
  window.tcAsk = function (q, act) { ASK = { q: q, act: act }; MOVE = false; window.tcOpen(); };
  window.tcNo = function () { ASK = null; MOVE = false; window.tcOpen(); };
  window.tcYes = function () { var a = ASK; ASK = null; if (!a) return; api(a.act[0], { method: 'POST', body: JSON.stringify(a.act[1] || {}) }).then(function (j) { say(a.act[2] ? a.act[2](j) : 'تم'); reload(function () { window.tcOpen(); }); }).catch(function (e) { say(e.message); window.tcOpen(); }); };
  window.tcPause = function (id, on) { var n = NODES[id]; window.tcAsk((on ? 'أوقف ' : 'شغّل ') + n.name + (on ? ' عن العمل؟ لن تصله طلبات حتى تعيده.' : ' من جديد؟'), ['/api/me/team/worker/' + id + '/' + (on ? 'pause' : 'resume'), {}, function () { return on ? 'أُوقف ' + n.name : 'أُعيد تشغيل ' + n.name; }]); };
  window.tcRemind = function (id) { var n = NODES[id]; window.tcAsk('ذكّر ' + n.name + ' بموعد التحصيل (عليه ' + ar(n.due) + ' ريال)؟ يصله تنبيه ورسالة منك.', ['/api/me/team/worker/' + id + '/remind', {}, function (j) { return 'ذُكّر ' + n.name + ' بمبلغ ' + ar(j.amount) + ' ريال'; }]); };
  window.tcShopPause = function (id, on) { var n = NODES[id]; window.tcAsk((on ? 'أوقف محل ' : 'شغّل محل ') + n.name + '؟', ['/api/me/team/shop/' + id + '/' + (on ? 'pause' : 'resume'), {}, function () { return on ? 'أُوقف المحل' : 'أُعيد تشغيل المحل'; }]); };
  window.tcMoveOpen = function () { MOVE = true; window.tcOpen(); };
  window.tcMove = function (to) { var f = NODES[CUR], t = NODES[to]; MOVE = false; window.tcAsk('انقل كل عمال «' + f.name + '» إلى «' + t.name + '»؟', ['/api/me/team/shop/' + f.id + '/move', { to: to }, function (j) { return 'نُقل ' + ar(j.moved) + ' عمال إلى ' + j.to; }]); };
  /* المراسلة الخاصة (من زر «مراسلة خاصة» في صفحة الشخص) */
  window.tcBack = function () { var o = document.getElementById('prsPg'); if (o) o.remove(); if (CUR && NODES[CUR]) window.tcOpen(); };
  window.tcDm = function (kind, id, name) {
    var o = document.getElementById('prsPg'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'prsPg'; o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:' + (window.__navBottom ? window.__navBottom() : 0) + 'px;z-index:9998;background:#efeae2;display:flex;flex-direction:column;direction:rtl';
    o.innerHTML = '<div style="background:#075e54;color:#fff;padding:14px 16px;display:flex;gap:10px"><span onclick="tcBack()" style="cursor:pointer;font-weight:800">‹ رجوع</span><b style="flex:1;text-align:center">' + esc(name) + ' · محادثة خاصة</b></div><div id=tcMs style="flex:1;overflow:auto;padding:10px"></div><div style="display:flex;gap:6px;padding:8px;background:#f0f0f0"><input id=tcIn placeholder="اكتب رسالة…" style="flex:1;padding:12px;border:1px solid #ccd;border-radius:22px;font:inherit"><span class=btn onclick="tcSend(\'' + kind + '\',\'' + id + '\')" style="margin:0;padding:12px 18px;background:#25a244">أرسل</span></div>';
    document.body.appendChild(o); tcLoad(kind, id);
  };
  var tcLoad = function (kind, id) { api('/api/me/team/dm/' + kind + (id && kind !== 'self' ? '/' + id : '')).then(function (j) { var m = document.getElementById('tcMs'); if (!m) return; m.innerHTML = (j.msgs || []).length ? j.msgs.map(function (x) { return '<div data-l=1 style="max-width:80%;margin:5px 0;padding:8px 12px;border-radius:12px;' + (x.mine ? 'margin-right:0;margin-left:auto;background:#dcf8c6' : 'background:#fff') + '"><small style="color:#667;display:block">' + esc(x.by || '') + '</small>' + esc(x.text) + '</div>'; }).join('') : '<div class=sub style="text-align:center;margin-top:30px">لا رسائل بعد. اكتب أول رسالة.</div>'; m.scrollTop = m.scrollHeight; }).catch(function (e) { say(e.message); }); };
  window.tcSend = function (kind, id) { var i = document.getElementById('tcIn'), t = i && i.value.trim(); if (!t) return; i.value = ''; api('/api/me/team/dm/' + kind + (id && kind !== 'self' ? '/' + id : ''), { method: 'POST', body: JSON.stringify({ text: t }) }).then(function () { tcLoad(kind, id); }).catch(function (e) { say(e.message); }); };
  /* من يديرني: للفني والمحل (دائرة المدير تفتح ملفه للمراسلة) */
  var TCP = {}, MG = null;
  window.tcProf = function (i) { var p = TCP[i]; if (p && window.rcTeamProfile) window.rcTeamProfile(p); };
  var loadMg = function () { if (A.role === 'tech' || A.role === 'shop') api('/api/me/team/managers').then(function (j) { MG = j; if (window.TAB === 'team') window.draw(); }).catch(function () {}); };
  var _p = window.pTeam;
  window.pTeam = function () {
    var h = _p();
    if (MGR && window.TV === 'tree') { var k = h.indexOf('</div>'); h = (k > 0 ? h.slice(0, k + 6) : '') + renderTree(); }
    if ((A.role === 'tech' || A.role === 'shop') && MG && (MG.items || []).length) h += '<div class=c style="margin-top:10px"><b>من يديرني</b><div class=sub>اضغط دائرته لفتح ملفه والمراسلة منه</div>' + MG.items.map(function (m, i) { TCP[i] = { name: m.name, phone: m.phone, photo: m.photo, role: m.role, tdm: ['self', ''], uid: m.userId, k: 'm' }; return '<div onclick="tcProf(' + i + ')" style="margin-top:8px;overflow:hidden;cursor:pointer"><span style="float:right;margin-left:10px;width:40px;height:40px;line-height:40px;border-radius:50%;text-align:center;color:#fff;font-weight:800;font-size:18px;background:' + (m.photo ? 'url(' + esc(m.photo) + ') center/cover' : '#233d7b') + '">' + (m.photo ? '' : esc(String(m.name || '؟').charAt(0))) + '</span><b>' + esc(m.name) + '</b><div class=sub>' + esc(m.role) + '</div></div>'; }).join('') + '</div>';
    return h;
  };
  reload(); loadMg();
  var _tl = window.__tmLoad; if (typeof _tl === 'function') window.__tmLoad = function () { _tl(); reload(); loadMg(); };
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('#nav'); if (t) setTimeout(function () { if (window.__tmLoad) window.__tmLoad(); else reload(); }, 300); }, true);
})();

/* ===== توحيد مظهر «ملفي» والأزرار وبطاقة الحملة (قرار المالك 2026-12-26): لون واحد للإجراء، الأحمر لما يوقف فقط، لا تمرير أفقي ===== */
(function () {
  var s = document.createElement('style'); s.id = 'uxFix'; s.textContent =
    'html,body,#app,#prsPg,#dmPg,#prSheet{overflow-x:hidden!important;max-width:100vw}' +
    '.c,.msg,.wait,.sub,.tx,#prsPg div,#dmPg div{overflow-wrap:anywhere}' +
    '#app .btn,#prsPg .btn,#dmPg .btn{padding:11px 14px;font-size:15px;border-radius:12px}' +
    '#prsPg .btn{background:#233d7b!important;color:#fff!important;width:auto}' +
    '#prsPg .btn[style*="#c62828"],#prsPg .btn[style*="c62828"]{background:#fff!important;color:#c62828!important;border:1.5px solid #c62828}' +
    '#prsPg .btn[id=prAdmOk],#prsPg .btn.wa{background:#25d366!important}' +
    '#app .c>.go,#app .c>button.go{padding:11px;font-size:15px;border-radius:12px;background:#233d7b}' +
    '.wait{background:#f1f3f9!important;color:#445!important}' +
    '.dd{background:#cfd5e3}.dd.d{background:#233d7b}.dd.cur{border-color:#233d7b;color:#233d7b}' +
    '#gcH{font-size:22px;line-height:1;padding:0!important}';
  document.head.appendChild(s);
})();

/* ===== «مرشدك» يلحّ (أمر المالك 2027-01-02): لا يهدأ مع المحل والمشرف حتى يتصل واحد من فريقهما على الأقل،
   ويلحّ على كل الأدوار يوم التحصيل حتى يُسدَّد. نقطة حمراء نابضة على أيقونة المرشد ما دام السبب قائماً،
   ويبدأ الإرشاد بنفسه عند كل فتح للتطبيق وكل 3 دقائق، دون أن يقاطع نافذة مفتوحة أو إرشاداً جارياً ===== */
(function () {
  var B = window.__bh, A = window.APP; if (!B || !A || !A.token || !/^(tech|shop|sup|own)$/.test(A.role)) return;
  var GAP = 10 * 60 * 1000, last = {}, VMN = {};   // عند كل فتح للتطبيق، ثم كل 10 دقائق ما دام السبب قائماً
  fetch('voice/guide.json').then(function (r) { return r.json(); }).then(function (j) { VMN = j || {}; }).catch(function () {});
  var st = document.createElement('style'); st.textContent = '@keyframes gcNagP{0%{box-shadow:0 0 0 0 #e53935aa}70%{box-shadow:0 0 0 10px #e5393500}100%{box-shadow:0 0 0 0 #e5393500}}#gcNag{position:absolute;top:-2px;right:-2px;width:13px;height:13px;border-radius:50%;background:#e53935;border:2px solid #fff;animation:gcNagP 1.2s infinite;pointer-events:none}';
  document.head.appendChild(st);
  var dot = function (on) { var h = document.getElementById('gcH'); if (!h) return; var e = document.getElementById('gcNag'); if (on && !e) { e = document.createElement('i'); e.id = 'gcNag'; h.appendChild(e); } if (!on && e) e.remove(); };
  var busy = function () { return !!(window.GC || document.getElementById('gcMenu') || document.getElementById('dmPg') || document.getElementById('prSheet') || document.getElementById('prsPg')); };
  var fire = function (key, say, task, voice) {
    if (busy() || Date.now() - (last[key] || 0) < GAP) return;
    last[key] = Date.now(); (window.__nagLog = window.__nagLog || []).push(key);
    try { window.parent.postMessage(JSON.stringify({ type: 'eye', tap: 'guide_nag:' + key }), '*'); } catch (e) {}
    B.say(say); var f = VMN[voice || say], wait = 2200;
    if (f) { try { var au = new Audio('voice/' + f); au.play().catch(function () {}); wait = 6500; } catch (e) {} }   // الجملة الأولى بصوت، ثم يبدأ الإرشاد بعدها
    setTimeout(function () { if (!busy() && window.gcStartKey) window.gcStartKey(task); }, wait);
  };
  var check = function () {
    B.api('/api/me/guide-nag').then(function (j) {
      window.__nag = j; var c = j.collect && j.collect.due, t = j.team && j.team.need; NEED = !!(c || t); dot(NEED);
      if (c) fire('collect', j.collect.say, j.collect.task, j.collect.voice); else if (t) fire('team', j.team.say, j.team.task, j.team.voice);
    }).catch(function () {});
  };
  var NEED = false; setInterval(function () { dot(NEED); }, 1500);   // المرشد يعيد رسم أيقونته أثناء الإرشاد فتُرسم النقطة من جديد
  setTimeout(check, 5000); setInterval(check, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { last = {}; setTimeout(check, 1500); } });
})();
