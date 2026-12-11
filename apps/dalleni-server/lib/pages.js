const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const shell = (title, body) => `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/favicon.png"><link rel="apple-touch-icon" href="/icons/Icon-192.png"><meta name="theme-color" content="#233d7b"><title>${esc(title)}</title>
<style>
@font-face{font-family:Tajawal;font-weight:400;src:url(/assets/assets/fonts/Tajawal-Regular.ttf) format("truetype");font-display:swap}
@font-face{font-family:Tajawal;font-weight:700;src:url(/assets/assets/fonts/Tajawal-Bold.ttf) format("truetype");font-display:swap}
@font-face{font-family:Tajawal;font-weight:800 900;src:url(/assets/assets/fonts/Tajawal-ExtraBold.ttf) format("truetype");font-display:swap}
:root{--g:#233d7b;--y:#ffd13c;--bg:#f6f7fb;--ink:#16211c}
*{box-sizing:border-box}body{margin:0;font-family:Tajawal,system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:var(--bg);color:var(--ink)}
main{max-width:480px;margin:0 auto;padding:20px 16px 40px}
h1{font-size:20px;margin:8px 0 4px}p{line-height:1.8;margin:6px 0}
.card{background:#fff;border-radius:16px;padding:16px;box-shadow:0 1px 6px #0001;margin:14px 0}
label{display:block;margin:12px 0 4px;font-weight:600;font-size:14px}
input,select{width:100%;padding:13px;border:1px solid #cfd6d1;border-radius:12px;font-size:16px;font-family:inherit}
button,.btn{display:block;width:100%;margin-top:16px;padding:14px;border:0;border-radius:12px;background:var(--y);color:var(--g);font-size:16px;font-weight:800;text-align:center;text-decoration:none;font-family:inherit}
.muted{color:#5c6a63;font-size:13px}.ok{color:var(--g);font-weight:700}
.row{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #eee}
</style></head><body><main>${body}</main></body></html>`;

function shopPage({ ref, shop, req, craftName, workerName, workerPhone, done, closed, team = [] }) {
  if (closed) {
    return shell('معلم', `<h1>انتهى هذا الطلب</h1><p>شكراً لك، سبقك أحد المحلات أو أُغلق الطلب. سنرسل لك طلبات قادمة تناسب منطقتك.</p><a class="btn" href="/">زيارة معلم</a>`);
  }
  if (done) {
    return shell('تم الترشيح', `<h1 class="ok">شكراً، وصل ترشيحك</h1>
<p>أبلغنا العميل بترشيحك للعامل <b>${esc(workerName)}</b>. سيتواصل معه بعد تأكيده.</p>
<div class="card"><p><b>خطوة اختيارية:</b> أرسل هذا الرابط للعامل ليثبّت صفحته الشخصية ويستقبل طلبات مباشرة، ويُسجَّل أنك من رشّحته.</p>
<p>أو أعطه رمز الدعوة: <b style="font-size:22px;letter-spacing:3px">${esc(done.code)}</b></p><input readonly value="${esc(done.invite)}" onclick="this.select()"></div>
<form method="post" action="/r/${esc(ref.token)}/register"><button>سجّل محلي لتصلك الطلبات أولاً (مجاناً)</button></form>
<p class="muted">يمكنك إيقاف استقبال الرسائل في أي وقت: <a href="/r/${esc(ref.token)}/stop">إيقاف</a></p><a class="btn" style="background:#fff;color:var(--g);border:1px solid var(--g)" href="/">زيارة معلم</a>`);
  }
  return shell('طلب من معلم', `<h1>عميل قريب منكم يحتاج ${esc(craftName)}</h1>
<p>${esc(req.desc || 'عطل يحتاج معاينة')}</p>
<p class="muted">الحي القريب: على بعد ${esc(req.km)} كم تقريباً من محلكم. بإرسال اسم عامل موثوق عندكم يصله ترشيحكم خلال دقائق.</p>
<div class="card"><form method="post" action="/r/${esc(ref.token)}/nominate">
${team.length ? `<label>اختر من فريقك</label><select id="tm" onchange="var o=this.selectedOptions[0];this.form.name.value=o.dataset.n||'';this.form.phone.value=o.dataset.p||''"><option value="">عامل آخر (اكتب بياناته)</option>${team.map((t) => `<option data-n="${esc(t.name)}" data-p="${esc(t.phone)}">${esc(t.name)}</option>`).join('')}</select>` : ''}
<label>اسم العامل</label><input name="name" required maxlength="60">
<label>جوال العامل (05xxxxxxxx)</label><input name="phone" required inputmode="tel" maxlength="14">
<label>يصل خلال (دقيقة)</label><select name="eta"><option>20</option><option selected>30</option><option>45</option><option>60</option><option>90</option></select>
<button>رشّح هذا العامل</button></form></div>
<p class="muted">إن لم يكن عندكم عامل متاح الآن تجاهل هذه الصفحة. لإيقاف الرسائل: <a href="/r/${esc(ref.token)}/stop">إيقاف</a></p>`);
}

function workerPage({ w, shopName, craftName, appUrl }) {
  const stars = w.ratingCount ? `${(w.rating).toFixed(1)} ★ (${w.ratingCount})` : 'جديد';
  const verified = w.verified ? ' <span class="ok">✓ موثّق</span>' : '';
  return shell(`${w.name} — معلم`, `<style>.brand{display:flex;align-items:center;gap:10px;background:var(--g);color:#fff;border-radius:14px;padding:10px 14px;margin:0 0 14px;font-weight:800}.brand img{width:38px;height:38px;border-radius:10px}.who{display:flex;align-items:center;gap:12px}.who img{width:64px;height:64px;border-radius:50%;object-fit:cover}.who h1{margin:0}</style>
<div class="brand"><img src="/logo.png" alt=""><span>صيانة معلم</span></div>
<div class="who">${w.photo ? `<img src="${esc(w.photo)}" alt="">` : ''}<div><h1>${esc(w.name)}${verified}</h1>
<p style="margin:0">${esc(craftName)} · ${stars}${shopName ? ` · مرشَّح من ${esc(shopName)}` : ''}</p></div></div>
<div class="card"><div class="row"><span>أعمال منجزة</span><b>${w.jobs || 0}</b></div>
<div class="row"><span>الحالة</span><b>${w.online ? 'متاح الآن' : 'غير متصل'}</b></div>${w.hasCar && (!w.vehicle || w.vehicle.status === 'verified') ? '<div class="row"><span>🚗 كشف مجاني</span><b>بسيارة معتمدة</b></div>' : ''}</div>
${(w.gallery || []).length ? `<div class="card"><p><b>من أعماله</b></p><div style="display:flex;flex-wrap:wrap;gap:8px">${(w.gallery || []).map((g) => `<img src="${esc(g)}" alt="" style="width:30%;min-width:96px;border-radius:10px;aspect-ratio:1;object-fit:cover">`).join('')}</div></div>` : ''}
<div class="card"><p>🛡️ <b>ضمان 7 أيام</b> على الطلبات المدفوعة داخل التطبيق، والسعر يُتفق عليه قبل بدء العمل والدفع كاشاً بعد الإنجاز.</p></div>
<a class="btn" href="${esc(appUrl)}/?worker=${esc(w.slug)}">اطلبني الآن</a>`);
}

function inviteInfoPage({ code, token, providers, workerName, shopName, appUrl, journey, play, appstore }) {
  const j = journey || { steps: [true, false, false, false, false] };
  const open = `${appUrl}/?role=worker&invite=${encodeURIComponent(code)}`;
  const st = [
    ['١', 'افتح معلم وسجّل دخولك', 'بحساب Google أو Apple. سيربط التطبيق ملفك بدعوتك تلقائياً.', j.steps[2]],
    ['٢', 'اضغط «متصل»', 'ليعرف التطبيق أنك جاهز، فتصلك الطلبات القريبة منك.', j.steps[3]],
    ['٣', 'أنجز أول طلب', 'يصلك إشعار، تقبله وتذهب للعميل، ثم تنهيه من التطبيق.', j.steps[4]],
    ['٤', 'استلم أجرك', 'يدفع لك العميل كاشاً وتؤكد استلام المبلغ من التطبيق. للمنصة عمولة ثابتة صغيرة على كل طلب تظهر لك في التطبيق وتسدّدها لاحقاً.', j.steps[4]],
  ];
  const css = '<style>.st{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #eee}.st i{flex:none;width:34px;height:34px;border-radius:50%;background:#e8ecf6;color:var(--g);font-style:normal;font-weight:800;display:flex;align-items:center;justify-content:center}.st.ok i{background:#2e9b57;color:#fff}.st b{display:block}.st span{color:#5c6a63;font-size:14px;line-height:1.7}.cp{font-size:30px;letter-spacing:5px;text-align:center;font-weight:800;color:var(--g);padding:8px}</style>';
  return shell('دعوة معلم', `${css}<h1>أهلاً ${esc(workerName)} 👋</h1>
<p>دعاك <b>${esc(shopName || 'مشرف منطقتك')}</b> للعمل مع «معلم»: تصلك طلبات صيانة من عملاء قريبين وتستلم أجرك منهم مباشرة.</p>
${(providers || []).includes('google') ? `<a class="btn" href="/i/${esc(token)}/go/google">الدخول بـ Google</a>` : ''}${(providers || []).includes('apple') ? `<a class="btn" style="background:#fff;color:var(--g);border:1px solid var(--g)" href="/i/${esc(token)}/go/apple">الدخول بـ Apple</a>` : ''}
<a class="btn" ${(providers || []).length ? 'style="background:#fff;color:var(--g);border:1px solid var(--g)" ' : ''}href="${esc(open)}">افتح معلم وابدأ</a>
${[[play, 'حمّل من Google Play'], [appstore, 'حمّل من App Store']].filter((x) => x[0]).map((x) => `<a class="btn" style="background:#fff;color:var(--g);border:1px solid var(--g)" href="${esc(x[0])}">${x[1]}</a>`).join('')}
<div class="card"><b>خطواتك حتى أول مبلغ</b>${st.map((x) => `<div class="st${x[3] ? ' ok' : ''}"><i>${x[3] ? '✓' : x[0]}</i><div><b>${x[1]}</b><span>${x[2]}</span></div></div>`).join('')}</div>`);
}

