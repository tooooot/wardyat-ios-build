// صفحة الجوالات الخمسة (2026-12-11): المالك يجرّب التطبيق بالأدوار الخمسة جنباً إلى جنب بحسابات تجريبية معزولة.
// كل جوال على نطاق فرعي مستقل (moallem-lab-<دور>.wardyat.net) لأن التخزين المحلي يُشارَك داخل النطاق الواحد.
// /lab5/<سر>            ← صفحة الجوالات الخمسة
// /lab5/<سر>/<دور>      ← يضع كوكي المعاينة وجلسة الحساب التجريبي للدور ثم يفتح التطبيق
// السر الخاطئ = 404. الحسابات كلها test:true فلا تدخل السلّم ولا التغطية ولا المقاييس، وطلب العميل التجريبي لا يصل إلا لفني تجريبي.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const store = require('./store');
const d = () => store.data();

const ROLES = ['customer', 'worker', 'shop', 'area', 'owner'];
const LABEL = { customer: 'العميل', worker: 'الفني', shop: 'المحل', area: 'مشرف الحي', owner: 'المالك' };
const host = (role) => `moallem-lab-${role}.wardyat.net`;

function secret(dir) {
  const f = path.join(dir, 'lab5_secret');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (_) { const s = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(f, s, { mode: 0o600 }); return s; }
}

// يضمن الحسابات التجريبية الخمسة وروابطها (الفني ضمن فريق المحل) ويعيد المستخدم للدور المطلوب
function ensure(role, { sha, districts }) {
  const db = d(); const L = (db.lab5 = db.lab5 || { users: {}, tokens: {} });
  const user = (key, phone, r, name) => {
    let u = db.users[L.users[key]];
    if (!u) { u = Object.values(db.users).find((x) => x.phone === phone) || { id: store.id('u'), phone, createdAt: Date.now() }; db.users[u.id] = u; L.users[key] = u.id; }
    Object.assign(u, { role: r, name: u.name || name, test: true, lab: true }); if (u.recOk == null) u.recOk = false; return u;
  };
  const staff = (u, email, r, name, extra) => {
    Object.assign(u, { email, emailVerified: true });
    db.staff = db.staff || {}; db.staff[sha('email:' + email)] = { name, role: r, email, at: Date.now(), test: true, lab: true, ...extra };
  };
  // المحل وصاحبه
  const su = user('shop', '966500009961', 'customer', 'محل تجربة');
  let pt = (db.partners || {})[L.partnerId];
  if (!pt) {
    pt = { id: store.id('p'), name: 'محل تجربة', phone: su.phone, type: 'shop', shopId: null, area: 'حي التجربة', code: 'LAB' + crypto.randomBytes(2).toString('hex').toUpperCase(),
      token: store.token(), createdAt: Date.now() };
    (db.partners = db.partners || {})[pt.id] = pt; L.partnerId = pt.id;
  }
  Object.assign(pt, { userId: su.id, status: 'active', test: true, maxUnrated: 50 });
  // الفني ضمن فريق المحل
  const wu = user('worker', '966500009962', 'worker', 'فني تجربة');
  let w = db.workers[L.workerId] || Object.values(db.workers).find((x) => x.userId === wu.id);
  if (!w) { w = { id: store.id('w'), userId: wu.id, phone: wu.phone, name: 'فني تجربة', craft: 'plumbing', slug: 'lab5-' + Date.now().toString(36), claimed: true, jobs: 0, rating: 0, ratingCount: 0, createdAt: Date.now() }; db.workers[w.id] = w; }
  L.workerId = w.id;
  Object.assign(w, { test: true, verified: true, partnerId: pt.id, partnerSince: w.partnerSince || Date.now(), partnerRemoved: null, lat: w.lat != null ? w.lat : 21.5433, lng: w.lng != null ? w.lng : 39.1728, sponsor: w.sponsor || { name: 'كفيل تجربة', phone: '966500009999' } });
  const cu = user('customer', '966500009963', 'customer', 'عميل تجربة');
  const au = user('area', '966500009964', 'customer', 'مشرف تجربة'); staff(au, 'lab-area@dalleni.invalid', 'area', 'مشرف حي (تجربة)', { districts: districts() });
  const ou = user('owner', '966500009965', 'customer', 'مالك تجربة'); staff(ou, 'lab-owner@dalleni.invalid', 'owner', 'مالك (تجربة)');
  const u = { customer: cu, worker: wu, shop: su, area: au, owner: ou }[role];
  // جلسة ثابتة لكل دور: لا تتكاثر، ولا تمس جلسات أي حساب آخر
  let t = L.tokens[role];
  if (!t || db.sessions[t] !== u.id) { t = store.token(); db.sessions[t] = u.id; L.tokens[role] = t; }
  store.save(); return t;
}

