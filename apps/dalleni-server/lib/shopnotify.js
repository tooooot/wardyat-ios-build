// إشعارات المحل ومشرف المنطقة: «بلاغ على أحد فنييك» و«فني ينتظر التفعيل».
// المحل بلا حساب في التطبيق ولوحته صفحة ويب، فإشعاره Web Push (VAPID) بلا حمولة: عامل الصفحة يجلب النص من الخادم.
// المشرف (دور area) يصله إشعار التطبيق: لمحلّ سجّله برابطه، أو محل داخل أحيائه.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('./store');
const districts = require('./districts');

const d = () => store.data();
const KEY_FILE = () => path.join(path.dirname(process.env.DB_FILE || '/data/db.json'), 'vapid.json');
let keys = null;
function vapid() {
  if (keys) return keys;
  try { keys = JSON.parse(fs.readFileSync(KEY_FILE(), 'utf8')); } catch (_) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const j = publicKey.export({ format: 'jwk' });
    const raw = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]);
    keys = { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }), pub: raw.toString('base64url') };
    fs.writeFileSync(KEY_FILE(), JSON.stringify(keys), { mode: 0o600 });
  }
  return keys;
}
const b64 = (s) => Buffer.from(s).toString('base64url');
let http = (...a) => fetch(...a);
// عناوين خدمات الدفع المعروفة فقط (العنوان يأتي من المتصفح فلا نطلب به أي موقع آخر)
const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
function validEndpoint(u) { try { const x = new URL(String(u)); return x.protocol === 'https:' && !x.port && String(u).length < 600 && HOSTS.some((r) => r.test(x.hostname)); } catch (_) { return false; } }

