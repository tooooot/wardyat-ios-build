// صفحات ومسارات شبكة الربط: /l/<رابط شخصي>، /team (المدير والمشرف بدخول Google)، /e/<لوحة مؤسسة>، /add/p/<لوحة محل>
const store = require('./store');
const cfg = require('./config');
const pages = require('./pages');
const partners = require('./partners');
const shoprule = require('./shoprule');
const shopnotify = require('./shopnotify');
const network = require('./network');
const areas = require('./areas');
const oauth = require('./oauth');

const d = () => store.data();
const now = () => Date.now();
const autoHits = {};
const esc = pages.esc;
const J = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const APP_LINK = 'https://get.wardyat.net/#dalleni';

const CSS = `<style>.row{border:1px solid #e3e6ee;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff}.row b{display:block}.row small{color:#667;display:block}
.row .err{color:#b3261e}.mini{display:inline-block;width:auto;padding:7px 14px;margin:6px 0 0 6px;font-size:14px;border-radius:99px;border:0;cursor:pointer;text-decoration:none}
.wa{background:#25D366;color:#fff}.sec{background:#eaedf7;color:#233d7b}textarea{width:100%;min-height:90px;box-sizing:border-box;border:1px solid #ccd;border-radius:12px;padding:10px;font:inherit}</style>`;

// أداة الإضافة الموحّدة: اسم وجوال، أو جهات الاتصال (حيث يدعمها المتصفح)، أو ملف vCard، أو لصق قائمة
function adder(title) {
  return `<div class="card" id="adder"><b>${title}</b>
<label>الاسم</label><input id="an" maxlength="60"><label>الجوال (05xxxxxxxx)</label><input id="ap" inputmode="tel" maxlength="20">
<button type="button" id="a1">أضف</button>
<p class="muted">أو أضف مجموعة:</p>
<button type="button" class="mini sec" id="apick" style="display:none">من جهات الاتصال</button>
<label class="mini sec" style="font-weight:600">ملف جهات اتصال (vcf)<input type="file" id="avcf" accept=".vcf,text/vcard" style="display:none"></label>
<textarea id="alist" placeholder="سطر لكل شخص: الاسم 0555555555"></textarea>
<button type="button" id="aall">أضف القائمة</button><p class="muted" id="amsg"></p></div><div id="alistout"></div>`;
}
// منطق الأداة: يتطلب في الصفحة API() و HEAD و extra()
const ADDER_JS = `
function $(i){return document.getElementById(i)}
function req(path,body){return fetch(path,{method:body?'POST':'GET',credentials:'same-origin',headers:Object.assign({'content-type':'application/json'},HEAD),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok){var e=new Error(j.error||'تعذّر');e.status=r.status;throw e}return j})})}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
var ST={new:'لم يُرسل',sent:'أُرسلت الرسالة',opened:'فتح الرابط',setup:'سجّل ولم يكمل',linked:'مرتبط ✓'};
function render(items){var box=$('alistout');box.textContent='';(items||[]).forEach(function(i){var r=el('div','row');r.appendChild(el('b',null,i.name+' · '+i.typeName));r.appendChild(el('small',null,'+'+i.phone+' — '+ST[i.status]));
if(i.error)r.appendChild(el('small','err',i.error));
if(i.status!=='linked'){var a=el('a','mini wa','أرسل بالواتساب');a.href=i.wa;a.target='_blank';a.rel='noopener';a.onclick=function(){req(API+'/'+i.id+'/sent',{}).then(load)};r.appendChild(a)}box.appendChild(r)})}
function digits(s){return String(s).replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)}).replace(/[۰-۹]/g,function(c){return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)})}
function parse(txt){return digits(txt).split(/\\n+/).map(function(l){var m=l.match(/(\\+?[\\d][\\d\\s\\-()]{7,})/);if(!m)return l.trim()?{name:l.trim(),phone:''}:null;return{name:l.replace(m[1],' ').replace(/[,،:;|\\t]+/g,' ').trim(),phone:m[1].replace(/[^\\d+]/g,'')}}).filter(Boolean)}
function send(items){if(!items.length){$('amsg').textContent='لا يوجد من يُضاف';return Promise.resolve()}var p=Object.assign({items:items},extra());$('amsg').textContent='جارٍ الإضافة…';
return req(API,p).then(function(j){$('amsg').textContent='أُضيف '+j.added.length+(j.failed.length?' — تعذّر: '+j.failed.map(function(f){return f.name+' ('+f.error+')'}).join('، '):'')+'. اضغط «أرسل بالواتساب» عند كل اسم.';load();return j}).catch(function(e){$('amsg').textContent=e.message})}
$('a1').onclick=function(){send([{name:$('an').value,phone:digits($('ap').value)}]).then(function(j){if(j&&j.added.length){$('an').value='';$('ap').value=''}})};
$('aall').onclick=function(){send(parse($('alist').value)).then(function(j){if(j&&!j.failed.length)$('alist').value=''})};
function put(rows){$('alist').value=($('alist').value?$('alist').value+'\\n':'')+rows.join('\\n');$('amsg').textContent='راجع القائمة ثم اضغط «أضف القائمة»'}
if(navigator.contacts&&window.ContactsManager){$('apick').style.display='';$('apick').onclick=function(){navigator.contacts.select(['name','tel'],{multiple:true}).then(function(c){put(c.map(function(x){return((x.name||[])[0]||'')+' '+((x.tel||[])[0]||'').replace(/\\s/g,'')}))}).catch(function(){$('amsg').textContent='تعذّر فتح جهات الاتصال'})}}
$('avcf').onchange=function(){var f=this.files[0];if(!f)return;f.text().then(function(t){var rows=t.split(/BEGIN:VCARD/i).map(function(c){var n=c.match(/^FN[^:\\n]*:(.*)$/mi),p=c.match(/^(?:item\\d+\\.)?TEL[^:\\n]*:(.*)$/mi);return p?((n?n[1].trim():'')+' '+p[1].replace(/[^\\d+]/g,'')):null}).filter(Boolean);put(rows)})};
`;

const plain = (title, body) => pages.shell(title, CSS + body);