function joinPage({ crafts, partner }) {
  const opts = crafts.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  return shell('سجّل كفني في معلم', `<h1>سجّل كفني في معلم</h1>
<p>تصلك طلبات صيانة من عملاء قريبين منك. التسجيل مجاني، ونراجع بياناتك ثم نوثّق حسابك.</p>${partner ? '<p class="ok">أنت تسجّل ضمن فريق شريك المنطقة، وسيوثّق حسابك أسرع.</p>' : ''}
<div class="card"><form id="f">
<label>الاسم</label><input name="name" required maxlength="60" autocomplete="name">
<label>جوالك (05xxxxxxxx)</label><input name="phone" required inputmode="tel" maxlength="14" autocomplete="tel">
<label>الحرفة</label><select name="craft">${opts}</select>
<label>المحل الذي تعمل لديه (اختياري)</label><input name="worksFor" maxlength="80">
<div class="card"><b>من يرجع إليه الناس إذا حدث خلاف؟</b><p class="muted">عند أي شكوى يتواصل معلم أولاً مع محلك ثم كفيلك ثم كبير جاليتك لحلها بالتي هي أحسن.</p>
<label>جنسيتك</label><select name="nationality"><option value="">—</option>${mediation.NATIONS.map((n) => `<option>${n}</option>`).join('')}</select>
<label>اسم شيخ/كبير جاليتك في منطقتك (اختياري)</label><input name="elderName" maxlength="60"><label>جواله (05xxxxxxxx)</label><input name="elderPhone" inputmode="tel" maxlength="14">
<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin-top:12px"><input type="checkbox" name="mc" style="width:auto;margin-top:5px"><span>أوافق أن يتواصل معلم مع كفيلي وكبير جاليتي عند أي شكوى عليّ، ويُطلعهم على موضوعها دون بيانات العميل.</span></label></div>
${partner ? '' : '<div class="card"><b>المحل الذي تتبعه (مطلوب)</b><p class="muted">لا يعمل فني بلا محل: لا تظهر للعملاء ولا تصلك طلبات حتى يقبلك المحل.</p><label>اسم المحل</label><input name="sponsorName" required maxlength="60"><label>جوال المحل (05xxxxxxxx)</label><input name="sponsorPhone" required inputmode="tel" maxlength="14"></div>'}
<div id="shopbox" class="card" style="display:none;background:#fff8e1;border:1px solid #ffd13c"></div>
<label>موقعك (اضغط على الخريطة لتحديد مكان عملك)</label>
<div id="map" style="height:240px;border-radius:12px"></div>
<button type="button" id="loc" style="background:#fff;color:var(--g);border:1px solid var(--g);margin-top:8px">استخدم موقعي الحالي</button>
<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin-top:14px"><input type="checkbox" name="consent" required style="width:auto;margin-top:5px"><span>أوافق أن يرى العملاء اسمي وتقييمي وموقعي التقريبي (دون العنوان الدقيق).</span></label>
<button id="go">إرسال التسجيل</button><p id="msg" class="muted"></p></form></div>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var PARTNER=${JSON.stringify(String(partner || ''))};
var pt=null,mk=null,map=L.map('map').setView([21.5433,39.1728],11);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);
function setPt(la,ln){pt=[la,ln];if(mk)mk.setLatLng(pt);else mk=L.marker(pt).addTo(map);showShop();}
function showShop(){var b=document.getElementById('shopbox'),c=document.getElementById('f').craft.value;if(!pt||PARTNER){return}fetch('/api/join/shop?craft='+encodeURIComponent(c)+'&lat='+pt[0]+'&lng='+pt[1]).then(function(r){return r.json()}).then(function(j){if(!j.shop){b.style.display='none';return}b.style.display='block';b.innerHTML='<b>محلك: '+j.shop.name+'</b><p class="muted">'+(j.shop.district?'مسؤول حيّ '+j.shop.district+' · ':'')+(j.shop.km!=null?'يبعد '+j.shop.km+' كم عنك. ':'')+'ستكون ضمن فريقه، وهو مرجعك ويوثّق حسابك.</p>'}).catch(function(){})}
document.getElementById('f').craft.onchange=showShop;
map.on('click',function(e){setPt(e.latlng.lat,e.latlng.lng)});
document.getElementById('loc').onclick=function(){navigator.geolocation&&navigator.geolocation.getCurrentPosition(function(p){setPt(p.coords.latitude,p.coords.longitude);map.setView(pt,14)},function(){document.getElementById('msg').textContent='تعذّر تحديد موقعك، اضغط على الخريطة'})};
document.getElementById('f').onsubmit=function(ev){ev.preventDefault();var m=document.getElementById('msg');
if(!pt){m.textContent='حدد موقعك على الخريطة أولاً';return}
var f=ev.target,b={partner:PARTNER,name:f.name.value,phone:f.phone.value,craft:f.craft.value,worksFor:f.worksFor.value,lat:pt[0],lng:pt[1],sponsorName:f.sponsorName?f.sponsorName.value:'',sponsorPhone:f.sponsorPhone?f.sponsorPhone.value:'',nationality:f.nationality.value,elderName:f.elderName.value,elderPhone:f.elderPhone.value,mediationConsent:f.mc.checked};
document.getElementById('go').disabled=true;
fetch('/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(function(r){return r.json()}).then(function(j){
if(j.error){m.textContent=j.error;document.getElementById('go').disabled=false;return}
document.querySelector('main').innerHTML='<h1 class="ok">وصل تسجيلك</h1><p>سنراجع بياناتك ونوثّق حسابك قريباً.</p>'+(j.shop?'<div class="card"><b>أنت الآن ضمن فريق: '+j.shop.name+'</b><p class="muted">هو مرجعك ويوثّق حسابك'+(j.shop.km!=null?' (يبعد '+j.shop.km+' كم)':'')+'. مرّ عليه وعرّف بنفسك.</p>'+(j.shop.phone?'<a class="btn" href="tel:+'+j.shop.phone+'">اتصل بالمحل</a>':'')+(j.shop.mapsUrl?'<a class="btn" style="background:#fff;color:var(--g);border:1px solid var(--g)" href="'+j.shop.mapsUrl+'">موقع المحل على الخريطة</a>':'')+'</div>':'')+'<div class="card"><p>رمز دعوتك (احتفظ به):</p><p><b style="font-size:28px;letter-spacing:4px">'+j.code+'</b></p><p class="muted">بعد التوثيق افتح تطبيق معلم وسجّل الدخول واختر «أنا فني» ثم «لدي رمز دعوة» وأدخله ليرتبط ملفك.</p></div><a class="btn" href="/?role=worker">افتح التطبيق</a>'}).catch(function(){m.textContent='تعذّر الاتصال، أعد المحاولة';document.getElementById('go').disabled=false});};
</script>`);
}

