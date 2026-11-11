'use strict';
// محرك طلاقة: دوال نقية (بلا DOM) تعمل في المتصفح والخادم. لا تعتمد على أي مزوّد تفريغ:
// تستقبل «النص المسموع» من أي متعرّف (مدمج في الهاتف الآن، سحابي لاحقاً) وتقارنه بالنص المتوقع.
(function (root) {
  const MARKS = /[ً-ْٰ]/g;
  // رموز حالة الكلمة: 0 صحيحة، 1 قيلت خطأً (استبدال)، 2 متروكة؛ وأعلام: 4 تردّد، 8 طُلبت مساعدة
  const OK = 0, SUB = 1, SKIP = 2, HES = 4, HELP = 8;

  // ───── الإنجليزية ─────
  const isEn = s => /[A-Za-z]/.test(s) && !/[\u0600-\u06FF]/.test(s);
  const NUMW = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
  function normEn(s) {
    return String(s || '').toLowerCase().replace(/\bcannot\b/g, 'cant').replace(/[\u2019']/g, '')
      .replace(/\b(\d{1,2})\b/g, (m, d) => NUMW[+d] || m).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function norm(s) {
    if (isEn(s)) return normEn(s);
    return String(s || '')
      .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^ء-غف-ي\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const sim = (a, b) => (!a.length && !b.length) ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length);
  // الكلمة «صحيحة» إن تطابقت بعد التطبيع، أو اختلفت بحرف واحد في كلمة من 4 حروف فأكثر (المتعرّف يخطئ أحياناً)
  const isMatch = (e, h) => e === h || (/^[a-z]+$/.test(e) ? (Math.min(e.length, h.length) >= 8 && lev(e, h) <= 1) : (Math.min(e.length, h.length) >= 4 && lev(e, h) <= 1));

  // محاذاة مسبقة (prefix): المسموع قد يكون جزءاً فقط مما قرأه الطفل حتى الآن؛ نهاية المتوقع حرّة.
  // تُرجع {frontier, st:[رمز لكل كلمة متوقعة حتى frontier], heard:[الكلمة المسموعة المقابلة أو '']}
  function align(E, H) {
    const n = E.length, m = H.length, INF = 1e9;
    const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
    const B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    D[0][0] = 0;
    const subCost = (e, h) => isMatch(e, h) ? 0 : Math.min(1.1, 0.4 + (1 - sim(e, h)) * 0.9);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const d = D[i][j]; if (d >= INF) continue;
      if (i < n && j < m) { const c = d + subCost(E[i], H[j]); if (c < D[i + 1][j + 1]) { D[i + 1][j + 1] = c; B[i + 1][j + 1] = 1; } }
      if (i < n) { const c = d + 1.0; if (c < D[i + 1][j]) { D[i + 1][j] = c; B[i + 1][j] = 2; } }   // كلمة متوقعة متروكة
      if (j < m) { const c = d + 0.55; if (c < D[i][j + 1]) { D[i][j + 1] = c; B[i][j + 1] = 3; } }   // كلمة زائدة مسموعة
    }
    // نهاية حرّة على المتوقع: أقل كلفة، وعند التساوي الأبعد
    let bi = 0, bc = INF;
    for (let i = 0; i <= n; i++) if (D[i][m] <= bc + 1e-9 && (D[i][m] < bc - 1e-9 || i > bi)) { bc = D[i][m]; bi = i; }
    const st = new Array(bi).fill(SKIP), heard = new Array(bi).fill('');
    let i = bi, j = m;
    while (i > 0 || j > 0) {
      const b = B[i][j];
      if (b === 1) { i--; j--; st[i] = isMatch(E[i], H[j]) ? OK : SUB; heard[i] = H[j]; }
      else if (b === 2) { i--; st[i] = SKIP; }
      else if (b === 3) { j--; }
      else break;
    }
    // آخر كلمة مستهلكة فعلياً (غير متروكة) تحدد التقدّم الحقيقي؛ المتروكات في الذيل لم يقرأها بعد
    let fr = bi; while (fr > 0 && st[fr - 1] === SKIP) fr--;
    return { frontier: fr, st: st.slice(0, fr), heard: heard.slice(0, fr) };
  }

  // دمج نتائج المتعرّف التراكمية بلا تكرار (Chrome على أندرويد يعيد كل نتيجة شاملة ما قبلها)
  function joinResults(results, alt = 0) {
    const out = [];
    for (const r of Array.from(results || [])) {
      const p = String((r[alt] || r[0] || {}).transcript || '').trim(); if (!p) continue;
      const last = out[out.length - 1];
      if (last !== undefined && (p.startsWith(last) || last.startsWith(p))) out[out.length - 1] = p.length >= last.length ? p : last;
      else out.push(p);
    }
    return out.join(' ');
  }

  // متتبّع القراءة: يستقبل النص المسموع التراكمي مع الزمن، ويحدد الكلمة الحالية والتردّد والمساعدة.
  function createTracker(expectedRaw, opts = {}) {
    const raw = expectedRaw.slice(), E = raw.map(norm), n = E.length;
    const helpAfter = (opts.helpAfter || 6) * 1000;
    let eStart = 0, hStart = 0, t0 = opts.now || 0;
    const fixed = new Array(n).fill(null);      // كلمات حُسمت يدوياً (تخطٍّ بعد مساعدة)
    const seen = new Array(n).fill(null);       // لحظة دخول كل كلمة في المستهلَك
    const helped = new Array(n).fill(false);
    let st = [], heardW = [], frontier = 0, lastAdv = t0, helpShown = -1, hLen = 0, started = false;
    const cur = () => eStart + st.length;

    function feed(text, now) {
      const H = norm(text).split(' ').filter(Boolean); hLen = H.length;
      if (!started && H.length) { started = true; lastAdv = now; }   // لا نعدّ التوقف قبل أن يبدأ الطفل الكلام فعلاً
      const a = align(E.slice(eStart), H.slice(hStart));
      const nf = eStart + a.frontier;
      if (nf > frontier) { for (let i = frontier; i < nf; i++) if (seen[i] == null) seen[i] = now; lastAdv = now; frontier = nf; }
      if (nf >= frontier) { st = a.st; heardW = a.heard; }   // إن راجع المتعرّف نصه للخلف نُبقي أعلى تقدّم
      return state(now);
    }
    function state() { return { frontier, done: frontier >= n && statusOf(n - 1) !== SKIP }; }
    function statusOf(i) { if (fixed[i] != null) return fixed[i]; const k = i - eStart; return (k >= 0 && k < st.length) ? st[k] : SKIP; }
    // تخطٍّ يدوي للكلمة الحالية (بعد المساعدة): نعتبرها متروكة+مساعدة ونكمل محاذاة ما بعدها من الصفر
    function skip(now) {
      if (frontier >= n) return state(now);
      // ثبّت ما سبق كما هو ثم ابدأ مقطعاً جديداً بعد الكلمة المتخطّاة
      for (let i = eStart; i < frontier; i++) if (fixed[i] == null) fixed[i] = st[i - eStart];
      fixed[frontier] = SKIP; helped[frontier] = true; if (seen[frontier] == null) seen[frontier] = now;
      frontier++; eStart = frontier; hStart = hLen; st = []; heardW = []; lastAdv = now; helpShown = -1;
      return state(now);
    }
    // هل الطفل متوقف؟ يُرجع فهرس الكلمة التي ينتظرها
    function tick(now) { if (!started || frontier >= n) return null; if (now - lastAdv >= helpAfter && helpShown !== frontier) return frontier; return null; }
    function help(i, now) { helped[i] = true; helpShown = i; lastAdv = now; }
    function finish(now) {
      if (frontier < n) { for (let i = eStart; i < frontier; i++) if (fixed[i] == null) fixed[i] = st[i - eStart]; }
      const w = [], g = [];
      let prev = t0; const gaps = [];
      for (let i = 0; i < n; i++) { const t = seen[i]; if (t != null) { gaps.push(Math.max(0, t - prev)); prev = t; } }
      const med = gaps.length ? gaps.slice().sort((a, b) => a - b)[gaps.length >> 1] : 0;
      const thr = Math.max(2500, med * 3);
      prev = t0;
      const subs = [];
      for (let i = 0; i < n; i++) {
        let code = i < frontier ? statusOf(i) : SKIP;
        if (code === undefined || code === null) code = SKIP;
        let gap = 0; if (seen[i] != null) { gap = seen[i] - prev; prev = seen[i]; }
        if (gap > thr && i < frontier && code !== SKIP) code |= HES;
        if (helped[i]) code |= HELP;
        w.push(code); g.push(Math.min(600, Math.round(Math.max(0, gap) / 100)));
        const k = i - eStart; if (fixed[i] == null && k >= 0 && k < st.length && st[k] === SUB && heardW[k]) subs.push([i, heardW[k]]);
      }
      // ما ثُبّت قبل التخطّي لا يحتفظ بالمسموع؛ نكتفي بما في المقطع الأخير
      return { w, g, subs: subs.slice(0, 12), secs: Math.max(1, Math.round((now - t0) / 1000)) };
    }
    return { feed, skip, tick, help, finish, state, get frontier() { return frontier; }, get n() { return n; } };
  }

  // قراءة موجَّهة تسلسلية بلا زر «انتهيت»: تُضيء كلمة واحدة، ولا ينتقل الطفل للتالية إلا بعد زمن معقول لقراءتها (يزيد بطول الكلمة)،
  // فلا يستطيع القفز فوق النص. نحفظ زمن كل كلمة ونعدّ التعثّر (زمن طويل) ونعرض المساعدة تلقائياً. تنتهي القراءة تلقائياً عند آخر كلمة.
  function createGuided(expectedRaw, opts = {}) {
    const raw = expectedRaw.slice(), n = raw.length, helpAfter = (opts.helpAfter || 5) * 1000, t0 = opts.now || 0;
    const lens = raw.map(w => Math.max(1, norm(w).replace(/\s/g, '').length));
    const minMs = i => Math.min(2500, 500 + 130 * lens[i]);        // أقل زمن معقول لقراءة الكلمة (يتناسب مع عدد حروفها)
    let frontier = 0, lastAdv = t0, helpShown = -1;
    const at = new Array(n).fill(null), helped = new Array(n).fill(false);
    function tap(now) {
      if (frontier >= n) return { ok: false, done: true, wait: 0 };
      const wait = minMs(frontier) - (now - lastAdv);
      if (wait > 0) return { ok: false, done: false, wait };      // لمسة مبكرة: لا تُحتسب
      at[frontier] = now; frontier++; lastAdv = now; helpShown = -1;
      return { ok: true, done: frontier >= n, wait: 0 };
    }
    function tick(now) { if (frontier >= n) return null; return (now - lastAdv >= helpAfter && helpShown !== frontier) ? frontier : null; }
    function help(i) { helped[i] = true; helpShown = i; }         // لا نعيد العدّاد: يُحسب زمن التعثّر كاملاً
    function finish(now) {
      const gaps = []; let prev = t0;
      for (let i = 0; i < n; i++) { if (at[i] != null) { gaps.push(at[i] - prev); prev = at[i]; } }
      const med = gaps.length ? gaps.slice().sort((a, b) => a - b)[gaps.length >> 1] : 0, thr = Math.max(3000, med * 2.5);
      const w = [], g = []; prev = t0;
      for (let i = 0; i < n; i++) {
        let code = OK, gap = 0;
        if (at[i] != null) { gap = at[i] - prev; prev = at[i]; if (gap > thr) code |= HES; } else code = SKIP;
        if (helped[i]) code |= HELP;
        w.push(code); g.push(Math.min(600, Math.round(Math.max(0, gap) / 100)));
      }
      return { w, g, subs: [], secs: Math.max(1, Math.round((now - t0) / 1000)) };
    }
    return { tap, tick, help, finish, minMs, get frontier() { return frontier; }, get n() { return n; } };
  }

  // ملخص رقمي لقراءة واحدة من مصفوفة الرموز
  function summarize(w, secs) {
    const n = w.length; let ok = 0, trouble = 0, skipped = 0, subs = 0, hes = 0, help = 0;
    for (const c of w) { const b = c & 3; if (b === OK) ok++; if (b === SKIP) skipped++; if (b === SUB) subs++; if (c & HES) hes++; if (c & HELP) help++; if (b !== OK || (c & (HES | HELP))) trouble++; }
    return { n, ok, acc: n ? Math.round(ok / n * 100) : 0, trouble: n ? Math.round(trouble / n * 100) : 0, skipped, subs, hes, help, wcpm: Math.round(ok / (Math.max(1, secs, n * 0.3) / 60)) };
  }

  // تقطيع كلمة مشكّلة إلى مقاطع للعرض عند المساعدة. يعتمد على التشكيل الكامل في النص الأصلي.
  function syllabify(word) {
    if (isEn(word)) return syllabifyEn(word);
    const w = String(word || '').replace(/[^ء-يً-ْٰ]/g, '');
    const cl = []; for (const ch of w) { if (/[ً-ْٰ]/.test(ch)) { if (cl.length) cl[cl.length - 1] += ch; } else cl.push(ch); }
    const hasV = c => /[ً-ِٰ]/.test(c);   // فتحة ضمة كسرة وتنوين (السكون لا)
    const out = []; let cur = '', curV = false;
    for (const c of cl) {
      if (hasV(c)) { if (curV) { out.push(cur); cur = c; } else cur += c; curV = true; }
      else cur += c;
    }
    if (cur) out.push(cur);
    return out;
  }

  // تقطيع تقريبي للمقاطع الإنجليزية للعرض (V-CV، VC-CV، وحفظ الثنائيات والمزائج)
  let EN_SYL = {};   // جدول تقطيع مُراجَع يدوياً (يُحمَّل من wrd_en/index.json)؛ القواعد احتياط للكلمات الجديدة
  const setEnSyl = idx => { EN_SYL = {}; for (const [k, v] of Object.entries(idx || {})) if (v && v.y) EN_SYL[k.replace(/'/g, '')] = v.y; };
  function syllabifyEn(word) {
    const w = String(word || '').toLowerCase().replace(/[^a-z]/g, ''); if (EN_SYL[w]) return EN_SYL[w].slice(); if (w.length <= 3) return [w];
    const V = c => 'aeiou'.includes(c);
    const isV = (i) => V(w[i]) || (w[i] === 'y' && i > 0);
    let g = []; let i = 0;
    while (i < w.length) { if (isV(i)) { let j = i; while (j < w.length && isV(j)) j++; g.push([i, j]); i = j; } else i++; }
    // e صامتة في آخر الكلمة بعد حرف ساكن: تُدمج مع ما قبلها (cake، make) إلا -le (ta-ble)
    if (g.length > 1) { const l = g[g.length - 1]; if (w[l[0]] === 'e' && l[1] === w.length && l[1] - l[0] === 1 && !/[^aeiou]le$/.test(w)) g.pop(); }
    if (g.length <= 1) return [w];
    const DIG = ['th', 'sh', 'ch', 'ph', 'wh', 'ck', 'ng', 'gh'], BL = ['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'tw'];
    const cuts = [];
    for (let k = 0; k < g.length - 1; k++) {
      const a = g[k][1], b = g[k + 1][0], cons = w.slice(a, b);
      if (cons.length === 0) cuts.push(a);
      else if (cons.length === 1) cuts.push(a);                      // V-CV
      else if (DIG.includes(cons.slice(0, 2)) && cons.length === 2) cuts.push(a);
      else if (DIG.includes(cons.slice(0, 2)) && cons.length >= 3) cuts.push(a + 2);   // neigh-bor: الثنائية تبقى مع ما قبلها
      else if (cons.length >= 2 && (BL.includes(cons.slice(-2)))) cuts.push(b - 2);
      else cuts.push(a + 1);                                          // VC-CV
    }
    const out = []; let st = 0; for (const c of cuts.concat([w.length])) { if (c > st) out.push(w.slice(st, c)); st = c; }
    // -ing/-ed/-tion تبقى مقطعاً واحداً
    return out.length ? out : [w];
  }
  // سمات الكلمة لتحليل مناطق التعثر (تُحسب من النص المشكّل الأصلي)
  function featuresEn(word) {
    const b = normEn(word), f = [];
    if (b.length >= 7) f.push('long'); else if (b.length <= 3) f.push('short');
    if (/(th|sh|ch|ph|wh|ck|ng)/.test(b)) f.push('digraph');
    if (/(ea|ee|oo|ou|ai|ay|oa|ow|ie|igh|oi|oy)/.test(b)) f.push('vowelteam');
    if (/[^aeiou]e$/.test(b)) f.push('silent_e');
    if (/(.)\1/.test(b)) f.push('double');
    if (/(ing|ed|tion|sion|ly|ful|ness|ment)$/.test(b)) f.push('ending');
    if (/(bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|sc|sk|sl|sm|sn|sp|st|sw|tr|tw)/.test(b)) f.push('blend');
    if (/(ight|ough|augh|ould)/.test(b)) f.push('irregular');
    return f;
  }
  function features(word) {
    if (isEn(word)) return featuresEn(word);
    const base = norm(word), f = [];
    if (base.length >= 6) f.push('long'); else if (base.length <= 3) f.push('short');
    if (/ّ/.test(word)) f.push('shadda');
    if (/[ً-ٍ]/.test(word)) f.push('tanween');
    if (/[أإؤئء]/.test(word)) f.push('hamza');
    if (/^(ال|وال|بال|لل|فال|كال)/.test(base)) f.push('al');
    if (/[ذثظضصطغخ]/.test(base)) f.push('hard');
    if (/(ا|و|ي)$/.test(base) && base.length > 3) f.push('madd');
    return f;
  }
  const CONF = ['بتثني', 'جحخ', 'دذ', 'رز', 'سش', 'صض', 'طظ', 'عغ', 'فق', 'هح'];
  const CONF_EN = ['bd', 'pq', 'mn', 'fv', 'sz', 'cs', 'gj', 'ck', 'il', 'ui', 'eo', 'au'];
  function confusion(e, h) {
    if (!e || !h || e.length !== h.length) return [];
    if (/^[a-z]+$/.test(e)) { const o = []; for (let i = 0; i < e.length; i++) if (e[i] !== h[i]) { const g = CONF_EN.find(s => s.includes(e[i]) && s.includes(h[i])); if (g) o.push([e[i], h[i]].sort().join('')); } return o.length <= 2 ? o : []; }
    const out = [];
    for (let i = 0; i < e.length; i++) if (e[i] !== h[i]) {
      const g = CONF.find(s => s.includes(e[i]) && s.includes(h[i]));
      if (g) out.push([e[i], h[i]].sort().join(''));
    }
    return out.length <= 2 ? out : [];
  }

  const api = { setEnSyl, isEn, syllabifyEn, norm, lev, sim, isMatch, align, joinResults, createTracker, createGuided, summarize, syllabify, features, confusion, OK, SUB, SKIP, HES, HELP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
