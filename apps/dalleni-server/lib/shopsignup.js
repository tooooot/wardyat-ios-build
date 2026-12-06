// تسجيل المحل بنفسه (أو يسجّله عنه مشرف المنطقة بالرابط نفسه): يدخل «بانتظار الاعتماد»، ولا لوحة ولا عمال قبل أن يعتمده المدير.
// الاعتماد من شاشة «المحلات والشركاء» الموجودة، ورابط اللوحة يُرسل لجوال المحل المسجّل (فلا يستلمه من كتب رقم غيره).
// يُغلق التسجيل حين تكتمل التغطية: POST /api/admin/shop-signup {"open":false}
const store = require('./store');
const cfg = require('./config');
const pages = require('./pages');

const d = () => store.data();
const isOpen = () => ((d().settings || {}).shopSignup) !== false;
function setOpen(v) { const x = d(); x.settings = x.settings || {}; x.settings.shopSignup = !!v; store.save(); return isOpen(); }
const crafts = () => cfg.crafts.filter((c) => c.id !== 'other');
const MAX_PENDING = 500;

function submit(body, normPhone, userId) {
  if (!isOpen()) return { code: 403, error: 'التسجيل مغلق حالياً' };
  const name = String(body.name || '').trim().slice(0, 60);
  const contact = String(body.contact || '').trim().slice(0, 60);
  const phone = normPhone(body.phone);
  const ids = crafts().map((c) => c.id);
  const picked = [...new Set((Array.isArray(body.crafts) ? body.crafts : []).map(String))].filter((c) => ids.includes(c));
  const lat = Number(body.lat); const lng = Number(body.lng);
  if (!name || !contact) return { code: 400, error: 'اكتب اسم المحل واسم المسؤول' };
  if (!phone) return { code: 400, error: 'رقم الجوال غير صحيح' };
  if (!picked.length) return { code: 400, error: 'اختر تخصصاً واحداً على الأقل' };
  if (body.lat == null || body.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < 15 || lat > 33 || lng < 34 || lng > 56) return { code: 400, error: 'حدّد موقع المحل على الخريطة' };
  if (body.owner !== true) return { code: 400, error: 'أكّد أنك صاحب المحل أو مفوّض عنه' };
  if (Object.values(d().partners || {}).some((x) => x.phone === phone)) return { code: 409, error: 'هذا الرقم مسجّل ومعتمد بالفعل' };
  const wk = Object.values(d().workers || {}).find((w) => w.claimed && !w.verified && !w.test && ((userId && w.userId === userId) || w.phone === phone));
  if (wk) return { code: 409, error: `هذا الرقم سجّل فنياً باسم «${wk.name}» وينتظر التوثيق. أكمل ذلك أولاً أو تواصل مع الإدارة قبل تسجيل محل بالرقم نفسه` };   // طلبان معلّقان لشخص واحد = التباس أدوار
  const same = Object.values(d().shops).find((s) => s.phone === phone);
  if (same && same.status === 'suspended') return { code: 409, error: 'تعذّر التسجيل بهذا الرقم، تواصل مع الإدارة' };
  if (!(same && same.status === 'pending') && Object.values(d().shops).filter((s) => s.status === 'pending').length >= MAX_PENDING) return { code: 429, error: 'طلبات كثيرة بانتظار المراجعة، حاول لاحقاً' };
  const sh = same || { id: store.id('s'), createdAt: Date.now() };
  Object.assign(sh, { name, contact, phone, craft: picked[0], crafts: picked, lat, lng, city: 'manual', source: 'signup', status: 'pending', registeredAt: Date.now(), referredBy: String(body.ref || '').trim().slice(0, 60) || null });
  // رابط مشرف المنطقة (?s=) يربط المحل به لتصله إشعاراته
  const sup = /^[a-f0-9]{10}$/.test(String(body.s || '')) && Object.keys(d().staff || {}).find((h) => h.startsWith(body.s));
  if (sup) sh.supervisorId = String(body.s);
  if (userId) sh.userId = userId;
  d().shops[sh.id] = sh; store.save();
  return { ok: true };
}