function partnerPage({ token, name, crafts = [] }) {
  const opts = crafts.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const css = `<style>
main{padding:0 0 84px;max-width:520px}
.top{background:var(--g);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:12px;position:sticky;top:0;z-index:5}
.top img{width:42px;height:42px;border-radius:11px}.top b{font-size:17px;display:block}.top small{opacity:.8}
.top a{margin-inline-start:auto;color:#fff;font-size:13px;border:1px solid #fff6;border-radius:20px;padding:6px 12px;text-decoration:none}
.pg{padding:6px 16px}.pg h2{font-size:16px;margin:18px 0 4px}
.jr{display:flex;margin:10px 0 4px}.jr div{flex:1;text-align:center}.jr i{display:flex;margin:0 auto 3px;width:26px;height:26px;border-radius:50%;background:#e3e6ee;color:#667;font-style:normal;font-size:12px;align-items:center;justify-content:center}.jr .on i{background:#2e9b57;color:#fff}.jr small{font-size:11px;color:#556}
.tabs{position:fixed;bottom:0;inset-inline:0;max-width:520px;margin:0 auto;background:#fff;border-top:1px solid #e3e6ee;display:flex;z-index:9}
.tabs a{flex:1;text-align:center;padding:12px 4px;font-size:13px;color:#667;text-decoration:none;font-weight:600;position:relative}
.tabs a.on{color:var(--g);font-weight:800}.tabs a.on:before{content:"";position:absolute;top:0;inset-inline:25%;height:3px;border-radius:3px;background:var(--y)}
.mr{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #eef0f5;text-decoration:none;color:inherit}.mr:last-child{border:0}.mr .ic{width:42px;height:42px;border-radius:12px;background:#eaedf7;display:flex;align-items:center;justify-content:center;font-size:20px}.mr span:nth-child(2){flex:1}.mr b{display:block}.mr small{color:#667;font-size:12px}.mr i{background:#e53935;color:#fff;border-radius:10px;font-size:12px;font-style:normal;padding:1px 8px;font-weight:700}
.bk{display:block;padding:12px 16px 0;color:var(--g);font-weight:800;text-decoration:none}
.tabs i{position:absolute;top:6px;inset-inline-start:calc(50% + 10px);background:#e53935;color:#fff;border-radius:10px;font-size:10px;font-style:normal;padding:1px 6px}
.kpi{display:flex;gap:10px;margin:14px 0}.kpi div{flex:1;background:#fff;border-radius:16px;padding:12px;box-shadow:0 1px 6px #0001;text-align:center}.kpi b{display:block;font-size:22px;color:var(--g)}.kpi span{font-size:12px;color:#667}
.pill{display:inline-block;padding:2px 10px;border-radius:12px;font-size:12px;font-weight:700}
.sec{display:none}.sec.on{display:block}
.btn.sm{display:inline-block;width:auto;padding:8px 14px;margin:6px 6px 0 0;font-size:14px}
.tour{position:fixed;inset-inline:10px;bottom:68px;max-width:500px;margin:0 auto;background:#fff;border-radius:18px;box-shadow:0 6px 30px #0004;padding:14px 16px;z-index:20;border:2px solid var(--g)}
.tour .goal{font-size:12px;color:#fff;background:var(--g);display:inline-block;border-radius:10px;padding:2px 10px;margin-bottom:6px}
.tour h3{margin:2px 0 4px;font-size:17px}.tour p{margin:4px 0 10px;line-height:1.8}
.tour .dots{display:flex;gap:4px;margin-bottom:8px}.tour .dots i{flex:1;height:5px;border-radius:3px;background:#dfe3ee}.tour .dots i.on{background:var(--g)}
.tour .nx{display:block;width:100%;padding:15px;font-size:18px;margin:0}.tour .sk{display:block;text-align:center;font-size:13px;color:#667;margin-top:8px}
.hl{outline:4px solid var(--y);outline-offset:3px;border-radius:14px;transition:outline .2s}.btn.o{background:#fff;color:var(--g);border:1px solid var(--g)}
button.o{background:#fff;color:#c62828;border:1px solid #c62828}
</style>`;
  return shell('لوحة المحل — معلم', `${css}
<div class="top"><img src="/logo.png" alt="معلم"><div><b>${esc(name)}</b><small id="role">مشرف منطقة</small></div><a href="/" id="out">خروج</a></div>
<div class="pg" id="alerts"></div><a class="bk" id="bk" href="#more" style="display:none">‹ المزيد</a>
<div class="pg sec on" id="t-home"><div id="home"><p>جارٍ التحميل…</p></div></div>
<div class="pg sec" id="t-team"><div id="team"></div>
<div class="card"><b>أضف عاملاً إلى فريقك</b><p class="muted">أنت تكفله: يصله رمز دعوة يدخل به التطبيق فتصله الطلبات القريبة.</p>
<form id="aw"><label>الاسم</label><input name="name" required maxlength="60"><label>جواله (05xxxxxxxx)</label><input name="phone" required inputmode="tel" maxlength="14"><label>الحرفة</label><select name="craft">${opts}</select><button id="awb">إضافة العامل</button></form>
<div id="awr"></div></div>
<div class="card" id="bulk"><b>أضف عدة فنيين دفعة واحدة</b><p class="muted">من جهات جوالك أو من قائمة تلصقها أو من ملف. تراجعها قبل الإضافة.</p>
<button type="button" class="btn o" id="bpick" style="display:none">📇 اختر من جهات الاتصال</button>
<button type="button" class="btn o" id="bpaste">📋 ألصق قائمة (اسم ورقم في كل سطر)</button>
<textarea id="btxt" style="display:none;width:100%;min-height:120px;margin-top:10px;padding:10px;border:1px solid #cfd6d1;border-radius:12px;font-size:16px;font-family:inherit" placeholder="خالد 0555123456&#10;سعد، 0501234567"></textarea><button type="button" id="btxtgo" style="display:none">اقرأ القائمة</button>
<button type="button" class="btn o" id="bfile">📁 ارفع ملف جهات (vcf أو csv)</button><input type="file" id="bf" accept=".vcf,.csv,.txt,text/vcard,text/csv,text/plain" style="display:none">
<div id="bl"></div></div></div>
<div class="pg sec" id="t-more"><div class="card" style="padding:6px 16px"><a class="mr" href="#live" data-go="live"><span class="ic">📡</span><span><b>مباشر</b><small>من متصل ومن في عمل الآن</small></span></a><a class="mr" href="#tk" data-go="tk"><span class="ic">🚩</span><span><b>بلاغات</b><small>شكاوى العملاء على فريقك</small></span><i id="tb" style="display:none"></i></a><a class="mr" href="#sp" data-go="sp"><span class="ic">💬</span><span><b>رسائل</b><small>محادثاتك مع الإدارة</small></span><i id="sb" style="display:none"></i></a><a class="mr" href="#mn" data-go="mn"><span class="ic">🏷️</span><span><b>الأسعار</b><small>أسعار الخدمات في منطقتك</small></span></a></div></div>
<div class="pg sec" id="t-live"><div id="live"></div></div>
<div class="pg sec" id="t-money"><div id="money"></div></div>
<div class="pg sec" id="t-tk"><div id="tk"><p>جارٍ التحميل…</p></div></div>
<div class="pg sec" id="t-sp"><div id="sp"><p>جارٍ التحميل…</p></div></div>
<div class="pg sec" id="t-mn"><div id="mn"><p>جارٍ التحميل…</p></div></div>
<nav class="tabs"><a href="#home" data-t="home" class="on">🏠 اليوم</a><a href="#team" data-t="team">👷 فريقي<i id="bp" style="display:none"></i></a><a href="#money" data-t="money">💰 عمولاتي</a><a href="#more" data-t="more">☰ المزيد<i id="mb" style="display:none"></i></a></nav>
<script>
var T=${JSON.stringify(token)};
var SUB=['live','tk','sp','mn'];function show(t){['home','team','more','live','money','tk','sp','mn'].forEach(function(k){document.getElementById('t-'+k).classList.toggle('on',k===t)});var tt=SUB.indexOf(t)>=0?'more':t;document.querySelectorAll('.tabs a').forEach(function(a){a.classList.toggle('on',a.dataset.t===tt)});document.getElementById('bk').style.display=SUB.indexOf(t)>=0?'block':'none';try{history.replaceState(null,'','#'+t)}catch(x){}window.scrollTo(0,0)}
document.querySelectorAll('.tabs a').forEach(function(a){a.onclick=function(ev){ev.preventDefault();show(a.dataset.t)}});document.querySelectorAll('[data-go]').forEach(function(a){a.onclick=function(ev){ev.preventDefault();show(a.dataset.go)}});document.getElementById('bk').onclick=function(ev){ev.preventDefault();show('more')};setInterval(function(){var n=(+document.getElementById('tb').textContent||0)+(+document.getElementById('sb').textContent||0),m=document.getElementById('mb');m.textContent=n;m.style.display=n?'':'none'},1500);
var h0=(location.hash||'').slice(1);if(['home','team','more','live','money','tk','sp','mn'].indexOf(h0)>=0)show(h0);
document.getElementById('out').onclick=function(ev){ev.preventDefault();if(confirm('الخروج من لوحة المحل؟ احتفظ برابط اللوحة للدخول مرة أخرى.')){document.body.innerHTML='<main style="padding:40px 20px;text-align:center"><img src="/logo.png" width="96" style="border-radius:22px"><h1>تم الخروج</h1><p class="muted">للعودة افتح رابط لوحتك الذي أرسلته لك الإدارة.</p></main>'}};
var BI=[];
function pd(s){return String(s).replace(/[٠-٩]/g,function(c){return '٠١٢٣٤٥٦٧٨٩'.indexOf(c)})}
function sph(s){var d=pd(s).replace(/[^0-9]/g,'');var m=d.match(/^(?:00966|966|0)?(5[0-9]{8})$/);return m?'0'+m[1]:null}
function addB(n,p,sk){var ph=sph(p);if(!ph){sk.n++;return}if(BI.some(function(x){return x.phone===ph}))return;BI.push({name:String(n||'').replace(/[0-9+(),;،:]/g,' ').replace(/ +/g,' ').trim().slice(0,60),phone:ph,on:true})}
function parseTxt(t,sk){String(t).split(/[\\r\\n]+/).forEach(function(l){l=pd(l).trim();if(!l)return;var f=l.split(/[,;\\t]/);if(f.length>1){var ph=null,nm='';f.forEach(function(x){if(!ph&&sph(x))ph=x;else if(!nm&&!/[0-9]/.test(x))nm=x});addB(nm,ph||'',sk);return}
var all=l.replace(/[^0-9]/g,'');var mm=all.match(/(?:00966|966|0)?5[0-9]{8}/);addB(l,mm?mm[0]:'',sk)})}
function parseVcf(t,sk){String(t).split(/BEGIN:VCARD/i).slice(1).forEach(function(c){var fn=(c.match(/^FN[^:\\r\\n]*:(.*)$/im)||[])[1]||'';var tels=c.match(/^TEL[^:\\r\\n]*:(.*)$/gim)||[];var ph=null;tels.forEach(function(x){var v=x.replace(/^[^:]*:/,'');if(!ph&&sph(v))ph=v});addB(fn.trim(),ph||(tels[0]||'x'),sk)})}
function showB(sk){var h='';if(!BI.length){document.getElementById('bl').innerHTML='<p class="muted">لم أجد أرقام جوال سعودية صالحة'+(sk.n?' (تجاهلتُ '+sk.n+')':'')+'.</p>';return}
var sel=document.querySelector('#aw select[name=craft]').outerHTML.replace('name="craft"','id="bcr"');
h='<p class="ok">وجدتُ '+BI.length+' رقماً'+(sk.n?' (تجاهلتُ '+sk.n+' ليست جوالاً سعودياً)':'')+'. أزل من لا تريده:</p>';
BI.forEach(function(x,i){h+='<div class="row" style="align-items:center"><input type="checkbox" '+(x.on?'checked':'')+' onchange="BI['+i+'].on=this.checked;cntB()" style="width:24px;height:24px;flex:none"><input value="'+e(x.name)+'" placeholder="الاسم" onchange="BI['+i+'].name=this.value" style="flex:1;padding:8px"><small dir="ltr">'+x.phone+'</small></div>'});
h+='<label>حرفة هؤلاء الفنيين</label>'+sel+'<button type="button" id="bgo" onclick="goB()"></button><div id="bres"></div>';document.getElementById('bl').innerHTML=h;cntB()}
function cntB(){var n=BI.filter(function(x){return x.on}).length,b=document.getElementById('bgo');if(b){b.textContent='أضف '+n+' فنياً';b.disabled=!n}}
function goB(){var it=BI.filter(function(x){return x.on&&x.name});var b=document.getElementById('bgo');b.disabled=true;b.textContent='جارٍ الإضافة…';
fetch('/api/partner/'+T+'/workers/bulk',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({craft:document.getElementById('bcr').value,items:it})}).then(function(r){return r.json()}).then(function(j){var r=document.getElementById('bres');if(j.error){r.innerHTML='<p style="color:#c62828">'+e(j.error)+'</p>';cntB();return}
var h='<p class="ok">✅ أُضيف '+j.added+' فنياً. أرسل لكل واحد دعوته (ضغطة لكل شخص):</p>';(j.sent||[]).forEach(function(x){h+='<div class="row" style="align-items:center"><b>'+e(x.name)+'</b><a class="btn sm" target="_blank" href="'+e(x.wa)+'" data-id="'+e(x.id)+'" onclick="inv(this.dataset.id);this.textContent=\\'أُرسلت ✓\\'">أرسل الدعوة</a></div>'});(j.failed||[]).forEach(function(x){h+='<p style="color:#c62828;margin:2px 0">'+e(x.name||x.phone)+': '+e(x.error)+'</p>'});r.innerHTML=h;BI=[];b.style.display='none';load()}).catch(function(){document.getElementById('bres').textContent='تعذّر الاتصال';cntB()})}
function readF(f){var rd=new FileReader();rd.onload=function(){BI=[];var sk={n:0};if(/BEGIN:VCARD/i.test(rd.result))parseVcf(rd.result,sk);else parseTxt(rd.result,sk);showB(sk)};rd.readAsText(f)}
if(navigator.contacts&&navigator.contacts.select){var bp=document.getElementById('bpick');bp.style.display='block';bp.onclick=function(){navigator.contacts.select(['name','tel'],{multiple:true}).then(function(cs){BI=[];var sk={n:0};cs.forEach(function(c){var ph=null;(c.tel||[]).forEach(function(x){if(!ph&&sph(x))ph=x});addB((c.name||[])[0],ph||((c.tel||[])[0])||'x',sk)});showB(sk)}).catch(function(){})}}
document.getElementById('bpaste').onclick=function(){var t=document.getElementById('btxt'),on=t.style.display==='none';t.style.display=on?'block':'none';document.getElementById('btxtgo').style.display=on?'block':'none'};
document.getElementById('btxtgo').onclick=function(){BI=[];var sk={n:0};parseTxt(document.getElementById('btxt').value,sk);showB(sk)};
document.getElementById('bfile').onclick=function(){document.getElementById('bf').click()};document.getElementById('bf').onchange=function(){if(this.files[0])readF(this.files[0])};
document.getElementById('aw').onsubmit=function(ev){ev.preventDefault();var f=ev.target,r=document.getElementById('awr');document.getElementById('awb').disabled=true;
fetch('/api/partner/'+T+'/workers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:f.name.value,phone:f.phone.value,craft:f.craft.value})}).then(function(x){return x.json()}).then(function(j){document.getElementById('awb').disabled=false;
if(j.error){r.innerHTML='<p style="color:#c62828">'+e(j.error)+'</p>';return}f.reset();r.innerHTML='<p class="ok">✅ أُضيف '+e(j.name)+'. الخطوة التالية: أرسل له الدعوة ليعرف ويسجّل.</p><a class="btn" target="_blank" href="'+e(j.wa)+'" data-id="'+e(j.id)+'" onclick="inv(this.dataset.id)">أرسل الدعوة لـ '+e(j.name)+' على واتساب</a>';load()}).catch(function(){document.getElementById('awb').disabled=false;r.textContent='تعذّر الاتصال'})};
function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var SN={busy:'في مهمة',free:'متاح',offline:'غير متصل'},SC={busy:'#fff3e0;color:#e65100',free:'#e8f5e9;color:#2e7d32',offline:'#eee;color:#666'},JS={assigned:'قُبل الطلب',enroute:'في الطريق',arrived:'وصل',inspecting:'يعاين',quoted:'بانتظار موافقة العميل',working:'يعمل',awaiting_payment:'بانتظار الدفع'};
var TS={open_supervisor:'بانتظار قرارك',open_area:'عند مشرف الحي',open_admin:'عند الإدارة',resolved:'تم الإجراء',upheld:'ثبت وعُوّض',rejected:'لم يثبت'},TC={open_supervisor:'#fff3e0;color:#e65100',open_admin:'#e3f2fd;color:#1565c0',resolved:'#e8f5e9;color:#2e7d32',upheld:'#fde7e7;color:#c62828',rejected:'#eee;color:#666'};
function ago(t){var h=Math.floor((Date.now()-t)/36e5);return h<1?'قبل قليل':h<24?'قبل '+h+' ساعة':'قبل '+Math.floor(h/24)+' يوم'}
function loadMn(){fetch('/api/partner/'+T+'/menu').then(function(r){return r.json()}).then(function(j){var h='<p class="muted">أسعارك هنا تُعمَّم على كل عمالك. العامل الذي يضع سعراً خاصاً يغلب سعرك. اترك الخانة فارغة للعودة للسعر المعتاد.</p>';
(j.crafts||[]).forEach(function(c){h+='<div class="card"><b>'+c.name+'</b>';c.services.forEach(function(s){h+='<div style="display:flex;align-items:center;gap:8px;margin-top:8px"><span style="flex:1">'+s.icon+' '+s.name+'<small class="muted"> ('+(s.market?'السوق '+s.market:'معتاد '+s.base)+')</small></span><input type="number" data-id="'+s.id+'" value="'+(s.price||'')+'" placeholder="'+(s.market||s.base)+'" style="width:84px;padding:6px;border:1px solid #ccd;border-radius:8px"></div>'});
h+='<button class="btn" data-sg="'+c.id+'" style="margin-top:10px">اقترح خدمة جديدة</button></div>'});
h+='<button class="btn" id="mnsave">حفظ الأسعار</button>';var box=document.getElementById('mn');box.innerHTML=h;
document.getElementById('mnsave').onclick=function(){var p={};box.querySelectorAll('input[data-id]').forEach(function(i){p[i.dataset.id]=i.value===''?0:Number(i.value)});fetch('/api/partner/'+T+'/menu',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prices:p})}).then(function(r){alert(r.ok?'تم الحفظ وصار لعمالك':'تعذّر الحفظ')})};
box.querySelectorAll('button[data-sg]').forEach(function(b){b.onclick=function(){var n=prompt('اسم الخدمة (مثل: تركيب فيش)');if(!n)return;var pr=prompt('سعرها المعتاد بالريال');if(!pr)return;fetch('/api/partner/'+T+'/menu',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({craft:b.dataset.sg,suggest:{name:n,price:Number(pr)}})}).then(function(r){return r.json()}).then(function(x){alert(x.ok?'وصل اقتراحك وتظهر بعد اعتماد الإدارة':(x.error||'تعذّر'))})}})}).catch(function(){})}
function loadSp(){var ae=document.activeElement;if(ae&&ae.dataset&&ae.dataset.u)return;fetch('/api/partner/'+T+'/support').then(function(r){return r.json()}).then(function(j){var h='';var th=j.threads||[];if(!th.length)h='<p class="muted">لا رسائل من عملاء منطقتك بعد.</p>';
th.forEach(function(t){h+='<div class="card"><b>'+e(t.name)+(t.unread?' <span style="color:#c62828">('+t.unread+' جديدة)</span>':'')+'</b>';t.messages.slice(-6).forEach(function(m){h+='<div style="margin-top:6px;'+(m.from==='admin'?'text-align:left;color:#1565c0':'')+'">'+e(m.text)+'</div>'});
h+='<div style="display:flex;gap:6px;margin-top:8px"><input data-u="'+e(t.userId)+'" placeholder="اكتب ردك" style="flex:1;padding:8px;border:1px solid #ccd;border-radius:8px"><button class="btn" data-s="'+e(t.userId)+'">إرسال</button></div></div>'});
var box=document.getElementById('sp');box.innerHTML=h;var n=th.reduce(function(a,t){return a+(t.unread?1:0)},0),b=document.getElementById('sb');if(b){b.textContent=n;b.style.display=n?'':'none'}
box.querySelectorAll('button[data-s]').forEach(function(b){b.onclick=function(){var i=box.querySelector('input[data-u="'+b.dataset.s+'"]');if(!i.value.trim())return;fetch('/api/partner/'+T+'/support/'+b.dataset.s,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:i.value})}).then(function(){loadSp()})}})}).catch(function(){})}
loadSp();setInterval(loadSp,30000);
loadMn();
function loadTk(){fetch('/api/partner/'+T+'/tickets').then(function(r){return r.json()}).then(function(j){var it=j.items||[],team=j.team||[],n=it.filter(function(x){return x.canResolve}).length,b=document.getElementById('tb');b.style.display=n?'':'none';b.textContent=n;
var h='<p class="muted">عندك '+j.slaHours+' ساعات لحل كل بلاغ على أعمال فريقك. إن مرّت المهلة يصل البلاغ للإدارة. الحل عليك أسرع وأقل كلفة: إصلاح مجاني من فنيك أو فني بديل من فريقك بلا كلفة على العميل.</p>';
if(!it.length)h+='<div class="card"><b>لا بلاغات</b><p class="muted">كل أعمال فريقك بلا شكاوى.</p></div>';
it.forEach(function(x){var due=x.dueAt&&x.canResolve?'<div class="muted">المهلة تنتهي '+new Date(x.dueAt).toLocaleTimeString('ar-SA',{hour:'2-digit',minute:'2-digit'})+'</div>':'';
h+='<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+e(x.categoryName)+'</b><span class="pill" style="background:'+(TC[x.status]||'#eee')+'">'+(x.reporter==='worker'&&x.status==='open_admin'?'بلاغ من فنيك':e(TS[x.status]||x.status))+'</span></div><div class="muted">'+e(x.workerName)+' · '+ago(x.createdAt)+(x.price?' · '+x.price+' ريال':'')+'</div>'+(x.text?'<p>'+e(x.text)+'</p>':'')+due;
if(x.resolution&&x.resolution.by==='supervisor')h+='<p class="ok">'+(x.resolution.type==='replacement'?'أرسلت فنياً بديلاً':x.resolution.type==='compensate'?'عوّضت العميل '+x.resolution.amount+' ريال من حصتك':'قررت إصلاحاً مجانياً')+'</p>';
if(x.canResolve){var o=team.filter(function(w){return w.id!==x.workerId}).map(function(w){return '<option value="'+e(w.id)+'">'+e(w.name)+'</option>'}).join('');
h+='<button class="btn sm" data-a="redo" data-id="'+e(x.id)+'">إصلاح مجاني من '+e(x.workerName)+'</button>'+(o?'<div style="margin-top:8px"><select id="sw-'+e(x.id)+'">'+o+'</select><button class="btn sm o" data-a="rep" data-id="'+e(x.id)+'">أرسل فنياً بديلاً</button></div>':'<p class="muted">أضف فنياً آخر لفريقك لتتمكن من إرسال بديل.</p>')+(x.price>0?'<div style="margin-top:8px"><input id="cm-'+e(x.id)+'" type="number" min="1" placeholder="مبلغ التعويض (ريال)" style="width:150px;display:inline-block"> <button class="btn sm o" data-a="comp" data-id="'+e(x.id)+'">تعويض مالي من حصتي</button><div class="muted">يُخصم من حصتك وتصرفه الإدارة للعميل. كن حذراً في كفالة فنيين موثوقين.</div></div>':'')}
h+='</div>'});
var box=document.getElementById('tk');box.innerHTML=h;box.querySelectorAll('button[data-a]').forEach(function(bt){bt.onclick=function(){bt.disabled=true;var id=bt.dataset.id,body=bt.dataset.a==='rep'?{action:'replacement',workerId:document.getElementById('sw-'+id).value}:bt.dataset.a==='comp'?{action:'compensate',amount:document.getElementById('cm-'+id).value}:{action:'redo_same'};if(bt.dataset.a==='comp'&&!confirm('تعويض '+body.amount+' ريال يُخصم من حصتك؟ لا رجوع بعد التأكيد.')){bt.disabled=false;return}
fetch('/api/partner/'+T+'/tickets/'+id+'/resolve',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(r){if(r.error){alert(r.error);bt.disabled=false}else loadTk()}).catch(function(){bt.disabled=false})}})}).catch(function(){})}
loadTk();setInterval(loadTk,60000);
var TOUR=[
 {g:'أهلاً بك مشرفاً على منطقتك',t:'home',h:'جولة سريعة: ثلاث مهام',b:'أنت مسؤول عن مهنتك في حيّك، وتأخذ 5 ريال على كل طلب ينجزه أي عامل من فريقك. ستتعلم ثلاثة أشياء بالترتيب: ١) فريقك ٢) البلاغات ٣) التعويض والمتابعة. اضغط «التالي» فقط.'},
 {g:'المهمة ١ · فريقك',t:'team',el:'aw',h:'أضف أول فني',b:'اكتب اسمه وجواله واختر حرفته ثم اضغط «إضافة العامل». يصله رمز دعوة يدخل به التطبيق فتصله الطلبات القريبة.'},
 {g:'المهمة ١ · فريقك',t:'team',el:'team',h:'أرسل له الدعوة',b:'في بطاقته اضغط «أرسل الدعوة على واتساب». عندما يثبّت التطبيق يتحوّل إلى «متصل» وتبدأ تصله الطلبات.'},
 {g:'المهمة ١ · فريقك',t:'team',el:'team',h:'تعديله أو إيقافه أو إزالته',b:'من بطاقة الفني: «تعديل» لتغيير بياناته، «إيقاف مؤقت» ليتوقف عن الطلبات دون حذف، «إزالة» لإخراجه من فريقك. الإزالة لا تحذف حسابه من التطبيق.'},
 {g:'المهمة ١ · فريقك',t:'live',el:'live',h:'راقب فنييك',b:'هنا ترى من متصل ومن في عمل الآن، ومن تأخر عن الوصول للعميل. تابعها يومياً.'},
 {g:'المهمة ٢ · البلاغات',t:'tk',el:'tk',h:'أين تصلك البلاغات',b:'كل شكوى من عميل على عمل أحد فنييك تظهر هنا، ويصلك تنبيه. لك مهلة محددة لحلها، وبعدها يصعد البلاغ للإدارة.'},
 {g:'المهمة ٢ · البلاغات',t:'tk',el:'tk',h:'قراراتك الثلاثة',b:'افتح البلاغ ثم اختر: «إصلاح مجاني» من نفس الفني، أو «أرسل فنياً بديلاً» من فريقك، أو اتركه فيصعد للإدارة. الأسرع أفضل للعميل ولسمعتك.'},
 {g:'المهمة ٣ · التعويض',t:'tk',el:'tk',h:'كيف تعوّض العميل',b:'عندك ثلاث وسائل: إصلاح مجاني، أو فني بديل بلا كلفة على العميل، أو «تعويض مالي من حصتي» بمبلغ تحدده (يُخصم من حصتك وتصرفه الإدارة للعميل). لأن الخسارة عليك، اكفل فنيين تثق بهم فقط.'},
 {g:'المهمة ٣ · التعويض',t:'money',el:'money',h:'ما تكسبه',b:'تتراكم لك حصتك من كل طلب ينجزه فريقك، وتراها هنا. تُسوّى يدوياً من الإدارة.'},
 {g:'انتهت الجولة',t:'team',h:'أنت جاهز',b:'هدفك الأول الآن: أضف أول فني لفريقك. يمكنك إعادة الجولة من زر «الجولة» أعلى الصفحة.'}
];
var tk0=0,tkKey='tour2_'+T;
function tourEnd(done){var o=document.getElementById('tour');if(o)o.remove();document.querySelectorAll('.hl').forEach(function(x){x.classList.remove('hl')});try{localStorage.setItem(tkKey,done?'done':String(tk0))}catch(x){}}
function tourShow(i){tk0=i;var s=TOUR[i];var o=document.getElementById('tour');if(!o){o=document.createElement('div');o.id='tour';o.className='tour';document.body.appendChild(o)}
document.querySelectorAll('.hl').forEach(function(x){x.classList.remove('hl')});show(s.t);
var last=i===TOUR.length-1;o.innerHTML='<span class="goal">'+e(s.g)+'</span><div class="dots">'+TOUR.map(function(_,k){return '<i class="'+(k<=i?'on':'')+'"></i>'}).join('')+'</div><h3>'+e(s.h)+'</h3><p>'+e(s.b)+'</p><button class="nx" id="tnx">'+(last?'ابدأ بإضافة أول فني':'التالي')+'</button>'+(last?'':'<a href="#" class="sk" id="tsk">تخطَّ الجولة</a>');
document.getElementById('tnx').onclick=function(){if(last){tourEnd(true);show('team');var f=document.querySelector('#aw input[name=name]');if(f)f.focus()}else tourShow(i+1)};
var sk=document.getElementById('tsk');if(sk)sk.onclick=function(ev){ev.preventDefault();tourEnd(true)};
if(s.el){var el=document.getElementById(s.el);if(el){el.classList.add('hl');setTimeout(function(){el.scrollIntoView({behavior:'smooth',block:'center'})},120)}}
try{localStorage.setItem(tkKey,String(i))}catch(x){}}
(function(){var b=document.createElement('a');b.href='#';b.textContent='الجولة';b.style.cssText='margin-inline-start:8px;color:#fff;font-size:13px;border:1px solid #fff6;border-radius:20px;padding:6px 12px;text-decoration:none';b.onclick=function(ev){ev.preventDefault();tourShow(0)};var o=document.getElementById('out');o.parentNode.insertBefore(b,o);
var st=null;try{st=localStorage.getItem(tkKey)}catch(x){}if(st!=='done')setTimeout(function(){tourShow(st&&+st>0&&+st<TOUR.length?+st:0)},900)})();

function load(){Promise.all([fetch('/api/partner/'+T+'/state'),fetch('/api/partner/'+T+'/live'),fetch('/api/partner/'+T+'/statement')]).then(function(rs){return Promise.all(rs.map(function(r){return r.json()}))}).then(function(a){var s=a[0],L=a[1]||{workers:[],claims:[]},ST=a[2]||{totals:{},items:[]};
var st=s.stats,m=s.money,al='',hm='',tm='',lv='',mn='';var sv=s.supervisor||{};document.getElementById('role').textContent='مشرف منطقة'+(sv.craftName?' '+sv.craftName:'')+(sv.district?' — حي '+sv.district:'');
if(s.partner.status==='suspended')al+='<div class="card" style="border:1px solid #c62828"><b style="color:#c62828">حسابك موقوف</b><p class="muted">'+e(s.partner.suspendReason||'')+'. تواصل مع الإدارة.</p></div>';
var busy=L.workers.filter(function(w){return w.state==='busy'}).length,on=L.workers.filter(function(w){return w.state!=='offline'}).length;
var cnt=[0,0,0,0,0,0];(s.workers||[]).forEach(function(w){if(w.journey)cnt[w.journey.done]++});var tdo=[[1,'📨','لم تُرسل لهم الدعوة بعد','اضغط وأرسل لكل واحد دعوته على واتساب'],[2,'⏳','دُعوا ولم يسجلوا','أعد إرسال الدعوة أو اتصل بهم'],[3,'📲','سجّلوا ولم يضغطوا «متصل»','ذكّرهم ليبدأوا استقبال الطلبات']],ntd=0;tdo.forEach(function(x){var n=cnt[x[0]];if(!n)return;ntd+=n;hm+='<a class="card" href="#team" onclick="document.querySelector(\\'[data-t=team]\\').click();return false" style="display:flex;gap:12px;align-items:center;border:2px solid #f57c00;text-decoration:none;color:inherit"><span style="font-size:24px;width:48px;height:48px;border-radius:14px;background:#fff3e0;display:flex;align-items:center;justify-content:center">'+x[1]+'</span><span style="flex:1"><b>'+x[2]+'</b><div class="muted">'+x[3]+'</div></span><span style="background:#f57c00;color:#fff;border-radius:99px;padding:3px 12px;font-weight:800;font-size:16px">'+n+'</span></a>'});if(!ntd&&(s.workers||[]).length)hm+='<div class="card" style="text-align:center">✅ لا شيء ينتظرك الآن</div>';
var sh=s.shop;if(sh){hm+='<div class="card" style="padding:0;overflow:hidden">'+(sh.hasPhoto?'<img src="/api/partner/'+T+'/photo" alt="" style="width:100%;height:150px;object-fit:cover;display:block" onerror="this.remove()">':'')+'<div style="padding:14px"><b style="font-size:18px">'+e(sh.name)+'</b>'+(sh.rating?'<div class="muted">⭐ '+sh.rating+' ('+sh.ratingCount+' تقييم على خرائط Google)</div>':'')+(sh.address?'<div class="muted">📍 '+e(sh.address)+'</div>':'')+'<div style="margin-top:6px">'+sh.phones.map(function(t){return '<div dir="ltr" style="text-align:right">📞 '+e(t)+'</div>'}).join('')+'</div>'+(sh.mapsUrl?'<a class="btn sm o" target="_blank" href="'+e(sh.mapsUrl)+'">موقع المحل على الخريطة</a>':'')+'<p class="muted" style="margin-top:8px">هذه بيانات محلك المسجّلة لدينا. إن كان فيها خطأ أبلغنا لنصحّحه.</p></div></div>'}
hm+='<div class="kpi"><div><b>'+st.workers+'</b><span>عمالي</span></div><div><b>'+on+'</b><span>متصل الآن</span></div><div><b>'+busy+'</b><span>في مهمة</span></div></div>';
hm+='<div class="card"><div class="row"><span>أعمال منجزة</span><b>'+st.jobs+'</b></div><div class="row"><span>متوسط التقييم</span><b>'+(st.avgRating||'—')+'</b></div><div class="row"><span>عمولتك المتراكمة</span><b>'+m.accrued+' ريال</b></div></div>';
var q=s.quality;hm+='<div class="card"><div class="row"><span>ملاحظات الجودة على فريقك</span><b style="color:'+(q.strikes>=q.limit-1?'#e65100':'inherit')+'">'+q.strikes+'</b></div><p class="muted">أنت مرجع الجودة في منطقتك. تابع ملاحظات العملاء مع فريقك أولاً بأول لتحافظ على سمعتك وعمولاتك.</p></div>';
if(s.openRequests.length){hm+='<h2>طلبات مفتوحة لمحلك</h2>';s.openRequests.forEach(function(r){hm+='<div class="card"><div class="row"><b>'+e(r.craft)+'</b><span>'+(r.km!=null?r.km+' كم':'')+'</span></div><div class="muted">يتبقى '+r.minutesLeft+' دقيقة</div><a class="btn sm" href="'+e(r.link)+'">رشّح عاملاً</a></div>'})}
hm+='<div class="card"><b>رابط انضمام الفنيين</b><p class="muted">شارك الرابط مع الفنيين ليسجّلوا ضمن فريقك وتوثّقهم أنت.</p><input readonly value="'+e(s.recruitLink)+'" onclick="this.select()"><a class="btn sm" target="_blank" href="'+e(s.share)+'">شاركه على واتساب</a></div>';
var qq=s.qr;if(qq){hm+='<div class="card"><b>باركود محلك (للعملاء)</b><p class="muted">ضعه في محلك: كل من يمسحه وينزّل التطبيق ويطلب خدمة يُنسب إليك، وتستحق <b>'+qq.perJob+' ريال</b> على كل عمل منجز له (حتى '+qq.maxJobs+' أعمال لكل عميل).</p><div style="text-align:center"><img src="/q/'+e(qq.code)+'.svg" alt="" width="200" height="200" style="border-radius:12px"><div style="font-size:26px;font-weight:800;letter-spacing:5px">'+e(qq.code)+'</div></div><div class="kpi"><div><b>'+qq.scans+'</b><span>مسحوا</span></div><div><b>'+qq.customers+'</b><span>سجّلوا بمحلك</span></div><div><b>'+qq.jobs+'</b><span>أعمال منجزة</span></div></div><div class="row"><span>مكسب الباركود</span><b>'+qq.earned+' ريال</b></div><a class="btn sm" target="_blank" href="/q/'+e(qq.code)+'/poster">اطبع الملصق</a><a class="btn sm o" target="_blank" href="https://wa.me/?text='+encodeURIComponent('حمّل تطبيق معلم لفنيين موثّقين قريبين منك: '+qq.link)+'">شاركه على واتساب</a></div>'}
var pend=s.workers.filter(function(w){return !w.verified});
if(pend.length){tm+='<h2>بانتظار موافقتك ('+pend.length+')</h2>';pend.forEach(function(w){tm+='<div class="card"><div class="row"><b>'+e(w.name)+'</b><span>'+e(w.craft)+'</span></div><div class="muted" dir="ltr" style="text-align:right">'+e(w.phone)+'</div><div style="display:flex;gap:8px"><button data-id="'+w.id+'" data-a="approve" onclick="act(this.dataset.id,this.dataset.a)">أكفله وأوثّقه</button><button class="o" data-id="'+w.id+'" data-a="reject" onclick="act(this.dataset.id,this.dataset.a)">رفض</button></div></div>'})}
var bp=document.getElementById('bp');bp.style.display=pend.length?'block':'none';bp.textContent=pend.length;
tm+='<h2>فريقي</h2>';s.workers.filter(function(w){return w.verified}).forEach(function(w){var jy=w.journey||{steps:[],labels:[],next:''};tm+='<div class="card"><div class="row"><b>'+e(w.name)+'</b><span>'+e(w.craft)+'</span></div>'+(w.direct?'<div class="muted">سجّل بنفسه ووُزّع على محلك: مرجعه عندك، ولا عمولة لك على أعماله</div>':'')+'<div class="jr">'+(jy.labels||[]).map(function(l,i){return '<div class="'+(jy.steps[i]?'on':'')+'"><i>'+(jy.steps[i]?'✓':i+1)+'</i><small>'+l+'</small></div>'}).join('')+'</div><p style="margin:4px 0 8px;font-weight:700;color:'+(w.claimed?'#1b5e20':'#b26a00')+'">'+e(jy.next||'')+'</p>'+(w.claimed?'<div class="muted">'+(w.rating?w.rating+' ★ · ':'')+w.jobs+' عمل'+(w.car?' · 🚗 كشف مجاني':'')+(w.own?' · '+w.own+' خدمة خاصة':'')+(w.radiusKm?' · نطاق '+w.radiusKm+' كم':'')+'</div>':'<a class="btn" target="_blank" href="'+e(w.share)+'" data-id="'+w.id+'" onclick="inv(this.dataset.id)">'+(jy.steps[1]?'أعد إرسال الدعوة على واتساب':'أرسل له الدعوة على واتساب')+'</a><a class="btn o" href="'+e(w.tel)+'">اتصل به</a>')+'<div style="display:flex;gap:8px;margin-top:6px"><button class="o" style="width:auto;padding:8px 14px;margin-top:6px" data-id="'+w.id+'" data-a="'+(w.paused?'resume':'pause')+'" onclick="act(this.dataset.id,this.dataset.a)">'+(w.paused?'استئناف':'إيقاف مؤقت')+'</button><button class="o" style="width:auto;padding:8px 14px;margin-top:6px" data-id="'+w.id+'" data-n="'+e(w.name)+'" onclick="edw(this.dataset.id,this.dataset.n)">تعديل</button>'+'<button class="o" style="width:auto;padding:8px 14px;margin-top:6px" data-id="'+w.id+'" data-a="remove" onclick="if(confirm(\\'إزالة هذا العامل من فريقك؟\\'))act(this.dataset.id,this.dataset.a)">إزالة</button></div></div>'});
if(!s.workers.length)tm+='<div class="card"><p>لا عمال بعد. أضف أول عامل من النموذج أدناه.</p></div>';
lv+='<h2>عمالي الآن</h2>';if(!L.workers.length)lv+='<div class="card"><p class="muted">لا عمال بعد.</p></div>';
L.workers.forEach(function(w){var sus=w.suspicion||{level:'ok',reasons:[]};lv+='<div class="card"><div class="row"><b>'+e(w.name)+'</b><span class="pill" style="background:'+SC[w.state]+'">'+SN[w.state]+'</span></div>';
if(w.job){lv+='<div class="muted">'+(JS[w.job.status]||'')+(w.job.distanceM!=null?' · يبعد '+w.job.distanceM+' م عن العميل':'')+(w.job.arrivalM!=null?' · وصل على بعد '+w.job.arrivalM+' م':'')+(w.job.late?' · <b style="color:#c62828">متأخر</b>':'')+'</div>'}
if(w.lat!=null)lv+='<a class="btn sm o" target="_blank" href="https://www.google.com/maps/search/?api=1&query='+w.lat+','+w.lng+'">موقعه على الخريطة</a>';
if(sus.level!=='ok')lv+='<div style="margin-top:6px;color:'+(sus.level==='high'?'#c62828':'#e65100')+'"><b>'+(sus.level==='high'?'مؤشر شك مرتفع':'تحت المراقبة')+'</b>: '+e(sus.reasons.join(' · '))+'</div>';
lv+='</div>'});
if(L.claims.length){lv+='<h2>بلاغات ضمان على عمالك</h2>';L.claims.forEach(function(c){lv+='<div class="card"><b>'+e(c.text)+'</b><div class="muted">'+(c.status==='open'?'مفتوح: تواصل مع العميل وأصلح العطل مجاناً':c.status==='upheld'?'مقبول':'مرفوض')+'</div></div>'})}
mn+='<div class="kpi"><div><b>'+m.accrued+'</b><span>متراكمة (ريال)</span></div><div><b>'+m.paid+'</b><span>مصروفة (ريال)</span></div><div><b>'+(m.held||0)+'</b><span>مجمّدة (ريال)</span></div></div>';
mn+='<div class="card"><div class="row"><span>عمولتك لكل طلب ينجزه فريقك</span><b>'+s.partner.perOrder+' ريال</b></div><div class="row"><span>أعمال محتسبة</span><b>'+m.jobs+'</b></div><p class="muted">تُحتسب على كل طلب مدفوع لأي عامل من فريقك، بلا سقف زمني وبلا خصم من العميل أو الفني. تُجمَّد عند بلاغ ضمان على الطلب حتى الفصل فيه، والصرف بعد مراجعة الإدارة.</p></div>';
mn+='<h2>كشف الحساب</h2>';if(!ST.items.length)mn+='<div class="card"><p class="muted">لا طلبات مكتملة بعد. ستظهر هنا كل طلب وعمولته.</p></div>';
var SL={accrued:'مستحقة لك',held:'مجمّدة',paid:'مصروفة',void:'ملغاة'};ST.items.forEach(function(x){mn+='<div class="card"><div class="row"><b>'+e(x.worker||'—')+'</b><b>'+x.share+' ريال</b></div><div class="muted">طلب بمبلغ '+x.collected+' ريال · '+new Date(x.at).toLocaleDateString('ar-SA')+' · '+(SL[x.status]||'')+'</div></div>'});
document.getElementById('alerts').innerHTML=al;document.getElementById('home').innerHTML=hm;document.getElementById('team').innerHTML=tm;document.getElementById('live').innerHTML=lv;document.getElementById('money').innerHTML=mn}).catch(function(){document.getElementById('home').innerHTML='<p>تعذّر التحميل</p>'})}
function edw(id,n){var nm=prompt('اسم العامل',n);if(!nm)return;fetch('/api/partner/'+T+'/workers/'+id+'/edit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:nm})}).then(function(r){return r.json()}).then(function(j){if(j.error)alert(j.error);load()})}
function inv(id){fetch('/api/partner/'+T+'/workers/'+id+'/invited',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}).then(function(){setTimeout(load,1500)})}
function act(id,a){fetch('/api/partner/'+T+'/workers/'+id+'/'+a,{method:'POST',headers:{'content-type':'application/json'},body:'{}'}).then(function(r){return r.json()}).then(function(j){if(j.error)alert(j.error);load()})}

load();setInterval(load,20000);
</script>`);
}