function page(sec) {
  const phones = ROLES.map((r) => `<figure id="g-${r}"><figcaption><b>${LABEL[r]}</b><span><button onclick="rl('${r}')" title="أعد التحميل">↻</button><a href="https://${host(r)}/lab5/${sec}/${r}" target="_blank" title="افتح وحده">↗</a></span></figcaption>
<div class="ph"><iframe id="f-${r}" src="https://${host(r)}/lab5/${sec}/${r}" allow="geolocation; microphone; camera; clipboard-write"></iframe><div class="kb" id="kb-${r}"></div></div></figure>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>معلم: الجوالات الخمسة</title><style>
:root{--s:.78}
body{margin:0;background:#0f1720;color:#e8eef5;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
header{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:10px 18px;border-bottom:1px solid #223;flex-wrap:wrap}
h1{font-size:17px;margin:0}header p{margin:0;color:#9fb0c3;font-size:13px}
.tools{display:flex;gap:8px;align-items:center;font-size:13px;color:#9fb0c3;flex-wrap:wrap}.tools button{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:14px}
.tools .play{background:#FFD13C;color:#13233A;border:0;font-weight:800}.tools .play:disabled{opacity:.5}
#cap{display:none;align-items:center;justify-content:center;gap:12px;padding:10px 16px;font-size:22px;font-weight:800;background:#13233A;border-bottom:2px solid #FFD13C;min-height:44px}
#cap .n{background:#2D6CDF;border-radius:50%;width:38px;height:38px;display:grid;place-items:center;font-size:18px}#cap .who{background:#FFD13C;color:#13233A;border-radius:10px;padding:2px 12px}
#cap.err{border-color:#e5533d}
main{display:flex;gap:14px;padding:14px;overflow-x:auto;align-items:flex-start}
figure{margin:0;flex:none;transition:filter .3s}
body.run figure{filter:brightness(.6)}body.run figure.on{filter:none}
figcaption{display:flex;justify-content:space-between;align-items:center;padding:0 6px 6px;font-size:14px}
figure.on figcaption b{color:#FFD13C}
figcaption span{display:flex;gap:4px}figcaption button,figcaption a{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:7px;width:30px;height:28px;display:grid;place-items:center;text-decoration:none;cursor:pointer;font-size:15px}
.ph{position:relative;width:calc(390px*var(--s));height:calc(844px*var(--s));border-radius:calc(44px*var(--s));border:calc(10px*var(--s)) solid #000;box-shadow:0 0 0 2px #333,0 12px 30px #0008;overflow:hidden;background:#fff;box-sizing:content-box}
figure.on .ph{box-shadow:0 0 0 3px #FFD13C,0 0 28px #FFD13Caa}
iframe{width:390px;height:844px;border:0;transform:scale(var(--s));transform-origin:top right}
.kb{display:none;position:absolute;left:0;right:0;bottom:0;height:30%;background:#d1d4db;padding:6px 4px;box-sizing:border-box;direction:rtl}
.kb div{display:flex;justify-content:center;gap:3px;margin:4px 0}.kb i{font-style:normal;background:#fff;color:#111;border-radius:5px;flex:1;max-width:28px;height:calc(36px*var(--s));display:grid;place-items:center;font-size:calc(17px*var(--s));box-shadow:0 1px 0 #8a8f99}
.kb i.hit{background:#FFD13C}
#fing{position:fixed;left:-200px;top:-200px;width:64px;height:64px;pointer-events:none;z-index:9;transition:left .65s ease,top .65s ease,transform .15s;transform-origin:28% 8%}
#fing.press{transform:scale(.86)}
.rip{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border:4px solid #FFD13C;border-radius:50%;pointer-events:none;z-index:8;animation:rip .5s ease-out forwards}
@keyframes rip{to{transform:scale(3.4);opacity:0}}
</style></head><body>
<header><div><h1>معلم: الجوالات الخمسة</h1><p>حسابات تجريبية معزولة. طلب العميل التجريبي لا يصل إلا للفني التجريبي، ولا يُراسَل أي شخص حقيقي.</p></div>
<div class="tools"><button class="play" onclick="run('chase')">▶ سيناريو: فني لا يتحرك</button><button class="play" onclick="run('full')">▶ سيناريو: العمل كاملاً حتى الدفع والتقييم</button><button id="stop" onclick="stop()" style="display:none">■ أوقف</button>
<span>السرعة</span><select id="spd"><option value="1.6">بطيء</option><option value="1" selected>عادي</option><option value=".6">سريع</option></select>
<span>الحجم</span><button onclick="z(-.06)">−</button><button onclick="z(.06)">+</button></div></header>
<div id="cap"></div>
<main>${phones}</main>
<svg id="fing" viewBox="0 0 150 150"><g fill="#F6D1A8" stroke="#3a2a1c" stroke-width="4" stroke-linejoin="round"><rect x="52" y="10" width="26" height="84" rx="13"/><rect x="78" y="58" width="22" height="50" rx="11"/><rect x="98" y="64" width="20" height="46" rx="10"/><rect x="114" y="72" width="18" height="40" rx="9"/><path d="M52 70 Q30 66 28 86 L44 118 Q54 140 84 140 L112 140 Q132 138 132 110 L132 92 L52 92 Z"/></g></svg>
<script>
const SEC=${JSON.stringify(sec)};const ORIG=r=>'https://moallem-lab-'+r+'.wardyat.net';
const NAME=${JSON.stringify(LABEL)};
function rl(r){var f=document.getElementById('f-'+r);f.src=f.src}
function z(k){var s=Math.min(1.2,Math.max(.45,(+localStorage.lab5s||.78)+k));localStorage.lab5s=s;document.documentElement.style.setProperty('--s',s)}
z(0);
// ── لوحة مفاتيح مرسومة فوق الجوال أثناء الكتابة
const ROWS=['ض ص ث ق ف غ ع ه خ ح ج','ش س ي ب ل ا ت ن م ك ط','ئ ء ؤ ر لا ى ة و ز ظ د'];
document.querySelectorAll('.kb').forEach(k=>k.innerHTML=ROWS.map(r=>'<div>'+r.split(' ').map(c=>'<i>'+c+'</i>').join('')+'</div>').join('')+'<div><i style="max-width:60%">مسافة</i></div>');
// ── مراسلة الجوالات
let seq=0;const wait={};
addEventListener('message',e=>{if(e.data&&e.data.lab5r&&wait[e.data.id]){wait[e.data.id](e.data.out);delete wait[e.data.id]}});
function call(r,cmd,args={},ms){return new Promise(res=>{const id=++seq;wait[id]=res;document.getElementById('f-'+r).contentWindow.postMessage({lab5:1,id,cmd,args},ORIG(r));setTimeout(()=>{if(wait[id]){delete wait[id];res({error:'لا رد من جوال '+NAME[r]})}},ms||((args.timeout||30)+15)*1000)})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms*(+document.getElementById('spd').value)));
let STOP=false,N=0;
function cap(r,t,err){const c=document.getElementById('cap');c.style.display='flex';c.className=err?'err':'';c.innerHTML=(N?'<span class="n">'+N+'</span>':'')+(r?'<span class="who">'+NAME[r]+'</span>':'')+'<span>'+t+'</span>';
 document.querySelectorAll('figure').forEach(f=>f.classList.toggle('on',!!r&&f.id==='g-'+r));
 if(r) document.getElementById('g-'+r).scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})}
function pt(r,x,y){const b=document.getElementById('f-'+r).getBoundingClientRect();const s=b.width/390;return [b.left+x*s,b.top+y*s]}
const F=document.getElementById('fing');
async function fingerTo(r,x,y){const [X,Y]=pt(r,x,y);F.style.left=(X-18)+'px';F.style.top=(Y-6)+'px';await sleep(700)}
async function pressAt(r,x,y){const [X,Y]=pt(r,x,y);F.classList.add('press');const d=document.createElement('div');d.className='rip';d.style.left=X+'px';d.style.top=Y+'px';document.body.appendChild(d);setTimeout(()=>d.remove(),600);await sleep(180);F.classList.remove('press')}
function fail(r,t,o){throw new Error(NAME[r]+': '+t+(o&&o.seen?' — الظاهر: '+o.seen.slice(0,10).join('، '):''))}
// ── خطوات السيناريو
async function tap(r,texts,c,o={}){
 if(STOP) throw new Error('أُوقف');N++;cap(r,c);
 let f=await call(r,'find',{texts,timeout:o.timeout||40});
 if(f.error&&o.alt){const a=await call(r,'find',{texts:o.alt,timeout:8});if(!a.error){await fingerTo(r,a.x,a.y);await pressAt(r,a.x,a.y);await call(r,'click',{});await sleep(1500);f=await call(r,'find',{texts,timeout:o.timeout||40})}}
 if(f.error){if(o.opt){N--;return false}fail(r,c,f)}
 await fingerTo(r,f.x,f.y);await pressAt(r,f.x,f.y);await call(r,'click',{file:!!o.file});await sleep(o.after||1600);return true}
async function see(r,texts,c,t=60,o={}){if(STOP) throw new Error('أُوقف');N++;cap(r,c);const f=await call(r,'find',{texts,timeout:t});if(f.error&&!o.opt) fail(r,c,f);await sleep(2200)}
async function waitFor(r,texts,c,t){if(STOP) throw new Error('أُوقف');N++;const t0=Date.now();const iv=setInterval(()=>cap(r,'⏳ '+c+' — '+Math.round((Date.now()-t0)/1000)+' ث'),1000);
 F.style.left='-200px';const f=await call(r,'find',{texts,timeout:t});clearInterval(iv);if(f.error) fail(r,c,f);await sleep(800)}
async function type(r,text,c){if(STOP) throw new Error('أُوقف');N++;cap(r,c);const kb=document.getElementById('kb-'+r);kb.style.display='block';
 const keys=[...kb.querySelectorAll('i')];const p=call(r,'type',{text});
 for(let i=0;i<text.length;i++){const k=keys.find(x=>x.textContent===text[i])||keys[(i*7)%keys.length];const b=k.getBoundingClientRect();k.classList.add('hit');F.style.transition='left .08s,top .08s';F.style.left=(b.left+b.width/2-18)+'px';F.style.top=(b.top+b.height/2-6)+'px';await new Promise(s=>setTimeout(s,90));k.classList.remove('hit')}
 F.style.transition='';const o=await p;if(o.error) fail(r,c,o);await sleep(600)}
async function enter(r,c){N++;cap(r,c);const kb=document.getElementById('kb-'+r);const k=kb.querySelector('div:last-child i');const b=k.getBoundingClientRect();F.style.left=(b.left+b.width-30)+'px';F.style.top=(b.top+4)+'px';await sleep(500);await call(r,'enter',{});kb.style.display='none';await sleep(1500)}
async function star(r,anchor,c){N++;cap(r,c);const f=await call(r,'star',{anchor,timeout:40});if(f.error) fail(r,c,f);await fingerTo(r,f.x,f.y);await pressAt(r,f.x,f.y);await call(r,'click',{});await sleep(1800)}

async function common(){
 await tap('worker',['اتصل الآن'],'الفني يفتح استقبال الطلبات',{opt:1,timeout:12});
 await tap('customer',['سباكة'],'العميل يختار المهنة: سباكة');
 await tap('customer',['اكتب المشكلة'],'يضغط خانة المشكلة ليكتب',{after:900});
 await type('customer','تسريب ماء تحت المغسلة','يكتب المشكلة بلوحة المفاتيح');
 await enter('customer','يضغط «إرسال» في لوحة المفاتيح');
 await tap('customer',['إرسال','أرسل لفنيي'],'يؤكد إرسال الطلب لفنيي السباكة القريبين');
 await see('worker',['عرضي','التالي لك'],'يصل الطلب للفني فوراً: «طلب جديد»',60);
 await tap('worker',['عرضي','التالي لك'],'الفني يضغط «عرضي» ليقدّم عرضه');
 await tap('worker',['عرضي'],'يفتح العرض',{opt:1,timeout:4});
 await tap('worker',['30'],'يختار: أصل خلال 30 دقيقة');
 await tap('worker',['بسعري','100 ريال'],'يختار السعر');
 await tap('worker',['أرسل:'],'يرسل العرض',{opt:1,timeout:6});
 await see('customer',['اختيار'],'يصل العرض للعميل: السعر وموعد الوصول وتقييم الفني',60);
 await tap('customer',['اختيار'],'العميل يضغط «اختيار»');
 await tap('customer',['نعم'],'يؤكد اختياره',{opt:1,timeout:4});
 await see('worker',['أنا في الطريق','في الطريق','مهامي'],'الفني يُبلَّغ: اختارك العميل، توجّه إليه',40);
}
const W=(t,c,o={})=>tap('worker',t,c,{alt:['مهامي'],...o});
const SC={
 chase:async()=>{await common();
  await waitFor('worker',['لا أستطيع','سأتأخر'],'الفني لم يضغط «في الطريق». بعد دقيقتين تبدأ ملاحقته',300);
  await see('worker',['لا أستطيع'],'تبدأ الملاحقة عند الفني: «العميل ينتظرك» بثلاثة أزرار',5);
  await waitFor('shop',['ليس عندي فني'],'الفني تجاهل التنبيه. بعد دقيقتين ينتقل الطلب لمحله',300);
  await tap('shop',['ليس عندي فني'],'صاحب المحل: «ليس عندي فني»');
  await tap('shop',['نعم'],'يؤكد، فيُرفع الطلب لمشرف الحي',{opt:1,timeout:8});
  await see('area',['لا يوجد محل','طلب متعثر'],'يصل لمشرف الحي فوراً: «أرسله لمحل آخر»',90);
  await tap('area',['لا يوجد محل'],'المشرف: «لا يوجد محل»');
  await tap('area',['نعم'],'يؤكد، فيُرفع الطلب للمالك',{opt:1,timeout:8});
  await see('owner',['أغلق الطلب','طلب متعثر'],'يصل للمالك: اختر مشرفاً آخر، أو أغلق واعتذر',90);
  await tap('owner',['أغلق الطلب'],'المالك يغلق الطلب ويعتذر للعميل');
  await tap('owner',['نعم'],'يؤكد الإغلاق',{opt:1,timeout:8});
  await see('customer',['أُغلق','نعتذر','اطلب'],'العميل يُبلَّغ بالإغلاق والاعتذار',30,{opt:1})},
 full:async()=>{await common();
  await W(['أنا في الطريق'],'الفني يضغط «أنا في الطريق»');
  await see('customer',['في الطريق'],'العميل يرى: الفني في الطريق إليك',30,{opt:1});
  await W(['وصلت'],'عند الباب يضغط «وصلت» (يتحقق الخادم من موقعه)');
  await W(['بدأت الكشف'],'يضغط «بدأت الكشف»');
  await W(['أرسل الفاتورة للعميل'],'بعد المعاينة: «أرسل الفاتورة للعميل»');
  await tap('worker',['ريال'],'يضغط الخدمة التي سينجزها فيُحسب سعرها',{timeout:20});
  await tap('worker',['أرسل الفاتورة للعميل'],'يرسل الفاتورة للعميل');
  await see('customer',['أوافق على الفاتورة'],'تصل الفاتورة للعميل بالخدمات والسعر',40);
  await tap('customer',['أوافق على الفاتورة'],'العميل: «أوافق على الفاتورة»');
  await tap('customer',['نعم'],'يؤكد موافقته',{opt:1,timeout:4});
  await W(['أنجزت العمل'],'بعد الإصلاح يضغط «أنجزت العمل»',{timeout:40});
  await tap('worker',['تسريب'],'تقرير قبل الإنهاء: العطل «تسريب»');
  await tap('worker',['أو اكتب'],'يضغط خانة «ماذا فعلت؟»',{after:900});
  await type('worker','غيّرت الوصلة وأحكمت الربط','يكتب ما فعله');
  document.getElementById('kb-worker').style.display='none';
  await tap('worker',['صوّر بعد العمل'],'يصوّر بعد العمل (الصورة مطلوبة)',{file:1,after:2500});
  await tap('worker',['تم الإصلاح'],'النتيجة: «تم الإصلاح»');
  await tap('worker',['أرسل التقرير وأنجزت'],'يرسل التقرير ويُنهي العمل');
  await see('customer',['ادفع'],'العميل يرى: ادفع المبلغ كاشاً للفني',40,{opt:1});
  await W(['استلمت المبلغ كاشاً'],'الفني يضغط «استلمت المبلغ كاشاً»');
  await tap('worker',['استلمت'],'يؤكد: استلمت المبلغ كاملاً');
  await see('customer',['قيّم الفني','كيف كانت'],'انتهت الخدمة: العميل يُسأل عن التقييم',40);
  await star('customer','قيّم الفني','العميل يضغط النجمة الخامسة ★★★★★');
  await see('customer',['شكراً لتقييمك','التقييم'],'وصل التقييم',20,{opt:1})},
};
async function run(k){
 if(!confirm('يبدأ السيناريو من الصفر: يُلغى أي طلب تجريبي قائم وتُعاد الجوالات الخمسة. نبدأ؟')) return;
 STOP=false;N=0;document.querySelectorAll('.play').forEach(b=>b.disabled=true);document.getElementById('stop').style.display='';document.body.classList.add('run');
 try{
  cap(null,'نجهّز الجوالات الخمسة…');
  await fetch(location.pathname.replace(/\\/$/,'')+'/reset',{method:'POST'});
  for(const r of ${JSON.stringify(ROLES)}) rl(r);
  await new Promise(s=>setTimeout(s,4000));
  for(const r of ${JSON.stringify(ROLES)}){let ok=false;for(let i=0;i<40&&!ok;i++){const o=await call(r,'ping',{},2500);ok=o&&o.ready;if(!ok) await new Promise(s=>setTimeout(s,1000))}cap(null,'جاهز: '+NAME[r])}
  await new Promise(s=>setTimeout(s,5000));
  await SC[k]();
  N=0;cap(null,'✓ انتهى السيناريو');
 }catch(e){cap(null,'توقف: '+e.message,true)}
 F.style.left='-200px';document.querySelectorAll('.kb').forEach(x=>x.style.display='none');
 document.querySelectorAll('.play').forEach(b=>b.disabled=false);document.getElementById('stop').style.display='none';document.body.classList.remove('run');document.querySelectorAll('figure').forEach(f=>f.classList.remove('on'));
}
function stop(){STOP=true}
</script></body></html>`;
}

// يعيد true إن عالج الطلب
function handle(req, res, url, { dir, sha, previewCookie, districts }) {
  if (url.pathname === '/lab5/drv.js') {   // سائق الجوال (يُحقن في التطبيق على نطاقات الأدوار فقط)
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(__dirname, 'lab5_drv.js'))); return true;
  }
  const rs = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/reset$/);
  if (rs && req.method === 'POST') {
    if (rs[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(reset())); return true;
  }
  const m = url.pathname.match(/^\/lab5\/([a-f0-9]{24})(?:\/([a-z]+))?\/?$/);
  if (!m || req.method !== 'GET') return false;
  const no = () => { res.writeHead(404); res.end(); return true; };
  if (m[1] !== secret(dir)) return no();
  const H = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (!m[2]) { res.writeHead(200, H); res.end(page(m[1])); return true; }
  const role = m[2]; if (!ROLES.includes(role)) return no();
  const t = ensure(role, { sha, districts });
  const flags = ['intro_seen', 'tour_customer', 'tour_worker', 'tour_staff', 'lang_asked'];
  res.writeHead(200, { ...H, 'set-cookie': `${previewCookie()}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` });
  res.end(`<!doctype html><meta charset="utf-8"><script>localStorage.setItem('flutter.token',${JSON.stringify(JSON.stringify(t))});${JSON.stringify(flags)}.forEach(function(k){localStorage.setItem('flutter.'+k,'true')});location.replace('/');</script>`);
  return true;
}