// بوابة الدعوة (لا دخول من الويب أولاً): تُفعَّل بـGATEWAY=1 بعد صدور نسخ التطبيقين التي تقرأ الهوية (مرجع التثبيت/الحافظة). قبلها يبقى الدخول من الصفحة
// تلقائي (الافتراضي): أندرويد دائماً بوابة (مرجع التثبيت مضمّن بالغلاف)، آيفون بوابة إن فُعّل GATEWAY_IOS=1 بعد تجربة جهاز؛ وتتوقف تلقائياً إن ربط الويب أكثر. GATEWAY=0 يُغلقها كلها، GATEWAY=1 يفرضها
const policy = () => { const g = process.env.GATEWAY; const sys = (x) => g === '1' || (g !== '0' && (x === 'android' || process.env.GATEWAY_IOS === '1') && network.gatewayOk(x)); return { and: sys('android'), ios: sys('ios') }; };
function linkPage(r, token) {
  if (r.error) return plain('رابط معلم', `<h1>تعذّر فتح الرابط</h1><p>${esc(r.error)}</p>`);
  const { inv } = r;
  const what = { supervisor: 'مشرف منطقة', shop: 'محل', worker: 'فني', est: 'مؤسسة' }[inv.type];
  const play = `https://play.google.com/store/apps/details?id=net.wardyat.dalleni&referrer=${encodeURIComponent('moallem_l_' + token)}`;   // رمز الدعوة يسافر مع التثبيت (Install Referrer)
  const apple = 'https://apps.apple.com/sa/app/id6822828381';
  return plain('رابط معلم', `<style>@keyframes sp{to{transform:rotate(360deg)}}#w{width:36px;height:36px;margin:40vh auto;border:4px solid #dde3f0;border-top-color:#233d7b;border-radius:50%;animation:sp .8s linear infinite}#c{display:none}</style><div id="w"></div><div id="c"><h1>أهلاً ${esc(inv.name)} 👋</h1><p>دعاك ${esc(inv.by.name)} إلى «معلم» بصفة <b>${what}</b>.</p>
${inv.boundAt ? `<p class="ok"><b>حسابك مربوط ✓</b> حمّل التطبيق وادخل بالحساب نفسه.</p><a class="btn" id="open" href="${apple}">تحميل معلم</a>`
    : `<a class="btn" id="open" href="/l/${token}/go/apple">متابعة</a><p id="webp" style="margin-top:14px;display:none"><a id="web" class="muted" style="font-size:.85rem" href="/l/${token}/go/apple">جوالي لا يفتح التطبيق؟ أكمل من المتصفح</a></p>`}
<p class="muted" style="font-size:.8rem">لربط الدعوة بعد التثبيت نحفظ مواصفات جهازك العامة (النظام والشاشة واللغة) وأثراً مُجزّأً لعنوان شبكتك 30 دقيقة فقط، ثم تُمحى.</p>
</div><script>(function(){function show(){var w=document.getElementById('w'),c=document.getElementById('c');if(w&&w.style)w.style.display='none';if(c&&c.style)c.style.display='block'}
var again=false;try{again=!!sessionStorage.getItem('went')}catch(e){}
if(again||!/iPhone|iPad|iPod|Android/.test(navigator.userAgent)){show()}else{setTimeout(show,3500)}
if(typeof addEventListener==='function')addEventListener('pageshow',function(e){if(e.persisted)show()})})();</script>
<script>(function(){var ua=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(ua),and=/Android/.test(ua);if(!ios&&!and)return;
function send(model,os){var fp={plat:ios?'ios':'android',model:model||'',os:os||'',scr:screen.width+'x'+screen.height+'@'+(window.devicePixelRatio||1),lang:navigator.language||'',tz:(Intl.DateTimeFormat().resolvedOptions().timeZone)||''};
fetch('/api/link/hint',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'${token}',fp:fp,route:gw?'gateway':'web'})}).then(store,store);}
// قرار المالك: الربط من الصفحة. يُنقل مباشرة لدخول Apple (آيفون) أو Google (أندرويد)، وبزر واحد إن رجع
// قرار المالك 2026-12-12: لا دخول من الويب أولاً (يتعثر في المتصفحات الداخلية والأجهزة القديمة): بوابة تفتح التطبيق أو المتجر، والدخول والربط داخل التطبيق.
// الهوية تسافر: أندرويد مع رابط المتجر (Install Referrer)، وآيفون في الحافظة (زر اللصق الرسمي داخل التطبيق). الدخول من المتصفح خيار ثانوي
var pol=${JSON.stringify(policy())},gw=!!(ios?pol.ios:pol.and),bound=${!!inv.boundAt},to=gw?(ios?'${apple}':'${play}'):(ios?'/l/${token}/go/apple':'/l/${token}/go/google');
if(!gw&&and&&${!!r.inapp})to='${play}';
if(bound)to=ios?'${apple}':'${play}';
var web=document.getElementById('web');if(web)web.href=ios?'/l/${token}/go/apple':'/l/${token}/go/google';
if(gw&&!bound){var wp=document.getElementById('webp');if(wp&&wp.style)wp.style.display='';var op0=document.getElementById('open');if(op0)op0.textContent='فتح معلم'}
var op=document.getElementById('open');op.href=to;
if(gw&&ios&&!bound)op.onclick=function(){try{navigator.clipboard.writeText('moallem_l_${token}')}catch(e){}};
// التطبيق عنده؟ أندرويد يقرر بنفسه (intent)، وآيفون نعرفه إن رأينا التطبيق من شبكته قبل قليل. وإلا فالدخول ثم المتجر
var first=to;
if(and&&!bound)first='intent://moallem.wardyat.net/l/${token}#Intent;scheme=https;package=net.wardyat.dalleni;S.browser_fallback_url='+encodeURIComponent(to.charAt(0)==='/'?location.origin+to:to)+';end';
if(ios&&${!!r.installed})first='dalleni://l/${token}';
function go(u){location.replace?location.replace(u):location.href=u}
function store(){if(bound&&first===to)return;if(gw&&ios&&first===to)return;try{if(sessionStorage.getItem('went'))return;sessionStorage.setItem('went','1')}catch(e){}if(ios&&!bound){var fr=document.createElement('iframe');fr.style.display='none';fr.src='dalleni://l/${token}';document.body.appendChild(fr);setTimeout(function(){if(!(typeof document.hidden==='boolean'&&document.hidden)){try{navigator.clipboard.writeText('moallem_l_${token}')}catch(e){}go('${apple}')}},2500);return}setTimeout(function(){go(first);if(first!==to)setTimeout(function(){if(!(typeof document.hidden==='boolean'&&document.hidden))go(to)},2000)},0)}
var m=(ua.match(/Android [\\d.]+; ([^;)]+)/)||[])[1]||'',o=((ua.match(/(?:OS|Android) (\\d+)/)||[])[1])||'';
if(and&&navigator.userAgentData&&navigator.userAgentData.getHighEntropyValues){navigator.userAgentData.getHighEntropyValues(['model','platformVersion']).then(function(v){send(v.model||m,String(v.platformVersion||o).split('.')[0])},function(){send(m,o)})}else send(m,o);})();</script>
`);
}