function page() {
  if (!isOpen()) return pages.shell('تسجيل المحلات — معلم', '<h1>التسجيل مغلق حالياً</h1><p>اكتملت التغطية الآن، وسنفتحه عند الحاجة.</p>');
  const boxes = crafts().map((c) => `<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" name="craft" value="${pages.esc(c.id)}" style="width:auto"><span>${pages.esc(c.name)}</span></label>`).join('');
  return pages.shell('سجّل محلك في معلم', `<h1>سجّل محلك في معلم</h1>
<p>تصلك طلبات الصيانة القريبة، وتضيف فنييك وتتابعهم من لوحة خاصة بمحلك. التسجيل مجاني.</p>
<div class="card"><form id="f">
<label>اسم المحل</label><input name="name" required maxlength="60">
<label>اسم المسؤول عن المحل</label><input name="contact" required maxlength="60" autocomplete="name">
<label>جوال المحل الذي فيه واتساب (05xxxxxxxx)</label><input name="phone" required inputmode="tel" maxlength="14">
<label>تخصصات المحل (اختر كل ما ينطبق)</label>${boxes}
<label>موقع المحل (اضغط على الخريطة)</label>
<div id="map" style="height:240px;border-radius:12px"></div>
<button type="button" id="loc" style="background:#fff;color:var(--g);border:1px solid var(--g);margin-top:8px">أنا في المحل الآن: استخدم موقعي</button>
<label>من دلّك علينا؟ (اختياري)</label><input name="ref" maxlength="60">
<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin-top:14px"><input type="checkbox" name="owner" required style="width:auto;margin-top:5px"><span>أنا صاحب المحل أو مفوّض عنه بتسجيله</span></label>
<button id="go">إرسال الطلب</button><p id="msg" class="muted"></p></form></div>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var pt=null,mk=null,map=null;
function setPt(la,ln){pt=[la,ln];if(map){if(mk)mk.setLatLng(pt);else mk=L.marker(pt).addTo(map)}}
if(window.L){map=L.map('map').setView([21.5433,39.1728],11);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);map.on('click',function(e){setPt(e.latlng.lat,e.latlng.lng)})}
var msg=document.getElementById('msg');
document.getElementById('loc').onclick=function(){msg.textContent='جارٍ تحديد الموقع…';if(!navigator.geolocation){msg.textContent='اضغط على الخريطة لتحديد الموقع';return}
navigator.geolocation.getCurrentPosition(function(p){setPt(p.coords.latitude,p.coords.longitude);if(map)map.setView(pt,15);msg.textContent='تم تحديد موقعك'},function(){msg.textContent='تعذّر تحديد موقعك، اضغط على الخريطة'},{enableHighAccuracy:true,timeout:15000})};
document.getElementById('f').onsubmit=function(ev){ev.preventDefault();var f=ev.target,go=document.getElementById('go');
var cr=[].slice.call(f.querySelectorAll('input[name=craft]:checked')).map(function(x){return x.value});
if(!cr.length){msg.textContent='اختر تخصصاً واحداً على الأقل';return}
if(!pt){msg.textContent='حدّد موقع المحل على الخريطة';return}
go.disabled=true;
fetch('/api/shop-signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:f.elements.name.value,contact:f.contact.value,phone:f.phone.value,crafts:cr,lat:pt[0],lng:pt[1],ref:f.ref.value,owner:f.owner.checked,s:new URLSearchParams(location.search).get('s')||''})}).then(function(r){return r.json()}).then(function(j){
if(j.error){msg.textContent=j.error;go.disabled=false;return}
document.querySelector('main').innerHTML='<h1 class="ok">وصل طلب محلك</h1><p>سنراجعه، وبعد الاعتماد نرسل رابط لوحتك على واتساب الرقم الذي كتبته.</p><a class="btn" href="/shop">تسجيل محل آخر</a>'}).catch(function(){msg.textContent='تعذّر الإرسال، تأكد من الاتصال وأعد المحاولة';go.disabled=false})};
</script>`);
}

module.exports = { submit, page, isOpen, setOpen };
