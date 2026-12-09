// تشخيص الأجهزة: سجل لكل جهاز (أحداث من التطبيق + أحداث الخادم المربوطة بمعرّف الجهاز x-dl-did).
// الخصوصية: لا نصوص شاشات ولا إيميلات كاملة؛ نوع الحدث ونتيجته فقط.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
let FILE = null; let dev = {}; let dirty = false; let listener = null;
// نوع الجهاز ونظامه من متصفحه (التطبيق لا يرسلهما دائماً)
function fromUa(ua) {
  const a = /Android ([\d.]+); ([^;)]+?)(?: Build|\))/.exec(ua);
  if (a) return { os: 'Android ' + a[1], model: a[2] === 'K' ? 'Android' : a[2] };
  const i = /(iPhone|iPad)[^)]*? OS (\d+[_\d]*)/.exec(ua);
  return i ? { model: i[1], os: 'iOS ' + i[2].replace(/_/g, '.') } : {};
}
const MAX_EV = 300; const MAX_DEV = 2000;
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const maskMail = (s) => String(s || '').replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+)/g, '$1***@$2');
function init(dir) {
  FILE = path.join(dir, 'devdiag.json');
  try { dev = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { dev = {}; }
  setInterval(save, 15000).unref();
}
function save() {
  if (!dirty || !FILE) return; dirty = false;
  try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(dev), { mode: 0o600 }); fs.renameSync(FILE + '.tmp', FILE); } catch (_) {}
}
const okId = (s) => /^[A-Za-z0-9_-]{8,40}$/.test(String(s || ''));
function touch(did, info, user, ua) {
  let d = dev[did];
  if (!d) {
    if (Object.keys(dev).length >= MAX_DEV) { const old = Object.entries(dev).sort((a, b) => a[1].last - b[1].last)[0]; if (old) delete dev[old[0]]; }
    d = dev[did] = { did, first: Date.now(), ev: [] };
  }
  d.last = Date.now();
  if (ua) { d.ua = clip(ua, 180); const g = fromUa(String(ua)); for (const k in g) if (!d[k]) d[k] = clip(g[k], 40); }
  if (info && typeof info === 'object') for (const k of ['platform', 'model', 'os', 'ver', 'build', 'lang', 'net', 'pkg']) if (info[k] != null) d[k] = clip(info[k], 40);
  if (user) d.user = { id: user.id, name: clip(user.name, 30), role: user.role, mail: maskMail(user.email) };
  return d;
}
function push(d, e) {
  const row = { t: e.t || Date.now(), s: e.s || 'app', k: clip(e.k, 30), m: maskMail(clip(e.m, 240)) };
  d.ev.push(row);
  if (listener) listener(d, row);
  if (d.ev.length > MAX_EV) d.ev.splice(0, d.ev.length - MAX_EV);
  dirty = true;
}
// من التطبيق
function ingest(body, user, ua) {
  const did = body && body.did; if (!okId(did)) return false;
  const d = touch(did, body.info, user, ua);
  const evs = Array.isArray(body.events) ? body.events.slice(0, 60) : [];
  for (const e of evs) if (e && e.k) push(d, { t: Number(e.t) > 1e12 ? Number(e.t) : Date.now(), s: 'app', k: e.k, m: e.m });
  dirty = true; return true;
}
// من الخادم (يُربط بالجهاز إن أرسل الترويسة، وإلا بمفتاح ip+ua المجزّأ)
function rec(req, k, m, user) {
  try {
    const h = req.headers['x-dl-did'];
    const ua = req.headers['user-agent'] || '';
    let did = okId(h) ? h : null;
    if (!did) { const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); did = 'x' + crypto.createHash('sha1').update(ip + '|' + ua).digest('hex').slice(0, 14); }
    const d = touch(did, null, user, ua); push(d, { s: 'srv', k, m });
  } catch (_) {}
}
function list(q) {
  q = String(q || '').toLowerCase();
  return Object.values(dev).filter((d) => !q || JSON.stringify([d.did, d.model, d.user, d.platform, d.ua]).toLowerCase().includes(q))
    .sort((a, b) => b.last - a.last).slice(0, 200)
    .map((d) => ({ ...d, ev: d.ev.slice(-80), n: d.ev.length, fails: d.ev.filter((e) => /fail|err|reject|denied/i.test(e.k)).length }));
}
const PAGE = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تشخيص الأجهزة</title>
<style>body{font:14px system-ui;margin:0;background:#f4f6fb;color:#1c2540}header{position:sticky;top:0;background:#233d7b;color:#fff;padding:10px 14px;display:flex;gap:8px;align-items:center}input{flex:1;padding:8px;border-radius:8px;border:0;font:inherit}
.d{background:#fff;margin:10px;border-radius:12px;padding:10px 12px;box-shadow:0 1px 3px #0002}.h{display:flex;justify-content:space-between;gap:8px;cursor:pointer}.b{font-size:12px;color:#556}.bad{color:#c0261b;font-weight:700}
.ev{display:none;margin-top:8px;font:12px/1.6 ui-monospace,monospace;direction:ltr;text-align:left;max-height:420px;overflow:auto}.open .ev{display:block}.e{border-top:1px solid #eef}.srv{color:#0b6b3a}.app{color:#233d7b}.f{color:#c0261b}</style>
<header><b>تشخيص الأجهزة</b><input id=q placeholder="بحث: اسم / موديل / نظام / معرّف" oninput=go()></header><div id=o></div>
<script>const B=location.pathname.replace(/\\/$/,'');let T;function go(){clearTimeout(T);T=setTimeout(load,250)}
const ago=t=>{const s=(Date.now()-t)/1000;return s<90?'الآن':s<5400?Math.round(s/60)+' د':s<172800?Math.round(s/3600)+' س':Math.round(s/86400)+' يوم'};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
async function load(){const r=await fetch(B+'/list?q='+encodeURIComponent(q.value));const j=await r.json();o.innerHTML=j.map(d=>'<div class=d onclick="this.classList.toggle(\\'open\\')"><div class=h><b>'+esc(d.model||d.ua||d.did)+' · '+esc(d.platform||'')+' '+esc(d.os||'')+'</b><span>'+ago(d.last)+(d.fails?' <span class=bad>⚠ '+d.fails+'</span>':'')+'</span></div><div class=b>'+esc(d.user?d.user.name+' ('+d.user.role+') '+d.user.mail:'بلا حساب')+' · نسخة '+esc(d.ver||'?')+' ('+esc(d.build||'?')+') · '+esc(d.net||'')+' · '+d.n+' حدث</div><div class=ev>'+d.ev.slice().reverse().map(e=>'<div class="e '+e.s+(/fail|err|reject|denied/i.test(e.k)?' f':'')+'">'+new Date(e.t).toISOString().slice(5,19).replace('T',' ')+' ['+e.s+'] '+esc(e.k)+' '+esc(e.m)+'</div>').join('')+'</div></div>').join('')||'<p style=padding:14px>لا أجهزة بعد</p>'}
load();setInterval(load,15000)</script></html>`;
const onEvent = (f) => { listener = f; };
const byUser = (id) => Object.values(dev).filter((d) => d.user && d.user.id === id).flatMap((d) => d.ev.map((e) => ({ ...e, did: d.did })));
module.exports = { byUser, onEvent, fromUa, init, ingest, rec, list, PAGE, save };