const locJs = `var pt=null,map=null,mk=null;function setPt(a,b){pt=[a,b];if(map){if(mk)mk.setLatLng(pt);else mk=L.marker(pt).addTo(map);map.setView(pt,15)}}
document.getElementById('loc').onclick=function(){var m=document.getElementById('msg');if(!navigator.geolocation){m.textContent='حدّد الموقع على الخريطة';return}m.textContent='جارٍ تحديد الموقع…';navigator.geolocation.getCurrentPosition(function(p){setPt(p.coords.latitude,p.coords.longitude);m.textContent='تم تحديد الموقع'},function(){m.textContent='تعذّر تحديد الموقع'},{enableHighAccuracy:true,timeout:15000})};`;

// بعد الربط: إلى المتجر مباشرة بلا صفحة؛ وما ينقص (تخصص المحل أو حرفة الفني) يُسأل عنه داخل التطبيق
const storeUrl = (inv, ua) => (/iPhone|iPad|iPod|Macintosh/.test(ua || '') ? 'https://apps.apple.com/sa/app/id6822828381' : `https://play.google.com/store/apps/details?id=net.wardyat.dalleni&referrer=${encodeURIComponent('moallem_l_' + inv.token)}`);

// صفحة إكمال البيانات بعد الدخول
function setupPage(inv) {
  const boxes = network.crafts().map((c) => `<label style="display:flex;gap:8px;font-weight:400"><input type="checkbox" name="c" value="${c.id}" style="width:auto"><span>${esc(c.name)}</span></label>`).join('');
  const shop = inv.type === 'shop';
  const est = inv.estId ? network.ests()[inv.estId] : null;
  const fields = shop
    ? `<label>تخصصات المحل</label>${boxes}<label>موقع المحل (اضغط على الخريطة)</label><div id="map" style="height:220px;border-radius:12px"></div><button type="button" id="loc" class="mini sec">أنا في المحل: استخدم موقعي</button>`
    : `<label>حرفتك</label><select id="craft">${network.crafts().map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
${est ? `<p>مؤسستك: <b>${esc(est.name)}</b></p>` : '<label>اسم مؤسستك (صاحبة إقامتك)</label><input id="en" maxlength="60"><label>جوال المؤسسة (05xxxxxxxx)</label><input id="ep" inputmode="tel" maxlength="14">'}
<button type="button" id="loc" class="mini sec">استخدم موقعي</button>`;
  return plain('أكمل بياناتك', `<h1 class="ok">تم ربط حسابك</h1><p>${shop ? 'بقي تخصص المحل وموقعه.' : 'بقي حرفتك ومؤسستك.'}</p>
<div class="card">${fields}<button type="button" id="go">حفظ</button><p id="msg" class="muted"></p></div>
${shop ? '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>' : ''}
<script>var T=${J(inv.token)},KEY=${J(inv.setupKey)},SHOP=${shop};${locJs}
if(SHOP&&window.L){map=L.map('map').setView([21.5433,39.1728],11);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);map.on('click',function(e){setPt(e.latlng.lat,e.latlng.lng)})}
function v(i){var e=document.getElementById(i);return e?e.value:''}
document.getElementById('go').onclick=function(){var b=this,m=document.getElementById('msg');b.disabled=true;m.textContent='جارٍ الحفظ…';
var body={key:KEY,craft:v('craft'),estName:v('en'),estPhone:v('ep'),lat:pt?pt[0]:null,lng:pt?pt[1]:null,crafts:[].slice.call(document.querySelectorAll('input[name=c]:checked')).map(function(x){return x.value})};
fetch('/api/link/setup/'+T,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){
if(j.error){m.textContent=j.error;b.disabled=false;return}
var main=document.querySelector('main');main.innerHTML='<h1 class="ok">اكتمل تسجيلك</h1><p id="w"></p><p>حمّل التطبيق وادخل <b>بالحساب نفسه</b>.</p><a class="btn" href="${APP_LINK}">تحميل معلم</a>';document.getElementById('w').textContent=j.waiting||''}).catch(function(){m.textContent='تعذّر الإرسال';b.disabled=false;fetch('/api/linklog/client',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:T,message:'تعذّر إرسال البيانات'})})})};
window.addEventListener('error',function(e){fetch('/api/linklog/client',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:T,message:String(e.message)})})});
</script>`);
}

// المدير ومشرف المنطقة: دخول Google ثم الإضافة
function teamPage() {
  return plain('فريقي — معلم', `<h1>فريقي</h1><p id="who" class="muted">جارٍ التحقق…</p>
<div id="login" style="display:none"><p>ادخل بحساب Google المضاف في فريق معلم.</p><button type="button" id="gl">الدخول بـ Google</button></div>
<div id="app" style="display:none">
<label>أضيف</label><select id="type"></select>
${adder('إضافة')}
<div id="ests"></div><div id="errs"></div></div>
<script>var API='/api/admin/invites',HEAD={'x-requested-with':'dalleni'};function extra(){return{type:document.getElementById('type').value}}
${ADDER_JS}
var items=[];function show(){var t=$('type').value;render(items.filter(function(i){return i.type===t}))}
function load(){return req(API).then(function(j){$('login').style.display='none';$('app').style.display='';$('who').textContent=j.me.roleName+(j.me.name?' · '+j.me.name:'');
if(!$('type').options.length){j.canAdd.forEach(function(c){var o=el('option',null,c.name);o.value=c.type;$('type').appendChild(o)});$('type').onchange=show}
items=j.items;show();
var E=$('ests');E.textContent='';if(j.ests.length){E.appendChild(el('h2',null,'مؤسسات تنتظر رابط لوحتها'));j.ests.forEach(function(x){var r=el('div','row');r.appendChild(el('b',null,x.name));r.appendChild(el('small',null,'+'+x.phone+' — '+x.workers+' عامل'));var a=el('a','mini wa','أرسل رابط اللوحة');a.href=x.wa;a.target='_blank';a.rel='noopener';a.onclick=function(){req(API+'/'+x.inviteId+'/sent',{}).then(load)};r.appendChild(a);E.appendChild(r)})}
var R=$('errs');R.textContent='';if(j.errors&&j.errors.length){R.appendChild(el('h2',null,'أخطاء الربط'));j.errors.forEach(function(x){var r=el('div','row');r.appendChild(el('b',null,x.kindName+' — '+(x.name||'')));r.appendChild(el('small','err',x.message));r.appendChild(el('small',null,new Date(x.at).toLocaleString('ar-SA')+(x.count>1?' · تكرر '+x.count:'')));var b=el('button','mini sec','تم حله');b.onclick=function(){req('/api/admin/linklog/'+x.id+'/resolve',{}).then(load)};r.appendChild(b);R.appendChild(r)})}
}).catch(function(e){if(e.status===401||e.status===403){$('who').textContent='';$('login').style.display=''}else $('who').textContent=e.message})}
$('gl').onclick=function(){req('/api/admin-auth/start',{next:'/team'}).then(function(j){location.href=j.url}).catch(function(e){$('who').textContent=e.message})};
load();setInterval(function(){if($('app').style.display!=='none')load()},20000);
</script>`);
}

