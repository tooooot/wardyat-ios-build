/* واجهة معلم المبنية على البروتوتايب: صفحات HTML بنفس أصناف البروتوتايب وببيانات الخادم الحقيقية.
   الدخول والجلسة من التطبيق (فلاتر): يمرّر العنوان والرمز في الرابط. */
(function () {
  var Q = new URLSearchParams(location.search);
  var API = Q.get('api') || '', TOK = Q.get('token') || '', PAGE = Q.get('page') || '';
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/\d/g, function (d) { return AR[d]; }); }
  function money(n) { n = Number(n) || 0; return ar(Math.round(n * 100) % 100 ? n.toFixed(2) : Math.round(n)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function get(p) { return fetch(API + p, { headers: { authorization: 'Bearer ' + TOK } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function toHost(msg) { try { parent.postMessage(msg, '*'); } catch (e) {} if (window.Host && window.Host.postMessage) window.Host.postMessage(JSON.stringify(msg)); }
  var root = document.getElementById('root');
  function show(html) { root.innerHTML = '<div class="page mi">' + html + '</div>'; }
  var CRAFT = {};
  var PAGES = {
    /* الفني ← المالية: فاتورتي الشهرية */
    'tech-fin': function () {
      return Promise.all([get('/api/worker/statement'), get('/api/config').catch(function () { return {}; })]).then(function (r) {
        var s = r[0], cfg = r[1];
        (cfg.crafts || []).forEach(function (c) { CRAFT[c.id] = c.name; });
        var items = s.items || [], inv = s.invoices || [], cur = inv.length ? inv[inv.length - 1] : null, t = s.totals || {};
        var pl = 0, sp = 0; items.forEach(function (x) { pl += +x.platform || 0; sp += +x.sponsor || 0; });
        var h = '<div class="pgh">المالية · فاتورتي الشهرية</div>';
        h += '<div class="card"><small class="mut">' + esc(cur ? cur.label : 'لا فاتورة بعد') + '</small><div class="big">' + money(t.due) + ' ريال</div>' +
          '<div class="sub" style="text-align:center">' + ar(cur ? cur.orders : 0) + ' طلباً · تصدر أول الشهر وتُسدَّد مرة واحدة قبل نهاية يوم ' + ar(s.dueDay || 5) + '</div>' +
          (+t.due > 0 ? '<div class="btn" id="pay">سدّدت</div>' : '') + '</div>';
        h += '<div class="card"><b>كشف الحساب</b>';
        if (!items.length) h += '<div class="sub" style="padding:10px 0">لا طلبات مكتملة بعد</div>';
        items.forEach(function (x) {
          h += '<div class="l"><span>' + esc(CRAFT[x.craft] || 'طلب') + ' · ' + money(x.collected) + ' ريال</span><b class="ok">+' + money(x.collected) + '</b></div>' +
            '<div class="l"><span>' + (x.dispute ? 'عمولة الطلب (اعتراض)' : 'عمولة الطلب') + '</span><b class="bad">−' + money(x.due) + '</b></div>';
        });
        h += '<div class="l"><span><b>رصيدك المتبقي</b></span><b>' + money(t.earned) + ' ريال</b></div></div>';
        if (items.length) h += '<div class="card"><b>توزيعها</b><div class="l"><span>المنصة</span><b>' + money(pl) + '</b></div><div class="l"><span>المحل</span><b>' + money(sp) + '</b></div></div>';
        show(h);
        var p = document.getElementById('pay'); if (p) p.onclick = function () { toHost({ type: 'open', route: 'earnings' }); };
      });
    }
  };
  function boot() {
    var f = PAGES[PAGE];
    if (!f) return show('<div class="pgh">قيد البناء</div>');
    f().catch(function () { show('<div class="card">تعذّر التحميل</div>'); }).then(function () { toHost({ type: 'ready', page: PAGE, h: document.body.scrollHeight }); });
  }
  boot();
})();