function landingPage({ play, appstore, loggedIn }) {
  const btn = (href, label, sub) => href
    ? `<a class="btn" href="${esc(href)}">${esc(label)}</a>`
    : `<div class="btn" style="background:#e4e7ee;color:#6b7280">${esc(label)} — ${esc(sub)}</div>`;
  const head = loggedIn ? '<h1 class="ok">تم تسجيل الدخول</h1><p>ارجع الآن إلى تطبيق <b>معلم</b> على جوالك وسيكتمل الدخول تلقائياً.</p><a class="btn" href="dalleni://done">العودة إلى التطبيق</a>' : '<h1>معلم</h1><p>دليل ثقة للصيانة المنزلية في جدة: نوصلك بأفضل حرفي قريب منك عبر محلات الحرفة المعروفة.</p>';
  return shell('معلم — حمّل التطبيق', `<meta name="robots" content="noindex">${head}
<div class="card"><b>حمّل التطبيق</b>${btn(play, 'Google Play', 'قريباً')}${btn(appstore, 'App Store', 'قريباً')}</div>
<div class="card"><b>فني أو صاحب محل؟</b><p class="muted">حمّل التطبيق وسجّل من داخله.</p></div>`);
}

const policyCss = '<style>main{max-width:640px}h2{font-size:17px;margin:22px 0 4px;color:var(--g)}li{line-height:1.9}.brand{display:flex;align-items:center;gap:10px;background:var(--g);color:#fff;border-radius:14px;padding:10px 14px;margin:0 0 14px;font-weight:800}.brand img{width:38px;height:38px;border-radius:10px}.brand span{font-size:17px}</style>';
const policyHead = '<div class="brand"><img src="/logo.png" alt=""><span>صيانة معلم</span></div>';
function privacyPage() {
  return shell('سياسة الخصوصية — معلم', `${policyCss}${policyHead}<h1>سياسة الخصوصية</h1><p class="muted">آخر تحديث: 11 ديسمبر 2026</p>
<p>تطبيق <b>معلم</b> (يظهر على الجهاز باسم «صيانة معلم» — Moallem، معرّف الحزمة <bdi>net.wardyat.dalleni</bdi>) يوصل العملاء بفنيي الصيانة في جدة عبر محلات مشرفة. نشرح هنا ما نجمعه ولماذا.</p>
<h2>الجهة المسؤولة</h2><p>المطوّر والمسؤول عن بياناتك: <b>FutureTech</b> — المملكة العربية السعودية. الموقع: moallem.wardyat.net. للتواصل: <bdi>shehrim1@gmail.com</bdi>.</p>
<h2>ما نجمعه</h2><ul><li><b>رقم الجوال والاسم</b> عند التسجيل، وبريد حساب Google أو Apple إن استخدمته للدخول.</li><li><b>الموقع:</b> للعميل موقع طلبه، وللفني موقعه أثناء اتصاله أو مهمته النشطة (بموافقتك) لإظهار الطلبات القريبة وإثبات الوصول.</li><li><b>الطلبات:</b> وصف العطل والمحادثة والفاتورة والتقييم.</li><li><b>التسجيل الصوتي والصور:</b> رسائل صوتية وصور ترسلها في محادثة الطلب أو في تقرير الفني. لا يعمل الميكروفون إلا حين تضغط زر التسجيل.</li><li><b>للفنيين:</b> الحرفة والأسعار والصورة الاختيارية وبيانات الكفيل وكشف الحساب.</li><li><b>للمحلات:</b> بيانات المحل العامة (الاسم والعنوان والتقييم والهاتف) المتاحة على خرائط Google.</li><li>رمز الإشعارات لجهازك.</li></ul>
<h2>كيف نستخدمها</h2><ul><li>تنفيذ الخدمة والتواصل بين العميل والفني.</li><li>إثبات الوصول ومنع التلاعب وحماية الطرفين.</li><li>احتساب العمولات وكشوف الحساب والضمان.</li><li>تحسين الخدمة وإرسال إشعارات الطلب.</li></ul>
<h2>تصوير شاشات التطبيق (اختياري)</h2><p>بموافقتك الصريحة فقط (تُسأل مرة واحدة، ويمكنك الإيقاف من القائمة ⋮ ← «تصوير الشاشات»)، يلتقط تطبيق معلم صوراً لشاشاته هو وما تضغطه <b>داخله فقط</b>، لا شيء من جوالك أو برامجه الأخرى، ويتوقف عند الخروج من التطبيق. تظهر نقطة حمراء صغيرة أثناء التصوير. يراها فريق الدعم وحده لإصلاح المشاكل وتحسين التطبيق، وتُحذف تلقائياً بعد 3 أيام. وإن لم توافق على التصوير، يمكنك الموافقة على لقطات الأعطال فقط: صورة عند حدوث مشكلة (شاشة فارغة، عطل، فشل اتصال، ضغطات متكررة بلا استجابة).</p>
<h2>مع من نشاركها</h2><p>يرى الفني اسم العميل وموقع الطلب ورقمه بعد اختيار عرضه، ويرى العميل اسم الفني وتقييمه وصورته. يرى المحل المشرف فريقه وطلباتهم. ملف الطلب (المحادثة والصوت والصور والتقارير) يطّلع عليه أطرافه: العميل، والفنيون الذين زاروه، والمحل، ومشرف الحي، وإدارة المنصة. لا نبيع بياناتك، ونستخدم مزودين تقنيين للاستضافة والإشعارات (Firebase) والخرائط (Google).</p>
<h2>الاحتفاظ والحذف</h2><p>بعد حذف الحساب نحتفظ ببصمة مشفّرة لرقم الجوال ولبريد حساب الدخول (لا يمكن قراءتهما منها) مع سجل التسجيل والحذف والإيقاف أو الحظر وسببه إن وُجد، لمنع إساءة الاستخدام عند العودة.</p><p>تُحفظ بياناتك ما دام حسابك فعالاً. يمكنك حذف حسابك في أي وقت من «حسابي» ← «حذف حسابي»، فنمسح بياناتك التعريفية ومحادثاتك وتسجيلاتك الصوتية وصورها، وتبقى السجلات المالية للطلبات مجهولة الهوية لأغراض محاسبية. طريقة الحذف: <a href="/delete-account">صفحة حذف الحساب</a>.</p>
<h2>التواصل</h2><p>لأي استفسار عن بياناتك راسلنا على <bdi>shehrim1@gmail.com</bdi> أو من زر «راسلنا» داخل التطبيق (القائمة ⋮ أو شاشة الطلب).</p>`);
}
function termsPage() {
  return shell('شروط الاستخدام — معلم', `${policyCss}${policyHead}<h1>شروط الاستخدام</h1><p class="muted">آخر تحديث: 22 أكتوبر 2026</p>
<p>باستخدامك تطبيق <b>معلم</b> (يظهر على الجهاز باسم «صيانة معلم») فإنك توافق على ما يلي.</p>
<h2>طبيعة الخدمة</h2><p>معلم منصة وساطة تربط العميل بفنيين مستقلين يكفلهم محلات مشرفة في منطقتهم. الفني هو من ينفذ العمل ويتفق على السعر مع العميل عبر الفاتورة داخل التطبيق.</p>
<h2>العميل</h2><ul><li>تقدّم معلومات صحيحة عن موقعك وطلبك.</li><li>توافق على الفاتورة قبل بدء العمل، والدفع كاشاً للفني بعد الإنجاز.</li><li>يشمل الضمان الطلبات المسجلة داخل التطبيق لمدة 7 أيام وفق ما يظهر في طلبك. إجراء العمل خارج المنصة يُسقط الضمان.</li></ul>
<h2>الفني</h2><ul><li>تعمل ضمن حرفتك المسجلة، وتلتزم بالأسعار والفواتير الموافق عليها.</li><li>تُسجَّل وصولك بموقعك، وتؤكد استلام المبلغ صدقاً.</li><li>تستحق عليك عمولة 5 ريال للمنصة و5 ريال للمشرف الكفيل عن كل طلب مدفوع، وتسددها وفق كشف حسابك. قد يتوقف استقبال الطلبات عند تجاوز حد المستحقات حتى التسديد.</li><li>يُشترط وجود كفيل (محل مشرف) وبيانات صحيحة.</li></ul>
<h2>المشرف (المحل)</h2><p>يشرف على فريقه ويتابع جودة العمل، وتُحتسب له عمولته عن الطلبات المنجزة ويُصرف بعد مراجعة الإدارة.</p>
<h2>السلوك</h2><p>يُمنع التحايل على المنصة أو إساءة التعامل أو تقديم معلومات مضللة، وللإدارة تعليق الحساب عند الإخلال.</p>
<h2>المسؤولية</h2><p>نبذل جهدنا لضمان الجودة، وتعويضات الضمان وفق سياسة المنصة وبسقف معلن. المنصة وسيط ولا تنفذ العمل بنفسها.</p>
<h2>التعديل والقانون</h2><p>قد نحدّث هذه الشروط وسنُعلمك داخل التطبيق. تخضع للأنظمة المعمول بها في المملكة العربية السعودية.</p>`);
}
function deletePage() {
  return shell('حذف الحساب — معلم', `${policyCss}${policyHead}<h1>حذف حسابك في معلم</h1>
<p>يمكنك حذف حسابك وبياناتك في أي وقت:</p>
<ol><li>افتح تطبيق <b>معلم</b>.</li><li>اذهب إلى <b>حسابي</b>.</li><li>اضغط <b>حذف حسابي</b> وأكّد.</li></ol>
<h2>ما الذي يُحذف؟</h2><ul><li>اسمك ورقم جوالك وبريدك وصورتك ورموز الإشعارات.</li><li>محادثاتك ووصف أعطالك وملفك كفني وأسعارك.</li></ul>
<h2>ما الذي يبقى؟</h2><p>سجلات الطلبات المالية (المبلغ والتاريخ والحرفة) مجهولة الهوية لأغراض محاسبية وللضمان.</p>
<h2>قبل الحذف</h2><p>لا يُحذف الحساب إن كان لديك طلب أو مهمة جارية، أو مستحقات غير مسددة للفنيين. أنهِها أولاً.</p>
<p>لا تستطيع الدخول للتطبيق؟ اكتب لنا من واتساب الدعم برقم جوالك المسجّل وسنحذف حسابك.</p>
<a class="btn" href="/privacy">سياسة الخصوصية</a>`);
}