// إضافة فنيين من لوحة المحل
function shopAddPage(p) {
  return plain('أضف فنييك', `<h1>أضف فنيي ${esc(p.name)}</h1><p><a href="/p/${p.token}">العودة إلى لوحة المحل</a></p>${adder('فني جديد')}<div id="noest"></div>
<script>var API=${J(`/api/partner/${p.token}/invites`)},HEAD={};function extra(){return{}}
${ADDER_JS}
function load(){return req(API).then(function(j){render(j.items);var N=$('noest');N.textContent='';if(!j.noEst.length)return;N.appendChild(el('h2',null,'فنيون بلا مؤسسة'));
j.noEst.forEach(function(w){var r=el('div','row');r.appendChild(el('b',null,w.name));var n=el('input');n.placeholder='اسم مؤسسته';var ph=el('input');ph.placeholder='جوال المؤسسة';ph.inputMode='tel';var b=el('button','mini sec','احفظ');b.onclick=function(){req(${J(`/api/partner/${p.token}/est`)},{workerId:w.id,estName:n.value,estPhone:digits(ph.value)}).then(load).catch(function(e){alert(e.message)})};r.appendChild(n);r.appendChild(ph);r.appendChild(b);N.appendChild(r)})})}
load();
</script>`);
}

function estPage(e) {
  return plain(`لوحة ${e.name}`, `<h1>مؤسسة ${esc(e.name)}</h1><p>عمالك في معلم: تابعهم، وأضف، وأوقف من تشاء.</p><div class="top"></div>
<h2>عمالي</h2><div id="ws"></div><h2>البلاغات على عمالي</h2><div id="tk"></div>
<h2>أضف عمالاً</h2><label>تحت أي محل؟</label><select id="shop"></select><p class="muted">لا يعمل العامل حتى يقبله المحل.</p>${adder('عامل جديد')}
<script>var API=${J(`/api/est/${e.token}/invites`)},HEAD={},BASE=${J(`/api/est/${e.token}`)};function extra(){return{shopId:document.getElementById('shop').value}}
${ADDER_JS}
function load(){return req(BASE+'/state').then(function(j){render(j.invites);
var s=$('shop');if(s.options.length!==j.shops.length){s.textContent='';j.shops.forEach(function(x){var o=el('option',null,x.name+(x.crafts?' — '+x.crafts:''));o.value=x.id;s.appendChild(o)})}
var W=$('ws');W.textContent='';if(!j.workers.length)W.appendChild(el('p','muted','لا عمال بعد'));j.workers.forEach(function(w){var r=el('div','row');r.appendChild(el('b',null,w.name+' · '+w.craft));r.appendChild(el('small',null,(w.shop?'محل '+w.shop:'بلا محل')+' — '+w.status));
var b=el('button','mini sec',w.paused?'تشغيل':'إيقاف');b.onclick=function(){req(BASE+'/workers/'+w.id+'/'+(w.paused?'resume':'pause'),{}).then(load)};r.appendChild(b);
var x=el('button','mini sec','ليس من عمالي');x.onclick=function(){if(confirm('إزالة '+w.name+' من مؤسستك؟'))req(BASE+'/workers/'+w.id+'/reject',{}).then(load)};r.appendChild(x);W.appendChild(r)});
var T=$('tk');T.textContent='';if(!j.tickets.length)T.appendChild(el('p','muted','لا بلاغات'));j.tickets.forEach(function(t){var r=el('div','row');r.appendChild(el('b',null,t.category+' — '+t.worker));r.appendChild(el('small',null,t.status));T.appendChild(r)})})}
load();setInterval(load,30000);
</script>`) + shopnotify.panelSnippet(e.token, { api: '/api/est/', scope: '/e/', path: '/e/' });
}

const TK_AR = { open_supervisor: 'عند المحل', open_area: 'عند مشرف الحي', open_admin: 'عند الإدارة', resolved: 'عولج', upheld: 'ثبت', rejected: 'لم يثبت' };
function estState(e) {
  const ws = network.workersOfEst(e); const P = d().partners || {}; const craftAr = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || id;
  const ids = new Set(ws.map((w) => w.id));
  return { name: e.name,
    workers: ws.map((w) => ({ id: w.id, name: w.name, phone: w.phone || null, shopPhone: P[w.partnerId] ? P[w.partnerId].phone || null : null, craft: craftAr(w.craft), shop: P[w.partnerId] ? P[w.partnerId].name : null, paused: !!w.estPaused, status: w.estPaused ? 'أوقفتَه' : w.verified ? 'يعمل' : 'بانتظار قبول المحل' })),
    tickets: Object.values(d().tickets || {}).filter((t) => ids.has(t.workerId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30).map((t) => ({ id: t.id, workerId: t.workerId, text: t.text || '', at: t.createdAt, open: ['open_supervisor', 'open_admin'].includes(t.status), worker: (d().workers[t.workerId] || {}).name || '', category: require('./tickets').CATS.customer[t.category] || t.category, status: TK_AR[t.status] || t.status })),
    shops: Object.values(P).filter((p) => p.status === 'active' && p.type === 'shop' && shoprule.consenting(p)).map((p) => ({ id: p.id, name: p.name, crafts: (((d().shops[p.shopId] || {}).crafts) || []).map(craftAr).join('، ') })),
    invites: network.listBy({ type: 'est', id: e.id }) };
}

// ───── صفحات (GET)
function web(req, res, p, { html }) {
  let m;
  if (p === '/team') { html(res, 200, teamPage()); return true; }
  if ((m = p.match(/^\/l\/([a-f0-9]{32})$/))) {
    const r = network.open(m[1], req.headers['user-agent'] || '', { k: 'web_open', ip: String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim() });
    if (!r.error) r.installed = network.appSeen(String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), req.headers['user-agent']);
    html(res, r.error ? 404 : 200, linkPage(r, r.inv ? r.inv.token : m[1])); return true;
  }
  if ((m = p.match(/^\/l\/([a-f0-9]{32})\/go\/(google|apple)$/))) {
    const r = network.open(m[1], req.headers['user-agent'] || '', { k: 'web_login' });
    if (r.error || !oauth.enabled().includes(m[2])) { html(res, 400, plain('رابط معلم', `<h1>الدخول غير متاح</h1><p>${esc(r.error || '')}</p>`)); return true; }
    const d = store.data(); const h = store.token(); d.handoff = d.handoff || {}; d.handoff[h] = { at: Date.now(), done: false, invite: m[1] }; store.save();
    res.writeHead(302, { location: oauth.authUrl(m[2], h), 'cache-control': 'no-store' }); res.end(); return true;
  }
  if ((m = p.match(/^\/e\/([a-f0-9]{32})$/))) { const e = network.estByToken(m[1]); html(res, e ? 200 : 404, e ? estPage(e) : plain('معلم', '<h1>الرابط غير صالح</h1>')); return true; }
  if ((m = p.match(/^\/add\/p\/([a-f0-9]{32})$/))) { const pt = partners.byToken(m[1]); html(res, pt ? 200 : 404, pt ? shopAddPage(pt) : plain('معلم', '<h1>الرابط غير صالح</h1>')); return true; }
  return false;
}

