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
    else { ORD.length = 0; rows.forEach(function (r) { ORD.push(r); }); }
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
})();