// لوحة مستثمر الحي: كل رقم هنا إما فعلي من النظام أو افتراض معلن بوضوح
function investorPage(token) {
  return shell('لوحة المستثمر', `<style>main{max-width:640px}.k{display:grid;grid-template-columns:1fr 1fr;gap:8px}.k div{background:#f2f4fa;border-radius:12px;padding:10px;text-align:center}.k b{display:block;font-size:20px}table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:7px 4px;border-bottom:1px solid #eee;text-align:start}.k small{display:block;color:#5c6a63;font-size:13px;margin-top:2px}.sc{border:1px solid #e3e6ee;border-radius:14px;padding:12px;margin:10px 0}.sc .h{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.sc .h b{font-size:17px}.sc .n{font-size:22px;font-weight:900}.sc .g{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin-top:8px;font-size:14px;color:#445}.sum .k div{padding:14px 10px}.sum .k b{font-size:22px}.sum .k .hi{background:#e8f5e9}.bad{color:#c62828;font-weight:800}.good{color:#1b5e20;font-weight:800}.warn{background:#fff4d6;border-radius:12px;padding:12px;font-size:14px;line-height:1.8}</style>
<h1 id="t">لوحة المستثمر</h1><p class="muted" id="sub"></p><div id="v"><p class="muted">جارٍ التحميل…</p></div>
<script>
var T=${JSON.stringify(token)};
function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function R(n){return (Math.round(n*100)/100).toLocaleString('en-US')+' ريال'}
fetch('/api/inv/'+T).then(function(r){return r.json()}).then(function(j){
 if(j.error){document.getElementById('v').innerHTML='<p>'+e(j.error)+'</p>';return}
 document.getElementById('t').textContent='مستثمر حي '+j.district;document.getElementById('sub').textContent='أهلاً '+j.name+' — ميزانية التسويق الشهرية: '+R(j.budget);
 var a=j.actual,c=j.cac,h='';
 var tot=0;j.spend.forEach(function(x){tot+=x.amount||0});
 h+='<div class="card sum"><h3>ما لك وما صُرف</h3><div class="k"><div class="hi"><b>'+R(j.earnings.balance)+'</b><small>رصيدك (مستحق ولم يُسوَّ)</small></div><div><b>'+R(tot)+'</b><small>صُرف فعلاً من ميزانيتك</small></div><div><b>'+R(j.earnings.earned)+'</b><small>مستحق لك إجمالاً ('+j.earnings.orders+' طلب)</small></div><div><b>'+R(j.earnings.paidOut)+'</b><small>سُوّي لك</small></div></div><p class="muted">تُحتسب عند إنجاز الطلب بمبلغ، وتُسوّى يدوياً من الإدارة بعد تحصيلها من الفني.</p></div>';
 h+='<div class="warn"><b>بصراحة:</b> المنصة جديدة. ما يلي نوعان: <b>أرقام فعلية</b> من النظام، و<b>تقديرات</b> مبنية على افتراضات مكتوبة أمامك. لا نعدك بربح، وقد تخسر. لا تحوّل مالاً قبل اجتماع وعقد مكتوب.</div>';
 h+='<div class="card"><h3>1) ما حدث فعلاً في الحي (آخر 90 يوماً)</h3><div class="k"><div><b>'+a.requests+'</b>طلب</div><div><b>'+a.done+'</b>منفّذ</div><div><b>'+a.customers+'</b>عميل</div><div><b>'+a.workers+'</b>فني موثّق</div><div><b>'+(a.avgPrice==null?'—':R(a.avgPrice))+'</b>متوسط السعر</div><div><b>'+(a.ordersPerCustomer==null?'—':a.ordersPerCustomer)+'</b>طلب للعميل</div></div>'+(a.small?'<p class="muted">العينة صغيرة (أقل من 30 طلباً منفذاً)، فلا نعتمدها في التقدير بعد.</p>':'')+'</div>';
 h+='<div class="card"><h3>2) كم يكلّف العميل ونكسب منه</h3><div class="row"><span>عمولتك أنت من كل طلب منفذ بحيّك</span><b>'+R(j.perOrder)+'</b></div><div class="row"><span>طلبات العميل المتوقعة</span><b>'+j.orders+'</b></div><div class="row"><span>أقصى تكلفة عميل تظل مربحة</span><b>'+R(j.breakEvenCac)+'</b></div><div class="row"><span>تكلفة العميل المستخدمة</span><b class="'+(j.losing?'bad':'good')+'">'+R(c.used)+'</b></div><p class="muted">مصدرها: '+e(c.source)+(c.newCustomers?' — صُرف '+R(c.spent)+' على '+c.newCustomers+' عميل جديد':'')+'.</p>'+(j.losing?'<p class="bad">بهذه التكلفة كل عميل جديد يُخسّرنا. لا يستحق الصرف حتى تنخفض تكلفة العميل أو ترتفع العمولة.</p>':'<p class="good">بهذه التكلفة يتعادل العميل ويربح.</p>')+'</div>';
 h+='<div class="card"><h3>3) ماذا تدفع وماذا تتوقع شهرياً</h3><p class="muted">المصاريف: التسويق '+R(j.budget)+' + مصاريف تشغيل ودعم مقدّرة '+R(j.assume.fixedMonthly)+'.</p>'+j.scenarios.map(function(s){return '<div class="sc"><div class="h"><b>'+e(s.name)+'</b><span class="n '+(s.profit<0?'bad':'good')+'">'+(s.profit<0?'خسارة ':'ربح ')+R(Math.abs(s.profit))+'</span></div><div class="g"><span>تكلفة العميل: '+R(s.cac)+'</span><span>عملاء: '+s.customers+'</span><span>طلبات: '+s.orders+'</span><span>إيراد: '+R(s.revenue)+'</span></div></div>'}).join('')+'<p class="muted">الإيراد = الطلبات × عمولتك فقط، وهو رقم صغير لكل طلب. لذلك تكلفة العميل هي التي تحسم الربح. تُحمَّل العمولة على الفني مع عمولة المنصة، وتُسوّى لك يدوياً.</p></div>';
 h+='<div class="card"><h3>4) خطة الإعلانات من ميزانيتك</h3><table><tr><th>الحرفة</th><th>الميزانية</th><th>عملاء متوقعون</th></tr>'+j.plan.map(function(p){return '<tr><td>'+e(p.craftName)+'</td><td>'+R(p.budget)+'</td><td>'+p.expectedCustomers+'</td></tr>'}).join('')+'</table><p class="muted">توزيع القنوات المقترح لكل حرفة: '+(j.plan[0]?j.plan[0].channels.map(function(x){return e(x.name)}).join('، '):'')+'. ينفّذها المسوّق ويسجّل ما صرفه فعلياً، فتحل التكلفة الفعلية محل الافتراض.</p></div>';
 h+='<div class="card"><h3>5) تفاصيل ما صُرف</h3>'+(j.spend.length?'<table><tr><th>التاريخ</th><th>القناة</th><th>المبلغ</th><th>عملاء جدد</th></tr>'+j.spend.map(function(s){return '<tr><td>'+new Date(s.at).toLocaleDateString('ar-SA')+'</td><td>'+e(s.channel)+'</td><td>'+R(s.amount)+'</td><td>'+s.newCustomers+'</td></tr>'}).join('')+'</table>':'<p class="muted">لم يُصرف شيء بعد.</p>')+'</div>';
 document.getElementById('v').innerHTML=h;
});
</script>`);
}