// ───── واجهات عامة (بلا جلسة إدارة)
const hits = {};
async function api(req, res, p, m, body, { send, fail, normPhone, ping }) {
  let x;
  if ((x = p.match(/^\/api\/link\/setup\/([a-f0-9]{32})$/)) && m === 'POST') { const r = network.setup(x[1], body, normPhone); if (r.error) fail(res, 400, r.error); else send(res, 200, r); return true; }
  if (p === '/api/link/hint' && m === 'POST') {   // من صفحة الدعوة: مواصفات الجهاز العامة 30 دقيقة في الذاكرة
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const r = network.hint(body.token, body.fp, ip, body.route); if (r.error) fail(res, r.error === 'محاولات كثيرة' ? 429 : 404, r.error); else send(res, 200, r); return true;
  }
  if (p === '/api/link/auto' && m === 'POST') {   // أندرويد بعد التثبيت من رابط الدعوة: دخل بحسابه في صفحة الدعوة قبل قليل، فيدخل التطبيق بلا دخول ثانٍ (مرة واحدة، خلال 30 دقيقة) — قرار المالك 2026-12-11
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const h = (autoHits[ip] = (autoHits[ip] || []).filter((t) => now() - t < 3600e3)); if (h.length >= 10) { fail(res, 429, 'محاولات كثيرة'); return true; } h.push(now());
    const ua = String(req.headers['user-agent'] || '');
    const inv = /^[a-f0-9]{32}$/.test(String(body.token || '')) ? network.byToken(String(body.token)) : null;
    const u = inv && inv.userId && d().users[inv.userId];
    if (!/Android/.test(ua) || !/DalleniApp/.test(ua) || !u || !inv.boundAt || now() - inv.boundAt > 30 * 60e3 || inv.autoAt) { fail(res, 404, 'سجّل الدخول'); return true; }
    const t = store.token(); d().sessions[t] = u.id; inv.autoAt = now(); store.save();
    send(res, 200, { token: t, type: inv.type }); return true;
  }
  if (p === '/api/link/match' && m === 'POST') {   // قبل الدخول أيضاً: التطبيق يعرف أن الزائر مدعو فلا يعرض له شاشة العميل
    const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const r = network.match(body.fp, ip); if (r.error) fail(res, 429, r.error); else send(res, 200, r); return true;
  }
  if (p === '/api/link/clip' && m === 'GET') {   // App Clip: من المدعو، وحالة ونونس لدخول Apple الأصلي
    const token = new URL(req.url, 'http://x').searchParams.get('token') || '';
    const r = network.open(token, req.headers['user-agent'] || '', { k: 'clip_open' });
    if (r.error) { fail(res, 404, r.error); return true; }
    const d = store.data(); const h = store.token(); d.handoff = d.handoff || {}; d.handoff[h] = { at: Date.now(), done: false, invite: token }; store.save();
    const u = new URL(oauth.authUrl('apple', h));
    send(res, 200, { name: r.inv.name, type: r.inv.type, by: r.inv.by.name, bound: !!r.inv.boundAt, state: u.searchParams.get('state'), nonce: u.searchParams.get('nonce') }); return true;
  }
  if (p === '/api/linklog/client' && m === 'POST') {
    const inv = network.byToken(String(body.token || ''));
    if (inv && (hits[inv.id] = (hits[inv.id] || 0) + 1) <= 5) network.log('client', inv, { message: String(body.message || ''), ua: req.headers['user-agent'], step: 'page' });
    send(res, 200, { ok: true }); return true;
  }
  if ((x = p.match(/^\/api\/partner\/([a-f0-9]{32})\/(invites(?:\/([^/]+)\/(sent|follow|delete|lang))?|est|team|people(?:\/([^/]+)\/tasked)?)$/))) {
    const pt = partners.byToken(x[1]); if (!pt || pt.status !== 'active') { fail(res, 404, 'غير موجود'); return true; }
    const by = { type: 'shop', id: pt.id, name: pt.name };
    if (x[2] === 'team' && m === 'GET') { const T = require('./army'); const root = T.buildShop(pt); send(res, 200, { root, summary: T.summary(root) }); }
    else if (x[2] === 'invites' && m === 'GET') send(res, 200, { items: network.listBy(by), noEst: partners.workersOf(pt).filter((w) => !w.estId && !w.test).map((w) => ({ id: w.id, name: w.name })) });
    else if (x[2] === 'invites' && m === 'POST') { const r = network.add('worker', body.items, by, { shopPartnerId: pt.id }, normPhone); send(res, 200, r); }
    else if (x[2] === 'people' && m === 'GET') send(res, 200, require('./people').list('worker', by, { partnerId: pt.id }));   // بطاقات فنييه: مراحل دعواتهم وأزرارهم
    else if (x[5] && m === 'POST') { if (require('./people').markTasked('worker', x[5], by, { partnerId: pt.id })) send(res, 200, { ok: true }); else fail(res, 404, 'غير موجود'); }
    else if (x[3] && x[4] === 'sent' && m === 'POST') { if (network.sent(x[3], by, body && body.kind)) send(res, 200, { ok: true, next: nextOf(x[3]) }); else fail(res, 404, 'غير موجود'); }
    else if (x[3] && x[4] === 'lang' && m === 'POST') { const r = network.setLang(x[3], by, String(body.lang || '')); if (r.error) fail(res, r.error === 'غير موجود' ? 404 : 400, r.error); else send(res, 200, r); }
    else if (x[3] && x[4] === 'follow' && m === 'POST') { const r = network.followUp(x[3], by, body); if (r.error) fail(res, 400, r.error); else send(res, 200, { ok: true }); }
    else if (x[3] && x[4] === 'delete' && m === 'POST') {   // يحذف دعوته غير المرتبطة وحدها
      const inv = network.invites()[x[3]];
      if (!inv || inv.by.type !== by.type || inv.by.id !== by.id) fail(res, 404, 'غير موجود');
      else if (inv.doneAt) fail(res, 400, 'ارتبط صاحبها بالفعل');
      else { delete network.invites()[x[3]]; store.save(); send(res, 200, { ok: true }); }
    }
    else if (x[2] === 'est' && m === 'POST') {
      const w = d().workers[body.workerId]; const nm = String(body.estName || '').trim(); const ph = normPhone(body.estPhone);
      if (!w || w.partnerId !== pt.id || w.estId) fail(res, 404, 'غير موجود');
      else if (!nm || !ph || ph === w.phone) fail(res, 400, 'اكتب اسم المؤسسة ورقمها (غير رقم العامل)');
      else { w.estId = network.findOrCreateEst(nm, ph).id; store.save(); network.restore(); send(res, 200, { ok: true }); }
    } else fail(res, 404, 'غير موجود');
    return true;
  }
  if ((x = p.match(/^\/api\/est\/([a-f0-9]{32})\/(.+)$/))) {
    const e = network.estByToken(x[1]); if (!e) { fail(res, 404, 'غير موجود'); return true; }
    const by = { type: 'est', id: e.id, name: e.name }; const rest = x[2]; let y;
    if (rest === 'state' && m === 'GET') send(res, 200, estState(e));
    else if (rest === 'people' && m === 'GET') send(res, 200, require('./people').list('worker', by, { estId: e.id }));   // بطاقات عمّاله: مراحل دعواتهم وأزرارهم
    else if ((y = rest.match(/^invites\/([^/]+)\/lang$/)) && m === 'POST') { const r = network.setLang(y[1], by, String(body.lang || '')); if (r.error) fail(res, r.error === 'غير موجود' ? 404 : 400, r.error); else send(res, 200, r); }
    else if ((y = rest.match(/^invites\/([^/]+)\/(follow|delete)$/)) && m === 'POST') {
      const inv = network.invites()[y[1]];
      if (!inv || inv.by.type !== 'est' || inv.by.id !== e.id) fail(res, 404, 'غير موجود');
      else if (y[2] === 'follow') { const r = network.followUp(inv.id, by, body); if (r.error) fail(res, 400, r.error); else send(res, 200, { ok: true }); }
      else if (inv.doneAt) fail(res, 400, 'ارتبط صاحبها بالفعل');
      else { delete network.invites()[inv.id]; store.save(); send(res, 200, { ok: true }); }
    }
    else if (rest === 'invites' && m === 'POST') {
      const pt = (d().partners || {})[body.shopId];
      if (!e.confirmedAt) fail(res, 403, 'افتح رابط الدعوة وسجّل الدخول أولاً');
      else if (!pt || pt.status !== 'active' || !shoprule.consenting(pt)) fail(res, 400, 'اختر المحل');
      else send(res, 200, network.add('worker', body.items, by, { shopPartnerId: pt.id, estId: e.id }, normPhone));
    } else if ((y = rest.match(/^invites\/([^/]+)\/sent$/)) && m === 'POST') { if (network.sent(y[1], by, body && body.kind)) send(res, 200, { ok: true, next: nextOf(y[1]) }); else fail(res, 404, 'غير موجود'); }
    else if ((y = rest.match(/^workers\/([^/]+)\/(pause|resume|reject)$/)) && m === 'POST') {
      const w = d().workers[y[1]];
      if (!w || w.estId !== e.id) fail(res, 404, 'غير موجود');
      else if (!e.confirmedAt) fail(res, 403, 'افتح رابط الدعوة وسجّل الدخول أولاً');
      else {
        if (y[2] === 'pause') { w.estPaused = now(); if (w.verified) { w.verified = false; w.heldForShop = now(); } w.online = false; }
        else if (y[2] === 'resume') delete w.estPaused;
        else { delete w.estId; delete w.estPaused; if (w.verified && !shoprule.estOk(w)) { w.verified = false; w.heldForShop = now(); w.online = false; } }
        store.save(); network.restore(); send(res, 200, { ok: true });
      }
    } else if (rest === 'push' && m === 'POST') { if (shopnotify.subscribe(e, String(body.endpoint || ''))) send(res, 200, { ok: true }); else fail(res, 400, 'تعذّر تفعيل الإشعارات'); }
    else if (rest === 'push-test' && m === 'POST') { if (now() - (e.pushTestAt || 0) < 20000) fail(res, 429, 'انتظر قليلاً'); else { e.pushTestAt = now(); send(res, 200, { sent: await shopnotify.toShop(e, 'تجربة الإشعار', 'إشعارات مؤسستك تعمل') }); } }
    else fail(res, 404, 'غير موجود');
    return true;
  }
  return false;
}