// بداية السيناريو من الصفر: تُلغى طلبات العالم التجريبي الجارية وتُغلق ملاحقاتها، والفني غير متصل
function reset() {
  const db = d(); const L = db.lab5; if (!L) return { ok: true, n: 0 };
  const lab = new Set(Object.values(L.users || {})); let n = 0; const now = Date.now();
  for (const r of Object.values(db.requests || {})) {
    if (!lab.has(r.customerId) || ['done', 'cancelled', 'expired'].includes(r.status)) continue;
    r.status = 'cancelled'; r.cancelledAt = now; r.cancelReason = 'mistake'; r.followed = { kind: 'lab', at: now };
    if (r.chase && !r.chase.closedAt) { r.chase.closedAt = now; r.chase.outcome = 'lab-reset'; }
    n++;
  }
  const w = db.workers[L.workerId]; if (w) w.online = false;
  for (const id of lab) if (db.users[id]) db.users[id].recOk = false;
  store.save(); return { ok: true, n };
}
// يحقن سائق الجوال في صفحة التطبيق على نطاقات الأدوار وحدها
function injectIndex(req, res, file) {
  if (!/^moallem-lab-(customer|worker|shop|area|owner)\.wardyat\.net$/.test(String(req.headers.host || ''))) return false;
  const h = fs.readFileSync(file, 'utf8').replace('</body>', '<script src="/lab5/drv.js"></script></body>');
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }); res.end(h); return true;
}

// ── عالم الجوالات الخمسة: طلب عميلها التجريبي لا يمر إلا بمحلها ومشرفها ومالكها (أمر المالك 2026-12-11)
const isLabReq = (r) => !!(r && (d().users[r.customerId] || {}).lab);
const labShop = () => { const L = d().lab5; const p = L && (d().partners || {})[L.partnerId]; return p && p.status === 'active' ? p : null; };
const isLabShop = (pt) => !!(pt && d().lab5 && pt.id === d().lab5.partnerId);
const labSupId = () => crypto.createHash('sha256').update('email:lab-area@dalleni.invalid').digest('hex').slice(0, 10);
const LAB_H = [2 / 60, 4 / 60];   // دقيقتان حتى المشرف، وأربع حتى المالك

module.exports = { handle, ensure, reset, injectIndex, ROLES, host, secret, isLabReq, labShop, isLabShop, labSupId, LAB_H };