async function webPush(sub) {
  const k = vapid(); const aud = new URL(sub.endpoint).origin;
  const unsigned = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.BASE_URL || 'https://moallem.wardyat.net' }))}`;
  const sig = crypto.sign('sha256', Buffer.from(unsigned), { key: k.pem, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const r = await http(sub.endpoint, { method: 'POST', headers: { authorization: `vapid t=${unsigned}.${sig}, k=${k.pub}`, ttl: '14400', urgency: 'high', 'content-length': '0' } });
  return r.status;
}

function subscribe(partner, endpoint) {
  if (!validEndpoint(endpoint)) return false;
  partner.webpush = [...(partner.webpush || []).filter((x) => x.endpoint !== endpoint), { endpoint, at: Date.now() }].slice(-5);
  store.save(); return true;
}
function notices(endpoint) {
  const has = (x) => (x.webpush || []).some((s) => s.endpoint === endpoint);
  const e = Object.values(d().establishments || {}).find(has);
  const p = Object.values(d().partners || {}).find(has) || e;
  if (!p) return null;
  const n = (p.notices || []).slice(-1)[0] || { title: 'معلم', body: 'افتح لوحة محلك' };
  return { title: n.title, body: n.body, url: `/${p === e ? 'e' : 'p'}/${p.token}` };
}
async function toShop(partner, title, body) {
  partner.notices = [...(partner.notices || []), { title, body, at: Date.now() }].slice(-20); store.save();
  let sent = 0;
  for (const s of [...(partner.webpush || [])]) {
    try {
      const st = await webPush(s);
      if (st === 404 || st === 410) partner.webpush = partner.webpush.filter((x) => x.endpoint !== s.endpoint);
      else if (st >= 200 && st < 300) sent++;
      else console.error('webpush', st);
    } catch (e) { console.error('webpush', e.message); }
  }
  store.save(); return sent;
}

// التسلسل: المدير ← مشرف المنطقة ← محلاته ← عمالها. المحل يتبع المشرف الذي أضافه برابطه وحده؛
// ومن سجّل بلا رابط مشرف يُشعَر به مشرفو الأحياء التي يقع فيها
const staffEntry = (supId) => (supId ? Object.entries(d().staff || {}).find(([h, s]) => h.startsWith(supId) && !s.test) : null);
function supervisorsOf(partner) {
  const sh = (partner.shopId && (d().shops || {})[partner.shopId]) || null;
  const mine = staffEntry(sh && sh.supervisorId);
  const dd = sh && sh.lat != null ? districts.nearest(sh) : null;
  const list = mine ? [mine] : Object.entries(d().staff || {}).filter(([, s]) => !s.test && ['area', 'support'].includes(s.role) && dd && (s.districts || []).includes(dd.id));
  const emails = list.map(([, s]) => s.email).filter(Boolean);
  return Object.values(d().users).filter((u) => u.emailVerified && emails.includes(String(u.email || '').toLowerCase()));
}
const supervisorName = (shop) => { const e = staffEntry(shop && shop.supervisorId); return e ? e[1].name : null; };

const CAT = () => require('./tickets').CATS.customer;
// تُستدعى دورياً: ما لم يُبلَّغ عنه بعد (مهما كان طريق وصوله) يُرسل مرة واحدة
function run(pingUser) {
  const out = []; const partners = d().partners || {};
  const emit = (p, kind, title, body, ref) => out.push({ p, kind, title, body, ref });
  const ests = d().establishments || {};
  // المؤسسة تُشعَر ببلاغ على عاملها (الرد للمحل أولاً)
  for (const t of Object.values(d().tickets || {})) {
    const w = d().workers[t.workerId]; const e = w && w.estId && ests[w.estId];
    if (!e || t.estNotified || !['open_supervisor', 'open_area', 'open_admin'].includes(t.status) || t.reporter === 'worker') continue;
    t.estNotified = Date.now(); out.push({ p: e, est: true, kind: 'ticket', title: 'بلاغ على أحد عمالك', body: `${w.name || 'عامل'}: ${CAT()[t.category] || 'بلاغ'}. تابعه من لوحة مؤسستك` });
  }
  for (const t of Object.values(d().tickets || {})) {
    if (t.shopNotified || t.status !== 'open_supervisor' || !partners[t.partnerId]) continue;
    t.shopNotified = Date.now(); const w = d().workers[t.workerId] || {};
    emit(partners[t.partnerId], 'ticket', 'بلاغ على أحد فنييك', `${w.name || 'فني'}: ${CAT()[t.category] || 'بلاغ'}. رد من لوحتك قبل انتهاء المهلة`, t.id);
  }
  // قبل انتهاء المهلة بساعة، وحين ينتقل البلاغ للإدارة (ما انتقل قبل ثلاث ساعات لا يُعاد التنبيه به)
  const at = Date.now();
  for (const t of Object.values(d().tickets || {})) {
    const p = partners[t.partnerId]; if (!p || t.reporter === 'worker') continue; const w = d().workers[t.workerId] || {};
    if (t.status === 'open_supervisor' && t.dueAt && t.dueAt - at > 0 && t.dueAt - at <= 3600e3 && !t.dueWarned && at - t.createdAt > 600e3) { t.dueWarned = at; emit(p, 'due', 'بقيت أقل من ساعة على البلاغ', `${w.name || 'فني'}: رد الآن وإلا انتقل للإدارة`, t.id); }
    if (['open_area', 'open_admin'].includes(t.status) && t.escalatedAt && at - t.escalatedAt < 3 * 3600e3 && !t.shopEscalNotified) { t.shopEscalNotified = at; emit(p, 'escalated', 'صُعّد البلاغ', `${w.name || 'فني'}: ${t.escalatedBy === 'customer' ? 'العميل لم يرض عن الحل' : 'انتهت مهلتك'}`, t.id); }
  }
  for (const w of Object.values(d().workers)) {
    const p = w.partnerId && partners[w.partnerId];
    if (!p || p.status !== 'active' || w.test || w.partnerRemoved || w.verified || !w.claimed || w.suspendedAt || w.shopNotified === w.partnerId || (w.heldForShop && w.vouchedBy === w.partnerId)) continue;
    w.shopNotified = w.partnerId;
    emit(p, 'worker', 'فني ينتظر التفعيل', `${w.name || 'فني'} يريد الانضمام لفريقك. افتح لوحتك لقبوله`);
  }
  if (!out.length) return Promise.resolve(out);
  store.save();
  return Promise.all(out.map(async (e) => {
    e.sent = await toShop(e.p, e.title, e.body);
    if (e.p.userId) pingUser(e.p.userId, { title: e.title, body: e.body, data: { type: 'shop', kind: e.kind, id: e.ref || '' }, tag: `own-${e.kind}`, urgent: ['ticket', 'due'].includes(e.kind) });
    for (const u of (e.est ? [] : supervisorsOf(e.p).filter((x) => x.id !== e.p.userId))) pingUser(u.id, { title: e.title, body: `محل ${e.p.name}: ${e.body.split('.')[0]}`, data: { type: 'area', kind: e.kind, id: e.ref || '' }, tag: `shop-${e.kind}`, urgent: ['ticket', 'due'].includes(e.kind) });
    return e;
  }));
}

// عامل صفحة لوحة المحل
const SW = `self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('push',function(e){e.waitUntil(self.registration.pushManager.getSubscription().then(function(s){
return fetch('/api/webpush/notices',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:s&&s.endpoint})}).then(function(r){return r.json()})}).catch(function(){return{}}).then(function(n){
return self.registration.showNotification(n.title||'معلم',{body:n.body||'افتح لوحة محلك',icon:'/icons/Icon-192.png',dir:'rtl',lang:'ar',data:{url:n.url||'/'},requireInteraction:true})}))});
self.addEventListener('notificationclick',function(e){e.notification.close();e.waitUntil(clients.openWindow(e.notification.data.url))});`;

// زر التفعيل داخل لوحة المحل
function panelSnippet(token, o = {}) {
  return `<script>