// ───── واجهات الإدارة (بعد التحقق من الدور)
function admin(req, res, p, m, body, { send, fail, normPhone, identityFor }) {
  const me = req.admin; let x;
  const owner = me.role === 'owner';
  // هوية المشرف: مفتاح سجله في الفريق (يطابق ‎?s=‎ ورابط دعوته)
  const staffId = () => { const h = Object.entries(d().staff || {}).find(([, s]) => s.email && s.email === me.email) || Object.entries(d().staff || {}).find(([, s]) => s.name === me.name && s.role === me.role); return h ? h[0].slice(0, 10) : null; };
  const by = () => (owner ? { type: 'owner', id: 'owner', name: 'إدارة معلم' } : { type: 'supervisor', id: staffId(), name: me.name });
  const allowed = owner ? ['supervisor', 'shop', 'worker', 'est'] : ['shop'];
  if (p === '/link/stats' && m === 'GET') {   // أي مسار ربط يعمل أفضل: بوابة أم دخول من الويب، لكل نظام
    return send(res, 200, { android: { ...network.routeStats('android'), gateway_on: network.gatewayOk('android') }, ios: { ...network.routeStats('ios'), gateway_on: network.gatewayOk('ios') }, policy: { GATEWAY: process.env.GATEWAY || 'auto', GATEWAY_IOS: process.env.GATEWAY_IOS || '0' } });
  }
  if ((x = p.match(/^\/team\/person\/(supervisor|shop|worker|est)\/([^/]+)$/)) && m === 'GET') {   // تفاصيل شخص من الشجرة وإثباتات تسجيله
    return send(res, 200, require('./army').detail(x[1], decodeURIComponent(x[2])));
  }
  if (p === '/team' && m === 'GET') {   // «فريقي»: شجرة الجيش للمالك أو المشرف (للمحل رابطه في /api/partner/<token>/team)
    const T = require('./army'); const root = T.build({ role: owner ? 'owner' : 'area', name: me.name, lab: !!me.lab });
    return send(res, 200, { root, summary: root ? T.summary(root) : null });
  }
  if (p === '/journey' && m === 'GET') {   // رحلة المشرف: حالتها على الخادم، فإن انقطعت عاد إلى الخطوة نفسها
    const sid = owner ? null : staffId();
    send(res, 200, sid ? require('./journey').supervisor(sid) : { goal: 0, added: 0, sent: 0, linked: 0, done: true });
    return true;
  }
  if ((x = p.match(/^\/people\/(supervisor|shop|worker|est)$/)) && m === 'GET') {
    const b = by(); if (!b.id) fail(res, 403, 'حسابك غير معروف في الفريق'); else if (!owner && x[1] === 'supervisor') fail(res, 403, 'للمدير فقط'); else send(res, 200, require('./people').list(x[1], b, { hidden: /[?&]hidden=1/.test(req.url || '') }));
    return true;
  }
  if ((x = p.match(/^\/people\/(supervisor|shop|worker|est)\/([^/]+)\/decide$/)) && m === 'POST') {
    const b = by(); const r = b.id && (owner || x[1] !== 'supervisor') && require('./people').decide(x[1], x[2], b, body.kind, body.reason);
    if (!r) fail(res, 400, 'تعذّر: اذكر السبب'); else send(res, 200, { ...require('./people').list(x[1], b), send: r === true ? null : r });
    return true;
  }
  if ((x = p.match(/^\/people\/(supervisor|shop|worker|est)\/([^/]+)\/untasked$/)) && m === 'POST') {
    const b = by(); if (!owner || !b.id || !require('./people').unTasked(x[1], x[2], b)) fail(res, 404, 'غير موجود'); else send(res, 200, require('./people').list(x[1], b));
    return true;
  }
  if ((x = p.match(/^\/people\/(supervisor|shop|worker|est)\/([^/]+)\/tasked$/)) && m === 'POST') {
    const b = by(); if (!b.id || (!owner && x[1] === 'supervisor') || !require('./people').markTasked(x[1], x[2], b)) fail(res, 404, 'غير موجود'); else send(res, 200, require('./people').list(x[1], b));
    return true;
  }
  if ((x = p.match(/^\/supervise\/([^/]+)$/))) {   // x[1] = معرّف شريك المحل
    const b = by(); const sv = require('./supervise'); const pt = (d().partners || {})[x[1]]; const sh = pt && (d().shops || {})[pt.shopId];
    if (!b.id || !sh) { fail(res, 404, 'غير موجود'); return true; }
    if (m === 'GET') { if (!owner) { fail(res, 403, 'للمدير فقط'); return true; } const items = sv.near(sh); send(res, 200, { items, note: items.length ? null : sv.whyNone(sh) }); return true; }
    if (!owner && typeof body.accept !== 'boolean') { fail(res, 403, 'ليست من صلاحيتك'); return true; }
    const r = owner ? sv.request(sh, String(body.staffId || ''), b.name) : sv.respond(sh, b.id, body.accept);
    if (r.error) fail(res, 400, r.error); else send(res, 200, { ok: true, sup: sv.card(pt) });
    return true;
  }
  if (p === '/invites/follow' && m === 'GET') { const b = by(); if (!b.id) fail(res, 403, 'حسابك غير معروف في الفريق'); else send(res, 200, network.followList(b)); return true; }
  if ((x = p.match(/^\/invites\/([^/]+)\/follow$/)) && m === 'POST') { const r = network.followUp(x[1], by(), body); if (r.error) fail(res, 400, r.error); else send(res, 200, network.followList(by())); return true; }
  if ((x = p.match(/^\/invites\/([^/]+)\/link-user$/)) && m === 'POST') {
    if (!owner) { fail(res, 403, 'للمدير فقط'); return true; }
    const r = network.linkUser(x[1], String(body.userId || ''), identityFor); if (r.error) fail(res, 400, r.error); else send(res, 200, network.followList(by()));
    return true;
  }
  if (p === '/invites' && m === 'GET') {
    const b = by(); if (!b.id) { fail(res, 403, 'حسابك غير معروف في الفريق'); return true; }
    const myShops = owner ? null : new Set(Object.values(d().partners || {}).filter((pt) => ((d().shops[pt.shopId] || {}).supervisorId) === b.id).map((pt) => pt.id));
    const ests = Object.values(network.ests()).filter((e) => !e.confirmedAt && (owner || network.workersOfEst(e).some((w) => myShops.has(w.partnerId)))).map((e) => {
      const inv = network.estInvite(e, b); const v = network.view(inv);
      return { name: e.name, phone: e.phone, workers: network.workersOfEst(e).length, inviteId: inv.id, wa: v.wa };
    });
    send(res, 200, { me: { role: me.role, roleName: owner ? 'المدير' : 'مشرف منطقة', name: owner ? '' : me.name }, canAdd: allowed.map((t) => ({ type: t, name: network.TYPE_AR[t] })),
      items: network.listBy(b).filter((i) => i.type !== 'est'), ests,
      errors: owner ? network.openErrors().slice(-50).reverse().map((e) => ({ id: e.id, at: e.at, kindName: network.KIND_AR[e.kind] || e.kind, name: e.name, message: e.message, count: e.count, inviteId: e.inviteId, canRenew: !!(e.inviteId && network.invites()[e.inviteId] && !network.invites()[e.inviteId].doneAt) })) : [] });
    return true;
  }
  if ((x = p.match(/^\/eye\/([A-Za-z0-9_-]+)$/)) && m === 'GET') {   // خط المستخدم الزمني: للمالك وحده
    if (!owner) { fail(res, 403, 'للمالك فقط'); return true; }
    const u = (d().users || {})[x[1]]; if (!u) { fail(res, 404, 'غير موجود'); return true; }
    send(res, 200, { user: { id: u.id, name: u.name || '', role: u.role }, ...require('./eye').timeline(u.id, require('./devdiag').byUser(u.id)) }); return true;
  }
  if (p === '/people/tree/all' && m === 'GET') { if (!owner) { fail(res, 403, 'للمالك فقط'); return true; } send(res, 200, require('./tree').full()); return true; }
  if ((x = p.match(/^\/people\/tree\/(supervisor|shop|worker|est)\/([^/]+)$/)) && m === 'GET') {   // شجرة الشخص: للمالك وحده
    if (!owner) { fail(res, 403, 'للمالك فقط'); return true; }
    const t = require('./tree').build(x[1], decodeURIComponent(x[2]));
    if (!t) fail(res, 404, 'غير موجود'); else send(res, 200, t);
    return true;
  }
  if ((x = p.match(/^\/control\/(supervisor|shop|worker|est|customer)\/([^/]+)$/))) {
    const b = by(); const control = require('./usercontrol');
    if (!b.id || (!owner && ['supervisor', 'customer'].includes(x[1]))) { fail(res, 403, 'ليست من صلاحيتك'); return true; }
    try {
      if (m === 'GET') { const v = control.view(x[1], x[2], b); if (!v) fail(res, 404, 'غير موجود'); else send(res, 200, v); return true; }
      const r = control.act(x[1], x[2], b, body); send(res, 200, { ...r, view: r.gone ? null : control.view(x[1], x[2], b) });
    } catch (e) { fail(res, e.status || 500, e.message); }
    return true;
  }
  if (p === '/people/convert' && m === 'POST') {   // تبديل دور شخص: للمالك وحده
    if (!owner) { fail(res, 403, 'للمالك فقط'); return true; }
    const cv = require('./convert');
    try {
      if (body.assign) { const a = cv.assign(String(body.assign), String(body.userId || ''), identityFor); if (a.error) fail(res, 400, a.error); else send(res, 200, a); return true; }
      if (body.dryRun) { const pl = cv.plan(String(body.from || ''), String(body.id || '')); if (!pl) fail(res, 404, 'غير موجود'); else send(res, 200, pl); return true; }
      send(res, 200, cv.run(String(body.from || ''), String(body.id || ''), String(body.to || ''), { transferTo: body.transferTo ? String(body.transferTo) : null, district: body.district || null, shopPartnerId: body.shopPartnerId || null, identityFor }, normPhone, me.name));
    } catch (e) { fail(res, e.status || 500, e.message); }
    return true;
  }
  if (p === '/invites' && m === 'POST') {
    const b = by(); if (!b.id || !allowed.includes(body.type)) { fail(res, 403, 'لا تستطيع إضافة هذا النوع'); return true; }
    let extra = null;
    if (body.type === 'supervisor' && body.district) {
      const dd = require('./districts').list().find((x) => x.id === body.district);
      if (!dd) { fail(res, 400, 'الحي غير معروف'); return true; }
      extra = { district: dd.id, districtName: dd.name };
    }
    if (body.type === 'worker' && body.shopPartnerId) {   // المالك يربط الفني بمحل اختياراً؛ بلا محل يبقى «بلا محل» حتى تربطه
      const pt = (d().partners || {})[body.shopPartnerId]; if (!pt || pt.status !== 'active') { fail(res, 400, 'المحل غير متاح'); return true; }
      extra = { shopPartnerId: pt.id };
    }
    if (body.type === 'est') {   // المؤسسة سجلّ قبل الدعوة: نُنشئها ثم نُصدر رابطها
      const added = []; const failed = [];
      for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 50)) {
        const nm = String((it && it.name) || '').trim().slice(0, 60); const ph = normPhone(it && it.phone);
        if (!nm || !ph) { failed.push({ name: nm || String((it && it.phone) || ''), error: 'اسم أو رقم غير صحيح' }); continue; }
        const e = network.findOrCreateEst(nm, ph); added.push(network.view(network.estInvite(e, b)));
      }
      send(res, 200, { added, failed }); return true;
    }
    send(res, 200, network.add(body.type, body.items, b, extra, normPhone)); return true;
  }
  if ((x = p.match(/^\/invites\/([^/]+)\/lang$/)) && m === 'POST') {   // لغة رسالة الدعوة
    const inv = network.invites()[x[1]];
    if (!inv || !(owner || inv.type === 'est' || (inv.by.type === 'supervisor' && inv.by.id === staffId()))) fail(res, 404, 'غير موجود');
    else { const r = network.setLang(inv.id, null, String(body.lang || '')); if (r.error) fail(res, 400, r.error); else send(res, 200, r); }
    return true;
  }
  if ((x = p.match(/^\/invites\/([^/]+)\/unsent$/)) && m === 'POST') {
    if (!owner) fail(res, 403, 'للمدير فقط'); else if (!network.unsent(x[1])) fail(res, 400, 'لا يمكن التراجع: فتح صاحبها الرابط أو الدعوة غير موجودة'); else send(res, 200, { ok: true });
    return true;
  }
  if ((x = p.match(/^\/invites\/([^/]+)\/sent$/)) && m === 'POST') {
    const inv = network.invites()[x[1]];
    if (!inv || !(owner || inv.type === 'est' || (inv.by.type === 'supervisor' && inv.by.id === staffId()))) fail(res, 404, 'غير موجود'); else { network.sent(inv.id, null, body && body.kind); send(res, 200, { ok: true }); }
    return true;
  }
  if (p === '/areas' && m === 'GET') { const b = by(); if (!b.id) fail(res, 403, 'حسابك غير معروف في الفريق'); else send(res, 200, areas.overview(b)); return true; }
  if ((x = p.match(/^\/areas\/([\w-]+)$/)) && m === 'GET') { const r = by().id && areas.candidates(x[1], by()); if (!r) fail(res, 404, 'غير موجود'); else send(res, 200, r); return true; }
  if ((x = p.match(/^\/areas\/([\w-]+)\/invite$/)) && m === 'POST') { const r = by().id ? areas.invite(x[1], String(body.shopId || ''), by(), normPhone) : { error: 'حسابك غير معروف في الفريق' }; if (r.error) fail(res, 400, r.error); else send(res, 200, r); return true; }
  if ((x = p.match(/^\/invites\/([^/]+)\/renew$/)) && m === 'POST') {
    if (!owner) { fail(res, 403, 'للمدير فقط'); return true; }
    const r = network.renew(x[1]); if (r.error) fail(res, 400, r.error); else send(res, 200, r); return true;
  }
  if ((x = p.match(/^\/invites\/([^/]+)\/delete$/)) && m === 'POST') {   // حذف دعوة لم يرتبط بها أحد (المدير)
    if (!owner) { fail(res, 403, 'للمدير فقط'); return true; }
    const inv = network.invites()[x[1]];
    if (!inv) fail(res, 404, 'غير موجودة'); else if (inv.doneAt || inv.staffId) fail(res, 400, 'هذه الدعوة مرتبطة بحساب: افتح شاشة صاحبها واسحب صلاحيته');
    else { delete network.invites()[x[1]]; store.save(); send(res, 200, { ok: true }); }
    return true;
  }
  if (p === '/linklog' && m === 'GET') { send(res, 200, { kinds: network.KIND_AR, items: network.linklog().slice(-200).reverse() }); return true; }
  if ((x = p.match(/^\/linklog\/([^/]+)\/resolve$/)) && m === 'POST') { if (network.resolve(x[1])) send(res, 200, { ok: true }); else fail(res, 404, 'غير موجود'); return true; }
  return false;
}

/** الرسالة التالية بعد تسجيل «أُرسلت»: يعرضها التطبيق فوراً (فيديو التعريف بعد رسالة الدعوة) فلا يبحث عنها المرسل */
function nextOf(id) {
  const inv = network.invites()[id]; if (!inv) return null;
  const v = network.view(inv); const nx = v.stg && v.stg.next; if (!nx) return null;
  const wa = nx.kind === 'video' ? v.videoWa : nx.kind === 'tasks' ? v.tasksWa : v.wa;
  return wa ? { kind: nx.kind, label: nx.label, wa } : null;
}

module.exports = { web, api, admin, storeUrl, linkPage, setupPage, estState, plain };
