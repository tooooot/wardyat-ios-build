function __H(){var w=window;try{while(w!==w.parent&&w.parent.location.origin===w.location.origin)w=w.parent}catch(e){}return w}
/* ربط بيانات البروتوتايب بالخادم الحقيقي (وضع التطبيق فقط).
   كود البروتوتايب لا يُعدَّل: نستبدل مصفوفاته (TH, ORD, ORC, FE, CDIR) ثم نعيد الرسم. ما لم يُربط بعد يبقى كما في البروتوتايب. */
(function () {
  if (!window.APP) return;
  var A = window.APP;
  function get(p) { return fetch(A.api + p, { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var DIG = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/\d/g, function (d) { return DIG[d]; }); }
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
  var STT = { open: 'بانتظار عروض', searching: 'نبحث لك عن حرفي', waiting: 'مسجّل ونتابعه', assigned: 'تم قبول الفني', enroute: 'الفني في الطريق', arrived: 'وصل الفني', inspecting: 'يعاين العطل', quoted: 'فاتورة بانتظارك', awaiting_payment: 'بانتظار الدفع', done: 'اكتمل', disputed: 'شكوى', cancelled: 'ملغى', rejected: 'مرفوض', frozen: 'مجمّد' };
  function redraw() { try { draw(); } catch (e) {} }
  function reqRow(x, i) {
    var cn = x.craftName || CRAFT[x.craft] || 'طلب';
    var st = STAT[x.status] || 'p';
    return { id: x.id || i + 1, t: cn + (x.desc ? ' · ' + String(x.desc).slice(0, 40) : ''), a: (x.statusText || STT[x.status] || '') + (x.price ? ' · ' + ar(x.price) + ' ريال' : ''), s: st, real: x };
  }
  function setOrders(items) {
    var rows = items.map(reqRow);
    if (A.role === 'cust') { ORC.length = 0; rows.forEach(function (r) { ORC.push(r); }); }
    else { window.NCUST = rows.length; ORD.length = 0; rows.forEach(function (r) { ORD.push(r); }); }
  }
  function ordersPath() {
    var tok = A.shopToken;
    if (A.role === 'cust') return ['/api/requests/active', function (j) { return j.request ? [j.request] : []; }];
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
  window.stepDo = function () { host('profile'); };
  window.acctCard = function () {
    function row(t, ty, red) { return '<div class=tr onclick="host(\'' + ty + '\')" style="cursor:pointer"><div class=tx' + (red ? ' style="color:#c62828"' : '') + '>' + t + '</div><span>‹</span></div>'; }
    return '<div class=c style="border:2px dashed #233d7b;background:#f4f6ff">' + (A.role === 'own' ? row('🧪 بيئة التجربة: جرّب أي دور بحساب معزول', 'tryroom') : '') + (/[?&]try=1/.test(location.search) ? row('↩ عودة لحساب المالك', 'tryback') : '') + row('ما انربط حسابي بالدعوة؟', 'claim') + row('تسجيل الخروج', 'logout') + row('حذف حسابي', 'delete', 1) + '</div>';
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
      var idOk = w.idStatus === 'approved', priced = w.prices && Object.keys(w.prices).length > 0; window.REAL = window.REAL || {}; window.REAL.priced = !!priced; window.REAL.shopName = w.shopName || (w.shop && w.shop.name) || ''; if (w.radiusKm) { window.PRG = w.radiusKm; }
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

  /* ===== فريقي: الحملة من دعواتك الحقيقية ===== */
  var TMD = null;
  function teamState(i) { if (i.status === 'linked') return 3; var n = (i.stg && i.stg.n != null) ? +i.stg.n : 1; return n >= 5 ? 3 : n >= 3 ? 2 : n === 2 ? 1 : 0; }
  window.tmOrders = function (r) { return TMD && TMD.orders != null ? ar(TMD.orders) : ar(r * 3); };
  window.tmEarn = function (r, p) { return TMD && TMD.earned != null ? ar(TMD.earned) : ar(r * 3 * p); };
  window.tmLbl = function (e) { return TMD ? (e ? '' : 'طلباً أنجزوها') : (e ? ' (مثال)' : 'طلباً (مثال)'); };
  window.teamSend = function () { host('team'); };
  var _pTeam = window.pTeam;
  window.pTeam = function () {
    if (TMD && !NM.length) {
      var seg = '<div class=seg><span class="' + (TV == 'camp' ? 'on' : '') + '" onclick="TV=\'camp\';draw()">الحملة</span><span class="' + (TV == 'tree' ? 'on' : '') + '" onclick="TV=\'tree\';draw()">شجرة فريقي</span></div>';
      if (TV == 'tree') return seg + '<div class=c style="text-align:center;color:#778">لا أحد بعد: ادعُ أول شخص وسيظهر هنا</div>';
      return seg + '<div class=imp><div><b>٠</b><span>دعوت</span></div><div><b>٠</b><span>سجّل</span></div></div><div class=c style="padding:16px"><div style="font-size:19px;font-weight:800;margin:4px 0 8px">ابدأ بشخص واحد من جهات اتصالك</div><div class="btn wa" onclick="host(\'team\')">اختر زميلك</div></div>';
    }
    return _pTeam();
  };
  (function () {
    var path = null, filt = function (x) { return x; };
    if (A.role === 'tech') path = '/api/worker/team';
    else if (A.role === 'shop' && A.shopToken) { path = '/api/partner/' + A.shopToken + '/invites'; filt = function (x) { return x.filter(function (i) { return i.type === 'worker'; }); }; }
    else if (A.role === 'sup' || A.role === 'own') path = '/api/admin/invites';
    if (!path) return;
    get(path).then(function (j) {
      var items = filt(j.items || []);
      NM.length = 0; tst.length = 0;
      items.forEach(function (i) { NM.push((i.name || 'بلا اسم') + (i.craft && CRAFT[i.craft] ? ' (' + CRAFT[i.craft] + ')' : '')); tst.push(teamState(i)); });
      TMD = { orders: j.stats ? j.stats.orders : null, earned: j.stats ? j.stats.earned : null };
      if (items.length) cur = tst.findIndex(function (v) { return v < 2; });
      if (cur < 0) cur = 0;
      if (TAB === 'team') redraw();
    }).catch(function () {});
  })();

  /* مالية المالك الحقيقية (قراءة) */
  if (A.role === 'own' && typeof pFinOwn === 'function') {
    var FINR = null;
    pFinOwn = function () {
      if (!FINR) return '<div class=sub style="text-align:center;margin-top:40px">جارٍ التحميل…</div>';
      function n(v) { return ar(Math.round((v || 0) * 100) / 100); }
      var rows = [['طلبات بعمولة', FINR.orders], ['محصّل من الفنيين (ريال)', FINR.collectedFromWorkers], ['مستحق على الفنيين (ريال)', FINR.dueFromWorkers], ['حصة المنصة (ريال)', FINR.platformShare], ['حصص الكفلاء المستحقة (ريال)', FINR.sponsorAccrued], ['حصص الكفلاء المعلّقة (ريال)', FINR.sponsorHeld], ['حصص الكفلاء المدفوعة (ريال)', FINR.sponsorPaid]];
      var h = '<div class=hero style="margin:12px"><small>مستحق على الفنيين (ريال)</small><b>' + n(FINR.dueFromWorkers) + ' ريال</b></div><div class=c>';
      rows.forEach(function (r) { h += '<div class=tr><div class=tx>' + r[0] + '</div><b>' + n(r[1]) + '</b></div>'; });
      h += '</div><div class=btn onclick="host(\'finance\')">افتح الشاشة المالية الكاملة</div>';
      return h;
    };
    fetch(A.api + '/api/admin/finance', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) { FINR = j; redraw(); }).catch(function () {});
  }

  if (A.role === 'shop' && A.shopToken) {
    fetch(A.api + '/api/partner/' + A.shopToken + '/menu', { headers: { authorization: 'Bearer ' + A.token } }).then(function (r) { return r.json(); }).then(function (j) { window.REAL = window.REAL || {}; window.REAL.shopPriced = Object.keys(j.menu || {}).length > 0; redraw(); }).catch(function () {});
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
      tcn = function () { return w.filter(isOpen).length; };
      pTC = function () {
        var h = '<div class=sub style="text-align:center;margin:10px 0">بلاغات فنيّيك وكل ما يخصّهم هنا. شكاوى العملاء في «الطلبات».</div>';
        if (!w.length) h += '<div class=sub style="text-align:center;margin-top:30px">لا بلاغات من فنيّيك بعد</div>';
        w.slice().sort(function (a, b) { return isOpen(b) - isOpen(a); }).forEach(function (t) {
          var c = isOpen(t) ? '#c62828' : '#2e9e5b';
          h += '<div class=opt2 style="border-right:6px solid ' + c + '" onclick="host(\'tickets\')"><span class=ms>flag</span><div><b>' + (t.workerName || 'فني') + '</b><small>' + (t.categoryName || '') + (t.text ? ' · ' + String(t.text).slice(0, 50) : '') + '</small></div><span class=pt style="background:' + c + '22;color:' + c + '">' + (isOpen(t) ? 'ينتظر قرارك' : 'مغلق') + '</span></div>';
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
    document.addEventListener('click', function (ev) {
      var el = ev.target && ev.target.closest ? ev.target.closest('[id],.btn,.nav div,.opt2,.tr') : null;
      if (!el) return;
      var k = el.id || (el.className && String(el.className).split(' ')[0]) || el.tagName;
      eye({ tap: 'p_' + k.replace(/[0-9]+/g, '') });
    }, true);
  })();
})();

/* نطاق عمل الفني: يُحفظ في الخادم (٥–٢٥ كم) من صفحة النموذج نفسها بدل شاشة الإعدادات القديمة */
(function () { var T; window.rgSave = function () { clearTimeout(T); T = setTimeout(function () { var P = window.APP; if (!P || P.role !== 'tech') return; fetch(P.api + '/api/worker/settings', { method: 'POST', headers: { authorization: 'Bearer ' + P.token, 'content-type': 'application/json' }, body: JSON.stringify({ radiusKm: window.PRG }) }).catch(function () {}); }, 600); }; })();
