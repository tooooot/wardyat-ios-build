'use strict';
// أدوات مشتركة: الاتصال بالخادم + مقارنة التسميع بالنص
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  kids.flat(Infinity).forEach(c => { if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(c)); });
  return e;
};
// ── العمل بلا إنترنت: آخر حالة تُحفظ بالجهاز، وتسجيل صفحة التلاوة يُؤجَّل ثم يُرسَل عند عودة الاتصال ──
const OFL = {
  g: k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } },
  s: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  kid: p => (/^v2\/kids\/([^\/?]+)/.exec(p) || [])[1],
  busy: false,
  async flush() {
    if (OFL.busy) return; OFL.busy = true;
    try {
      let q = OFL.g('ofl_q') || [];
      while (q.length) {
        const it = q[0];
        let r; try { r = await fetch('/api/' + it.path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(it.sess ? { 'X-Session': it.sess } : {}) }, body: JSON.stringify(it.body) }); } catch (_) { break; }   // لا اتصال: نبقيه
        if (r.status >= 500) break;
        q.shift(); OFL.s('ofl_q', q);   // نجح، أو 409 مسجّل سابقاً، أو رُفض: لا نكرره
      }
    } finally { OFL.busy = false; }
  },
  queued: () => (OFL.g('ofl_q') || []).length,
  // تقدير الحالة محلياً بعد تسجيل صفحة بلا اتصال
  apply(path, body, st) {
    if (!st) return null; st = JSON.parse(JSON.stringify(st)); const R = st.reading;
    if (/\/read-page$/.test(path)) { st.readPage = +body.page || st.readPage; return st; }
    if (/\/read$/.test(path) && R) { R.done = (R.done || 0) + 1; R.left = Math.max(0, (R.target || 0) - R.done); R.complete = R.target > 0 && R.done >= R.target; st.readPage = ((+body.page || 0) % 604) + 1; st.offlinePending = true; }
    return st;
  },
};
if (typeof window !== 'undefined') window.addEventListener('online', () => OFL.flush());
async function api(path, method = 'GET', body) {
  const sess = (() => { try { return localStorage.getItem('ayah_session'); } catch (_) { return null; } })(), kid = OFL.kid(path);
  let r;
  try { r = await fetch('/api/' + path, { method, headers: { 'Content-Type': 'application/json', ...(sess ? { 'X-Session': sess } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) {   // لا اتصال
    if (kid && method === 'GET') { const c = OFL.g('ofl_st_' + kid); if (c && c.reading) return Object.assign({}, c, { offline: true }); }
    if (kid && method === 'POST' && /\/read(-page)?$/.test(path)) {
      const q = OFL.g('ofl_q') || []; q.push({ path, body, sess }); OFL.s('ofl_q', q);
      const st = OFL.apply(path, body || {}, OFL.g('ofl_st_' + kid)); if (st) { OFL.s('ofl_st_' + kid, st); return Object.assign({}, st, { offline: true }); }
    }
    throw e;
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'خطأ'), { status: r.status });
  if (kid && j && j.reading) { OFL.s('ofl_st_' + kid, j); if (method === 'GET' && OFL.queued()) OFL.flush(); }
  return j;
}
const AR_DIGITS = n => String(n); // أرقام لاتينية: أوضح في الخط ولا تلخبط الاتجاه

// تطبيع النص العربي للمقارنة: إزالة التشكيل والتطويل وتوحيد الأشكال
function norm(s) {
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
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && lev(a, b) <= 1);

// يرجع {score, hit:[bool لكل كلمة متوقعة]} بمحاذاة LCS بين المتوقع والمسموع
function compare(expectedClean, heard) {
  const E = norm(expectedClean).split(' ').filter(Boolean);
  const H = norm(heard).split(' ').filter(Boolean);
  const n = E.length, m = H.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = same(E[i], H[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (same(E[i], H[j])) { hit[i] = true; i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return { score: n ? L[0][0] / n : 0, hit };
}
// دمج نتائج التعرّف على الكلام بلا تكرار: Chrome على أندرويد يعيد كل نتيجة تراكمية تشمل ما قبلها (فتتكرر الكلمة 4-5 مرات إن ضممنا النتائج)،
// فإذا بدأت نتيجة بنص السابقة (أو العكس) نأخذ الأطول فقط. alt = ترتيب البديل (0 الأرجح).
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

// استماع حيّ للتلاوة: E = [{w: كلمة مطبَّعة, v?: افتراضية (البسملة قبل السورة، اختيارية)}] بترتيب الصفحة؛ st = {pos, used, bad}؛
// H = كلمات المسموع المطبَّعة (تراكمية في الجلسة). يرجع {hits:[فهارس], err: فهرس الكلمة الخاطئة أو null, kind}.
// آخر كلمة مسموعة تبقى معلّقة (غير مستقرة) ما لم تكن final. خطأ = تخطٍّ لكلمة/كلمات، أو كلمتان متتاليتان لا تطابقان.
const sameW = (a, b) => same(a, b) || (Math.min(a.length, b.length) >= 7 && lev(a, b) <= 2);
function liveAlign(E, st, H, final) {
  const hits = []; let err = null, kind = '';
  const lim = final ? H.length : Math.max(st.used, H.length - 1);
  while (st.used < lim && err === null && st.pos < E.length) {
    const h = H[st.used], e = E[st.pos];
    if (e.v) {   // البسملة الافتراضية: إن لم تُقرأ تُتجاوز
      if (sameW(e.w, h)) { st.pos++; st.used++; continue; }
      while (st.pos < E.length && E[st.pos].v) st.pos++;
      continue;
    }
    if (sameW(e.w, h)) { hits.push(st.pos); st.pos++; st.used++; st.bad = 0; continue; }
    const n1 = E[st.pos + 1];
    if (n1 && !n1.v && sameW(e.w + n1.w, h)) { hits.push(st.pos, st.pos + 1); st.pos += 2; st.used++; st.bad = 0; continue; }   // كلمتان التصقتا
    let k = 0;
    for (let j = 1; j <= 3 && st.pos + j < E.length; j++) { const f = E[st.pos + j]; if (!f.v && sameW(f.w, h) && (j === 1 || f.w.length >= 3)) { k = j; break; } }
    if (k) { err = st.pos; kind = 'skip'; break; }
    if (st.pos > 0 && E[st.pos - 1].w && sameW(E[st.pos - 1].w, h)) { st.used++; continue; }   // أعاد كلمة قالها
    st.bad = (st.bad || 0) + 1; st.used++;
    if (st.bad >= 2) { err = st.pos; kind = 'wrong'; }
  }
  return { hits, err, kind };
}
if (typeof module !== 'undefined') module.exports = { norm, compare, joinResults, liveAlign };