const qr = require('./qr');
const mediation = require('./mediation');
// صفحة الهبوط بعد مسح باركود المحل: تعدّ المسح، وتعرض رمز المحل ليكتبه العميل عند أول طلب
const oldCode = (code) => (process.env.QR_SHOW_CODE === '1' ? `<p class="muted">نسخة أقدم من التطبيق؟ اكتب هذا الرمز عند أول طلب: <b style="letter-spacing:4px">${esc(code)}</b></p>` : '');
function qrLanding({ name, code, play, appstore }) {
  const pl = play;
  const btn = (href, label) => href ? `<a class="btn" href="${esc(href)}">${esc(label)}</a>` : '';
  return shell('معلم — دليل ثقة للصيانة', `<meta name="robots" content="noindex"><style>main{text-align:center}</style><h1>أهلاً بك في معلم</h1><p>جاءك الرابط من <b>${esc(name)}</b>. فنيون موثّقو الهوية قريبون منك، بأسعار واضحة قبل التنفيذ.</p>
<div class="card"><b>حمّل التطبيق</b>${btn(pl, 'Google Play')}${btn(appstore, 'App Store')}</div>
<div class="card"><b>بعد التنزيل</b><p class="muted">امسح باركود المحل مرة أخرى، فيفتح التطبيق ويُحسب طلبك لـ${esc(name)}.</p><a class="btn" href="dalleni://q/${esc(code)}">عندي التطبيق: افتحه</a></div>${oldCode(code)}`);
}
// ملصق للطباعة (A4): باركود المحل ورمزه
function qrPoster({ name, code, link }) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ملصق ${esc(name)}</title>
<style>@font-face{font-family:Tajawal;font-weight:700;src:url(/assets/assets/fonts/Tajawal-Bold.ttf)}@font-face{font-family:Tajawal;font-weight:800;src:url(/assets/assets/fonts/Tajawal-ExtraBold.ttf)}
*{box-sizing:border-box;text-align:center}body{margin:0;font-family:Tajawal,sans-serif;background:#233d7b;color:#fff}.pg{max-width:210mm;min-height:297mm;margin:0 auto;padding:16mm 12mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
img.l{width:110px;border-radius:24px}h1{font-size:40px;margin:6px 0 0;width:100%}.n{font-size:34px;font-weight:800;color:#ffd13c;width:100%;line-height:1.4}p{font-size:22px;margin:0;width:100%}.q{background:#fff;border-radius:28px;padding:18px;display:flex;justify-content:center;margin:14px 0}.c{font-size:42px;font-weight:800;letter-spacing:8px;color:#ffd13c;width:100%}
.s{font-size:18px;opacity:.85}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.np{display:none}}</style></head><body><div class="pg">
<img class="l" src="/logo.png" alt=""><h1>فني موثّق قريب منك</h1><div class="n">${esc(name)}</div><p>امسح الباركود وحمّل تطبيق <b>معلم</b></p>
<div class="q">${qr.svg(link, { size: 360 })}</div><p class="s">بعد التنزيل امسحه مرة أخرى</p>${process.env.QR_SHOW_CODE === '1' ? `<p class="s">أو اكتب ${esc(code)} عند أول طلب</p>` : ''}
<p class="np"><button onclick="print()" style="padding:12px 28px;font:inherit;font-weight:800;border:0;border-radius:12px;background:#ffd13c;color:#233d7b;margin-top:20px">طباعة</button></p></div></body></html>`;
}

// صفحة الكفيل / شيخ الجالية: بلاغات من يخصّه وردّ بنتيجة (بلا بيانات العميل)
function mediatorPage({ token }) {
  return shell('معلم — وساطة', `<h1 id="h">وساطة</h1><p class="muted">نطلب عونكم في حلّ البلاغات بين جماعتكم والعملاء بالتي هي أحسن. لا تظهر لكم بيانات العميل.</p><div id="c"></div>
<script>var T=${JSON.stringify(String(token))};function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function load(){fetch('/api/mediator/'+T+'/cases').then(function(r){return r.json()}).then(function(j){document.getElementById('h').textContent=j.roleName+' — '+j.name;var h='';
if(j.status!=='active')h='<div class="card"><b>حسابك بانتظار اعتماد الإدارة</b><p class="muted">سنخبرك فور الاعتماد وتصلك البلاغات هنا.</p></div>';
else if(!j.cases.length)h='<div class="card"><p>لا بلاغات الآن. جزاك الله خيراً.</p></div>';
j.cases.forEach(function(c){var o='';for(var k in j.outcomes)o+='<option value="'+k+'">'+e(j.outcomes[k])+'</option>';
h+='<div class="card"><div class="row"><b>'+e(c.worker)+'</b><span>'+e(c.category)+'</span></div><div class="muted">قيمة العمل '+c.price+' ريال · '+new Date(c.at).toLocaleDateString('ar-SA')+'</div>'+
(c.mine.status==='answered'?'<p class="ok">ردّك: '+e(j.outcomes[c.mine.outcome]||'')+(c.mine.note?' — '+e(c.mine.note):'')+'</p>':'<label>النتيجة</label><select id="o'+c.id+'">'+o+'</select><label>ملاحظة (اختياري)</label><input id="n'+c.id+'" maxlength="300"><button onclick="ans(\''+c.id+'\')">إرسال الردّ</button>')+'</div>'});
document.getElementById('c').innerHTML=h})}
function ans(id){fetch('/api/mediator/'+T+'/answer',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:id,outcome:document.getElementById('o'+id).value,note:document.getElementById('n'+id).value})}).then(function(r){return r.json()}).then(function(j){if(j.error)alert(j.error);load()})}
load();</script>`);
}
module.exports = { mediatorPage, qrLanding, qrPoster, qrSvg: qr.svg, investorPage, privacyPage, termsPage, deletePage, shopPage, workerPage, inviteInfoPage, joinPage, partnerPage, landingPage, shell, esc };