(function(){var T=${JSON.stringify(token)},API=${JSON.stringify(o.api || '/api/partner/')},SCOPE=${JSON.stringify(o.scope || '/p/')},KEY=${JSON.stringify(vapid().pub)};
var box=document.createElement('div');box.id='npush';box.style.cssText='margin:10px 16px;padding:12px 14px;border-radius:14px;background:#fff3d1;border:1px solid #f0cf72;color:#17233f';
var msg=document.createElement('div'),btn=document.createElement('button');btn.type='button';box.appendChild(msg);box.appendChild(btn);
var top=document.querySelector('.top');if(!top)return;top.parentNode.insertBefore(box,top.nextSibling);
var ok=('serviceWorker' in navigator)&&('PushManager' in window)&&('Notification' in window);
var ios=/iPhone|iPad|iPod/.test(navigator.userAgent);
if(!ok){btn.remove();msg.textContent=ios?'لتصلك الإشعارات على الآيفون: اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»، وافتح اللوحة من الأيقونة.':'هذا المتصفح لا يدعم الإشعارات. افتح رابط اللوحة في Chrome.';return}
function key(s){var p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,function(c){return c.charCodeAt(0)})}
function post(path,body){return fetch(API+T+'/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'تعذّر');return j})})}
function on(){msg.textContent='الإشعارات مفعّلة: يصلك البلاغ وطلب الفني الجديد.';btn.textContent='جرّب الإشعار';btn.onclick=function(){post('push-test').then(function(j){msg.textContent=j.sent?'أرسلنا إشعاراً تجريبياً':'لم يُرسل، أعد فتح اللوحة وفعّل من جديد'})}}
function enable(){msg.textContent='جارٍ التفعيل…';Notification.requestPermission().then(function(p){if(p!=='granted')throw new Error('لم تسمح بالإشعارات. فعّلها من إعدادات المتصفح.');
return navigator.serviceWorker.register('/sw-shop.js',{scope:SCOPE}).then(function(reg){var w=reg.active?Promise.resolve():new Promise(function(res){var x=reg.installing||reg.waiting;x.addEventListener('statechange',function(){if(x.state==='activated')res()})});
return w.then(function(){return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(KEY)})})})}).then(function(s){return post('push',{endpoint:s.endpoint})}).then(on).catch(function(e){msg.textContent=e.message})}
msg.textContent='فعّل الإشعارات ليصلك البلاغ وطلب الفني الجديد فوراً.';btn.textContent='فعّل الإشعارات';btn.style.cssText='margin-top:8px';btn.onclick=enable;
if(Notification.permission==='granted')navigator.serviceWorker.getRegistration(SCOPE).then(function(reg){return reg&&reg.pushManager.getSubscription()}).then(function(s){if(s)post('push',{endpoint:s.endpoint}).then(on)});
})();
</script>`;
}

module.exports = { run, toShop, subscribe, notices, validEndpoint, supervisorsOf, supervisorName, panelSnippet, vapid, SW, setHttp: (f) => { http = f; } };
