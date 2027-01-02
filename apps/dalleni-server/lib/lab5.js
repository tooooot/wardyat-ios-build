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
// اختبار بصري على GitHub: LAB5_LOCAL=lab.test:8080 فتصير النطاقات http://moallem-lab-<دور>.lab.test:8080 (يحلّها المتصفح إلى 127.0.0.1)
const LOCAL = process.env.LAB5_LOCAL || '';
const SCHEME = LOCAL ? 'http' : 'https';
const host = (role) => LOCAL ? `moallem-lab-${role}.${LOCAL}` : `moallem-lab-${role}.wardyat.net`;
const PARENT = LOCAL ? `http://moallem.${LOCAL}` : 'https://moallem.wardyat.net';
const SCENARIOS = [
  ['msgtab','▶ تبويب الرسائل لكل الأدوار: كل صف وكل أيقونة وإرسال واستلام'],
  ['cycle','▶ دورة الطلب كاملة حتى التحصيل: التتبع والمراسلة الخاصة وبلا قروب'],
  ['buttons','▶ فحص الأزرار: كل زر في كل تبويب يستجيب'],
  ['bigapp','▶ السيناريو الكبير (نسخة التطبيق بلا دعوات)'],
  ['mega','▶ السيناريو الأكبر: كل السيناريوهات بلا استثناء بالتتابع، كل واحد من الصفر، والنتيجة قائمة نجاح/فشل لكل منها'],
  ['mega2','▶ السيناريو الأكبر ٢/٣: الثلث الثاني (غير المغيّرة للهويات)'],
  ['mega3','▶ السيناريو الأكبر ٣/٣: الثلث الأخير'],
  ['big','▶ السيناريو الكبير: دعوات ← طلب ← قروب ← مال ← تسوية ← خاص ← بيئة التجربة'],
  ['tour','▶ جولة الشاشات: كل تبويب لكل دور والشريط السفلي'],
  ['dm','▶ المراسلة الخاصة: المحل والفني والعميل يتراسلون على الخاص داخل الطلب، والخصوصية'],
  ['revisit','▶ مشكلة وموعد زيارة أخرى: العميل يبلّغ، والمحل يحدّد موعداً للفني نفسه'],
  ['warranty','▶ دورة طلب الضمان: زيارة ثانية على الطلب نفسه حتى التقرير'],
 ['comp','▶ التعويض: المحل يعوّض العميل من حصته والمالك يصرفه'],
  ['hire','▶ التوظيف: المحل يدعو فنياً بالاسم والجوال فيصله رابطه وصفحته'],
  ['complaint','▶ الشكوى: العميل يشتكي بعد الدفع، والمشرف يقترح والمالك يحسم'],
  ['escalate','▶ التصعيد الطويل حتى اكتمال الطلب: زيارة ضمان لا تحل المشكلة ← لا بديل عند المحل فيوظّف ← تنتهي مهلته فيصعد للمشرف ثم المالك'],
  ['hirejoin','▶ التوظيف الفعلي: المحل يوظّف فنياً من القروب ← ينضم المدعو ← يصير «فني بديل» متاحاً'],
  ['profbatch','▶ الملف الشخصي: قلم الصورة وحذفها، الاسم والنبذة، التقييم والرد، وقسم الإدارة (الهوية، طلباته، التحكم) من قروب الطلب'],
  ['guide','▶ مرشدك: الإصبع يشير بلا حلقة وبصوت، والمستخدم هو من يضغط، لكل دور مهامه (الملف، الدعوة، الشجرة، مراسلة المدير)'],
  ['onechat','▶ محادثة خاصة واحدة لكل شخصين: من الطلب ومن شجرة الفريق في صفحة واحدة، بالمشبك والإيموجي، وتظهر رسالة عمرها سنة'],
  ['recruit1','▶ ١/٣ المالك يدعو مشرفاً بمراحل الدعوة ← يسجّل ← يكمل ملفه (رفع حقيقي) ← يدعو محلاً ← يسجّل ويكمل ملفه ← يظهران في الشجرتين'],
  ['recruit2','▶ ٢/٣ المحل يدعو فنياً ← يسجّل ويكمل ملفه ← يراسل مديريه من ملفيهما ← يدعو زميلاً فينضم'],
  ['recruit3','▶ ٣/٣ طلب عميل بدورته الكاملة ثم تحكم المشرف: مراسلة وإيقاف وتذكير ونقل عمال وانتهاء الضمان'],
  ['nag','▶ مرشدك يلحّ: على المحل والمشرف حتى يتصل واحد من فريقهما، وعلى كل الأدوار يوم التحصيل حتى السداد'],
  ['teamctl','▶ التحكم بالفريق: المشرف يراسل فنيه، يوقفه ويشغّله، يذكّره بالتحصيل، ويوقف المحل وينقل عماله إلى محل بديل'],
  ['monitor','▶ مراقبة الطلب لحظة بلحظة: المحل والمشرف والمالك يفتحون قروب الطلب الجديد ويرون كل حدث يظهر عندهم'],
  ['grouponly','▶ قروب الطلب وحده: العميل يفتحه ويوسّع كل صندوق ويتخذ إجراءً من داخله (الدورة تُجرى قبل البداية فقط لتجهيز الطلب)'],
  ['pgroups','▶ فريق (داخلي بلا عملاء): الفني يفتحها بسطر، والمحل يقرّر من داخلها'],
  ['pgshop','▶ مشكلة المحل: اعتراض على حصته ← المشرف يصعّد ← المالك يقرّر'],
  ['teamcards','▶ قسم «فريق» في الطلبات: بطاقات القرار بأزرارها'],
  ['settle','▶ المال ٢: تسوية حصتي المحل والمشرف حتى «وصلتني»'], ['money','▶ المال: من طلب العميل حتى التسوية (إيصاله، أرباح الفني، دخل المحل والمشرف، سداد العمولة وتأكيد المالك)'], ['n_shopteam','▶ جديد ١: المحل يدعو فنياً من «فريقي»'],['n_techteam','▶ جديد ٢: الفني يدعو زميلاً من «فريقي»'],['n_users','▶ جديد ٣: المالك يرى «كل المسجّلين» ويصفّيهم'],['n_profile','▶ جديد ٤: «ملفي» للمالك: ربط الحساب وبيئة التجربة'],['n_techfin','▶ جديد ٥: الفني يفتح «المالية» ويضغط سداد العمولة'],['n_chat','▶ جديد ٧: مراسلة خاصة بين العميل والفني، وملف الفني بآرائه وأوسمته'],['rteam', '▶ توظيف: المالك يرى جيشه ويتحوّل لون المدعو'], ['rworker', '▶ توظيف: المالك يدعو فنياً'], ['rshop', '▶ توظيف: المشرف يدعو محلاً'], ['rshopw', '▶ توظيف: المحل يدعو فنياً'],
  ['build','▶ ابنِ فريقك: الفني يفتح رحلة الدوائر ويرى توزيع الـ10 ريال'],
  ['grow','▶ كبّر فريقك: المحل يفتح رحلة الدوائر لفنييه ويرى توزيع الحالتين'],
  ['tryrole','▶ المالك يجرّب دور فني من تطبيقه: «المزيد ← بيئة التجربة» ثم «فريقي»'],
  ['crowd','▶ الازدحام: أربعة عملاء معاً وفني واحد مشغول'],
  ['ordpages', '▶ صفحة الطلب: كل دور يفتحها ويرى التاريخ وإجراءاته ثم التصعيد داخلها'], ['full', '▶ العمل كاملاً حتى الدفع والتقييم'], ['chase', '▶ فني لا يتحرك: ملاحقة حتى المالك'], ['cancel', '▶ العميل يلغي طلبه'], ['nofind', '▶ طلب بلا فني: المحل ثم المشرف ثم المالك'], ['low', '▶ تقييم منخفض']];

// ── البث المباشر: متصفح الاختبار على GitHub يرفع لقطة كل ثانيتين، وصفحة المشاهدة تعرضها
// رمز الرفع (سرّ GitHub) غير رمز المشاهدة (الرابط الذي يُشارَك). كلاهما ملف في مجلد البيانات
const LIVE = new Map();   // سيناريو -> { jpg, cap, at, done }
function token(dir, name) {
  const f = path.join(dir, name);
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (_) { const s = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(f, s, { mode: 0o600 }); return s; }
}
function live(req, res, url, dir) {
  const m = url.pathname.match(/^\/lab5live\/([a-f0-9]{24})(?:\/(frame|img|state)(?:\/([a-z]+))?)?\/?$/);
  const no = () => { res.writeHead(404, { 'cache-control': 'no-store' }); res.end(); return true; };
  if (!m) return no();
  const up = token(dir, 'lab5_live_token'), view = token(dir, 'lab5_live_view');
  if (m[2] === 'frame' && req.method === 'POST') {   // رفع لقطة: /lab5live/<رمز الرفع>/frame?scn=full&cap=...
    if (m[1] !== up) return no();
    const scn = String(url.searchParams.get('scn') || '').replace(/[^a-z]/g, '').slice(0, 12); if (!scn) return no();
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n < 900000) chunks.push(c); });
    req.on('end', () => { if (n < 900000 && n > 100) LIVE.set(scn, { jpg: Buffer.concat(chunks), cap: String(url.searchParams.get('cap') || '').slice(0, 200), at: Date.now(), done: url.searchParams.get('done') || '' }); if (LIVE.size > 12) LIVE.delete(LIVE.keys().next().value); res.writeHead(204); res.end(); });
    return true;
  }
  if (m[1] !== view) return no();
  if (m[2] === 'img' && m[3]) { const f = LIVE.get(m[3]); if (!f) return no(); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); res.end(f.jpg); return true; }
  if (m[2] === 'state') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify([...LIVE].map(([k, f]) => ({ k, cap: f.cap, age: Math.round((Date.now() - f.at) / 1000), done: f.done, at: f.at })))); return true; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
  res.end(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>معلم: بث الاختبار المباشر</title><style>
html,body{height:100%;margin:0;background:#0f1720;color:#e8eef5;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;overflow:hidden}
body{display:flex;flex-direction:column}
#bar{display:flex;gap:8px;padding:8px 12px;border-bottom:1px solid #223;flex:none;align-items:center;overflow:hidden}
#bar h1{margin:0 0 0 12px;font-size:15px;white-space:nowrap}
.c{padding:6px 12px;border-radius:20px;background:#1c2733;border:2px solid #2c3a49;font-size:14px;white-space:nowrap;color:#9fb0c3}
.c.live{border-color:#FFD13C;color:#FFD13C;font-weight:800}.c.ok{border-color:#3bb273;color:#3bb273}.c.bad{border-color:#e5533d;color:#e5533d}
#cap{flex:none;padding:8px 16px;font-size:clamp(16px,2vw,26px);font-weight:800;text-align:center;background:#13233A;border-bottom:2px solid #FFD13C;min-height:34px}
#cap.ok{border-color:#3bb273}#cap.bad{border-color:#e5533d}
#m{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#000}#m img{max-width:100%;max-height:100%;object-fit:contain}
@media(max-width:760px){header{padding:4px 8px;gap:4px}h1{font-size:14px}header p{display:none}.tools button{font-size:12px;padding:5px 8px}#cap{font-size:13px;height:40px;padding:4px 8px}#cap .n{width:28px;height:28px;font-size:14px}}
</style></head><body><div id="bar"><h1>بث الاختبار المباشر</h1></div><div id="cap">لا اختبار يعمل الآن. تظهر الشاشة هنا فور بدئه.</div><div id="m"><img id="im" style="display:none"></div>
<script>
const V=${JSON.stringify(view)};const ORDER=[['team','التحكم بالفريق'],['full','العمل كاملاً'],['low','تقييم منخفض'],['chase','فني لا يتحرك'],['cancel','العميل يلغي'],['nofind','طلب بلا فني']];
async function tick(){try{const s=await (await fetch('/lab5live/'+V+'/state',{cache:'no-store'})).json();
 const by=Object.fromEntries(s.map(x=>[x.k,x]));
 const cur=s.slice().sort((a,b)=>b.at-a.at)[0];
 document.getElementById('bar').innerHTML='<h1>بث الاختبار المباشر</h1>'+ORDER.map(([k,n],i)=>{const x=by[k];const cl=!x?'':x.done==='ok'?'ok':x.done?'bad':x.age>25?'':'live';return '<span class="c '+cl+'">'+(i+1)+'. '+n+(x?(x.done==='ok'?' ✓':x.done?' ✗':x.age>25?' …':' ●'):'')+'</span>'}).join('');
 const cap=document.getElementById('cap'),im=document.getElementById('im');
 if(!cur){return}
 cap.className=cur.done==='ok'?'ok':cur.done?'bad':'';cap.textContent=(ORDER.find(o=>o[0]===cur.k)||[0,cur.k])[1]+': '+cur.cap;
 if(im.dataset.at!=String(cur.at)){im.dataset.at=cur.at;im.src='/lab5live/'+V+'/img/'+cur.k+'?t='+cur.at;im.style.display=''}}catch(e){}}
setInterval(tick,1200);tick();
</script></body></html>`);
  return true;
}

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
  // سجل محل تجربة تحت مشرف التجربة: بلا سجل محل لا تُحسب حصة الإشراف فلا يُختبر مال المشرف
  { let sh = pt.shopId && (db.shops || {})[pt.shopId];
    if (!sh) { db.shops = db.shops || {}; sh = { id: store.id('s'), name: 'محل تجربة', phone: su.phone, status: 'responsible', source: 'manual', craft: 'plumbing', lat: 21.5433, lng: 39.1728, test: true, lab: true, createdAt: Date.now() }; db.shops[sh.id] = sh; pt.shopId = sh.id; }
    sh.supervisorId = labSupId(); }
  // الفني ضمن فريق المحل
  const wu = user('worker', '966500009962', 'worker', 'فني تجربة');
  let w = db.workers[L.workerId] || Object.values(db.workers).find((x) => x.userId === wu.id);
  if (!w) { w = { id: store.id('w'), userId: wu.id, phone: wu.phone, name: 'فني تجربة', craft: 'plumbing', slug: 'lab5-' + Date.now().toString(36), claimed: true, jobs: 0, rating: 0, ratingCount: 0, createdAt: Date.now() }; db.workers[w.id] = w; }
  L.workerId = w.id;
  Object.assign(w, { userId: wu.id, test: true, verified: true, partnerId: pt.id, partnerSince: w.partnerSince || Date.now(), partnerRemoved: null, lat: w.lat != null ? w.lat : 21.5433, lng: w.lng != null ? w.lng : 39.1728, sponsor: w.sponsor || { name: 'كفيل تجربة', phone: '966500009999' } });
  const cu = user('customer', '966500009963', 'customer', 'عميل تجربة');
  const au = user('area', '966500009964', 'customer', 'مشرف تجربة'); staff(au, 'lab-area@dalleni.invalid', 'area', 'مشرف حي (تجربة)', { districts: districts() });
  const ou = user('owner', '966500009965', 'customer', 'مالك تجربة'); staff(ou, 'lab-owner@dalleni.invalid', 'owner', 'مالك (تجربة)');
  const asU = L.as && L.as[role] && db.users[L.as[role]];   // انضم مدعوّ جديد: هذا الجوال صار هو
  const u = asU || { customer: cu, worker: wu, shop: su, area: au, owner: ou }[role];
  // جلسة ثابتة لكل دور: لا تتكاثر، ولا تمس جلسات أي حساب آخر
  let t = L.tokens[role];
  if (!t || db.sessions[t] !== u.id) { t = store.token(); db.sessions[t] = u.id; L.tokens[role] = t; }
  store.save(); return t;
}

function page(sec, sh) {
  const phones = ROLES.map((r) => `<figure id="g-${r}"><figcaption><b>${LABEL[r]}</b><span><button onclick="rl('${r}')" title="أعد التحميل">↻</button><a href="${SCHEME}://${host(r)}/lab5/${sec}/${r}" target="_blank" title="افتح وحده">↗</a></span></figcaption>
<div class="ph"><iframe id="f-${r}" src="${SCHEME}://${host(r)}/lab5/${sec}/${r}${sh ? '?shell=3' : ''}" allow="geolocation; microphone; camera; clipboard-write"></iframe><div class="kb" id="kb-${r}"></div></div></figure>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>معلم: الجوالات الخمسة</title><style>
:root{--s:.78}
html,body{height:100%;overflow:hidden}body{margin:0;background:#0f1720;color:#e8eef5;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;display:flex;flex-direction:column}
header{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:6px 14px;border-bottom:1px solid #223;flex-wrap:wrap;flex:none}
h1{font-size:17px;margin:0}header p{margin:0;color:#9fb0c3;font-size:13px}
.tools{display:flex;gap:8px;align-items:center;font-size:13px;color:#9fb0c3;flex-wrap:wrap}.tools button{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:14px}
.tools .play{background:#FFD13C;color:#13233A;border:0;font-weight:800}.tools .play:disabled{opacity:.5}
#cap{display:flex;flex:none;align-items:center;justify-content:center;gap:12px;padding:6px 16px;font-size:clamp(15px,1.6vw,22px);font-weight:800;background:#13233A;border-bottom:2px solid #FFD13C;height:46px;box-sizing:border-box;overflow:hidden;white-space:nowrap}#cap.idle{color:#9fb0c3;font-weight:500;border-color:#223}
#cap .n{background:#2D6CDF;border-radius:50%;width:38px;height:38px;display:grid;place-items:center;font-size:18px}#cap .who{background:#FFD13C;color:#13233A;border-radius:10px;padding:2px 12px}
#cap.err{border-color:#e5533d}
main{position:relative;flex:1;overflow:hidden}
figure{margin:0;position:absolute;transition:left .45s ease,top .45s ease,filter .3s}
body.run figure{filter:brightness(.6)}body.run figure.on{filter:none}
figcaption{display:flex;justify-content:space-between;align-items:center;padding:0 4px;height:26px;font-size:14px;cursor:pointer}
figure.on figcaption b{color:#FFD13C}
figcaption span{display:flex;gap:4px}figcaption button,figcaption a{background:#1c2733;color:#e8eef5;border:1px solid #2c3a49;border-radius:7px;width:30px;height:28px;display:grid;place-items:center;text-decoration:none;cursor:pointer;font-size:15px}
.ph{position:relative;width:calc(390px*var(--s));height:calc(844px*var(--s));border-radius:calc(44px*var(--s));border:calc(10px*var(--s)) solid #000;transition:width .45s,height .45s;box-shadow:0 0 0 2px #333,0 12px 30px #0008;overflow:hidden;background:#fff;box-sizing:content-box}
figure.on .ph{box-shadow:0 0 0 3px #FFD13C,0 0 28px #FFD13Caa}
iframe{width:390px;height:844px;border:0;transform:scale(var(--s));transform-origin:top right;transition:transform .45s}
.kb{display:none;position:absolute;left:0;right:0;bottom:0;height:40%;background:#d1d4db;padding:6px 4px;box-sizing:border-box;direction:rtl}
.kb div{display:flex;justify-content:center;gap:3px;margin:4px 0}.kb i{font-style:normal;background:#fff;color:#111;border-radius:5px;flex:1;max-width:28px;height:calc(36px*var(--s));display:grid;place-items:center;font-size:calc(17px*var(--s));box-shadow:0 1px 0 #8a8f99}
.kbv{position:absolute;left:0;right:0;bottom:100%;background:#fff;color:#111;border-top:2px solid #FFD13C;padding:6px 10px;font-size:calc(15px*var(--s));min-height:calc(20px*var(--s));direction:rtl;text-align:right}
.kb i.hit{background:#FFD13C}
#fing{position:fixed;left:-200px;top:-200px;width:54px;height:54px;opacity:.92;pointer-events:none;z-index:99;filter:drop-shadow(0 4px 6px #000a);transition:left .65s ease,top .65s ease,transform .15s;transform-origin:28% 8%}
#fing.press{transform:scale(.86)}
.rip{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border:4px solid #FFD13C;border-radius:50%;pointer-events:none;z-index:8;animation:rip .5s ease-out forwards}
@keyframes rip{to{transform:scale(3.4);opacity:0}}
</style></head><body>
<header><div><h1>معلم: الجوالات الخمسة</h1><p>حسابات تجريبية معزولة، لا يُراسَل أي شخص حقيقي</p></div>
<div class="tools">${process.env.LAB5_ALL ? SCENARIOS.map(([k, t]) => `<button class="play" data-sc="${k}" onclick="run('${k}')">${t}</button>`).join('') : `<select id="scsel" style="max-width:360px;font-size:14px;padding:6px">${SCENARIOS.map(([k, t]) => `<option value="${k}">${t.replace(/^▶ ?/, '')}</option>`).join('')}</select><button class="play" onclick="run(document.getElementById('scsel').value)">▶ شغّل</button>`}<button id="stop" onclick="stop()" style="display:none">■ أوقف</button>
<span>السرعة</span><select id="spd"><option value="1.6">بطيء</option><option value="1">عادي</option><option value=".6" selected>سريع</option><option value=".3">أسرع</option></select>
<span>العرض</span><select id="mode" onchange="FOC=null;layout()"><option value="auto">تركيز على النشط</option><option value="eq" selected>متساوية</option></select></div></header>
<div id="cap" class="idle">اضغط ▶ لتشغيل سيناريو، أو اضغط اسم أي جوال لتكبيره</div>
<main>${phones}</main>
<svg id="fing" viewBox="0 0 150 150"><g fill="#F6D1A8" stroke="#3a2a1c" stroke-width="4" stroke-linejoin="round"><rect x="52" y="10" width="26" height="84" rx="13"/><rect x="78" y="58" width="22" height="50" rx="11"/><rect x="98" y="64" width="20" height="46" rx="10"/><rect x="114" y="72" width="18" height="40" rx="9"/><path d="M52 70 Q30 66 28 86 L44 118 Q54 140 84 140 L112 140 Q132 138 132 110 L132 92 L52 92 Z"/></g></svg>
<script>
const SEC=${JSON.stringify(sec)};const ORIGS=${JSON.stringify(Object.fromEntries(ROLES.map((r) => [r, SCHEME + '://' + host(r)])))};const ORIG=r=>ORIGS[r];
const NAME=${JSON.stringify(LABEL)};
function rl(r){var f=document.getElementById('f-'+r);f.src=f.src}
// ── التخطيط: كل شيء داخل الشاشة بلا تمرير. «تركيز»: الجوال النشط كبير في الوسط والبقية صغيرة حيّة على الجانب
const RS=${JSON.stringify(ROLES)};let FOC=null;const PW=410,PH=844+20+26;
function place(r,x,y,s){const f=document.getElementById('g-'+r);f.style.left=x+'px';f.style.top=y+'px';f.style.setProperty('--s',s);f.style.width=(390*s+20*s)+'px'}
function layout(){
 const m=document.querySelector('main');const W=m.clientWidth,H=m.clientHeight,G=10;
 const focus=document.getElementById('mode').value==='auto'&&FOC;
 if(W<760){ // شاشة جوال: النشط بعرض الشاشة، والأربعة الباقية مصغّرة حيّة في صف أسفله
  const F0=FOC||'customer';const others=RS.filter(r=>r!==F0);const st=Math.min((W-5*G)/4/PW,.15);const h2=(844+20)*st+26;
  const sb=Math.min((W-2*G)/PW,(H-3*G-h2-26)/(844+20));const wb=PW*sb;
  place(F0,(W-wb)/2,G,sb);
  others.forEach((r,i)=>place(r,W-G-(i+1)*PW*st-i*G,G*2+(844+20)*sb+26,st));
  return}
 if(!focus){ // متساوية: صف واحد أو صفّان، أيهما أكبر
  let best=null;for(const cols of [5,3]){const rows=Math.ceil(5/cols);const s=Math.min((W-G*(cols+1))/cols/PW,(H-G*(rows+1))/rows/PH*1.0);if(!best||s>best.s)best={cols,rows,s}}
  const s=best.s*0.98,w=PW*s,h=(844+20)*s+26;const totW=best.cols*w+(best.cols-1)*G;
  RS.forEach((r,i)=>{const row=Math.floor(i/best.cols),col=i%best.cols;const inRow=row<best.rows-1?best.cols:5-best.cols*(best.rows-1);const off=(W-(inRow*w+(inRow-1)*G))/2;place(r,W-off-(col+1)*w-col*G,G+row*(h+G),s)});
  return}
 const sb=Math.min((H-2*G-26)/(844+20),(W*0.55)/PW);const wb=PW*sb;
 const others=RS.filter(r=>r!==FOC);const Wr=W-wb-3*G;
 let best=null;for(const [cols,rows] of [[2,2],[4,1],[1,4]]){const s=Math.min((Wr-G*(cols-1))/cols/PW,(H-G*(rows+1)-rows*26)/rows/(844+20));if(!best||s>best.s)best={cols,rows,s}}
 const s=best.s*0.97,w=PW*s,h=(844+20)*s+26;
 const bx=W-G-wb-Math.max(0,(Wr-(best.cols*w+(best.cols-1)*G))/2);   // النشط يميناً (يُقرأ أولاً)، والبقية يساره
 place(FOC,bx,G,sb);
 const gx0=bx-G-best.cols*w-(best.cols-1)*G, gy0=Math.max(G,(H-(best.rows*h+(best.rows-1)*G))/2);
 others.forEach((r,i)=>{const row=Math.floor(i/best.cols),col=i%best.cols;place(r,gx0+(best.cols-1-col)*(w+G),gy0+row*(h+G),s)});
}
addEventListener('resize',layout);
document.querySelectorAll('figcaption b').forEach((b,i)=>b.parentElement.addEventListener('click',e=>{if(e.target.closest('button,a'))return;FOC=FOC===RS[i]?null:RS[i];document.getElementById('mode').value='auto';layout()}));
layout();
// ── لوحة مفاتيح مرسومة فوق الجوال أثناء الكتابة
const ROWS=['1 2 3 4 5 6 7 8 9 0','ض ص ث ق ف غ ع ه خ ح ج','ش س ي ب ل ا ت ن م ك ط','ئ ء ؤ ر ى ة و ز ظ د','أ إ آ ( ) : . - ؟ ! ، T R X'];
document.querySelectorAll('.kb').forEach(k=>k.innerHTML=ROWS.map(r=>'<div>'+r.split(' ').map(c=>'<i>'+c+'</i>').join('')+'</div>').join('')+'<div><i data-k=" " style="max-width:60%">مسافة</i></div>');
// ── مراسلة الجوالات
let seq=0;const wait={};
addEventListener('message',e=>{if(e.data&&e.data.lab5r&&wait[e.data.id]){wait[e.data.id](e.data.out);delete wait[e.data.id]}});
function call(r,cmd,args={},ms){return new Promise(res=>{const id=++seq;wait[id]=res;document.getElementById('f-'+r).contentWindow.postMessage({lab5:1,id,cmd,args},ORIG(r));setTimeout(()=>{if(wait[id]){delete wait[id];res({error:'لا رد من جوال '+NAME[r]})}},ms||((args.timeout||30)+15)*1000)})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms*(+document.getElementById('spd').value)));
let STOP=false,N=0;
let KIND='';
function log(o){try{fetch(location.pathname.replace(/\\/$/,'')+'/log',{method:'POST',body:JSON.stringify(o),keepalive:true})}catch(_){}}
function cap(r,t,err){LASTP=Date.now();if(r)document.body.dataset.act=r;const c=document.getElementById('cap');c.className=err?'err':'';if(r||err)log({n:N,r,t,k:KIND});c.innerHTML=(N?'<span class="n">'+N+'</span>':'')+(r?'<span class="who">'+NAME[r]+'</span>':'')+'<span>'+t+'</span>';
 document.querySelectorAll('figure').forEach(f=>f.classList.toggle('on',!!r&&f.id==='g-'+r));
 if(r&&r!==FOC){FOC=r;layout()}}
function pt(r,x,y){const b=document.getElementById('f-'+r).getBoundingClientRect();const s=b.width/390;return [b.left+x*s,b.top+y*s]}
const F=document.getElementById('fing');
async function fingerTo(r,x,y){await new Promise(s=>setTimeout(s,480));const [X,Y]=pt(r,x,y);F.style.opacity=1;F.style.left=(X-18)+'px';F.style.top=(Y-6)+'px';await sleep(700)}
async function pressAt(r,x,y){const [X,Y]=pt(r,x,y);F.classList.add('press');const d=document.createElement('div');d.className='rip';d.style.left=X+'px';d.style.top=Y+'px';document.body.appendChild(d);setTimeout(()=>d.remove(),600);await sleep(180);F.classList.remove('press')}
function park(r){const b=document.getElementById('f-'+r).getBoundingClientRect();F.style.left=(b.left+b.width/2-18)+'px';F.style.top=(b.top+b.height*0.30)+'px'}
function fail(r,t,o){throw new Error((NAME[r]+': '+t+(o&&o.seen?' — الظاهر: '+o.seen.slice(0,60).join('، '):(o&&o.error?' — '+o.error:''))).replace(/[\\ud800-\\udfff]/g,''))}
// ── خطوات السيناريو
async function tap(r,texts,c,o={}){
 if(STOP) throw new Error('أُوقف');N++;KIND='tap';cap(r,c);
 let f=await call(r,'find',{texts,timeout:o.opt?Math.min(o.timeout||5,6):(o.timeout||40)});
 if(f.error&&o.alt){const a=await call(r,'find',{texts:o.alt,timeout:8});if(!a.error){await fingerTo(r,a.x,a.y);await pressAt(r,a.x,a.y);await call(r,'click',{});await sleep(1500);f=await call(r,'find',{texts,timeout:o.timeout||40})}}
 if(f.error){if(o.opt){N--;log({skip:1,r});park(r);return false}fail(r,c,f)}
 log({tap:c,x:Math.round(f.x),y:Math.round(f.y),w:Math.round(f.w),h:Math.round(f.h),l:f.l});
 await fingerTo(r,f.x,f.y);await pressAt(r,f.x,f.y);await call(r,'click',{file:!!o.file,big:!!o.big});setTimeout(()=>{F.style.opacity=0},700);await sleep(o.after||1600);return true}
async function see(r,texts,c,t=60,o={}){if(STOP) throw new Error('أُوقف');N++;KIND='see';cap(r,c);await new Promise(s=>setTimeout(s,480));park(r);const f=await call(r,'find',{texts,timeout:t});if(f.error&&!o.opt) fail(r,c,f);await sleep(2200)}
async function gone(r,texts,c,wait=25000){if(STOP) throw new Error('أُوقف');await sleep(wait);N++;KIND='see';cap(r,c);await new Promise(s=>setTimeout(s,480));park(r);const f=await call(r,'find',{texts,timeout:4});if(!f.error) fail(r,c,{error:'ما زال ظاهراً: '+texts.join('|')});await sleep(1500)}
async function waitFor(r,texts,c,t){if(STOP) throw new Error('أُوقف');N++;KIND='wait';const t0=Date.now();const iv=setInterval(()=>cap(r,'⏳ '+c+' — '+Math.round((Date.now()-t0)/1000)+' ث'),1000);
 park(r);const f=await call(r,'find',{texts,timeout:t});clearInterval(iv);if(f.error) fail(r,c,f);await sleep(800)}
async function type(r,text,c){if(STOP) throw new Error('أُوقف');N++;KIND='type';cap(r,c);await new Promise(s=>setTimeout(s,480));const kb=document.getElementById('kb-'+r);kb.style.display='block';
 // كل حرف يُضغط مفتاحه فعلاً ثم يُدرج ذلك الحرف نفسه في الخانة (لا حقن للنص كله ولا مفتاح بديل). حرف بلا مفتاح = فشل صريح لا تزييف
 const keys=[...kb.querySelectorAll('i')];
 for(let i=0;i<text.length;i++){const ch=text[i];const k=keys.find(x=>(x.dataset.k||x.textContent)===ch);
  if(!k) fail(r,c,{error:'لا مفتاح للحرف «'+ch+'» في لوحة المختبر'});
  const b=k.getBoundingClientRect();F.style.transition='left .12s,top .12s';F.style.left=(b.left+b.width/2-18)+'px';F.style.top=(b.top+b.height/2-6)+'px';await new Promise(s=>setTimeout(s,170));
  k.classList.add('hit');F.classList.add('press');const o=await call(r,'type',{text:ch});if(o.error) fail(r,c,o);let ev=kb.querySelector('.kbv');if(!ev){ev=document.createElement('div');ev.className='kbv';kb.appendChild(ev)}ev.textContent=o.value||'';await new Promise(s=>setTimeout(s,110));k.classList.remove('hit');F.classList.remove('press')}
 F.style.transition='';await sleep(500);kb.style.display='none';const ev0=kb.querySelector('.kbv');if(ev0) ev0.textContent='';await sleep(100)}
async function enter(r,c){N++;KIND='key';cap(r,c);const kb=document.getElementById('kb-'+r);const k=kb.querySelector('div:last-child i');const b=k.getBoundingClientRect();F.style.left=(b.left+b.width-30)+'px';F.style.top=(b.top+4)+'px';await sleep(500);await call(r,'enter',{});kb.style.display='none';await sleep(1500)}
async function star(r,anchor,c,which){N++;KIND='tap';cap(r,c);const f=await call(r,'star',{anchor,timeout:40,which});if(f.error) fail(r,c,f);await fingerTo(r,f.x,f.y);await pressAt(r,f.x,f.y);await call(r,'click',{});await sleep(1800)}

async function sendReq(){
 await tap('customer',['سباكة'],'العميل يختار المهنة: سباكة');
 await tap('customer',['اضغط للصورة'],'يصوّر المشكلة (لمسة واحدة)',{after:700});
 await tap('customer',['اطلب'],'زر «اطلب الآن» بعد الصورة',{after:900});
 await tap('customer',['إرسال','أرسل لفنيي'],'يؤكد إرسال الطلب (إن طُلب)',{opt:1,timeout:4});
}
async function common(){
 await see('worker',['اتصل الآن','أنت متصل','لا طلبات قريبة'],'الواجهة الجديدة تحتاج ثوانٍ حتى تكتمل صفحة الفني',60,{opt:1});
 await tap('worker',['اتصل الآن'],'الفني يفتح استقبال الطلبات',{opt:1,timeout:30});await sleep(4000);
 await tap('worker',['اتصل الآن'],'يتأكد أنه متصل',{opt:1,timeout:4});await sleep(3000);
 await sendReq();
 if(globalThis.__WATCH){for(const r of ['shop','area','owner']){await tap(r,['الطلبات'],'«'+r+'»: يفتح «الطلبات» فور وصول الطلب',{opt:1,timeout:8,after:1500});await tap(r,['عميل · '],'«'+r+'»: قسم «عميل»',{opt:1,timeout:6,after:1200});await tap(r,['سباكة'],'«'+r+'»: يفتح قروب الطلب الجديد ويبقى فيه يراقب',{opt:1,timeout:25,after:2000});}}
 await see('worker',['عرضي','التالي لك','اقبل'],'يصل الطلب للفني فوراً: «طلب جديد»',60);
 await tap('worker',['عرضي','التالي لك','اقبل'],'الفني يضغط «اقبل» (أو «عرضي» في الواجهة القديمة)');
 await tap('worker',['عرضي'],'يفتح العرض',{opt:1,timeout:4});
 await tap('worker',['بسعري','100 ريال','١٠٠ ريال'],'يختار السعر',{opt:1,timeout:8});
 await tap('worker',['أرسل:'],'يرسل العرض',{opt:1,timeout:6});
 await tap('customer',['اختر فنياً'],'(الواجهة القديمة فقط) فتح صفحة العروض',{timeout:4,opt:1});
 await see('customer',['اختيار'],'يصل العرض للعميل: السعر وموعد الوصول وتقييم الفني',60);
 await tap('customer',['اختيار'],'العميل يضغط «اختيار»');
 await tap('customer',['نعم'],'يؤكد اختياره',{opt:1,timeout:4});
 await see('worker',['أنا في الطريق','في الطريق','مهامي','اتصل بالعميل','بنود من قائمتي'],'الفني يُبلَّغ: اختارك العميل، توجّه إليه',40);
}
const W=(t,c,o={})=>tap('worker',t,c,{alt:['مهامي'],...o});
async function WARR(){
  await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» داخل قروب الطلب',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب: «العمل غير مكتمل»',{after:2500});
  await sleep(3000);
  await tap('customer',['اكتب رسالة'],'يضغط خانة الكتابة في قروب الطلب',{after:500,timeout:20});
  await type('customer','السباكة تسرب من جديد بعد يومين والعمل لم يكتمل','العميل يكتب شكواه بنفسه');
  await tap('customer',['إرسال','send'],'يرسلها',{after:2000});
  await dmBack('customer');
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('shop',['عليك الدور','صاحب الدور','شكوى مفتوحة'],'شكوى العميل ظهرت قروباً عليه دوره',40);
  await tap('shop',['شكوى عميل','شكوى مفتوحة','سباكة · عميل'],'يفتح قروب الشكوى',{after:2500});
  await tap('shop',['خيارات أخرى'],'المحل يفتح «خيارات أخرى» (باقي الحلول خلفه)',{opt:1,timeout:5,after:900});
  await tap('shop',['خيارات أخرى'],'المحل يفتح المستوى التالي من «خيارات أخرى» إن وُجد',{opt:1,timeout:3,after:900});
  await tap('shop',['اطلب من العميل صوراً'],'المحل يطلب من العميل صوراً توضّح المشكلة',{after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي»: صف طلبه تغيّر لونه',{opt:1,timeout:8,after:1500});
  await tap('customer',['سباكة'],'يدخل قروب الطلب ليرى ما يلزمه',{timeout:20,after:2500});
  await see('customer',['صوّر المشكلة وأرسل'],'يرى زر تصوير المشكلة بعد طلب المحل',30);
  await tap('customer',['صوّر المشكلة وأرسل'],'العميل يصوّر المشكلة ويرسل الصورة',{file:1,after:1200});
  await gone('customer',['صوّر المشكلة وأرسل'],'أُرسلت الصورة: اختفى زر التصوير',6000);
  await dmBack('customer');
  await tap('shop',['رجوع'],'المحل يخرج من القروب ليُحمَّل من جديد',{opt:1,timeout:4,after:1200});
  await tap('shop',['شكوى عميل','شكوى مفتوحة','سباكة · عميل'],'المحل يفتح قروب الشكوى',{opt:1,timeout:6,after:2500});
  try{ await see('shop',['صورة المشكلة'],'وصلت صورة العميل في القروب',40) }catch(e){ let dg=''; try{ const c=await (await fetch(location.pathname.replace(/\\/$/,'')+'/compare')).json(); dg=' || بيانات: المحل='+JSON.stringify((c.shop||[]).slice(-7))+' العميل='+JSON.stringify((c.customer||[]).slice(-7)) }catch(_){} throw new Error(e.message.slice(0,200)+dg) }
  await tap('shop',['خيارات أخرى'],'المحل يفتح «خيارات أخرى» (باقي الحلول خلفه)',{opt:1,timeout:5,after:900});
  await tap('shop',['خيارات أخرى'],'المحل يفتح المستوى التالي من «خيارات أخرى» إن وُجد',{opt:1,timeout:3,after:900});
  await see('shop',['اقترح على العميل مواعيد'],'صندوق قراره فيه «اقترح مواعيد» بالتنسيق مع الفني',20);
  await tap('shop',['اقترح على العميل مواعيد'],'المحل يقترح على العميل عدة مواعيد بالتنسيق مع الفني',{after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await gone('shop',['اقترح على العميل مواعيد'],'اختفت أزرار القرار بعد القرار',12000);
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي» بعد تنبيه المحل بالموعد المقترح',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'يفتح طلبه',{timeout:20,after:2500});
  await see('customer',['أختار الموعد'],'في قروب الطلب يختار العميل الموعد الذي يناسبه',25);
  await tap('customer',['أختار الموعد: غداً صباحاً'],'العميل يختار الموعد',{after:1500});
  await tap('customer',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await sleep(12000);
  await tap('customer',['رجوع'],'يرجع',{opt:1,timeout:3,after:800});
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي» عند الموعد',{opt:1,timeout:8,after:1500});
  await tap('customer',['سباكة'],'يفتح طلبه',{timeout:20,after:2500});
  await see('customer',['نعم، أنا بالانتظار'],'عند الموعد يسأله النظام داخل القروب: هل أنت بالانتظار؟ والفني ساكن',25);
  await tap('customer',['نعم، أنا بالانتظار'],'العميل يؤكد: أنا بالانتظار',{after:1500});
  await tap('customer',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await see('worker',['وصلت','أنا في الطريق','بدأت الكشف','أنجزت العمل','صوّر','اتصل بالعميل'],'عند الموعد تصل الفني زيارة الضمان ويبدأ طريقه للعميل',60);
  await W(['أنا في الطريق'],'احتياط: لو لم يُقرأ الموقع',{opt:1,timeout:3});
  await W(['وصلت'],'احتياط: لو لم يُقرأ الموقع',{opt:1,timeout:3});
  await W(['بدأت الإصلاح'],'يضغط «بدأت الإصلاح» (زيارة ضمان بلا فاتورة)',{opt:1,timeout:10});
  await W(['أنجزت العمل','صوّر بعد العمل','صوّر وأنهِ'],'بعد الإصلاح: «أنجزت العمل»',{opt:1,timeout:40,file:1,after:3500});
  await tap('worker',['صوّر'],'يصوّر بعد العمل',{file:1,after:2500,opt:1,timeout:4});
  await tap('worker',['أرسل التقرير وأنجزت'],'يرسل التقرير ويُنهي العمل',{opt:1,timeout:10});
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي» بعد تنبيه انتهاء العمل',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'يفتح طلبه',{timeout:20,after:2500});
}

async function FULL(which,mid){if(globalThis.__BIG&&globalThis.__FULLDONE) return; await common();if(mid) await mid();globalThis.__FULLDONE=1;
  await see('worker',['بدأت الكشف','وصلت','أنا في الطريق','بنود من قائمتي'],'الخادم يقرأ موقع الفني: «في الطريق» ثم «وصل» تلقائياً بلا ضغط',90);
  await W(['أنا في الطريق'],'احتياط: لو لم يُقرأ الموقع',{opt:1,timeout:3});
  await W(['وصلت'],'احتياط: لو لم يُقرأ الموقع',{opt:1,timeout:3});
  await W(['بدأت الكشف'],'يضغط «بدأت الكشف»',{opt:1,timeout:6});
  await W(['أرسل الفاتورة للعميل'],'بعد المعاينة: «أرسل الفاتورة للعميل»',{opt:1,timeout:3});
  await tap('worker',['+'],'الواجهة الجديدة: يضيف بند «كشف» إلى الفاتورة من قائمته',{opt:1,timeout:20});
  await tap('worker',['ريال'],'يضغط الخدمة التي سينجزها فيُحسب سعرها',{timeout:20});
  await tap('worker',['أرسل الفاتورة للعميل','للعميل'],'يرسل الفاتورة للعميل',{opt:1,timeout:6});
  await see('customer',['أوافق على الفاتورة'],'تصل الفاتورة للعميل بالخدمات والسعر',40);
  await tap('customer',['أوافق على الفاتورة'],'العميل: «أوافق على الفاتورة»');
  await tap('customer',['نعم'],'يؤكد موافقته',{opt:1,timeout:4});
  await W(['أنجزت العمل','صوّر بعد العمل','صوّر وأنهِ'],'بعد الإصلاح: «أنجزت العمل» (أو «صوّر وأنهِ العمل» في الجديدة)',{timeout:40,file:1,after:3500});
   await tap('worker',['صوّر'],'يصوّر بعد العمل (الصورة مطلوبة)',{file:1,after:2500,opt:1,timeout:4});
  await tap('worker',['أرسل التقرير وأنجزت'],'يرسل التقرير ويُنهي العمل');
  await see('customer',['ادفع'],'العميل يرى: ادفع المبلغ كاشاً للفني',15);
  await W(['استلمت المبلغ كاشاً','نعم استلمت'],'الفني يضغط «استلمت المبلغ كاشاً» (أو «نعم استلمت»)');
  if(which) await tap('customer',['انحلت'],'العميل يؤكد: «انحلت المشكلة»',{opt:1,timeout:25});   // 4 أو 5 نجوم تعني «انحلت» بلا ضغطة
  if(which) await tap('customer',['نعم'],'(إن ظهر سؤال التأكيد) يؤكد بـ«نعم»',{opt:1,timeout:3,after:1200});
  await see('customer',['أضف ملاحظة','كيف كانت'],'انتهت الخدمة: التقييم على الخريطة نفسها',40);
  await tap('customer',[which?'نجمة ١':'نجمة ٥'],which?'العميل يعطي نجمة واحدة من الخريطة':'العميل يضغط النجمة الخامسة من الخريطة');
  await see('customer',['شكراً لتقييمك','التقييم'],'وصل التقييم',20,{opt:1})}
// ── المال: بعد الخدمة الكاملة (دفع كاش + تقييم) يرى كلٌّ ماله، ثم تُسوّى العمولة حتى تأكيد المالك
async function MONEY(){
  await FULL();
  await tap('customer',['رجوع'],'يرجع لقائمة الطلبات',{opt:1,timeout:6,after:1200});await tap('customer',['سباكة'],'يفتح قروب الطلب من جديد فينزل إلى آخره',{opt:1,timeout:10,after:2500});
  await see('customer',['إيصال'],'العميل يرى إيصاله: الرقم والمبلغ ومن استلمه (الفقاعة نص لا يراه الاختبار؛ ثبتت بلقطة شاشة)',15,{opt:1});
  await tap('worker',['المالية'],'الفني يفتح «المالية»',{after:1800});
  await see('worker',['رصيدك المتبقي'],'الفني يرى كشف حسابه بعد أن استلم المبلغ نقداً',20);
  await see('worker',['كشف الحساب'],'وكشف حسابه: فاتورة الشهر وكل طلب بمبلغه وعمولته',10);
  await tap('shop',['المالية'],'صاحب المحل يفتح «المالية»',{after:1800});
  await see('shop',['عمولات تنتظر استلامك'],'المحل يرى عمولة عمل فنيّه بانتظار استلامه',20);
  await see('worker',['للمحل'],'الفني يرى: عليه عمولة الطلب «للمحل» لا للمالك',20);
  await see('shop',['عمولات تنتظر استلامك'],'المحل يرى عمولة الطلب تنتظر استلامه من فنيّه',30);
  await tap('shop',['استلمتها'],'المحل: «استلمتها» بعد أن سلّمه الفني العمولة',{timeout:20,after:1200});
  await see('shop',['تأكيد استلام'],'يسأله: تأكيد الاستلام؟',10);
  await tap('shop',['نعم'],'المحل يؤكد: «نعم»',{after:1800});
  await see('shop',['عليك للمالك'],'المحل يرى ما عليه للمالك: يحوّله شهرياً',30);
  await tap('worker',['ملفي'],'الفني يغادر «المالية» ليُحدَّث كشفه',{opt:1,timeout:6,after:1200});
  await tap('worker',['المالية'],'ويعود إليها: هل يرى أن عمولته سُوّيت؟',{after:2200});
  await see('worker',['لا عمولة عليك'],'الفني: «لا عمولة عليك للمحل»: المحل سجّل استلامها',30);
  await tap('owner',['المالية'],'المالك يفتح «المالية»',{opt:1,timeout:6,after:1500});
  await see('owner',['تحصيل الشهر من المحلات'],'المالك يرى ما على المحل له (يحوّله مرة في الشهر)',40);
  await tap('area',['فريقي'],'المشرف يغادر «اليوم» ليُحدَّث دخله',{opt:1,timeout:6,after:1200});
  await tap('area',['المالية'],'ويفتح «المالية»: فيها دخله',{opt:1,timeout:6,after:2200});
  await see('area',['دخلك'],'المشرف: دخله من عمولة طلب محله بعد التسوية',30);
  // بطاقة «مالية الطلب» الموحّدة: الفني والمحل والمشرف والمالك يرونها في قروب الطلب بأرقام الطلب نفسها
  for(const r of ['worker','shop','area','owner']){
    await tap(r,['الطلبات'],'يفتح «الطلبات» ليدخل قروب الطلب',{opt:1,timeout:8,after:1800});
    await tap(r,['سباكة'],'يفتح قروب الطلب',{timeout:15,after:2500});
    await see(r,['مالية الطلب'],'يرى بطاقة «مالية الطلب» الموحّدة في القروب',30);
    await tap(r,['رجوع'],'يرجع لقائمة الطلبات',{opt:1,timeout:5,after:1200});
  }
  // رسائل المالك: محادثة الطلب ظاهرة عنده (الكل يرى كل شيء في قروب الطلب)
  await tap('owner',['الرسائل'],'المالك يفتح «الرسائل»',{opt:1,timeout:8,after:2000});
  try{ await see('owner',['فني تجربة · سباكة','سباكة'],'المالك يرى محادثة الطلب في «الرسائل» (لا قائمة فارغة)',30) }catch(e){ let dbg=''; try{ const U=location.pathname.replace(/\\/$/,''); dbg=JSON.stringify(await (await fetch(U+'/inboxdbg')).json()) }catch(x){ dbg='ERR '+x.message } throw new Error('تشخيص الخادم: '+dbg+' | '+e.message.slice(0,140)) }}
// ── المال 2: المحل يحوّل للمالك شهرياً والمالك يؤكد، ثم يصرف حصة المشرف
async function SETTLE(){
  await FULL();
  await tap('shop',['المالية'],'صاحب المحل يفتح «المالية»',{opt:1,timeout:6,after:1800});
  await tap('shop',['استلمتها'],'المحل يسجّل استلام عمولة الطلب من فنيّه',{timeout:30,after:1200});
  await tap('shop',['نعم'],'يؤكد: «نعم»',{after:1800});
  await fetch(location.pathname.replace(/\\/$/,'')+'/age',{method:'POST'});
  await see('shop',['عليك للمالك'],'نهاية الشهر: عليه للمالك ما حصّله',30);
  await tap('owner',['المالية'],'المالك يفتح «المالية»',{opt:1,timeout:6,after:1800});
  await see('owner',['تحصيل الشهر من المحلات'],'المالك يرى ما على المحل له',60);
  await tap('owner',['وصلت حوالته'],'المحل حوّل: المالك يضغط «وصلت حوالته»',{timeout:20,after:1200});
  await tap('owner',['نعم'],'يؤكد: «نعم»',{after:2000});
  await gone('owner',['وصلت حوالته'],'اختفى المحل من قائمة المطلوب منهم: سُجّلت حوالته',20);
  await tap('owner',['اصرف حصص الشهر'],'المالك يعطي المشرف حصته: «اصرف حصص الشهر»',{opt:1,timeout:10});
  await tap('owner',['سجّلتُ التحويل'],'يؤكد بعد التحويل: «سجّلتُ التحويل»',{opt:1,timeout:6,after:1800});
  await tap('area',['المالية'],'المشرف يفتح «المالية»',{opt:1,timeout:6,after:2200});
  await see('area',['دخلك'],'المشرف يرى دخله بعد التسوية',30);
  await sleep(6000)}   // يتحدّث دخل المشرف كل ٤ ثوانٍ
// ── سيناريوهات التوظيف: الداعي يضيف شخصاً بالاسم والجوال، فيصل «المدعو» (الجوال الجديد) رابطه ويرى صفحته
async function invite(r,kindTxt){
 await tap(r,['أكتب الاسم والرقم'],'يضغط «أكتب الاسم والرقم»',{after:900});
 await type(r,'فلان '+kindTxt+' (تجربة)','يكتب الاسم');
 await enter(r,'يضغط «التالي»');
 await type(r,ph||'0500000001','يكتب الجوال');
 await enter(r,'يضغط «تم»: تُنشأ الدعوة');
 await tap(r,['أضف 1'],'«أضف 1»: تُنشأ الدعوة (للمحل «أضف وأرسل» تُنشئها مباشرة)',{opt:1,timeout:6,after:1200});
 await see(r,['(تجربة)'],'تظهر الدعوة في متابعة من أضفتَهم',30);
}
async function invite2(r,kindTxt,ph){
 await tap(r,['+ ادعُ شخصاً آخر'],'«+ ادعُ شخصاً آخر»',{opt:1,timeout:5,after:900});
 if(r==='owner'&&kindTxt==='محل') await tap(r,['محل'],'المالك يختار نوع المدعو: «محل» (الافتراضي مشرف)',{opt:1,timeout:5,after:700});
 await tap(r,['الاسم'],'يضغط خانة الاسم',{after:500});
 await type(r,'فلان '+kindTxt+' (تجربة)','يكتب الاسم');
 await tap(r,['05xxxxxxxx','الجوال 05'],'يضغط خانة الجوال',{after:500});
 await type(r,ph||'0500000001','يكتب الجوال');
 await tap(r,['أضِف','أضف'],'«أضِف»: تُنشأ الدعوة',{after:2000});
 await see(r,['أرسل الرسالة'],'تظهر الدعوة في فريقه',30);
}
async function JOINAS(end,role,phoneRole){
 await fetch(location.pathname.replace(/\\/$/,'')+'/join?phone='+end+'&role='+role,{method:'POST'});
 await call(phoneRole,'go',{url:ORIG(phoneRole)+'/lab5/'+SEC+'/'+role});await sleep(9000);
}
async function OPENGRP(r,c){
 await tap(r,['الطلبات'],c+': «الطلبات»',{opt:1,timeout:10,after:1200});
 await tap(r,['عميل · '],'قسم «عميل»',{opt:1,timeout:8,after:1200});
 await tap(r,['سباكة'],'يفتح قروب الطلب',{timeout:25,after:2500});
}
async function newcomer(){
 const j=await (await fetch(location.pathname.replace(/\\/$/,'')+'/invite')).json();
 if(!j.link) fail('customer','لا رابط دعوة',{error:'لم تُنشأ الدعوة'});
 cap('customer','المدعو يفتح رابطه من الواتساب (جلسة جديدة بلا حساب)');
 {const u=new URL(j.link,location.href);await call('customer','go',{url:ORIG('customer')+u.pathname+u.search})}
 N++;KIND='see';cap('customer','المدعو يرى صفحة دعوته: اسمه وزرّا الدخول بجوجل وآبل');await sleep(9000);
}

// ── المراسلة الخاصة بين أعضاء الطلب (قرار 2026-12-10): ضغطة على صورة الشخص ← «مراسلة خاصة»، ولا يراها غير الطرفين
async function dmOpen(r,who,c){
 const ab={'الفني':'ف الفني','المحل':'م المحل'}[who]||who;await tap(r,[ab,'صورة '+who,({'الفني':'فني تجربة','المحل':'محل تجربة'}[who]||who)],c,{timeout:25,after:1500});
 await tap(r,['مراسلة خاصة'],'«مراسلة خاصة» من صفحة الشخص',{after:1800,timeout:15});
}
async function dmSay(r,text,c){
 await tap(r,['اكتب رسالة خاصة'],'يضغط خانة الرسالة الخاصة',{after:500,timeout:10});
 await type(r,text,c);
 await tap(r,['إرسال خاص'],'«إرسال خاص»',{after:1800,timeout:10});
}
async function dmBack(r){
 await tap(r,['رجوع'],'يرجع من المحادثة الخاصة',{opt:1,timeout:5,after:1200});
 await tap(r,['رجوع'],'يرجع من صفحة الشخص',{opt:1,timeout:5,after:1200});
 await tap(r,['رجوع'],'يرجع من قروب الطلب',{opt:1,timeout:5,after:1500});
}
async function dmOpenOrder(r,tab){
 await tap(r,[tab||'الطلبات'],'يفتح «'+(tab||'الطلبات')+'»',{opt:1,timeout:8,after:1500});
 await tap(r,['سباكة · عميل','سباكة'],'يفتح قروب الطلب من قائمته',{opt:1,timeout:20,after:2500});
}
const TOURTABS={customer:['الرئيسية','طلباتي','الرسائل','ملفي'],worker:['الطلبات','المالية','الرسائل','فريقي','ملفي','الرئيسية'],shop:['الطلبات','المالية','الرسائل','فريقي','ملفي'],area:['الطلبات','الرسائل','فريقي','ملفي'],owner:['الطلبات','المالية','الرسائل','فريقي','ملفي']};
async function TOUR(){
 await common();
 for(const r of ['customer','worker','shop','area','owner']){
  for(const tb of TOURTABS[r]){
   await tap(r,[tb],'جولة '+r+': يفتح «'+tb+'»',{opt:1,timeout:8,after:2200});
   // الشريط السفلي لا يختفي: كل تبويبات الدور لا تزال ظاهرة بعد فتح الصفحة
   for(const other of TOURTABS[r].filter(x=>x!==tb).slice(0,2)) await see(r,[other],'الشريط السفلي ما زال ظاهراً بعد «'+tb+'» («'+other+'»)',8);
  }
 }
 // داخل الطلب: الشريط السفلي ظاهر أيضاً
 for(const r of ['shop','owner','customer']){
  await dmOpenOrder(r,r==='customer'?'طلباتي':'الطلبات');
  await see(r,[r==='customer'?'الرسائل':'فريقي'],'داخل قروب الطلب («'+r+'»): الشريط السفلي ظاهر',8);
 }
}
const BTABS={customer:['الرئيسية','طلباتي','الرسائل','ملفي'],worker:['الرئيسية','الطلبات','المالية','الرسائل','فريقي','ملفي'],shop:['الطلبات','المالية','الرسائل','فريقي','ملفي'],area:['الطلبات','الرسائل','فريقي','ملفي'],owner:['الطلبات','المالية','الرسائل','فريقي','ملفي']};
const DEAD=[];window.__DEAD=DEAD;window.__PROBES=[];
async function BUTTONS(){
 await common();
 for(const r of ['customer','worker','shop','area','owner']){
  for(const tb of BTABS[r]){
   for(let i=0;i<14;i++){
    await tap(r,[tb],'أزرار '+NAME[r]+' › «'+tb+'»: زر '+(i+1),{opt:1,timeout:8,after:900});
    const o=await call(r,'probe',{i});
    if(o.error||o.n==null) continue;
    if(i>=o.n) break;
    window.__PROBES.push((o.reacted?'✓ ':'✗ ')+NAME[r]+' › '+tb+' › «'+o.l+'»');
    if(!o.reacted){DEAD.push(NAME[r]+' › '+tb+' › «'+o.l+'»');cap(r,'⚠ زر بلا استجابة: «'+o.l+'» في «'+tb+'»',false)}
    else cap(r,'✓ استجاب: «'+o.l+'» في «'+tb+'»',false);
   }
  }
 }
 cap(null,'انتهى الفحص. أزرار بلا استجابة ('+DEAD.length+'): '+(DEAD.join(' | ')||'لا شيء'));
}
/* تبويب «الرسائل» لكل الأدوار: فتح كل صف، الكتابة والإرسال، الأيقونات، ووصول الرسالة للطرف الآخر (يكشف «ضغطة لا تفتح شيئاً») */
async function MSGTAB(){
 await FULL(0);
 await fetch(location.pathname.replace(/\\/$/,'')+'/seedsupport',{method:'POST'});
 const MSG={customer:'رسالة من العميل',worker:'رسالة من الفني',shop:'رسالة من المحل',area:'رسالة من المشرف',owner:'رسالة من المالك'};
 for(const r of ['owner','shop','area','worker','customer']){
  await tap(r,['الرسائل'],'«'+NAME[r]+'»: يفتح تبويب «الرسائل»',{timeout:15,after:1800});
  await see(r,['سباكة'],'«'+NAME[r]+'»: قائمة الرسائل فيها محادثة الطلب (ليست فارغة)',25);
  await tap(r,['ابحث في المحادثات'],'«'+NAME[r]+'»: أيقونة البحث',{opt:1,timeout:5,after:800});
  await tap(r,['· سباكة','سباكة'],'«'+NAME[r]+'»: يضغط صف محادثة الطلب فيُفتح',{timeout:15,after:2200});
  try{await see(r,['اكتب رسالة'],'«'+NAME[r]+'»: انفتحت المحادثة وفيها خانة الكتابة',12)}catch(e){if(r==='worker'||r==='area'){await see(r,['للقراءة فقط','مراحل الطلب','سباكة'],'«'+NAME[r]+'»: انفتحت المحادثة للقراءة',8);await tap(r,['رجوع'],'يرجع',{opt:1,timeout:5,after:1200});continue}throw e}
  await tap(r,['اكتب رسالة'],'«'+NAME[r]+'»: يضغط خانة الكتابة',{timeout:10,after:500});
  await type(r,MSG[r],'«'+NAME[r]+'»: يكتب «'+MSG[r]+'»');
  await tap(r,['إرسال'],'«'+NAME[r]+'»: يضغط «إرسال»',{timeout:10,after:1800});
  await see(r,[MSG[r]],'«'+NAME[r]+'»: رسالته ظهرت في المحادثة',15);
  await tap(r,['🙂'],'«'+NAME[r]+'»: أيقونة الوجه (الرموز)',{opt:1,timeout:5,after:800});
  await tap(r,['رجوع'],'«'+NAME[r]+'»: يرجع لقائمة الرسائل',{opt:1,timeout:6,after:1500});
 }
 // وصول الرسائل: المالك والعميل يريان رسالة المحل
 for(const [r,w] of [['owner',MSG.customer],['customer',MSG.shop],['shop',MSG.owner]]){
  await tap(r,['الرسائل'],'«'+NAME[r]+'»: يعيد فتح «الرسائل»',{opt:1,timeout:8,after:1500});
  await tap(r,['· سباكة','سباكة'],'«'+NAME[r]+'»: يفتح محادثة الطلب',{timeout:15,after:2200});
  await see(r,[w],'«'+NAME[r]+'»: وصلته «'+w+'» من الطرف الآخر',25);
  await tap(r,['رجوع'],'يرجع',{opt:1,timeout:6,after:1500});
 }
 // محادثة الدعم: المالك يردّ على العميل من «الرسائل»
 await tap('owner',['الرسائل'],'المالك: «الرسائل»',{opt:1,timeout:8,after:1500});
 await see('owner',['راسلنا','عميل تجربة'],'المالك يرى صف «راسلنا» من العميل',25);
 await tap('owner',['راسلنا','عميل تجربة'],'المالك يضغط صف الدعم فتُفتح محادثته',{timeout:15,after:2200});
 await see('owner',['اكتب ردّك','السلام عليكم'],'انفتحت محادثة الدعم وفيها رسالة العميل',15);
 await tap('owner',['اكتب ردّك'],'المالك يضغط خانة الرد',{timeout:10,after:500});
 await type('owner','اهلا بك كيف اخدمك','المالك يكتب ردّه');
 await tap('owner',['إرسال'],'المالك يضغط «إرسال»',{timeout:10,after:1800});
 await see('owner',['اهلا بك كيف اخدمك'],'ردّ المالك ظهر في محادثة الدعم',15);
 await tap('owner',['🙂'],'المالك: أيقونة الرموز في الدعم',{opt:1,timeout:5,after:800});
 await tap('owner',['📎'],'المالك: أيقونة المرفق في الدعم',{opt:1,timeout:5,after:1000});
 await tap('owner',['رجوع'],'المالك يرجع',{opt:1,timeout:6,after:1500});
 await tap('customer',['الرسائل'],'العميل: «الرسائل»',{opt:1,timeout:8,after:1500});
 await tap('customer',['راسلنا','الدعم'],'العميل يفتح «راسلنا»',{timeout:15,after:2200});
 await see('customer',['اهلا بك كيف اخدمك'],'وصل العميل ردّ المالك في «راسلنا»',25);
}
async function grpCount(r,expect,c,atLeast){const o=await call(r,'flag',{});if(o.error) fail(r,c,o);if(atLeast?o.n<expect:o.n!==expect) fail(r,c+' — فُتح قروب الطلب '+o.n+' مرة والمتوقع '+expect,{error:'قروب الطلب فُتح خارج المشكلة'});}
async function cyOpen(r,tab){
 await tap(r,[tab||'الطلبات'],'يفتح «'+(tab||'الطلبات')+'»',{opt:1,timeout:8,after:1500});
 await tap(r,['سباكة · عميل','سباكة'],r==='shop'?'المحل يدخل قروب الطلب مباشرة (قرار المالك 2026-12-29)':'يفتح الطلب الجاري: مراحله وفنيّه',{timeout:20,after:2200});
 await see(r,r==='shop'?['الفني في طريقه','الزيارة','وُجد 1 فني','مراحل الطلب']:['مراحل الطلب'],r==='shop'?'مراحل الطلب داخل القروب (قرار المالك 2026-12-29)':'ظهرت شاشة دورة الطلب بمراحلها',15);
}
async function CYCLE(){
 await call('worker','pos',{lat:21.5290,lng:39.1580});   // الفني بعيد 3 كم: يظهر خط الطريق والوقت
 await FULL(0, async()=>{
  // التتبع داخل التطبيق: خط الطريق والوقت المتوقع عند العميل والفني
  try{await see('customer',['دقيقة · '],'العميل يرى على خريطته الوقت المتوقع لوصول الفني (من الطريق الحقيقي)',25)}catch(e){const dd=await call('customer','diag',{});throw new Error(e.message+' | تشخيص: '+JSON.stringify(dd).slice(0,900))}
  //'العميل يرى على خريطته الوقت المتوقع لوصول الفني (من الطريق الحقيقي)',40);
  await see('worker',['دقيقة · '],'الفني يرى الوقت المتوقع إلى بيت العميل على خريطته داخل التطبيق',40,{opt:1});
  // المحل يتابع من «الطلبات»: مراحل الطلب لا القروب، ويراسل الفني على الخاص
  await cyOpen('shop');
  await see('shop',['يصل خلال'],'المحل يرى الوقت المتوقع لوصول الفني',20,{opt:1});
  await dmOpen('shop','الفني','المحل يضغط صورة الفني (مراسلة خاصة من القروب)');
  await dmSay('shop','هل أنت في الطريق؟','المحل يسأل الفني على الخاص');
  await tap('shop',['رجوع'],'يرجع من المحادثة الخاصة',{opt:1,timeout:5,after:1200});
  await tap('shop',['رجوع'],'يرجع من شاشة الطلب',{opt:1,timeout:5,after:1500});
  // الفني يردّ من «الرسائل» (خاص)، لا من القروب
  await tap('worker',['الرسائل'],'الفني يفتح «الرسائل»',{opt:1,timeout:8,after:1800});
  await tap('worker',['خاص · المحل','محل تجربة · المحل'],'الفني يفتح الخاص مع المحل',{timeout:25,after:1800});
  await see('worker',['هل أنت في الطريق'],'وصلت رسالة المحل على الخاص',20);
  await dmSay('worker','نعم في الطريق','الفني يرد على الخاص');
  await tap('worker',['رجوع'],'يرجع من الخاص',{opt:1,timeout:5,after:1200});
  await tap('worker',['الرئيسية'],'الفني يعود إلى خريطة دورته',{opt:1,timeout:6,after:1500});
  await call('worker','pos',{lat:21.5433,lng:39.1728});   // يصل الفني إلى بيت العميل
 });
 // دورة كاملة حتى التحصيل والتقييم بلا فتح قروب الطلب عند أحد
 // قرار المالك 2026-12-29: الجميع (حتى العميل) يدخلون القروب من بداية الطلب، فلا فحص «صفر» بعد الآن
 // المشكلة: المحل يصعّد، فيُفتح القروب عنده وحده وفيه التاريخ كله
 await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
 await tap('shop',['سباكة · عميل','سباكة'],'الطلب منتهٍ: يفتح قروبه مرجعاً',{timeout:20,after:2200});
 await tap('shop',['مشكلة أو تصعيد'],'(إن بقيت شاشة الدورة) المحل: «مشكلة أو تصعيد»',{opt:1,timeout:4,after:2500});   // الطلب المنتهي يفتح قروبه مباشرة كمرجع
 await see('shop',['قال العميل','الفني','عرضه'],'قروب الطلب يعرض تاريخ الطلب كله',30);
 await grpCount('shop',1,'القروب فُتح عند المحل بعد الضغط على «مشكلة»',true);
}
async function DM(){
 await common();
 // المحل ← الفني
 await cyOpen('shop');
 await dmOpen('shop','الفني','المحل يضغط صورة الفني (مراسلة خاصة من القروب)');
 await dmSay('shop','هل معك قطع','المحل يكتب للفني على الخاص');
 await see('shop',['هل معك قطع'],'ظهرت رسالة المحل في محادثتهما الخاصة',20);
 // الفني يرى ويردّ
 await cyOpen('worker');
 await tap('worker',['مراسلة خاصة · المحل'],'الفني يراسل المحل على الخاص من شاشة الطلب',{timeout:15,after:1800});
 await see('worker',['هل معك قطع'],'الفني يرى رسالة المحل الخاصة',30);
 await dmSay('worker','نعم معي','الفني يرد على المحل');
 await see('worker',['نعم معي'],'ردّ الفني ظهر عنده',20);
 // المحل يرى الرد
 await see('shop',['نعم معي'],'المحل يرى ردّ الفني بلا إعادة فتح',30);
 // العميل ← الفني (محادثة أخرى منفصلة)
 await tap('customer',['سجل الطلب والمحادثة'],'العميل يفتح قروب الطلب من الخريطة',{timeout:20,after:2500});
 await dmOpen('customer','الفني','العميل يضغط صورة الفني');
 await dmSay('customer','كم تبقى','العميل يكتب للفني على الخاص');
 await see('customer',['كم تبقى'],'ظهرت رسالة العميل في محادثته الخاصة مع الفني',20);
 // المسار الحقيقي الثاني (بلاغ المالك): من تبويب «الرسائل» لا من القروب. المحادثة الخاصة تظهر كصف، تُفتح، وتُرسل فعلاً
 await dmBack('shop');
 await tap('shop',['الرسائل'],'المحل يفتح تبويب «الرسائل»',{timeout:15,after:2200});
 await tap('shop',['خاص · الفني','فني تجربة · فني'],'يظهر صف المحادثة الخاصة مع الفني: يفتحها',{timeout:30,after:2000});
 await see('shop',['نعم معي'],'تظهر محادثتهما السابقة كاملة من تبويب الرسائل',20);
 await dmSay('shop','تمام اتفقنا','المحل يرد من تبويب الرسائل');
 await see('shop',['تمام اتفقنا'],'ظهرت رسالته في المحادثة',20);
 await dmBack('worker');
 await tap('worker',['الرسائل'],'الفني يفتح تبويب «الرسائل»',{timeout:15,after:2200});
 await tap('worker',['خاص · المحل','محل تجربة · المحل'],'يفتح محادثة المحل الخاصة من الصف',{timeout:40,after:2000});
 await see('worker',['تمام اتفقنا'],'الفني يرى رسالة المحل التي أُرسلت من تبويب الرسائل',40);
 // الخصوصية: العميل لا يرى رسالة المحل والفني
 N++;KIND='see';cap('customer','العميل لا يرى «هل معك قطع» — خاصة بين المحل والفني فقط');await sleep(4000);
 const gone=await call('customer','find',{texts:['هل معك قطع'],timeout:3});
 if(!gone.error) fail('customer','الخصوصية: العميل رأى رسالة ليست له',{error:'ظهرت'});
}

// إكمال الملف الشخصي بالرفع الحقيقي (صورة جوال كبيرة تُضغط ثم تُرفع): صورة ثم هوية ثم سيارة. ثم تحقق قاعدة البيانات والقرص
async function PROFILE(r,carTxt,plateTxt){
 await tap(r,['ملفي'],'«'+NAME[r]+'»: يفتح «ملفي»',{opt:1,timeout:10,after:1500});
 await tap(r,['ملفي الشخصي'],'«ملفي الشخصي»',{opt:1,timeout:10,after:1800});
 await tap(r,['الصورة والمعرض والسيارة والهوية'],'«ملفي الشخصي» (الصورة والمعرض والسيارة والهوية)',{opt:1,timeout:6,after:1800});
 await see(r,['أضف صورتك'],'الخطوة الناقصة بنقطة حمراء: «أضف صورتك»',15);
 await tap(r,['أضف صورتك'],'يرفع صورة جواله الكبيرة (تُضغط ثم تُرفع)',{timeout:10,file:1,big:1,after:6000});
 { let ok=0; for(let i=0;i<80&&!ok;i++){ const u=await (await fetch(location.pathname.replace(/\\/$/,'')+'/uploads?role='+r)).json(); ok=((u.uploads||[]).some(x=>x.kind==='photo'&&x.onDisk))?1:0; if(!ok) await sleep(1000);} if(!ok) fail(r,'الصورة لم تصل الخادم',{error:'تحقق قاعدة البيانات'}); }
 N++;KIND='see';cap(r,'الصورة رُفعت: الحجم والمدة ظاهران');await sleep(2000);
 await tap(r,['ارفع صورة هويتك'],'يرفع صورة هويته',{timeout:15,file:1,big:1,after:6000});
 await see(r,['تنتظر الاعتماد'],'الهوية أُرسلت وتنتظر الاعتماد (خاصة)',40);
 await tap(r,['نوع السيارة'],'خانة نوع السيارة',{timeout:15,after:600});
 await type(r,carTxt||'هيلكس','يكتب نوع السيارة');
 await tap(r,['رقم اللوحة'],'خانة اللوحة',{timeout:8,after:600});
 await type(r,plateTxt||'1234','يكتب اللوحة');
 await tap(r,['احفظ وأرفق صورة السيارة'],'يحفظ ويرفع صورة سيارته',{timeout:10,file:1,big:1,after:6000});
 await see(r,[carTxt||'هيلكس'],'بيانات السيارة ظهرت في ملفه',40);
 N++;KIND='see';cap(r,'ملف مكتمل: صورة وهوية وسيارة');await sleep(2000);
 const U=location.pathname.replace(/\\/$/,'');
 const j=await (await fetch(U+'/uploads?role='+({area:'area',shop:'shop',worker:'worker',customer:'customer'}[r]||r))).json();
 const ks=(j.uploads||[]).map(x=>x.kind+':'+x.bytes+'/'+x.onDisk);log({uploads:ks,vehicle:j.vehicle,idStatus:j.idStatus});
 for(const k of ['photo','id','vehicle']){const x=(j.uploads||[]).find(y=>y.kind===k);
  if(!x||!(x.bytes>20000)||x.onDisk!==x.bytes) fail(r,'لم يُحفظ رفع «'+k+'» فعلاً في الخادم أو حجمه غير معقول: '+ks.join(' ، '),{error:'تحقق قاعدة البيانات'});}
 if(!j.vehicle||!j.photo||!j.idStatus) fail(r,'بيانات الملف ناقصة في القاعدة: '+JSON.stringify(j),{error:'تحقق قاعدة البيانات'});
}
async function MKINV(by,type,phone,name){const U=location.pathname.replace(/\\/$/,'');const j=await (await fetch(U+'/mkinv?by='+by+'&type='+type+'&phone='+phone+'&name='+encodeURIComponent(name),{method:'POST'})).json();if(!j.ok) fail('owner','تعذّر تجهيز الدعوة: '+JSON.stringify(j),{error:'تجهيز'});}
// مراحل الدعوة على بطاقة الحملة: الرسالة ← فيديو التعريف بالتطبيق ← (يسجّل) ← فيديو المهام
async function STAGES(r,who){
 await see(r,['لم تراسله بعد'],'بطاقة الحملة: «لم تراسله بعد»',20);
 await tap(r,['أرسل الرسالة'],'المرحلة ١: «أرسل الرسالة»',{timeout:10,after:1200});
 await see(r,['هل أرسلتها'],'يسأل «نعم» داخل الصفحة',10);
 await tap(r,['^نعم'],'يؤكد أنه أرسلها',{timeout:6,after:2500});
 await see(r,['وصلته الرسالة ولم يصله فيديو'],'البطاقة: وصلته الرسالة ولم يصله فيديو التعريف',20);
 N++;KIND='see';cap(r,'المرحلة ١ تمّت: وصلته الرسالة');await sleep(2000);
 await tap(r,['أرسل الفيديو'],'المرحلة ٢: «أرسل الفيديو» (فيديو التعريف بالتطبيق)',{timeout:10,after:1200});
 await tap(r,['^نعم'],'يؤكد',{timeout:6,after:2500});
 await see(r,['وصلته الدعوة والفيديو ولم يسجّل'],'البطاقة: وصلته الدعوة ولم يسجّل بعد',20);
 N++;KIND='see';cap(r,'المرحلة ٢ تمّت: وصله الفيديو وينتظر تسجيله');await sleep(2500);
}
async function TASKS(r){
 {const U=location.pathname.replace(/\\/$/,'');log({invs:await (await fetch(U+'/invs')).json()})}
 await tap(r,['الرسائل'],'يغيّر التبويب لتحديث البيانات',{opt:1,timeout:6,after:1200});
 await tap(r,['فريقي'],'يعود إلى «فريقي»',{opt:1,timeout:10,after:2500});
 await tap(r,['الحملة'],'«الحملة»',{opt:1,timeout:6,after:2000});
 await see(r,['سجّل ولم تُرسل له المهام'],'البطاقة: سجّل ولم تُرسل له المهام',25);
 N++;KIND='see';cap(r,'بطاقة الحملة: سجّل ولم تُرسل له المهام');await sleep(2000);
 await tap(r,['أرسل فيديو المهام'],'المرحلة ٣: «أرسل فيديو المهام»',{timeout:10,after:1200});
 await tap(r,['^نعم'],'يؤكد',{timeout:6,after:2500});
 await see(r,['سجّل ولم يفعّل'],'البطاقة: سجّل ولم يفعّل (ملفه ناقص)',25);
 N++;KIND='see';cap(r,'بطاقة الحملة: سجّل ولم يفعّل، وتبيّن ما ينقصه');await sleep(2500);
}

async function GOPEN(r,task){
 await tap(r,['إنهاء'],'ينهي المرشد السابق',{opt:1,timeout:4,after:800});
 await tap(r,['رجوع'],'يرجع من الصفحة المفتوحة',{opt:1,timeout:4,after:900});
 await tap(r,['مرشدك'],'يضغط أيقونة المرشد (الشخصية) في الأعلى',{timeout:45,after:1200});
 await see(r,['الإصبع يريك'],'قائمة مرشدك: «الإصبع يريك أين تضغط وصوت يشرح. أنت من يضغط»',10);
 await tap(r,[task],'يختار المهمة «'+task+'»',{timeout:8,after:1800});
}
async function GS(r,say){ await sleep(2200); N++;KIND='see';cap(r,'الإصبع يشير ويقول: «'+say+'»'); await sleep(1800); }
const SC={
 msgtab:MSGTAB, dm:DM, tour:TOUR, cycle:CYCLE, buttons:BUTTONS,
 complaint:async()=>{
  await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» داخل قروب الطلب',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل داخل قروب الطلب: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب: «العمل غير مكتمل أو عاد الخلل»',{after:2500});
  await sleep(3000);
  await tap('shop',['شكوى مفتوحة','سباكة · عميل'],'المحل يفتح الطلب الذي عليه الشكوى من قائمته',{after:2500,timeout:40});
  await tap('shop',['اختر الحل','خيارات أخرى'],'يفتح الحلول داخل الطلب',{opt:1,timeout:20,after:1500});
  await see('shop',['إصلاح مجاني'],'البلاغ يصل المحل داخل الطلب بمهلة 4 ساعات',60);
  await tap('shop',['إصلاح مجاني'],'صاحب المحل يقرّر: فنيه يصلح مجاناً',{after:2500});
  N++;KIND='see';cap('worker','الفني يرى مهمة الإصلاح المجاني');await sleep(5000);
  N++;KIND='see';cap('customer','العميل يرى أن بلاغه قيد المعالجة');await sleep(5000);
  await sleep(3000);
  await sleep(6000)},
 warranty:async()=>{
  await WARR();
  await see('customer',['انحلت'],'العميل يرى في قروب الطلب طلب موافقته على العمل',25);
  await tap('customer',['انحلت'],'العميل يوافق على العمل: «انحلت»',{after:1500});
  await tap('customer',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await sleep(4000);
  // قروب الطلب مرجعٌ لكل الأطراف: كل أحداث الطلب من بدايته إلى موافقة العميل على الضمان
  for(const r of ['shop','area','owner']){
   await tap(r,['رجوع'],'يرجع للقائمة',{opt:1,timeout:3,after:800});
   await tap(r,['الطلبات'],'«'+r+'»: يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
   await tap(r,['عميل · '],'«'+r+'»: قسم «عميل»',{opt:1,timeout:6,after:1500});
   await tap(r,['سباكة · عميل','سباكة'],'«'+r+'»: يفتح قروب الطلب من قائمته',{timeout:20,after:3000});
   await see(r,['زيارة الضمان','زيارة ثانية','انحلت'],'«'+r+'»: في قروب الطلب أحداث الضمان',25);
   N++;KIND='see';cap(r,'قروب الطلب عند «'+r+'»: آخر الأحداث');await sleep(1500);
   await call(r,'reveal',{text:'أكّد العميل أنه بالانتظار'});await sleep(1200);
   N++;KIND='see';cap(r,'قروب الطلب عند «'+r+'»: موعد الضمان وتأكيد العميل أنه بالانتظار');await sleep(1500);
   await call(r,'reveal',{text:'السباكة تسرب من جديد'});await sleep(1200);
   N++;KIND='see';cap(r,'قروب الطلب عند «'+r+'»: شكوى العميل بقلمه');await sleep(1500);
   await tap(r,['رجوع'],'يرجع',{opt:1,timeout:3,after:800});
  }},
 revisit:async()=>{
  await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» داخل قروب الطلب',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب: «العمل غير مكتمل»',{after:2500});
  await sleep(3000);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('shop',['عليك الدور','صاحب الدور','شكوى مفتوحة'],'شكوى العميل ظهرت قروباً عليه دوره',40);
  await tap('shop',['شكوى عميل','شكوى مفتوحة','سباكة · عميل'],'يفتح قروب الشكوى',{after:2500});
  await tap('shop',['خيارات أخرى'],'المحل يفتح «خيارات أخرى» (باقي الحلول خلفه)',{opt:1,timeout:5,after:900});
  await tap('shop',['خيارات أخرى'],'المحل يفتح المستوى التالي من «خيارات أخرى» إن وُجد',{opt:1,timeout:3,after:900});
  await see('shop',['اقترح على العميل مواعيد'],'صندوق قراره فيه «اقترح مواعيد» بالتنسيق مع الفني',20);
  await tap('shop',['اقترح على العميل مواعيد'],'المحل يقترح على العميل عدة مواعيد',{after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await gone('shop',['اقترح على العميل مواعيد'],'اختفت أزرار القرار بعد القرار',12000);
  N++;KIND='see';cap('worker','الفني يصله موعد الزيارة الأخرى ويعود بلا كلفة');await sleep(3500);
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي»',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'يفتح قروب طلبه',{timeout:20,after:2500});
  await see('customer',['أختار الموعد'],'يرى في قروب طلبه مواعيد المحل ليختار منها',25);
  await sleep(3500)},
 comp:async()=>{
  await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» داخل قروب الطلب',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب: «العمل غير مكتمل»',{after:2500});
  await sleep(3000);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await tap('shop',['شكوى عميل','شكوى مفتوحة','سباكة · عميل'],'يفتح قروب الشكوى',{after:2500});
  await tap('shop',['خيارات أخرى'],'المحل يفتح «خيارات أخرى» (باقي الحلول خلفه)',{opt:1,timeout:5,after:900});
  await tap('shop',['خيارات أخرى'],'المحل يفتح المستوى التالي من «خيارات أخرى» إن وُجد',{opt:1,timeout:3,after:900});
  await see('shop',['تعويض العميل من حصتك','عوّضه نصف المبلغ'],'صندوق قراره فيه التعويض من حصته',20);
  await tap('shop',['تعويض العميل من حصتك','عوّضه نصف المبلغ'],'المحل يقرّر: تعويض نصف المبلغ',{after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await gone('shop',['تعويض العميل من حصتك','عوّضه نصف المبلغ'],'اختفت أزرار القرار بعد القرار',12000);
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي»',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'يفتح قروب طلبه',{timeout:20,after:2500});
  await see('customer',['شكوى على هذا الطلب'],'يرى في قروب طلبه أن المحل قرّر تعويضه',25);
  await tap('owner',['المالية'],'المالك يفتح «المالية»',{opt:1,timeout:6,after:1800});
  await see('owner',['حوّلته، صُرف'],'المالك يرى مهمة صرف التعويض',40);
  await tap('owner',['حوّلته، صُرف'],'المالك: «حوّلته، صُرف» بعد أن حوّل المبلغ للعميل',{after:1500});
  await tap('owner',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await gone('owner',['حوّلته، صُرف'],'اختفى التعويض من قائمة المنتظرين: سُجّل صرفه',20);
  await sleep(4000);N++;KIND='see';cap('customer','العميل: يصله أن تعويضه صُرف');
  await sleep(3500)},
 hire:async()=>{
  await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{after:1800});
  await invite2('shop','فني');
  await newcomer()},
 teamcards:async()=>{
  await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» داخل قروب الطلب',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب: «العمل غير مكتمل»',{after:2500});
  await sleep(3000);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('shop',['عليك الدور','صاحب الدور','شكوى مفتوحة'],'شكوى العميل ظهرت قروباً عليه دوره',40);
  await tap('shop',['شكوى عميل','شكوى مفتوحة','سباكة · عميل'],'يفتح قروب الشكوى',{after:2500});
  await see('shop',['شكوى على هذا الطلب','فتح العميل البلاغ','ملخص المشكلة'],'يرى الشكوى مكتوبة في القروب (قرار المالك: يراها المحل والمشرف والمالك)',20);
  await tap('shop',['خيارات أخرى'],'المحل يفتح «خيارات أخرى» (باقي الحلول خلفه)',{opt:1,timeout:5,after:900});
  await tap('shop',['خيارات أخرى'],'المحل يفتح المستوى التالي من «خيارات أخرى» إن وُجد',{opt:1,timeout:3,after:900});
  await see('shop',['إصلاح مجاني','يصلح مجاناً'],'صندوق قراره فيه أزرار الحل',10);
  N++;KIND='see';cap('shop','المحل: قروب الشكوى بملخصه وصندوق قراره');await sleep(2500);
  await tap('shop',['إصلاح مجاني','يصلح مجاناً'],'المحل يضغط «فنيه يصلح مجاناً»',{after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await gone('shop',['إصلاح مجاني','يصلح مجاناً'],'اختفت أزرار القرار بعد القرار',12000)},
 escalate:async()=>{
  await fetch(location.pathname.replace(/\\/$/,'')+'/areaturn',{method:'POST'});
  await WARR();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» في قروب الطلب',{opt:1,timeout:6,after:700});
  await tap('customer',['ما انحلت'],'العميل: بعد الزيارة الثانية المشكلة ما زالت: «ما انحلت»',{timeout:30,after:1800});
  await tap('customer',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await sleep(3000);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
  await tap('shop',['عميل · '],'قسم «عميل»',{opt:1,timeout:6,after:1500});
  await tap('shop',['سباكة'],'المحل يفتح قروب الطلب: صفه أحمر (شكوى مفتوحة)',{timeout:25,after:2500});
  await tap('shop',['اختر الحل','خيارات أخرى'],'يفتح الحلول داخل القروب',{opt:1,timeout:20,after:1500});
  await see('shop',['لا فني متاح'],'«فني بديل» معطّل: العميل لا يريد الفني نفسه ولا فني آخر عند المحل',30);
  N++;KIND='see';cap('shop','المحل: لا فني بديل، فيحتاج التوظيف');await sleep(3000);
  await dmBack('shop');
  await tap('shop',['خيارات أخرى'],'المحل في القروب: «خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('shop',['وظّف فنياً'],'«وظّف فنياً لهذا الطلب»: يفتح «فريقي» جاهزاً',{timeout:15,after:1800});
  await see('shop',['حملة توظيف لهذا الطلب'],'الحملة جاهزة على الطلب',20);
  N++;KIND='see';cap('shop','حملة المحل جاهزة على تخصص الطلب وحيّه، وليس عنده قائمة: يكتب أرقامه');await sleep(2000);
  await invite2('shop','فني','0500000011');
  await invite2('shop','فني','0500000012');
  N++;KIND='see';cap('shop','المحل وظّف فنيين: دعوتان أُرسلتا ولم ينضم أحد');await sleep(3000);
  await fetch(location.pathname.replace(/\\/$/,'')+'/overdue',{method:'POST'});await sleep(8000);
  await tap('area',['الطلبات'],'المشرف يفتح «الطلبات»: انتهت مهلة المحل فوصله الطلب',{opt:1,timeout:8,after:1500});
  await tap('area',['عميل · '],'قسم «عميل»',{opt:1,timeout:6,after:1500});
  await tap('area',['سباكة'],'المشرف يفتح قروب الطلب',{timeout:25,after:2500});
  N++;KIND='see';cap('area','المشرف: القروب وصله بعد أن عجز المحل');await sleep(3000);
  await dmBack('area');
  await tap('area',['خيارات أخرى'],'المشرف في القروب: «خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('area',['وظّف محلاً'],'«وظّف محلاً لهذا الطلب»: يفتح «فريقي» جاهزاً',{timeout:15,after:2500});
  await see('area',['حملة توظيف لهذا الطلب'],'الحملة جاهزة على الطلب',20);
  N++;KIND='see';cap('area','حملة المشرف جاهزة على تخصص الطلب وحيّه مع مرشّحي الحي من خرائط Google');await sleep(2500);
  await invite2('area','محل','0500000021');
  await invite2('area','محل','0500000022');
  N++;KIND='see';cap('area','المشرف وظّف محلين: دعوتان ولم ينضم أحد');await sleep(3000);
  await fetch(location.pathname.replace(/\\/$/,'')+'/overdue',{method:'POST'});await sleep(8000);
  await tap('owner',['الطلبات'],'المالك يفتح «الطلبات»: انتهت مهلة المشرف فوصله الطلب',{opt:1,timeout:8,after:1500});
  await tap('owner',['عميل · '],'قسم «عميل»',{opt:1,timeout:6,after:1500});
  await tap('owner',['سباكة'],'المالك يفتح قروب الطلب',{timeout:25,after:2500});
  N++;KIND='see';cap('owner','المالك: القروب وصله بعد أن عجز المشرف');await sleep(2500);
  await tap('owner',['خيارات أخرى'],'المالك في القروب: «خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('owner',['وظّف مشرفاً'],'«وظّف مشرفاً من محلات الحي»: يفتح «فريقي» جاهزاً',{timeout:15,after:2500});
  await see('owner',['حملة توظيف لهذا الطلب'],'حملة المالك جاهزة على الطلب',20);
  N++;KIND='see';cap('owner','حملة المالك جاهزة على تخصص الطلب وحيّه: يوظّف مشرفاً من محلات الحي');await sleep(2500);
  // ── المالك يوظّف مشرفاً جديداً من محلات الحي، فينضم، فيُحال إليه الطلب
  await invite2('owner','مشرف','0500000031');
  await JOINAS('0000031','area','area');
  N++;KIND='see';cap('area','انضم المشرف الجديد: جوال المشرف صار هو');
  await OPENGRP('owner','المالك يعود إلى قروب الطلب');
  await tap('owner',['أحِل الطلب إلى المشرف'],'«أحِل الطلب إلى المشرف الجديد»: القرار من داخل القروب',{opt:1,timeout:20,after:900});
  await tap('owner',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await OPENGRP('area','المشرف الجديد يفتح قروب الطلب بعد الإحالة');
  N++;KIND='see';cap('area','المشرف الجديد: الطلب وصله من المالك');await sleep(2500);
  // ── المشرف الجديد يوظّف محلاً من قائمة الحي، فينضم، فيُحال إليه الطلب
  await tap('area',['خيارات أخرى'],'المشرف الجديد: «خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('area',['وظّف محلاً'],'«وظّف محلاً لهذا الطلب»',{timeout:15,after:2500});
  await invite2('area','محل','0500000041');
  await JOINAS('0000041','shop','shop');
  N++;KIND='see';cap('shop','انضم المحل الجديد: جوال المحل صار هو');
  await OPENGRP('area','المشرف الجديد يعود إلى القروب');
  await tap('area',['أحِل الطلب إلى المحل'],'«أحِل الطلب إلى المحل الجديد»',{opt:1,timeout:20,after:900});
  await tap('area',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  // ── المحل الجديد يوظّف فنياً، فينضم، ويرسله بديلاً
  await OPENGRP('shop','المحل الجديد يفتح قروب الطلب بعد الإحالة');
  await tap('shop',['خيارات أخرى'],'المحل الجديد: «خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('shop',['وظّف فنياً'],'«وظّف فنياً لهذا الطلب»',{timeout:15,after:1800});
  await invite2('shop','فني','0500000051');
  await JOINAS('0000051','worker','worker');
  N++;KIND='see';cap('worker','انضم الفني الجديد: جوال الفني صار هو');
  await OPENGRP('shop','المحل الجديد يعود إلى القروب');
  await tap('shop',['اختر الحل','خيارات أخرى'],'يفتح الحلول',{opt:1,timeout:20,after:1500});
  await tap('shop',['أرسل فنياً بديلاً'],'«أرسل فنياً بديلاً»: الفني الجديد صار متاحاً',{timeout:20,after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{opt:1,timeout:6,after:2500});
  await sleep(12000);
  await W(['أنا في الطريق'],'الفني الجديد: احتياط الطريق',{opt:1,timeout:30});
  await W(['وصلت'],'الفني الجديد: احتياط الوصول',{opt:1,timeout:30});
  await W(['بدأت الإصلاح'],'الفني الجديد: «بدأت الإصلاح» (زيارة ضمان)',{opt:1,timeout:40});
  await W(['أنجزت العمل','صوّر بعد العمل','صوّر وأنهِ'],'الفني الجديد: «أنجزت العمل»',{opt:1,timeout:40,file:1,after:3500});
  await tap('worker',['صوّر'],'الفني الجديد يصوّر بعد العمل',{file:1,after:2500,opt:1,timeout:4});
  await tap('worker',['أرسل التقرير وأنجزت'],'الفني الجديد يرسل التقرير ويُنهي العمل',{opt:1,timeout:10});
  await sleep(8000);
  N++;KIND='see';cap('shop','المحل الجديد: الفني الجديد استلم الزيارة');
  N++;KIND='see';cap('worker','الفني الجديد استلم الطلب');await sleep(3000)},
 hirejoin:async()=>{
  await WARR();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى» في قروب الطلب',{opt:1,timeout:6,after:700});
  await tap('customer',['ما انحلت'],'العميل: «ما انحلت»',{timeout:30,after:1800});
  await tap('customer',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await sleep(3000);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
  await tap('shop',['عميل · '],'قسم «عميل»',{opt:1,timeout:6,after:1500});
  await tap('shop',['سباكة'],'المحل يفتح قروب الطلب',{timeout:25,after:2500});
  await tap('shop',['خيارات أخرى'],'«خيارات أخرى»',{opt:1,timeout:8,after:700});
  await tap('shop',['وظّف فنياً'],'«وظّف فنياً لهذا الطلب»',{timeout:15,after:1800});
  await see('shop',['حملة توظيف لهذا الطلب'],'الحملة جاهزة',20);
  await invite2('shop','فني','0500000011');
  await fetch(location.pathname.replace(/\\/$/,'')+'/join?phone=0000011&role=worker',{method:'POST'});
  cap('worker','انضم المدعو: جوال الفني صار الفني الجديد');
  await call('worker','go',{url:ORIG('worker')+'/lab5/'+SEC+'/worker'});await sleep(9000);
  N++;KIND='see';cap('worker','الفني الجديد دخل بحسابه ضمن فريق المحل');
  await dmBack('shop');await sleep(1500);
  await tap('shop',['الطلبات'],'المحل يعود إلى «الطلبات»',{opt:1,timeout:8,after:1200});
  await tap('shop',['سباكة'],'يفتح قروب الطلب',{timeout:25,after:2500});
  await tap('shop',['اختر الحل','خيارات أخرى'],'يفتح الحلول',{opt:1,timeout:20,after:1500});
  await tap('shop',['أرسل فنياً بديلاً'],'«فني بديل» صار متاحاً بعد انضمام الفني الجديد',{timeout:20,after:1500});
  await tap('shop',['نعم'],'يؤكد بـ«نعم»',{opt:1,timeout:6,after:2500});
  N++;KIND='see';cap('shop','فني بديل متاح بعد انضمام المدعو');await sleep(2500)},
 recruit1:async()=>{
  // المالك: الحملة ← يدعو مشرفاً
  await tap('owner',['فريقي'],'المالك يفتح «فريقي» ثم «الحملة»',{opt:1,timeout:10,after:1800});
  await tap('owner',['الحملة'],'«الحملة»',{opt:1,timeout:6,after:1500});
  await tap('owner',['+ ادعُ شخصاً آخر'],'«+ ادعُ شخصاً آخر»',{opt:1,timeout:5,after:900});
  await see('owner',['من تدعو؟'],'المالك يختار نوع المدعو',10);
  await tap('owner',['الاسم'],'يضغط خانة الاسم',{after:500});
  await type('owner','فلان مشرف (تجربة)','يكتب اسم المشرف');
  await tap('owner',['05xxxxxxxx','الجوال 05'],'يضغط خانة الجوال',{after:500});
  await type('owner','0500000061','يكتب جواله');
  await tap('owner',['أضِف','أضف'],'«أضِف»: تُنشأ الدعوة برابطه الشخصي',{after:2500});
  await STAGES('owner','المشرف');
  // المشرف يسجّل بالرابط
  await JOINAS('0000061','area','area');
  N++;KIND='see';cap('area','المشرف فتح رابطه وسجّل (دخول Google يُحاكى في المختبر)');await sleep(2500);
  await TASKS('owner');
  // المشرف: ملف كامل برفع حقيقي
  await PROFILE('area','هيلكس','1234');
  await see('area',['مشرف منطقة'],'دوره في ملفه «مشرف منطقة» لا «عميل»',10);
  // المالك يرى المشرف في شجرته
  await tap('owner',['فريقي'],'المالك يفتح «فريقي»',{opt:1,timeout:10,after:2000});
  await tap('owner',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await see('owner',['فلان مشرف'],'المشرف في شجرة المالك',20);
  N++;KIND='see';cap('owner','شجرة المالك: المشرف الجديد');await sleep(2500);
  // المشرف يبني فريقه: يدعو محلاً بمراحله
  await tap('area',['فريقي'],'المشرف يفتح «فريقي» ثم «الحملة»',{opt:1,timeout:10,after:1800});
  await tap('area',['الحملة'],'«الحملة»',{opt:1,timeout:6,after:1500});
  await tap('area',['+ ادعُ شخصاً آخر'],'«+ ادعُ شخصاً آخر»',{opt:1,timeout:5,after:900});
  await tap('area',['الاسم'],'خانة الاسم',{after:500});
  await type('area','فلان محل (تجربة)','يكتب اسم المحل');
  await tap('area',['05xxxxxxxx','الجوال 05'],'خانة الجوال',{after:500});
  await type('area','0500000062','يكتب جواله');
  await tap('area',['أضِف','أضف'],'«أضِف»',{after:2500});
  await STAGES('area','المحل');
  await JOINAS('0000062','shop','shop');
  N++;KIND='see';cap('shop','المحل فتح رابطه وسجّل');await sleep(2500);
  await TASKS('area');
  await PROFILE('shop','دينا','5678');
  // المحل يرى مديره، والمشرف والمالك يريانه في الشجرة
  await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{opt:1,timeout:10,after:2500});
  await see('shop',['من يديرني'],'ملف المحل: «من يديرني» بدائرة المشرف',20);
  await see('shop',['مشرف الحي'],'مديره المشرف ظاهر',10);
  N++;KIND='see';cap('shop','المحل يرى مديره');await sleep(2500);
  await tap('area',['شجرة فريقي'],'المشرف يفتح «شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await see('area',['فلان محل'],'المحل في شجرة المشرف',20);
  N++;KIND='see';cap('area','شجرة المشرف: المحل تحته');await sleep(2500);
  await tap('owner',['رجوع'],'يغلق ملف المشرف المفتوح',{opt:1,timeout:5,after:1200});
  await tap('owner',['فريقي'],'المالك يفتح «فريقي»',{opt:1,timeout:10,after:2000});
  await tap('owner',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:8,after:2500});
  {const U=location.pathname.replace(/\\/$/,'');const T=await (await fetch(U+'/tree?role=owner')).json();if(!T.ok||!T.rows.some(x=>/shop:فلان محل/.test(x))) fail('owner','شجرة المالك من الخادم لا تضم المحل: '+JSON.stringify(T),{error:'تحقق الشجرة'})}
  await tap('owner',['فلان مشرف'],'المالك يفتح صفحة المشرف',{timeout:10,after:1800});
  await see('owner',['فلان محل'],'المحل ظاهر تحت المشرف في فريقه من شجرة المالك',15);
  N++;KIND='see';cap('owner','صفحة المشرف عند المالك: المحل في فريقه');await sleep(3000)},
 recruit2:async()=>{
  // تجهيز ما أثبته السيناريو ١ (المشرف والمحل منضمّان) بالمسار الحقيقي نفسه: دعوة network.add ثم الانضمام. لا واجهة.
  await MKINV('owner','supervisor','0500000061','فلان مشرف (تجربة)'); await JOINAS('0000061','area','area');
  await MKINV('sup','shop','0500000062','فلان محل (تجربة)'); await JOINAS('0000062','shop','shop');
  N++;KIND='see';cap('shop','نقطة البداية: المشرف والمحل منضمّان من السيناريو السابق');await sleep(2500);
  const U=location.pathname.replace(/\\/$/,'');
  // المحل يدعو فنياً بمراحل الدعوة
  await tap('shop',['فريقي'],'المحل يفتح «فريقي» ثم «الحملة»',{opt:1,timeout:10,after:1800});
  await tap('shop',['الحملة'],'«الحملة»',{opt:1,timeout:6,after:1500});
  await tap('shop',['+ ادعُ شخصاً آخر'],'«+ ادعُ شخصاً آخر»',{opt:1,timeout:5,after:900});
  await tap('shop',['الاسم'],'خانة الاسم',{after:500});
  await type('shop','فلان فني (تجربة)','يكتب اسم الفني');
  await tap('shop',['05xxxxxxxx','الجوال 05'],'خانة الجوال',{after:500});
  await type('shop','0500000071','يكتب جواله');
  await tap('shop',['أضِف','أضف'],'«أضِف»',{after:2500});
  await STAGES('shop','الفني');
  await JOINAS('0000071','worker','worker');
  N++;KIND='see';cap('worker','الفني فتح رابطه وسجّل');await sleep(2500);
  await TASKS('shop');
  await PROFILE('worker','كامري','9012');
  await tap('shop',['الطلبات'],'المحل يتنقل ليتحدّث',{opt:1,timeout:6,after:900});
  await tap('shop',['فريقي'],'المحل يعود إلى «فريقي»',{opt:1,timeout:10,after:1800});
  await tap('shop',['الحملة'],'«الحملة»',{opt:1,timeout:6,after:2000});
  await see('shop',['سجّل ونشط'],'بعد أن أكمل الفني ملفه وصار متصلاً: البطاقة «سجّل ونشط · متصل»',25);
  N++;KIND='see';cap('shop','بطاقة الحملة بعد اكتمال ملف الفني');await sleep(2500);
  // الفني يتصفح مديريه ويراسلهما من ملفيهما
  await tap('worker',['فريقي'],'الفني يفتح «فريقي»',{opt:1,timeout:10,after:2500});
  await see('worker',['من يديرني'],'«من يديرني»: محله ومشرفه بدوائرهما',20);
  await tap('worker',['فلان محل'],'يضغط دائرة محله فيفتح ملفه',{timeout:10,after:1800});
  await see('worker',['مراسلة خاصة'],'ملف المحل فيه «مراسلة خاصة»',15);
  N++;KIND='see';cap('worker','ملف مدير الفني (المحل)');await sleep(2000);
  await tap('worker',['مراسلة خاصة'],'يراسل محله من ملفه',{timeout:10,after:1500});
  await tap('worker',['اكتب رسالة'],'خانة الرسالة',{timeout:8,after:500});
  await type('worker','مرحبا','يكتب رسالة');
  await tap('worker',['إرسال خاص'],'يرسل',{timeout:8,after:1500});
  await see('worker',['مرحبا'],'الرسالة ظهرت',15);
  await tap('worker',['رجوع'],'يرجع من المحادثة',{timeout:6,after:1000});
  await tap('worker',['رجوع'],'يرجع من ملف محله',{opt:1,timeout:6,after:1000});
  await tap('worker',['فلان مشرف'],'يضغط دائرة مشرفه فيفتح ملفه',{timeout:10,after:1800});
  N++;KIND='see';cap('worker','ملف المشرف عند الفني');await sleep(2000);
  await tap('worker',['مراسلة خاصة'],'يراسل مشرفه من ملفه',{timeout:10,after:1500});
  await tap('worker',['اكتب رسالة'],'خانة الرسالة',{timeout:8,after:500});
  await type('worker','حاضر','يكتب رسالة');
  await tap('worker',['إرسال خاص'],'يرسل',{timeout:8,after:1500});
  await tap('worker',['رجوع'],'يرجع من المحادثة',{timeout:6,after:1000});
  await tap('worker',['رجوع'],'يرجع من ملف مشرفه',{opt:1,timeout:6,after:1000});
  let t1=await (await fetch(U+'/teamstate?role=worker')).json(); log({thread:t1.msgs});
  if(!t1.msgs.some(x=>/مرحبا/.test(x))||!t1.msgs.some(x=>/حاضر/.test(x))) fail('worker','رسائل الفني لمديريه لم تُحفظ: '+t1.msgs.join(' | '),{error:'تحقق قاعدة البيانات'});
  // الفني يدعو زميله ويبني فريقه
  await tap('worker',['الحملة'],'«الحملة»',{opt:1,timeout:6,after:1500});
  await tap('worker',['+ ادعُ شخصاً آخر'],'«+ ادعُ شخصاً آخر»',{opt:1,timeout:5,after:900});
  await tap('worker',['الاسم'],'خانة الاسم',{after:500});
  await type('worker','فلان زميل (تجربة)','يكتب اسم زميله');
  await tap('worker',['05xxxxxxxx','الجوال 05'],'خانة الجوال',{after:500});
  await type('worker','0500000072','يكتب جواله');
  await tap('worker',['أضِف','أضف'],'«أضِف»',{after:2500});
  await STAGES('worker','الزميل');
  await JOINAS('0000072','customer','customer');
  N++;KIND='see';cap('customer','الزميل فتح رابطه وسجّل (جوال العميل صار الزميل في هذا السيناريو)');await sleep(2500);
  await TASKS('worker');
  const t2=await (await fetch(U+'/teamstate?role=customer')).json();
  if(!t2.ok||t2.recruitedBy!==t1.workerId) fail('worker','الزميل لم يُربط بمن دعاه: '+JSON.stringify(t2),{error:'تحقق قاعدة البيانات'});
  // الشجرة: المحل يرى فنيَّيه، والمشرف والمالك أيضاً
  await tap('shop',['الطلبات'],'يتنقل في الشريط السفلي ليتحدّث',{opt:1,timeout:6,after:900});
  await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{opt:1,timeout:10,after:1800});
  await tap('shop',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await see('shop',['فلان فني'],'الفني الأول في شجرة المحل',20);
  await see('shop',['فلان زميل'],'الزميل في شجرة المحل',20);
  N++;KIND='see';cap('shop','شجرة المحل: الفني وزميله');await sleep(2500);
  await tap('area',['الطلبات'],'يتنقل في الشريط السفلي ليتحدّث',{opt:1,timeout:6,after:900});
  await tap('area',['فريقي'],'المشرف يفتح «فريقي» (فيه الدعوات وشجرة فريقي)',{opt:1,timeout:10,after:1800});
  await tap('area',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await see('area',['فلان زميل'],'الزميل في شجرة المشرف تحت محله',20);
  await tap('owner',['الطلبات'],'يتنقل في الشريط السفلي ليتحدّث',{opt:1,timeout:6,after:900});
  await tap('owner',['فريقي'],'المالك يفتح «فريقي»',{opt:1,timeout:10,after:1800});
  await tap('owner',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  {const U=location.pathname.replace(/\\/$/,'');const T=await (await fetch(U+'/tree?role=owner')).json();if(!T.ok||!T.rows.some(x=>/shop:فلان محل/.test(x))) fail('owner','شجرة المالك من الخادم لا تضم المحل: '+JSON.stringify(T),{error:'تحقق الشجرة'})}
  await tap('owner',['فلان مشرف'],'المالك يفتح صفحة المشرف',{timeout:10,after:1800});
  await see('owner',['فلان محل'],'المحل في فريق المشرف',15);
  N++;KIND='see';cap('owner','المالك: المشرف ومحله');await sleep(3000)},
 recruit3:async()=>{
  // الجزء الأخير: طلب عميل بدورته الكاملة على عالم المختبر، ثم القروب للأدوار الخمسة، ثم تحكم المشرف، ثم انتهاء الضمان
  await FULL();
  await sleep(2500);
  const cmp=await (await fetch(location.pathname.replace(/\\/$/,'')+'/compare')).json();
  const ks=Object.keys(cmp);log({compare:ks.map(k=>k+':'+(Array.isArray(cmp[k])?cmp[k].length:String(cmp[k])))});
  const base=JSON.stringify(cmp.customer);
  for(const k of ks) if(JSON.stringify(cmp[k])!==base) fail(k==='customer'?'owner':k,'قروب الطلب يختلف عن قروب العميل: '+k,{error:'اختلاف المحتوى'});
  N++;KIND='see';cap('owner','قروب الطلب واحد عند الأدوار الخمسة: '+ks.map(k=>cmp[k].length).join(' = '));await sleep(2000);
  await SC.teamctl();
  const we=await (await fetch(location.pathname.replace(/\\/$/,'')+'/wend',{method:'POST'})).json();
  if(!we.ok) fail('customer','لا طلب منجز لتقديمه',{error:'تحقق'});
  await tap('customer',['الرئيسية'],'العميل يعود للرئيسية',{opt:1,timeout:6,after:1200});
  await tap('customer',['طلباتي'],'بعد 8 أيام من الإنجاز: «طلباتي»',{timeout:10,after:1800});
  await tap('customer',['سباكة'],'يفتح قروب الطلب',{timeout:20,after:2500});
  await call('customer','reveal',{text:'انتهى الضمان'});await sleep(1200);
  await see('customer',['انتهى الضمان'],'صندوق «انتهى الضمان» في القروب',20);
  N++;KIND='see';cap('customer','انتهاء الضمان بعد 7 أيام: المراسلة مقفلة');await sleep(3000)},
 onechat:async()=>{await common();
  const U=location.pathname.replace(/\\/$/,'');
  const CS=async(a,b)=>await (await fetch(U+'/chatstate?a='+a+'&b='+b)).json();
  // ١) العميل والفني: ليس بينهما فريق، فالمراسلة من الطلب
  await tap('customer',['سجل الطلب والمحادثة','محادثة'],'العميل يفتح «محادثة» الطلب',{opt:1,timeout:6,after:2500});
  await dmOpen('customer','الفني','يضغط دائرة الفني في قروب الطلب');
  await see('customer',['🙂'],'المحادثة بتصميم محادثة الطلب: فيها إيموجي 🙂 ومشبك 📎',15);
  await tap('customer',['اكتب رسالة خاصة'],'خانة الرسالة',{after:500,timeout:10});
  await type('customer','الباب الخلفي لو سمحت','يكتب رسالة');
  await tap('customer',['🙂'],'يفتح لوحة الإيموجي',{after:900});
  await tap('customer',['🙏'],'يختار 🙏',{after:700});
  N++;KIND='see';cap('customer','لوحة الإيموجي مفتوحة، والإيموجي دخل في الرسالة');await sleep(2000);
  await tap('customer',['إرسال خاص'],'يرسل',{after:2500,timeout:10});
  await tap('customer',['📎'],'المشبك: يرفع صورة من جواله',{timeout:10,file:1,big:1,after:6000});
  await see('customer',['الباب الخلفي'],'الرسالة بالإيموجي ظهرت',20);
  N++;KIND='see';cap('customer','الرسالة والصورة في المحادثة الخاصة');await sleep(2500);
  let c1=await CS('customer','worker'); log({c1:c1.msgs});
  if(!c1.ok||!c1.msgs.some(m=>/🙏/.test(m.text||''))||!c1.msgs.some(m=>m.photo)) fail('customer','الإيموجي أو الصورة لم يُحفظا فعلاً: '+JSON.stringify(c1),{error:'تحقق قاعدة البيانات'});
  // الفني يردّ من «الرسائل»: سطر واحد للعميل
  await tap('worker',['الرسائل'],'الفني يفتح «الرسائل»',{timeout:10,after:2500});
  try{ await see('worker',['الباب الخلفي','عميل صورة','صورة 0','· 📷','📷 صورة','عميل تجربة · عميل'],'سطر واحد للعميل في «الرسائل» بآخر رسالة',15) }catch(e){ rl('worker'); await sleep(7000); await tap('worker',['الرسائل'],'الفني يعيد فتح «الرسائل»',{timeout:25,after:3000}); await see('worker',['الباب الخلفي','عميل صورة','صورة 0','· 📷','📷 صورة','عميل تجربة · عميل'],'سطر واحد للعميل في «الرسائل» بآخر رسالة',40) }
  N++;KIND='see';cap('worker','صندوق الرسائل: شخص واحد = سطر واحد');await sleep(2500);
  await tap('worker',['الباب الخلفي','عميل صورة','صورة 0','عميل تجربة · عميل'],'يفتح المحادثة من «الرسائل»',{timeout:10,after:2500});
  await tap('worker',['اكتب رسالة خاصة'],'خانة الرد',{after:500,timeout:10});
  await type('worker','تمام، أنا في الطريق','يردّ');
  await tap('worker',['إرسال خاص'],'يرسل',{after:2500});
  await tap('worker',['رجوع'],'يرجع',{opt:1,timeout:5,after:1200});
  await see('customer',['تمام، أنا في الطريق'],'العميل يرى الرد في الصفحة نفسها',40);
  // ٢) المحل والفني: بينهما فريق وطلب، وبينهما رسالة عمرها سنة من طلب قديم
  const sd=await (await fetch(U+'/seedoldchat',{method:'POST'})).json();
  if(!sd.ok) fail('shop','تعذّر زرع الرسالة القديمة: '+JSON.stringify(sd),{error:'تجهيز'});
  await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{opt:1,timeout:10,after:1800});
  await tap('shop',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await tap('shop',['فني تجربة'],'يضغط الفني في شجرته',{timeout:10,after:1800});
  await tap('shop',['مراسلة خاصة'],'«مراسلة خاصة» من ملفه',{timeout:10,after:2000});
  await see('shop',['قبل سنة'],'يرى رسالة عمرها سنة من طلب قديم في الصفحة نفسها',30);
  N++;KIND='see';cap('shop','المحادثة من الشجرة: رسائل الطلب القديمة (وسمها «طلب») في الصفحة نفسها');await sleep(3000);
  await tap('shop',['اكتب رسالة خاصة'],'خانة الرسالة',{after:500,timeout:10});
  await type('shop','من الشجرة: اعتمدت إجازتك','يكتب رسالة من الشجرة');
  await tap('shop',['إرسال خاص'],'يرسل',{after:2500});
  await tap('worker',['الطلبات'],'الفني يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('worker',['سباكة'],'يفتح شاشة الطلب',{opt:1,timeout:10,after:2500});
  await tap('worker',['مراسلة خاصة · المحل'],'الفني يراسل المحل من شاشة الطلب',{timeout:15,after:2500});
  await see('worker',['من الشجرة: اعتمدت إجازتك'],'رسالة الشجرة ظهرت في صفحة الطلب نفسها',40);
  await see('worker',['قبل سنة'],'ومعها رسالة السنة الماضية',20);
  N++;KIND='see';cap('worker','من الطلب: نفس الصفحة بكل الرسائل (الشجرة والطلب القديم)');await sleep(3000);
  const c2=await CS('worker','shop'); log({c2:c2.msgs});
  if(!c2.ok||c2.msgs.length<3||!c2.msgs.some(m=>m.old)||!c2.msgs.some(m=>/من الشجرة/.test(m.text||''))||!c2.msgs.some(m=>m.tag)) fail('worker','المحادثة غير موحّدة: '+JSON.stringify(c2),{error:'تحقق قاعدة البيانات'})},
 profbatch:async()=>{await FULL();
  const U=location.pathname.replace(/\\/$/,'');
  const sr=await (await fetch(U+'/seedreview',{method:'POST'})).json(); if(!sr.ok) fail('customer','لا طلب منجز',{error:'تجهيز'});
  await PROFILE('worker','كامري','9012');
  // قلم الصورة (مثل واتساب)
  await tap('worker',['تغيير الصورة'],'الفني يضغط قلم ✏️ على صورته',{timeout:10,after:1500});
  await see('worker',['التقاط صورة'],'قائمة: التقاط صورة',10); await see('worker',['من المعرض'],'قائمة: من المعرض',5);
  N++;KIND='see';cap('worker','قائمة قلم الصورة: التقاط، من المعرض، حذف');await sleep(2500);
  await tap('worker',['من المعرض'],'يختار من المعرض',{timeout:8,file:1,big:1,after:6000});
  let u1=await (await fetch(U+'/uploads?role=worker')).json(); if(!u1.photo) fail('worker','الصورة لم تُحفظ',{error:'تحقق'});
  await tap('worker',['تغيير الصورة'],'يضغط القلم ثانية',{timeout:10,after:1500});
  await tap('worker',['حذف الصورة'],'«حذف الصورة»',{timeout:8,after:1200});
  await see('worker',['حذف صورتك؟'],'يسأل «نعم» داخل الصفحة',10);
  await tap('worker',['^نعم'],'يؤكد الحذف',{timeout:6,after:2500});
  u1=await (await fetch(U+'/uploads?role=worker')).json(); if(u1.photo) fail('worker','الصورة لم تُحذف من الخادم: '+u1.photo,{error:'تحقق'});
  // النبذة والاسم
  await tap('worker',['أضف نبذة عنك'],'«✏️ أضف نبذة عنك»',{timeout:10,after:900});
  await tap('worker',['نبذة قصيرة عنك'],'خانة النبذة',{timeout:8,after:500});
  await type('worker','فني سباكة بخبرة عشر سنين','يكتب نبذته');
  await tap('worker',['حفظ النبذة'],'«حفظ النبذة»',{timeout:8,after:2500});
  { let ok=0,uu; for(let i=0;i<30&&!ok;i++){ uu=await (await fetch(U+'/uploads?role=worker')).json(); ok=/بخبرة عشر سنين/.test(uu.bio||'')?1:0; if(!ok) await sleep(1000);} if(!ok) fail('worker','النبذة لم تُحفظ في قاعدة البيانات: '+(uu&&uu.bio),{error:'تحقق'}); N++;KIND='see';cap('worker','النبذة حُفظت في قاعدة البيانات'); await sleep(1500); }
  await tap('worker',['تعديل الاسم'],'«✏️ تعديل الاسم»',{timeout:10,after:900});
  await tap('worker',['اسمك'],'خانة الاسم',{timeout:8,after:500});
  await type('worker','ا','يضيف حرفاً للاسم');
  await tap('worker',['حفظ الاسم'],'«حفظ الاسم»',{timeout:8,after:2500});
  // التقييم والرد
  await see('worker',['تقييمات عملائك'],'قسم «تقييمات عملائك» في ملفه',20);
  await see('worker',['شغل نظيف وسريع'],'رأي العميل ظاهر',60);
  N++;KIND='see';cap('worker','ملفي: النبذة، ملخّص التقييم، رأي العميل');await sleep(2500);
  await tap('worker',['ردّ على هذا الرأي'],'«✍️ ردّ على هذا الرأي»',{timeout:10,after:900});
  await tap('worker',['اكتب ردّك'],'خانة الرد',{timeout:8,after:500});
  await type('worker','شكرا لثقتك','يكتب ردّه');
  await tap('worker',['إرسال الرد'],'«إرسال الرد»',{timeout:8,after:2500});
  await see('worker',['شكرا لثقتك'],'الرد ظهر مصمماً تحت رأي العميل',15);
  N++;KIND='see';cap('worker','رأي العميل وردّ الفني بتصميم جذاب');await sleep(2500);
  const nm=await (await fetch(U+'/teamstate?role=worker')).json(); log({name:nm});
  // العميل يرى الفني: التقييم والرد
  await tap('customer',['سجل الطلب والمحادثة','محادثة'],'العميل يفتح «محادثة» الطلب',{opt:1,timeout:6,after:2500});
  await tap('customer',['ف الفني','صورة الفني','فني تجربة'],'يضغط دائرة الفني',{timeout:25,after:2000});
  await see('customer',['آراء العملاء'],'العميل يرى «آراء العملاء»',20);
  await see('customer',['شكرا لثقتك'],'ويرى رد الفني على الرأي',10);
  N++;KIND='see';cap('customer','ملف الفني عند العميل: ملخّص التقييم والآراء والرد');await sleep(2500);
  // المالك: قسم الإدارة من قروب الطلب
  await tap('owner',['الطلبات'],'المالك يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
  await tap('owner',['سباكة'],'المالك يفتح قروب الطلب',{timeout:25,after:2500});
  await tap('owner',['ف الفني','صورة الفني','فني تجربة'],'المالك يضغط دائرة الفني في القروب',{timeout:25,after:2500});
  await see('owner',['للإدارة'],'قسم «🛡️ للإدارة» من دائرة القروب (لا من الشجرة فقط)',25);
  await see('owner',['عرض صورة الهوية'],'زر عرض الهوية',10); await see('owner',['طلباته'],'قسم «📋 طلباته»',10);
  N++;KIND='see';cap('owner','ملف الفني عند المالك: الهوية والسيارة وطلباته والتحكم');await sleep(3000);
  await tap('owner',['اعتمد الهوية'],'«✅ اعتمد الهوية»',{timeout:10,after:900});
  await see('owner',['اعتماد هوية'],'يسأل «نعم»',10);
  await tap('owner',['^نعم'],'يؤكد',{timeout:6,after:3000});
  const u2=await (await fetch(U+'/uploads?role=worker')).json(); if(!/^(approved|verified)$/.test(u2.idStatus||'')) fail('owner','الهوية لم تُعتمد في الخادم: '+u2.idStatus,{error:'تحقق'});
  await sleep(3500);
  await tap('owner',['أوقفه عن العمل'],'«⏸ أوقفه عن العمل» من القروب',{timeout:10,after:1500});
  try{ await see('owner',['لن تصله طلبات'],'يسأل «نعم» قبل الإيقاف',6) }catch(e){ await tap('owner',['أوقفه عن العمل'],'يعيد الضغط على «أوقفه عن العمل»',{timeout:10,after:1500}) }
  await tap('owner',['^نعم'],'يؤكد',{timeout:8,after:3000});
  let ts=await (await fetch(U+'/teamstate?role=worker')).json(); if(!ts.paused) fail('owner','الإيقاف لم يصل الخادم',{error:'تحقق'});
  await sleep(3500);
  await tap('owner',['شغّله'],'«▶ شغّله»',{timeout:10,after:1500});
  try{ await see('owner',['من جديد؟'],'يسأل «نعم» قبل التشغيل',6) }catch(e){ await tap('owner',['شغّله'],'يعيد الضغط على «شغّله»',{timeout:10,after:1500}) }
  await tap('owner',['^نعم'],'يؤكد',{timeout:8,after:3000});
  ts=await (await fetch(U+'/teamstate?role=worker')).json(); if(ts.paused) fail('owner','التشغيل لم يصل الخادم',{error:'تحقق'});
  N++;KIND='see';cap('owner','اعتُمدت الهوية وأُوقف الفني ثم شُغّل من قروب الطلب');await sleep(2500)},
 guide:async()=>{
  const U=location.pathname.replace(/\\/$/,'');
  { const sd=await (await fetch(U+'/seedteam',{method:'POST'})).json(); if(!sd.ok) fail('area','لا فني تجربة',{error:'تجهيز'}); }
  // ١) الفني: أكمل ملفك
  await GOPEN('worker','أكمل ملفك الشخصي');
  await GS('worker','اضغط ملفي'); await tap('worker',['ملفي'],'يضغط «ملفي»',{timeout:10,after:1800});
  await GS('worker','اضغط الملف الشخصي'); { const g0=await call('worker','gstate',{}); globalThis.__g0=g0.fg; } await tap('worker',['الصورة والمعرض والسيارة والهوية'],'يضغط الصف الذي أشار إليه',{timeout:10,after:1800});
  await GS('worker','اضغط أضف صورتك'); await tap('worker',['أضف صورتك'],'يضغط ويرفع صورته',{timeout:10,file:1,big:1,after:6000});
  await GS('worker','اضغط ارفع صورة هويتك'); await tap('worker',['ارفع صورة هويتك'],'يرفع هويته',{timeout:10,file:1,big:1,after:6000});
  { const g1=await call('worker','gstate',{}); await GS('worker','فحص الصوت والإصبع');
    if(!(g1.vm>0)) fail('worker','الصوت: ملف الأصوات لم يُحمَّل (vm='+g1.vm+')',{error:'voice'});
    if(!(g1.sent>0&&g1.ok>0)) fail('worker','الصوت: لم يبدأ التشغيل فعلاً (أُرسل '+g1.sent+' ونجح '+g1.ok+' ومنع '+g1.blk+')',{error:'voice'});
    if(g1.miss>0||g1.blk>0) fail('worker','الصوت: جملة بلا مقطع أو مُنع التشغيل (ناقص '+g1.miss+' ممنوع '+g1.blk+')',{error:'voice'});
    if(g1.fg===globalThis.__g0) fail('worker','الإصبع لم يتحرك بين الخطوات: '+g1.fg,{error:'finger'});
    if(!/block/.test(g1.fg||'')) fail('worker','الإصبع غير ظاهر: '+g1.fg,{error:'finger'}); }
  await GS('worker','اضغط أضف بيانات سيارتك'); await tap('worker',['أضف بيانات سيارتك'],'يضغط، فتتحرك الشاشة إلى بيانات السيارة',{timeout:10,after:1500});
  await tap('worker',['نوع السيارة'],'خانة النوع',{timeout:8,after:500}); await type('worker','هيلكس','يكتب النوع');
  await tap('worker',['رقم اللوحة'],'خانة اللوحة',{timeout:8,after:500}); await type('worker','1234','يكتب اللوحة');
  await GS('worker','اضغط احفظ وأرفق صورة السيارة'); await tap('worker',['احفظ وأرفق صورة السيارة'],'يحفظ ويرفع صورة السيارة',{timeout:10,file:1,big:1,after:6000});
  const up=await (await fetch(U+'/uploads?role=worker')).json(); if(!up.photo||!up.vehicle||!up.idStatus) fail('worker','الملف لم يكتمل بإرشاد الإصبع: '+JSON.stringify(up),{error:'تحقق قاعدة البيانات'});
  N++;KIND='see';cap('worker','انتهت مهمة «أكمل ملفك»');await sleep(2500);
  // ٢) الفني: راسل مديرك
  await GOPEN('worker','راسل محلك');
  await GS('worker','اضغط فريقي'); await tap('worker',['فريقي'],'يضغط «فريقي»',{timeout:10,after:2000});
  await GS('worker','اضغط دائرة محلك'); await tap('worker',['محل تجربة'],'يضغط دائرة مديره',{timeout:10,after:1800});
  await GS('worker','اضغط مراسلة خاصة'); await tap('worker',['مراسلة خاصة'],'يضغط «مراسلة خاصة»',{timeout:10,after:2000});
  await see('worker',['🙂'],'فتحت المحادثة الموحّدة بالمشبك والإيموجي',15);
  await tap('worker',['رجوع'],'يرجع',{opt:1,timeout:5,after:1000}); await tap('worker',['رجوع'],'يرجع',{opt:1,timeout:5,after:1000});
  // ٣) المحل: ادعُ شخصاً لفريقك
  await GOPEN('shop','ادعُ شخصاً لفريقك');
  await GS('shop','اضغط فريقي'); await tap('shop',['فريقي'],'المحل يضغط «فريقي»',{timeout:10,after:2000});
  await GS('shop','اضغط الحملة'); await tap('shop',['الحملة'],'يضغط «الحملة»',{timeout:10,after:1800});
  await GS('shop','اضغط ادعُ شخصاً آخر'); await tap('shop',['ادعُ شخصاً آخر'],'يضغط',{opt:1,timeout:6,after:1200});
  await tap('shop',['الاسم'],'خانة الاسم',{after:500}); await type('shop','فلان فني (تجربة)','يكتب الاسم');
  await tap('shop',['05xxxxxxxx','الجوال 05'],'خانة الجوال',{after:500}); await type('shop','0500000081','يكتب الجوال');
  await GS('shop','اضغط أضِف'); await tap('shop',['أضِف','أضف'],'يضغط «أضِف»',{timeout:10,after:2500});
  await GS('shop','اضغط أرسل الرسالة'); await tap('shop',['أرسل الرسالة'],'يضغط «أرسل الرسالة»',{timeout:10,after:1500});
  await GS('shop','اضغط نعم بعد أن ترسلها'); await tap('shop',['^نعم'],'يضغط «نعم»: أرسلها هو بنفسه',{timeout:8,after:2500});
  await see('shop',['وصلته الرسالة'],'بطاقة الحملة تحدّثت بعد ضغطته',20);
  // ٤) المشرف: راقب فريقك وتحكّم به
  await GOPEN('area','راقب فريقك وتحكّم به');
  await GS('area','اضغط فريقي'); await tap('area',['فريقي'],'المشرف يضغط «فريقي»',{timeout:10,after:2000});
  await GS('area','اضغط شجرة فريقي'); await tap('area',['شجرة فريقي'],'يضغط «شجرة فريقي»',{timeout:10,after:2500});
  await GS('area','اضغط أحد أفراد فريقك'); await tap('area',['محل تجربة'],'يضغط المحل في شجرته',{timeout:10,after:2000});
  await GS('area','اضغط مراسلة خاصة'); await tap('area',['مراسلة خاصة'],'يضغط «مراسلة خاصة»',{timeout:10,after:2000});
  await see('area',['🙂'],'فتحت المحادثة الموحّدة',15);
  N++;KIND='see';cap('area','انتهت مهام المشرف بإرشاد الإصبع');await sleep(2500)},
 nag:async()=>{
  const U=location.pathname.replace(/\\/$/,'');
  const NS=async(st)=>await (await fetch(U+'/nagset?state='+st,{method:'POST'})).json();
  const waitNag=async(r,pred,msg,sec=120)=>{ let g={}; for(let i=0;i<sec/3;i++){ g=await call(r,'nag',{}); if(pred(g)) return g; await sleep(3000);} fail(r,msg+' — '+JSON.stringify(g&&g.nag?{c:g.nag.collect,t:g.nag.team&&g.nag.team.need,dot:g.dot,log:g.log}:g).slice(0,260),{error:'مرشدك'}); };
  { const sd=await NS('offline'); if(!sd.ok) fail('shop','تجهيز: لا فني في فريق المحل',{error:'nagset'}); }
  rl('shop'); rl('area'); await sleep(9000);
  N++;KIND='see';cap('shop','فريق المحل كله غير متصل: مرشدك يجب أن يلحّ على المحل والمشرف');await sleep(1500);
  await waitNag('shop',g=>g.dot&&g.log.indexOf('team')>=0,'المحل: لم تظهر النقطة الحمراء ولم يبدأ مرشدك وحده');
  N++;KIND='see';cap('shop','✔ مرشدك بدأ وحده عند المحل: «لا أحد من فريقك متصل» + نقطة حمراء نابضة');await sleep(4000);
  await waitNag('area',g=>g.dot&&g.log.indexOf('team')>=0,'المشرف: لم يلحّ وفريقه بلا متصل');
  N++;KIND='see';cap('area','✔ مرشدك يلحّ على المشرف أيضاً');await sleep(4000);
  rl('shop'); await sleep(9000);
  await waitNag('shop',g=>g.log.indexOf('team')>=0,'المحل: لم يعد يلحّ بعد إعادة فتح التطبيق');
  N++;KIND='see';cap('shop','✔ لا يهدأ: أعاد فتح التطبيق فألحّ من جديد');await sleep(3000);
  { const s2=await NS('online'); if(!s2.ok) fail('shop','تجهيز: اتصال الفني',{error:'nagset'}); }
  N++;KIND='see';cap('worker','الفني صار متصلاً');await sleep(2000);
  rl('shop'); rl('area'); await sleep(9000);
  await waitNag('shop',g=>g.nag&&g.nag.team&&!g.nag.team.need&&!g.dot,'المحل: بقي يلحّ بعد أن اتصل الفني');
  await waitNag('area',g=>g.nag&&g.nag.team&&!g.nag.team.need&&!g.dot,'المشرف: بقي يلحّ بعد اتصال الفريق');
  N++;KIND='see';cap('shop','✔ هدأ مرشدك: في الفريق واحد متصل');await sleep(3000);
  { const s3=await NS('due'); if(!s3.ok) fail('owner','تجهيز: يوم التحصيل',{error:'nagset'}); }
  const RS=['worker','shop','area','owner']; RS.forEach(rl); await sleep(10000);
  N++;KIND='see';cap('owner','يوم التحصيل: على الفني عمولة فات موعدها');await sleep(1500);
  for(const r of RS){ await waitNag(r,g=>g.dot&&g.log.indexOf('collect')>=0,'لم يلحّ يوم التحصيل'); N++;KIND='see';cap(r,'✔ مرشدك يلحّ يوم التحصيل');await sleep(3500); }
  { const s4=await NS('paid'); if(!s4.ok) fail('owner','تجهيز: السداد',{error:'nagset'}); }
  RS.forEach(rl); await sleep(10000);
  for(const r of RS) await waitNag(r,g=>g.nag&&!(g.nag.collect&&g.nag.collect.due)&&!g.dot,'بقي يلحّ بعد السداد');
  N++;KIND='see';cap('owner','✔ سُدّدت العمولة: هدأ مرشدك عند الجميع');await sleep(3000)},
 teamctl:async()=>{
  const U=location.pathname.replace(/\\/$/,'');
  const ST=async()=>await (await fetch(U+'/teamstate')).json();
  const sd=await (await fetch(U+'/seedteam',{method:'POST'})).json(); if(!sd.ok) fail('area','لا فني تجربة',{error:'تجهيز'});
  await tap('area',['فريقي'],'المشرف يفتح «فريقي» (فيه الدعوات وشجرة فريقي)',{opt:1,timeout:10,after:1800});
  await tap('area',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500});
  await see('area',['كل فني تحت محله'],'الشجرة: كل فني تحت محله وكل محل تحت مشرفه',20);
  await see('area',['فني تجربة'],'الفني ظاهر تحت محله',15);
  try{ await see('area',['محل بديل'],'المحل الآخر ظاهر',12) }catch(e){ rl('area'); await sleep(8000); await tap('area',['فريقي'],'يعيد فتح «فريقي»',{opt:1,timeout:15,after:2000}); await tap('area',['شجرة فريقي'],'«شجرة فريقي»',{opt:1,timeout:10,after:2500}); let dg=''; try{ const sd2=await (await fetch(U+'/teamstate')).json(); dg=' | partner2='+sd2.partner2 }catch(_){} await see('area',['محل بديل'],'المحل الآخر ظاهر'+dg,25) }
  N++;KIND='see';cap('area','شجرة المشرف: محلاته وفنيّوها بألوان الاتصال');await sleep(2500);
  await tap('area',['فني تجربة'],'يضغط الفني في الشجرة فتفتح صفحته',{timeout:10,after:1800});
  await see('area',['مراسلة خاصة'],'صفحة الفني: ملفه وزر «مراسلة خاصة»',15);
  await see('area',['التحكم به'],'صفحة الفني: قسم التحكم به',15);
  N++;KIND='see';cap('area','صفحة الفني: ملفه وأزرار التحكم به منها');await sleep(2500);
  await tap('area',['مراسلة خاصة'],'يراسله من صفحته',{timeout:10,after:1500});
  await tap('area',['اكتب رسالة'],'خانة الرسالة',{opt:1,timeout:8,after:500});
  await type('area','مرحبا','يكتب رسالة للفني');
  await tap('area',['إرسال خاص'],'يرسل',{opt:1,timeout:8,after:1500});
  await see('area',['مرحبا'],'الرسالة ظهرت في المحادثة',15);
  await tap('area',['رجوع'],'يرجع إلى صفحة الفني',{timeout:6,after:1200});
  await tap('worker',['فريقي'],'الفني يفتح «فريقي»',{opt:1,timeout:10,after:1800});
  await see('worker',['من يديرني'],'الفني يرى من يديره بدوائرهم',20);
  await tap('worker',['مشرف الحي'],'يضغط دائرة مشرفه فيفتح ملفه',{timeout:10,after:1800});
  await tap('worker',['مراسلة خاصة'],'يراسله من ملفه',{timeout:10,after:1800});
  await see('worker',['مرحبا'],'وصلت الفني رسالة مشرفه',15);
  await tap('worker',['اكتب رسالة'],'خانة الرد',{opt:1,timeout:8,after:500});
  await type('worker','حاضر','يكتب الرد');
  await tap('worker',['إرسال خاص'],'يرد',{opt:1,timeout:8,after:1500});
  await tap('worker',['رجوع'],'يرجع',{opt:1,timeout:6,after:1000});
  N++;KIND='see';cap('worker','الفني ردّ على مشرفه في المراسلة الخاصة');await sleep(2000);
  let s1=await ST(); log({team:s1.msgs});
  if(!s1.msgs.some(x=>/مرحبا/.test(x))||!s1.msgs.some(x=>/حاضر/.test(x))) fail('area','المراسلة الخاصة لم تُحفظ في الخادم: '+s1.msgs.join(' | '),{error:'تحقق قاعدة البيانات'});
  // الإيقاف من صفحة الفني
  await tap('area',['أوقفه عن العمل'],'يضغط «أوقفه عن العمل» في صفحته',{timeout:10,after:1200});
  await see('area',['نعم'],'يسأل «نعم» قبل التنفيذ',10);
  await tap('area',['^نعم'],'يؤكد بـ«نعم»',{timeout:6,after:2500});
  await see('area',['شغّله'],'صفحة الفني تغيّرت: صار موقوفاً وظهر «شغّله»',15);
  s1=await ST(); if(!s1.paused) fail('area','لم يُوقَف الفني في الخادم',{error:'تحقق قاعدة البيانات'});
  N++;KIND='see';cap('area','الفني موقوف بقرار المشرف من صفحته');await sleep(2000);
  await tap('area',['شغّله'],'يعيد تشغيله',{timeout:10,after:1200});
  await tap('area',['^نعم'],'يؤكد بـ«نعم»',{timeout:6,after:2500});
  s1=await ST(); if(s1.paused) fail('area','لم يُعَد تشغيل الفني',{error:'تحقق قاعدة البيانات'});
  await tap('area',['ذكّره بالتحصيل'],'يضغط «ذكّره بالتحصيل»',{timeout:10,after:1200});
  await tap('area',['^نعم'],'يؤكد بـ«نعم»',{timeout:6,after:2500});
  s1=await ST(); if(!s1.reminded||!s1.msgs.some(x=>/تذكير/.test(x))) fail('area','لم يُسجَّل التذكير',{error:'تحقق قاعدة البيانات'});
  N++;KIND='see';cap('area','التذكير أُرسل وسُجّل في محادثة الفني');await sleep(2000);
  // صفحة المحل: يتوقف فتُنقل عماله
  await tap('area',['رجوع'],'يرجع إلى الشجرة',{timeout:6,after:1500});
  await tap('area',['محل تجربة'],'يضغط المحل في الشجرة فتفتح صفحته',{timeout:10,after:1800});
  await see('area',['فريقه'],'صفحة المحل: فريقه (فنيّوه) داخلها',15);
  N++;KIND='see';cap('area','صفحة المحل: ملفه وفريقه والتحكم به');await sleep(2500);
  await tap('area',['أوقف المحل'],'يوقف المحل من صفحته',{timeout:10,after:1200});
  await tap('area',['^نعم'],'يؤكد بـ«نعم»',{timeout:6,after:2500});
  await tap('area',['انقل عماله'],'يضغط «انقل عماله»',{timeout:10,after:1500});
  await see('area',['انقلهم إلى'],'يختار المحل الوجهة',10);
  N++;KIND='see';cap('area','اختيار المحل البديل');await sleep(2000);
  await tap('area',['محل بديل'],'يختار «محل بديل»',{timeout:10,after:1200});
  await tap('area',['^نعم'],'يؤكد بـ«نعم»',{timeout:6,after:3000});
  s1=await ST(); log({after:s1});
  if(s1.partnerId!==s1.partner2||s1.shop1Status!=='suspended') fail('area','العامل لم يُنقل أو المحل لم يتوقف: '+JSON.stringify(s1),{error:'تحقق قاعدة البيانات'});
  await tap('area',['رجوع'],'يرجع إلى الشجرة',{timeout:6,after:2000});
  await see('area',['موقوف'],'الشجرة تحدّثت: «محل تجربة» صار موقوفاً بلا فنيين',15);
  await see('area',['١ فنيين'],'«محل بديل» صار عنده الفني',10);
  N++;KIND='see';cap('area','الشجرة بعد النقل: الفني صار تحت «محل بديل»');await sleep(3000)},
 monitor:async()=>{
  globalThis.__WATCH=true;
  try{await FULL()}finally{globalThis.__WATCH=false}
  await sleep(2500);
  for(const r of ['shop','area','owner']){
   await call(r,'chatscroll',{});await sleep(1200);
   await see(r,['تقييم','انحلت','إيصال'],'«'+r+'»: في قروب الطلب كل الأحداث حتى التقييم',25,{opt:1});
   N++;KIND='see';cap(r,'«'+r+'»: القروب كما ظهر له لحظة بلحظة');await sleep(2500);
  }
  const cmp=await (await fetch(location.pathname.replace(/\\/$/,'')+'/compare')).json();
  const ks=Object.keys(cmp);log({compare:ks.map(k=>k+':'+(Array.isArray(cmp[k])?cmp[k].length:String(cmp[k])))});
  const base=JSON.stringify(cmp.customer);
  for(const k of ks) if(JSON.stringify(cmp[k])!==base) fail(k==='customer'?'owner':k,'قروب الطلب يختلف عن قروب العميل: '+k+' '+(Array.isArray(cmp[k])?cmp[k].length:cmp[k])+' مقابل '+(Array.isArray(cmp.customer)?cmp.customer.length:cmp.customer),{error:'اختلاف المحتوى'});
  N++;KIND='see';cap('owner','القروب نفسه عند الأدوار الخمسة: '+ks.map(k=>cmp[k].length).join(' = '));await sleep(1500);
 },
 grouponly:async()=>{
  await FULL();
  await fetch(location.pathname.replace(/\\/$/,'')+'/seedprofile',{method:'POST'});
  await tap('customer',['الرئيسية'],'تجهيز انتهى: يرجع للرئيسية',{opt:1,timeout:6,after:1200});
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي»: قائمة قروبات',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'يفتح قروب الطلب',{timeout:20,after:2500});
  await see('customer',['تقييم','إيصال','فاتورة'],'القروب يعرض الطلب كله من بدايته',20);
  await call('customer','reveal',{text:'وصل الفني'});await sleep(1200);
  await see('customer',['وصل الفني'],'حدث الوصول بصندوقه واسم الفني ووقته بالثواني وموقعه',10,{opt:1});
  N++;KIND='see';cap('customer','صندوق الوصول: من وصل ومتى وأين');await sleep(3000);
  await tap('customer',['عرض سعر'],'يضغط صندوق «عرض سعر» فيتوسّع',{opt:1,timeout:10,after:1500});
  await see('customer',['أعمال سابقة'],'ظهرت تفاصيل العرض: المحل وتقييمه',10,{opt:1});
  await call('customer','reveal',{text:'فاتورة'});await sleep(1000);
  await tap('customer',['فاتورة'],'يضغط صندوق «فاتورة» فيتوسّع',{opt:1,timeout:10,after:1500});
  await see('customer',['الإجمالي'],'ظهرت بنود الفاتورة وإجماليها',10,{opt:1});
  await tap('customer',['ف'],'يضغط دائرة منشئ الفاتورة (الفني) بجانب صندوقها',{timeout:20,after:2000});
  await see('customer',['الرقم'],'بيانات الشخص: رقمه ظاهر',15);
  await see('customer',['آراء العملاء'],'بيانات الشخص: آراء الناس فيه وتقييمه وعدد أعماله',15);
  await see('customer',['اتصال'],'بيانات الشخص: زر الاتصال',15);
  await gone('customer',['واتساب'],'زر واتساب محذوف',1500);
  await see('customer',['معرض الأعمال'],'ملفه: معرض أعماله (صور مرفوعة)',15);
  await see('customer',['بيانات السيارة'],'ملفه: بيانات سيارته',15);
  await see('customer',['تويوتا'],'نوع السيارة ظاهر',10);
  N++;KIND='see';cap('customer','ملف منشئ الفاتورة: رقمه وتقييمه وآراء الناس وأعماله ووسائط المراسلة');await sleep(2500);
  await tap('customer',['رجوع للطلب'],'يرجع إلى القروب',{opt:1,timeout:6,after:1200});
  await call('customer','reveal',{text:'تقرير الزيارة'});await sleep(1000);
  await tap('customer',['تقرير الزيارة'],'يضغط صندوق «تقرير الزيارة» فيتوسّع',{opt:1,timeout:10,after:1500});
  await see('customer',['النتيجة'],'ظهرت تفاصيل التقرير',10,{opt:1});
  await call('customer','reveal',{text:'إيصال'});await sleep(1000);
  await tap('customer',['إيصال'],'يضغط صندوق «إيصال» فيتوسّع',{opt:1,timeout:10,after:1500});
  await see('customer',['رقم الإيصال'],'ظهر رقم الإيصال',10,{opt:1});
  await call('customer','reveal',{text:'تقييم'});await sleep(1000);
  await tap('customer',['تقييم'],'يضغط صندوق «تقييم» فيتوسّع',{opt:1,timeout:10,after:1500});
  await call('customer','reveal',{text:'خيارات أخرى'});await sleep(800);
  await tap('customer',['خيارات أخرى'],'يفتح قائمة إجراءات القروب',{timeout:10,after:1200});
  N++;KIND='see';cap('customer','قائمة الإجراءات داخل القروب');await sleep(2500);
  await tap('customer',['عندي مشكلة'],'يتخذ إجراءً من داخل القروب: «عندي مشكلة»',{timeout:20,after:1800});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب',{after:2500});
  await call('customer','chatscroll',{});await sleep(1500);
  await see('customer',['شكوى على هذا الطلب'],'الشكوى سُجّلت داخل القروب نفسه',20);
  await tap('customer',['ملفي'],'يفتح تبويب «ملفي»',{timeout:15,after:1800});
  await tap('customer',['ملفي الشخصي'],'يفتح ملفه الشخصي (نفس صفحة الملف)',{timeout:15,after:2000});
  await see('customer',['أضف صورتك'],'ملفي: خطوة واحدة ناقصة بنقطة حمراء',15);
  await tap('customer',['الرسائل'],'الشريط السفلي ظاهر وقابل للضغط فوق صفحة الملف',{timeout:6,after:1500});
  await tap('customer',['ملفي'],'يرجع إلى «ملفي» من الشريط',{timeout:10,after:1500});
  await tap('customer',['ملفي الشخصي'],'يفتح ملفه الشخصي من جديد',{timeout:15,after:2000});
  N++;KIND='see';cap('customer','ملفي: دائرة كبيرة وعليها كاميرا لتغيير الصورة');await sleep(2500);
  await tap('customer',['رجوع'],'يرجع إلى «ملفي»',{timeout:6,after:1200});
  await tap('customer',['الإعدادات'],'يفتح «الإعدادات»',{timeout:10,after:1500});
  await see('customer',['تسجيل الخروج'],'الإعدادات: الحساب وتسجيل الخروج',15);
  await tap('customer',['الرئيسية'],'الشريط السفلي ظاهر فوق صفحة الإعدادات أيضاً',{timeout:6,after:1500});
  N++;KIND='see';cap('customer','الإعدادات صفحة منفصلة عن الملف');await sleep(2500);
  // انتهاء الضمان: بعد 7 أيام تُقفل المراسلة ويظهر صندوق الختام في القروب
  const we=await (await fetch(location.pathname.replace(/\\/$/,'')+'/wend',{method:'POST'})).json();
  if(!we.ok) fail('customer','لا طلب منجز لتقديمه',{error:'تحقق'});
  await tap('customer',['طلباتي'],'بعد 8 أيام من الإنجاز: يفتح «طلباتي»',{timeout:10,after:1800});
  await tap('customer',['سباكة'],'يفتح قروب الطلب',{timeout:20,after:2500});
  await call('customer','reveal',{text:'انتهى الضمان'});await sleep(1200);
  await see('customer',['انتهى الضمان'],'صندوق «انتهى الضمان» ظهر في القروب',20,{opt:1});
  await see('customer',['اكتملت مدة الضمان'],'نصه: أُقفلت المراسلة والقروب سجلّ للرجوع',10,{opt:1});
  N++;KIND='see';cap('customer','صندوق انتهاء الضمان بعد 7 أيام');await sleep(3000)},
 pgroups:async()=>{
  await common();
  await tap('worker',['الطلبات'],'الفني يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('worker',['فريق'],'يفتح «فريق»',{timeout:15,after:1500});
  await tap('worker',['إنشاء طلب جديد'],'يضغط «إنشاء طلب جديد»',{after:1200});
  await tap('worker',['اعتراض على مبلغ أو عمولة'],'يختار النوع: اعتراض على مبلغ أو عمولة',{after:900});
  await tap('worker',['اشرح بسطر'],'يضغط خانة الشرح',{after:600});
  await type('worker','العميل أعطاني أقل وسامحته','يكتب سطراً واحداً');
  await tap('worker',['أنشئ القروب'],'«أنشئ القروب»',{after:2500});
  await see('worker',['ملخص المشكلة'],'يفتح القروب وفيه «ملخص المشكلة» التلقائي',30);
  await dmBack('worker');
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('shop',['عليك الدور','صاحب الدور','شكوى مفتوحة'],'يرى القروب وعليه علامة «عليك الدور»',40);
  await tap('shop',['اعتراض على مبلغ'],'يفتح قروب المشكلة',{after:2500});
  await see('shop',['ملخص المشكلة'],'يرى ملخص مشكلة فريقه في القروب',30);
  await sleep(2500)},
 pgshop:async()=>{
  await common();
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('shop',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2000});
  await tap('shop',['إنشاء طلب جديد'],'يضغط «إنشاء طلب جديد»',{after:1200});
  await tap('shop',['اعتراض على حصتي'],'يختار النوع: اعتراض على حصتي',{after:900});
  await tap('shop',['اشرح بسطر'],'يضغط خانة الشرح',{after:600});
  await type('shop','حصتي اقل من المتفق','يكتب سطراً واحداً');
  await tap('shop',['أنشئ القروب'],'«أنشئ القروب»',{after:2500});
  await see('shop',['ملخص المشكلة'],'يفتح القروب وفيه الملخص التلقائي',30);
  await dmBack('shop');
  // المشرف يطّلع (لا مشرف مرتبط بالمحل فالدور عند المالك مباشرة)
  await tap('area',['الطلبات'],'المشرف يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('area',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('area',['اعتراض على حصتي'],'المشرف يطّلع على قروب المحل',40);
  // المالك: صار عليه الدور، يقرّر
  await tap('owner',['الطلبات'],'المالك يفتح «الطلبات»',{opt:1,timeout:6,after:1500});
  await tap('owner',['الطلبات'],'«الطلبات»: القائمة واحدة بلا أقسام (قرار 2026-12-27)',{opt:1,timeout:8,after:2500});
  await see('owner',['عليك الدور','صاحب الدور','شكوى مفتوحة'],'المالك يرى القروب وعليه الدور',40);
  await tap('owner',['اعتراض على حصتي'],'يفتح القروب',{after:2500});
  await see('owner',['سجّل قراري'],'صندوق قراره',10);
  await tap('owner',['اكتب رسالتك'],'يضغط خانة الكتابة',{after:500});
  await type('owner','نراجع الحصة ونعدلها','يكتب قراره');
  await tap('owner',['سجّل قراري'],'«سجّل قراري»',{after:1500});
  await tap('owner',['نعم'],'يؤكد بـ«نعم»',{after:2500});
  await see('owner',['أُغلقت المشكلة','قرّر المالك'],'قراره ظهر وأُغلقت المشكلة',20);
  await dmBack('owner');
  await tap('shop',['اعتراض على حصتي'],'المحل يفتح قروبه',{timeout:20,after:2500});
  await see('shop',['نراجع الحصة ونعدلها'],'يرى قرار المالك داخل القروب',30);await sleep(2500)},
 build:async()=>{
  await tap('worker',['فريقي'],'الفني يفتح «فريقي»',{after:2200});
  await tap('worker',['شجرة فريقي'],'يفتح «شجرة فريقي»',{after:1800});
  try{ await see('worker',['شجرتك','لا أحد بعد','دعوت','من يديرني'],'شجرته: أرقام أثره',10) }catch(e){ rl('worker'); await sleep(7000); await tap('worker',['فريقي'],'يعيد فتح «فريقي»',{opt:1,timeout:20,after:2500}); await tap('worker',['شجرة فريقي'],'يعيد الضغط على «شجرة فريقي»',{opt:1,timeout:8,after:2500}); await see('worker',['شجرتك','لا أحد بعد','دعوت','من يديرني'],'شجرته: أرقام أثره',30) }await sleep(2500)},
 grow:async()=>{
  await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{after:2200});
  await tap('shop',['شجرة فريقي'],'يفتح «شجرة فريقي»',{after:1800});
  await see('shop',['لا أحد في شجرتك بعد','لا أحد بعد','دعوت','فني'],'شجرة فنييه',30);await sleep(2500)},
 tryrole:async()=>{
  await tap('owner',['ملفي'],'المالك يفتح «ملفي»',{after:2000});
  await tap('owner',['الإعدادات'],'المالك يفتح «الإعدادات» (فيها بيئة التجربة)',{after:1800});
  await tap('owner',['بيئة التجربة'],'«بيئة التجربة»',{after:1800});
  await tap('owner',['جرّب كـ فني'],'يضغط «جرّب كـ فني»: يدخل بحساب تجريبي',{after:3500});
  await sleep(2500);await tap('owner',['موافق','لا، شكراً'],'يغلق سؤال تصوير الشاشات',{after:1200,opt:1,timeout:6});
  await sleep(1500);N++;KIND='see';cap('owner','الشريط البنفسجي: «تجربة: فني» وفيه «عودة لحسابي»');await sleep(1500);
  await tap('owner',['فريقي'],'يفتح «فريقي» بدور الفني',{after:2200});await sleep(2500)},
 n_shopteam:async()=>{await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{after:2000});
  await see('shop',['ادعُ شخصاً آخر','الاسم'],'تحميل صفحة «فريقي»',40);
  await tap('shop',['ادعُ شخصاً آخر'],'يضغط «+ ادعُ شخصاً آخر» إن وُجد أحد بالفريق',{opt:1,timeout:6,after:900});
  await tap('shop',['الاسم'],'يضغط خانة الاسم',{after:600});await type('shop','فني جديد (تجربة)','يكتب الاسم');
  await tap('shop',['05xxxxxxxx','الجوال'],'يضغط خانة الجوال',{after:600});await type('shop','0500'+String(Date.now()).slice(-6),'يكتب الجوال');
  await tap('shop',['أضِف'],'يضغط «أضِف»: تُنشأ الدعوة',{after:2500});
  await see('shop',['أرسل الرسالة','أرسل الفيديو'],'الدعوة ظهرت في «فريقي» ومعها زر إرسالها',30);await sleep(3000)},
 n_techteam:async()=>{await tap('worker',['فريقي'],'الفني يفتح «فريقي»',{after:2000});
  await see('worker',['ادعُ شخصاً آخر','الاسم'],'تحميل صفحة «فريقي»',40);
  await tap('worker',['ادعُ شخصاً آخر'],'يضغط «+ ادعُ شخصاً آخر» إن وُجد أحد',{opt:1,timeout:6,after:900});
  await tap('worker',['الاسم'],'يضغط خانة الاسم',{after:600});await type('worker','زميل جديد (تجربة)','يكتب الاسم');
  await tap('worker',['05xxxxxxxx','الجوال'],'يضغط خانة الجوال',{after:600});await type('worker','0500'+String(Date.now()).slice(-6),'يكتب الجوال');
  await tap('worker',['أضِف'],'يضغط «أضِف»',{after:2500});
  await see('worker',['أرسل الرسالة','أرسل الفيديو'],'الدعوة ظهرت في «فريقي» ومعها زر إرسالها',30);await sleep(3000)},
 n_users:async()=>{await tap('owner',['ملفي'],'المالك يفتح «ملفي»',{after:2000});
  await tap('owner',['الإعدادات'],'المالك يفتح «الإعدادات» (فيها كل المسجّلين)',{after:1800});
  await tap('owner',['كل المسجّلين'],'يضغط «كل المسجّلين»',{after:3000});
  await see('owner',['الكل'],'القائمة: أزرار الأدوار وعدد كل دور',30);
  await tap('owner',['عميل'],'يصفّي على «عميل»',{after:1500});
  await see('owner',['يظهر'],'يظهر عدد العملاء من الإجمالي',20);await sleep(3000)},
 n_profile:async()=>{await tap('owner',['ملفي'],'المالك يفتح «ملفي»',{after:2000});
  await gone('owner',['ما انربط حسابي'],'المالك لا يرى «ما انربط حسابي بالدعوة؟» (للمدعوّين فقط)',2500);
  await tap('owner',['الإعدادات'],'يفتح «الإعدادات» (فيها بيئة التجربة)',{after:1500});
  await tap('owner',['بيئة التجربة'],'يفتح «بيئة التجربة»',{after:1500});
  await see('owner',['جرّب كـ عميل','جرّب كـ'],'تظهر أزرار تجربة الأدوار',20);await sleep(3000)},
 n_techfin:async()=>{await tap('worker',['المالية'],'الفني يفتح «المالية» بلا طلبات',{after:2200});
  await see('worker',['كشف الحساب'],'يرى كشف حسابه',30);
  await gone('worker',['سدّدتُ العمولة'],'لا يظهر زر «سدّدتُ العمولة» ولا دين عليه',2500);await sleep(2500)},
 n_chat:async()=>{await common();
  await tap('customer',['سجل الطلب والمحادثة','محادثة'],'العميل يفتح «محادثة» الطلب',{opt:1,timeout:6,after:2500});await tap('customer',['ف الفني'],'يضغط صورة «الفني» في القروب',{after:2500});
  await see('customer',['آراء العملاء','تقييمه','مراسلة خاصة'],'ملف الفني: بياناته والاتصال والمراسلة (التقييم يظهر بعد أول تقييم)',30);
  await tap('customer',['مراسلة خاصة'],'يضغط «مراسلة خاصة»',{after:2000});
  await tap('customer',['اكتب رسالة خاصة'],'يضغط خانة الرسالة',{after:600});
  await type('customer','الباب الخلفي لو سمحت','يكتب رسالة خاصة للفني');
  await tap('customer',['إرسال خاص'],'يرسلها',{after:2500});
  await see('customer',['الباب الخلفي'],'الرسالة تظهر في المحادثة الخاصة بعلامة الإرسال',30);
  await tap('worker',['الطلبات'],'الفني يفتح «الطلبات»',{opt:1,timeout:6,after:1500});await tap('worker',['سباكة'],'يفتح شاشة الطلب (دورته)',{opt:1,timeout:10,after:2500});
  await tap('worker',['مراسلة خاصة · العميل'],'الفني يراسل العميل على الخاص من شاشة الطلب',{after:2500});
  await see('worker',['الباب الخلفي'],'الفني يرى رسالة العميل الخاصة',40);
  await tap('worker',['اكتب رسالة خاصة'],'يضغط خانة الرد',{after:600});
  await type('worker','تمام، أنا في الطريق','يرد عليه');
  await tap('worker',['إرسال خاص'],'يرسل الرد',{after:2500});
  await see('customer',['تمام، أنا في الطريق'],'العميل يرى رد الفني في المحادثة الخاصة',40);await sleep(3000)},
 cmpopen:async()=>{await FULL();
  await tap('customer',['خيارات أخرى'],'يفتح «خيارات أخرى»',{opt:1,timeout:5,after:600});
  await tap('customer',['عندي مشكلة'],'العميل: «عندي مشكلة»',{after:1800,timeout:30});
  await tap('customer',['العمل غير مكتمل'],'يختار السبب',{after:2500});await sleep(3000)},
 rworker:async()=>{await tap('owner',['فريقي'],'المالك يفتح «فريقي»',{after:1800});await invite2('owner','محل');await newcomer()},
 rteam:async()=>{await tap('owner',['فريقي'],'المالك يفتح «فريقي»',{after:1800});await invite2('owner','محل');
  await newcomer();
  await tap('owner',['الطلبات'],'المالك يتنقل في الشريط السفلي',{after:900});await tap('owner',['فريقي'],'يعود إلى «فريقي»: تتحدّث العقدة',{after:1800});
  await tap('owner',['شجرة فريقي'],'يفتح «شجرة فريقي»',{after:1800});
  await see('owner',['(تجربة)'],'العقدة تظهر في الشجرة بحالتها',30);await sleep(4000)},
 rshop:async()=>{await tap('area',['فريقي'],'المشرف يفتح «فريقي» (فيه الدعوات وشجرة فريقي)',{after:1800});await invite2('area','محل');await newcomer()},
 rshopw:async()=>{await tap('shop',['فريقي'],'المحل يفتح «فريقي»',{after:1800});await invite2('shop','فني');await newcomer()},
 chase:async()=>{await fetch(location.pathname.replace(/\\/$/,'')+'/auto?on=0',{method:'POST'});await common();
  await waitFor('worker',['سأتأخر'],'الفني لم يضغط «في الطريق». بعد دقيقتين تبدأ ملاحقته',300);
  await see('worker',['سأتأخر'],'تبدأ الملاحقة عند الفني: «العميل ينتظرك» بثلاثة أزرار',5);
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
 ordpages:async()=>{await fetch(location.pathname.replace(/\\/$/,'')+'/auto?on=0',{method:'POST'});await common();
  await waitFor('worker',['سأتأخر'],'الفني لم يتحرك: بعد دقيقتين تبدأ الملاحقة',300);
  await see('worker',['سأتأخر','لا أستطيع'],'أزرار الملاحقة على خريطته (الدورة الرئيسية، لا داخل القروب)',10);
  await waitFor('shop',['ليس عندي فني'],'ينتقل الطلب لمحله',300);
  await tap('shop',['افتح الطلب'],'صاحب المحل يفتح الطلب');
  await see('shop',['إرسال'],'ملف الطلب عند المحل: التاريخ كله',20);
  await see('shop',['إرسال'],'وداخله إجراء التصعيد',20);
  await tap('shop',['ليس عندي فني'],'المحل يضغط «ليس عندي فني» من داخل الطلب');
  await tap('shop',['نعم'],'يؤكد',{opt:1,timeout:8});
  await tap('area',['افتح الطلب'],'مشرف الحي يفتح الطلب',{timeout:120});
  await see('area',['لا يوجد محل'],'داخل الطلب عند المشرف: إجراء التصعيد',20);
  await tap('area',['لا يوجد محل'],'المشرف يضغط «لا يوجد محل» من داخل الطلب');
  await tap('area',['نعم'],'يؤكد',{opt:1,timeout:8});
  await tap('owner',['افتح الطلب'],'المالك يفتح الطلب',{timeout:120});
  await see('owner',['إرسال'],'داخل الطلب عند المالك: إجراء التصعيد',20);
  await see('owner',['إرسال'],'ويرى تاريخه كله',20);
  await tap('owner',['أغلق الطلب'],'المالك يغلق الطلب من داخله');
  await tap('owner',['نعم'],'يؤكد',{opt:1,timeout:8});
  await see('customer',['أُغلق','نعتذر','اطلب'],'العميل يُبلَّغ بالإغلاق',60,{opt:1});
  await tap('customer',['افتح الطلب','سجل الطلب'],'العميل يفتح سجل الطلب (مرجع)',{opt:1,timeout:5});
  await see('customer',['سباكة','أُغلق','نعتذر'],'ملف الطلب عند العميل: كل ما حدث',30);
  await see('customer',['أُغلق','نعتذر','أغلق'],'ويرى فيه إغلاق المالك واعتذاره',15,{opt:1})},
 money:()=>MONEY(),
 settle:()=>SETTLE(),
 full:async()=>{await FULL();
  await tap('customer',['الرئيسية'],'يرجع للرئيسية',{opt:1,timeout:6,after:1200});
  // في النهاية: قروب الطلب (مرجع) بأحداثه كلها عند العميل ثم عند المحل
  await tap('customer',['طلباتي'],'العميل يفتح «طلباتي»',{timeout:15,after:1800});
  await tap('customer',['سباكة'],'العميل يفتح قروب الطلب (مرجع) ليرى أحداث طلبه',{timeout:20,after:2500});
  await see('customer',['تقييم','انحلت المشكلة','إيصال'],'قروب الطلب يعرض أحداث الطلب بالترتيب',20);
  await sleep(3500);
  await tap('shop',['الطلبات'],'المحل يفتح «الطلبات»',{opt:1,timeout:8,after:1500});
  await tap('shop',['سباكة · عميل','سباكة'],'المحل يفتح قروب الطلب المنتهي',{timeout:20,after:2500});
  await see('shop',['قال العميل','الفني','عرضه'],'المحل يرى أحداث الطلب كلها',20);
  await sleep(2500);
  await call('shop','reveal',{text:'اضغط لعرض التفاصيل'});await sleep(1200);
  await tap('shop',['اضغط لعرض التفاصيل'],'المحل يضغط بطاقة الفاتورة فتنفتح تفاصيلها',{timeout:15,after:1500});
  await see('shop',['الإجمالي'],'ظهرت بنود الفاتورة وإجماليها',10);
  await sleep(3500)},
 crowd:()=>FULL(0,async()=>{
  cap('worker','الفني الآن في مهمة. ثلاثة عملاء آخرون يطلبون سباكة في نفس الدقيقة');
  const j=await (await fetch(location.pathname.replace(/\\/$/,'')+'/crowd',{method:'POST'})).json();
  if(!j.ok) fail('worker','تعذّر إنشاء العملاء الثلاثة',{error:JSON.stringify(j)});
  await sleep(2500);await tap('worker',['الجديد'],'الفني يفتح تبويب «الجديد»: لا تصله الطلبات الثلاثة وهو في مهمة، فهي تنتظر فنياً آخر',{opt:1,timeout:8,after:2500});await sleep(5000);await tap('worker',['مهامي'],'يعود إلى مهمته الحالية',{opt:1,timeout:8,after:1500});
  N++;KIND='see';cap('owner','ملاحظة: شاشة المالك الرئيسية لا تُظهر الزحام (لا عدّاد للطلبات المنتظرة)');await sleep(5000);
 }),
 mega2:()=>SC.mega(),
 mega3:()=>SC.mega(),
 mega:async()=>{
  const SKIP={mega:1,mega2:1,mega3:1,big:1,bigapp:1,pgroups:1,pgshop:1}; const keys=${JSON.stringify(SCENARIOS.map(x=>x[0]))}.filter(k=>!SKIP[k]&&SC[k]); keys.unshift('big'); const MUT=['hire','rworker','rteam','rshop','rshopw','profbatch','teamctl','escalate','hirejoin','recruit1','recruit2','recruit3']; { const plain=keys.filter(x=>!MUT.includes(x)&&x!=='guide'&&x!=='big'); const mut=MUT.filter(x=>keys.includes(x)); const hasG=keys.includes('guide'); keys.length=0; ['big'].concat(plain).concat(mut).concat(hasG?['guide']:[]).forEach(x=>keys.push(x)); } const PART=(CURSC==='mega2')?2:1; const HALF=Math.ceil(keys.length/2); const KEYS=PART===1?keys.slice(0,HALF):keys.slice(HALF); keys.length=0; KEYS.forEach(x=>keys.push(x));
  const res=[]; globalThis.__MEGA=1;
  for(let i=0;i<keys.length;i++){ const k=keys[i]; globalThis.__BIG=0; globalThis.__FULLDONE=0; CURSC=k; N=0; KIND='see';
   cap(null,'السيناريو الأكبر '+(i+1)+' من '+keys.length+': '+k+'…'); log({megaStart:k,i:i});
   if(i>0){ try{ await fetch(location.pathname.replace(/\\/$/,'')+'/reset',{method:'POST'}); for(const r of Object.keys(NAME)) rl(r); await sleep(6000);
      for(const r of Object.keys(NAME)){ let ok=false; for(let q=0;q<80&&!ok;q++){ const o=await call(r,'ping',{},2500); ok=o&&o.ready; if(!ok) await sleep(1000) } if(!ok) throw new Error('جوال '+NAME[r]+' لم يجهز') }
      await sleep(4000) }catch(e){ res.push([k,'prep: '+e.message]); log({megaRes:k,ok:false,why:'prep '+e.message}); continue } }
   try{ if(k==='big') globalThis.__BIG=1; await SC[k](); res.push([k,'']); log({megaRes:k,ok:true}) }
   catch(e){ if(String(e.message)==='أُوقف') throw e; res.push([k,String(e.message).slice(0,600)]); log({megaRes:k,ok:false,why:String(e.message).slice(0,160)}) } }
  globalThis.__BIG=0; const bad=res.filter(x=>x[1]); const okn=res.length-bad.length;
  log({megaSummary:{total:res.length,ok:okn,bad:bad}});
  if(bad.length) throw new Error('السيناريو الأكبر: نجح '+okn+' من '+res.length+' — فشل: '+bad.map(x=>x[0]+' ('+x[1].slice(0,420)+')').join(' | '));
  N=0;KIND='see';cap(null,'السيناريو الأكبر: نجحت كل السيناريوهات ('+res.length+')');await sleep(2500)},
 big:async()=>{
  // السيناريو الكبير (قرار المالك 2026-12-29): كل دور بمهامه ثم كل الصفحات في سلسلة واحدة على عالم واحد
  globalThis.__BIG=1;
  await SC.full();              // طلب العميل بدورته كاملة ثم قروبه مرجعاً عند الجميع
  await MONEY();                // المال: إيصال العميل وأرباح الفني والمحل والمشرف
  // التسوية (استلام المحل للعمولة ثم دخل المشرف) داخل MONEY أصلاً، فلا تُكرَّر
  for(const r of ['customer','worker']){ rl(r); await sleep(14000); }   // يعيد فتح الجوال على الرئيسية ليبدأ طلباً جديداً
  await DM();                   // المراسلة الخاصة وخصوصيتها
  await SC.recruit1();          // الدعوات آخراً: المدعوّون أشخاص جدد لا طلبات لهم
  await SC.tryrole();           // المالك يجرّب أدواراً (بيئة التجربة)
  N++;KIND='see';cap('owner','السيناريو الكبير انتهى: دعوات ← طلب ← قروب ← مال ← تسوية ← خاص ← بيئة التجربة');await sleep(3000)},
 bigapp:async()=>{
  // نسخة التطبيق الحقيقي (BrowserStack): نفس السيناريو الكبير بلا قسم الدعوات، لأن الحساب الحي فيه حملة المالك الحقيقية فلا عالم معزولاً لبطاقة المدعو
  globalThis.__BIG=1;
  await SC.full();
  await MONEY();
  for(const r of ['customer','worker']){ rl(r); await sleep(14000); }
  await DM();
  await SC.tryrole();
  N++;KIND='see';cap('owner','السيناريو الكبير (نسخة التطبيق) انتهى: طلب ← قروب ← مال ← خاص ← بيئة التجربة');await sleep(3000)},
 low:()=>FULL('first'),
 cancel:async()=>{
  await sendReq();
  await see('customer',['إلغاء'],'الطلب بانتظار العروض، والعميل يغيّر رأيه: زر «إلغاء» ظاهر في صفحة البحث',60);
  await tap('customer',['إلغاء'],'يضغط «إلغاء»',{after:1500});
  await tap('customer',['غيّرت رأيي'],'يختار السبب: «غيّرت رأيي»',{after:2500});
  N++;KIND='see';cap('customer','العميل يرى «ألغيتَ الطلب» والسبب');await sleep(4000)},
 nofind:async()=>{
  await sendReq();
  await see('customer',['إلغاء'],'الطلب بانتظار فني، ولا فني متصل الآن',60);
  await waitFor('shop',['سباكة · عميل'],'يظهر لصاحب المحل فوراً: طلب سباكة بلا فني',180);
  await see('shop',['سباكة · عميل','سباكة'],'المحل يرى الطلب في مهامه',10);
  await waitFor('area',['سباكة · عميل','سباكة'],'بعد دقيقتين بلا حل يصل لمشرف الحي',300);
  await see('area',['سباكة · عميل','سباكة'],'المشرف يرى الطلب في مهامه',10);
  await waitFor('owner',['سباكة · عميل','سباكة'],'بعد أربع دقائق يصل للمالك',420);
  await see('owner',['سباكة · عميل','سباكة'],'المالك يرى الطلب في مهامه',10)},
};
let CURSC='';let WL=null;async function keepAwake(){try{if(navigator.wakeLock&&!WL){WL=await navigator.wakeLock.request('screen');WL.addEventListener('release',()=>{WL=null})}}catch(e){}}

setInterval(async()=>{if(!document.body.classList.contains('run'))return;const idle=Math.round((Date.now()-LASTP)/1000);const o={hb:1,sc:CURSC,n:N,vis:document.visibilityState,idle};const act=document.body.dataset.act;o.act=act;o.cap=(document.getElementById('cap')||{}).textContent;
 if(idle>=20&&act&&document.visibilityState==='visible'){try{const d=await call(act,'diag',{},4000);o.seen=JSON.stringify(d).slice(0,500)}catch(e){}}log(o)},5000);
function bgBanner(on){let b=document.getElementById('bgb');if(!b){b=document.createElement('div');b.id='bgb';b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:999;background:#e5533d;color:#fff;font-weight:800;text-align:center;padding:10px;font-size:16px;display:none';b.textContent='⏸ الصفحة كانت في الخلفية فتوقّف السيناريو مؤقتاً. ابقَ هنا وسيكمل';document.body.appendChild(b)}b.style.display=on?'block':'none'}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){keepAwake();if(document.body.classList.contains('run')){bgBanner(true);setTimeout(()=>bgBanner(false),6000)}}});
async function run(k){
 CURSC=k;log({start:k,vis:document.visibilityState});
 if(!confirm('يبدأ السيناريو من الصفر: يُلغى أي طلب تجريبي قائم وتُعاد الجوالات الخمسة. نبدأ؟')) return;
 keepAwake();STOP=false;N=0;document.querySelectorAll('.play').forEach(b=>b.disabled=true);document.getElementById('stop').style.display='';document.body.classList.add('run');
 try{
  cap(null,'نجهّز الجوالات الخمسة…');
  await fetch(location.pathname.replace(/\\/$/,'')+'/reset',{method:'POST'});
  for(const r of ${JSON.stringify(ROLES)}) rl(r);
  await new Promise(s=>setTimeout(s,4000));
  let ready=0;for(const r of ${JSON.stringify(ROLES)}){let ok=false;for(let i=0;i<60&&!ok;i++){cap(null,'⏳ تحميل الجوالات '+ready+' من 5 — '+NAME[r]+'…');const o=await call(r,'ping',{},2500);ok=o&&o.ready;if(!ok) await new Promise(s=>setTimeout(s,1000))}if(!ok) throw new Error('جوال '+NAME[r]+' لم يكتمل تحميله');ready++}
  cap(null,'✓ الجوالات الخمسة جاهزة، نبدأ…');log({start:k});
  await new Promise(s=>setTimeout(s,5000));
  await SC[k]();
  N=0;cap(null,'✓ انتهى السيناريو');
 log({end:'ok'}) }catch(e){cap(null,'توقف عند الخطوة '+N+': '+e.message,true)}
 document.querySelectorAll('.kb').forEach(x=>x.style.display='none');
 document.querySelectorAll('.play').forEach(b=>b.disabled=false);document.getElementById('stop').style.display='none';document.body.classList.remove('run');
}
function stop(){STOP=true}
// حارس التعليق: إن لم تتقدم الخطوات 100 ثانية يُسجَّل في الخادم ما يظهر فعلاً على الجوالات الخمسة
let LASTP=Date.now();
setInterval(async()=>{if(!document.body.classList.contains('run')) {LASTP=Date.now();return}
 if(Date.now()-LASTP<100000) return; LASTP=Date.now();
 const out={};for(const r of Object.keys(NAME)){try{const f=await call(r,'find',{texts:['\u0001'],timeout:1});out[r]=f.seen?f.seen.slice(0,30):f.error}catch(e){out[r]=String(e)}}
 log({stall:N,last:document.getElementById('cap').textContent.slice(0,160),seen:out});
 cap(null,'⚠️ توقف التقدم عند الخطوة '+N+' — سُجّل ما على الجوالات في سجل المختبر',true)},10000);
</script></body></html>`;
}

// يعيد true إن عالج الطلب
function handle(req, res, url, { dir, sha, previewCookie, districts }) {
  if (url.pathname.startsWith('/lab5live/')) return live(req, res, url, dir);
  if (url.pathname.includes('/e2e/') && require('./labe2e').handle(req, res, url, { dir, secret })) return true;   // مسارات محاكيات الأجهزة (سرّ المختبر)
  if (url.pathname === '/lab5/drv.js') {   // سائق الجوال (يُحقن في التطبيق على نطاقات الأدوار فقط)
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(__dirname, 'lab5_drv.js'), 'utf8').replace("var PARENT = 'https://moallem.wardyat.net';", 'var PARENT = ' + JSON.stringify(PARENT) + ';')); return true;
  }
  const lg = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/log$/);
  if (lg && req.method === 'POST') {   // سجل تشغيل السيناريو من متصفح المالك: أين توقف ولماذا
    if (lg[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    let b = ''; req.on('data', (c) => { if (b.length < 8000) b += c; });
    req.on('end', () => { try { const f = path.join(dir, 'lab5_runs.log'); if (fs.existsSync(f) && fs.statSync(f).size > 300000) fs.renameSync(f, f + '.1');
      fs.appendFileSync(f, new Date().toISOString() + ' ' + String(req.headers['user-agent'] || '').slice(0, 90) + ' ' + b.replace(/\n/g, ' ') + '\n'); } catch (_) {}
      res.writeHead(204); res.end(); });
    return true;
  }
  const iv = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/invite$/);   // رابط آخر دعوة أنشأها سيناريو التوظيف (يفتحه «المدعو» في الجوال الجديد)
  if (iv && req.method === 'GET') {
    if (iv[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const net = require('./network'); const all = Object.values(net.invites()).filter((i) => /\(تجربة\)/.test(i.name)).sort((a, b) => b.createdAt - a.createdAt);
    const i = all[0]; res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(i ? { link: net.view(i).link, type: i.type, name: i.name, n: all.length } : { link: null })); return true;
  }
  const ov = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/overview$/);   // قراءة فقط: ملخص الأحياء كما يراه المالك
  if (ov && req.method === 'GET') { if (ov[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; } const o = require('./areas').overview({ type: 'owner', id: 'lab' }); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ n: o.items.length, launch: o.items.filter((r) => r.launch || r.id === 'dy1o47h'), first: o.items[0] })); return true; }
  const oc = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/ownercontacted$/);   // محلات راسلها المالك بيده: لا يراسلها المشرف
  if (oc && req.method === 'POST') {
    if (oc[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
      let phones = []; try { phones = (JSON.parse(b || '{}').phones || []).map(String); } catch (_) { /* لا شيء */ }
      const st = require('./store'); let n = 0; for (const sh of Object.values(st.data().shops || {})) if (sh.phone && phones.includes(String(sh.phone)) && !sh.ownerContactedAt) { sh.ownerContactedAt = Date.now(); n++; }
      st.save(); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, marked: n }));
    });
    return true;
  }
  const dc = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/discover$/);   // سحب محلات حي واحد من Google ضمن السقفين (بأمر المالك)
  if (dc && req.method === 'POST') {
    if (dc[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const q = url.searchParams; const done = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const dd = require('./districts').list().find((x) => x.id === q.get('d'));
    if (!dd) { done({ ok: false, error: 'no district' }); return true; }
    const places = require('./places'); const out = { district: dd.name, crafts: {} };
    (async () => { for (const c of String(q.get('c') || '').split(',').filter(Boolean)) { try { out.crafts[c] = await places.discover({ craft: c, lat: dd.lat, lng: dd.lng }); } catch (e) { out.crafts[c] = { error: String(e && e.message || e) }; } } out.usage = places.usage()[places.monthKey()] || 0; out.cap = places.cap(); done(out); })();
    return true;
  }
  const cw = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/crowd$/);   // ثلاثة عملاء تجريبيين يطلبون سباكة معاً (يُلغيهم reset)
  if (cw && req.method === 'POST') {
    if (cw[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    crowd(dir).then((o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); }, (e) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: String(e && e.message || e) })); });
    return true;
  }
  const au = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/auto$/);   // تشغيل/إيقاف الخطوات التلقائية للفني (الملاحقة تحتاج فنياً لا يتحرك)
  if (au && req.method === 'POST') {
    if (au[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const L = d().lab5; if (L) { L.auto = url.searchParams.get('on') !== '0'; store.save(); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); return true;
  }
  const ag = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/age$/);   // يقدّم قيود الحصص لما قبل الشهر فتظهر مهمة الصرف
  if (ag && req.method === 'POST') {
    if (ag[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const paid = url.searchParams.get('paid') === '1';   // يقدّم تسجيل الصرف 4 أيام ويشغّل فحص «وصلت تلقائياً»
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, n: paid ? agePaid() : ageShares() })); return true;
  }
  const jn = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/join$/);   // يقبل المدعو دعوته: يُنشأ حسابه الحقيقي مربوطاً بمن دعاه، ويصير جوال الدور المذكور هو
  if (jn && req.method === 'POST') {
    if (jn[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const q = url.searchParams; const out = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const db = d(); const L = db.lab5 || (db.lab5 = { users: {}, tokens: {} }); L.as = L.as || {};
    const inv = Object.values(require('./network').invites()).find((i) => String(i.phone || '').endsWith(String(q.get('phone') || '#')) && /\(تجربة\)/.test(i.name));
    if (!inv) { out({ ok: false, error: 'لا دعوة بهذا الرقم' }); return true; }
    const role = q.get('role'); const now = Date.now();
    const u = { id: store.id('u'), phone: inv.phone, name: inv.name, role: inv.type === 'worker' ? 'worker' : 'customer', test: true, lab: true, recOk: false, createdAt: now }; db.users[u.id] = u;
    if (inv.type === 'worker') {
      const w = { id: store.id('w'), userId: u.id, phone: inv.phone, name: inv.name, craft: inv.hireCraft || 'plumbing', slug: 'lab5j-' + now.toString(36), claimed: true, verified: true, online: true, test: true, jobs: 0, rating: 0, ratingCount: 0, partnerId: inv.shopPartnerId, partnerSince: now, partnerRemoved: null, lat: 21.5433, lng: 39.1728, vouchedBy: inv.shopPartnerId, approvedAt: now, createdAt: now };
      if (inv.recruitedBy && inv.recruitedBy !== w.id) w.recruitedBy = inv.recruitedBy;   // كما في network.js: جلبه فني زميل
      db.workers[w.id] = w; L.joinedWorkerId = w.id;
    } else if (inv.type === 'shop') {
      const sh = { id: store.id('s'), name: inv.name, phone: inv.phone, status: 'responsible', source: 'signup', craft: inv.hireCraft || 'plumbing', crafts: [inv.hireCraft || 'plumbing'], lat: 21.5433, lng: 39.1728, test: true, lab: true, userId: u.id, supervisorId: inv.by.type === 'supervisor' ? inv.by.id : labSupId(), createdAt: now };
      (db.shops = db.shops || {})[sh.id] = sh;
      const pt = { id: store.id('p'), name: inv.name, phone: inv.phone, type: 'shop', shopId: sh.id, area: 'حي التجربة', token: store.token(), status: 'active', consent: true, userId: u.id, test: true, createdAt: now };
      (db.partners = db.partners || {})[pt.id] = pt; L.joinedPartnerId = pt.id; inv.partnerId = pt.id;
    }
    if (inv.type === 'supervisor') {
      const email = `lab-sup-${now.toString(36)}@dalleni.invalid`; Object.assign(u, { email, emailVerified: true, role: 'customer' });
      (db.staff = db.staff || {})[sha('email:' + email)] = { name: inv.name, role: 'area', email, at: now, districts: inv.district ? [inv.district] : districts(), phone: inv.phone, invitedBy: inv.by.id, test: true, lab: true };
      inv.staffId = sha('email:' + email).slice(0, 10);
    }
    inv.userId = u.id; inv.boundAt = now; inv.doneAt = now; if (role) L.as[role] = u.id;
    store.save(); out({ ok: true, type: inv.type, userId: u.id, role: role || null }); return true;
  }
  const at = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/areaturn$/);   // سيناريو التصعيد: يمرّ الطلب بالمشرف (في المختبر لا مشرف «حقيقي» غير تجريبي)
  if (at && req.method === 'POST') { if (at[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; } const L = d().lab5 || (d().lab5 = { users: {}, tokens: {} }); L.areaTurn = true; store.save(); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); return true; }
  const we = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/wend$/);   // يُقدّم إنجاز آخر طلب تجريبي 8 أيام لتنتهي مدة ضمانه
  if (we && req.method === 'POST') {
    if (we[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const lab = new Set(Object.values(L.users || {}));
    const r0 = Object.values(db.requests || {}).filter((x) => lab.has(x.customerId) && x.status === 'done').sort((a, b) => b.createdAt - a.createdAt)[0];
    if (r0) { r0.doneAt = Date.now() - 8 * 86400e3; store.save(); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: !!r0 })); return true;
  }
  const ngs = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/nagset$/);   // سيناريو «مرشدك يلحّ»: فريق غير متصل/متصل، ويوم التحصيل/السداد
  if (ngs && req.method === 'POST') {
    if (ngs[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const w = db.workers[L.workerId]; const stt = url.searchParams.get('state'); const out = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!w) { out({ ok: false }); return true; }
    const team = Object.values(db.workers || {}).filter((x) => x.partnerId && x.partnerId === w.partnerId);
    if (stt === 'offline') team.forEach((x) => { x.online = false; });
    if (stt === 'online') w.online = true;
    if (stt === 'due') { db.commissions = (db.commissions || []).filter((c) => c.id !== 'lab-nag'); db.commissions.push({ id: 'lab-nag', workerId: w.id, requestId: 'lab-nag', amount: 75, status: 'due', at: Date.now() - 40 * 86400e3, dueAt: Date.now() - 6 * 86400e3, kind: 'commission' }); }
    if (stt === 'paid') { (db.commissions || []).forEach((c) => { if (c.workerId === w.id && c.status === 'due') { c.status = 'paid'; c.paidAt = Date.now(); } }); }
    store.save(); out({ ok: true, team: team.length, state: stt }); return true;
  }
  const st = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/(seedteam|teamstate)$/);   // تجهيز/قراءة سيناريو التحكم بالفريق: مستحق على الفني + محل بديل، ثم الحالة من قاعدة البيانات
  if (st && (req.method === 'POST' || st[2] === 'teamstate')) {
    if (st[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const rq = url.searchParams.get('role'); const w = rq ? Object.values(db.workers || {}).find((x) => x.userId === ((L.as || {})[rq] || (L.users || {})[rq])) : db.workers[L.workerId]; const out = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!w) { out({ ok: false }); return true; }
    if (st[2] === 'seedteam') {
      let p2 = (db.partners || {})[L.partner2Id];
      if (!p2) { const sh2 = { id: store.id('s'), name: 'محل بديل', phone: '966500009970', status: 'responsible', source: 'manual', craft: 'plumbing', lat: 21.5433, lng: 39.1728, test: true, lab: true, supervisorId: labSupId(), createdAt: Date.now() }; (db.shops = db.shops || {})[sh2.id] = sh2;
        const u2 = { id: store.id('u'), phone: '966500009970', name: 'محل بديل', role: 'customer', test: true, lab: true, createdAt: Date.now() }; db.users[u2.id] = u2;
        p2 = { id: store.id('p'), name: 'محل بديل', phone: '966500009970', userId: u2.id, type: 'shop', shopId: sh2.id, area: 'حي التجربة', token: store.token(), status: 'active', test: true, maxUnrated: 50, createdAt: Date.now() }; (db.partners = db.partners || {})[p2.id] = p2; L.partner2Id = p2.id; }
      db.commissions = (db.commissions || []).filter((c) => c.id !== 'lab-due'); db.commissions.push({ id: 'lab-due', workerId: w.id, requestId: 'lab-due', amount: 120, status: 'due', createdAt: Date.now() - 6 * 86400e3, at: Date.now() - 6 * 86400e3, kind: 'commission' });
      store.save(); out({ ok: true, p2: p2.id }); return true;
    }
    const th = [].concat(...Object.values(db.chats || {}).filter((c) => c.pair.includes(w.userId)).map((c) => c.msgs.map((m) => ({ sys: m.sys, name: (db.users[m.from] || {}).name || '', text: m.text, at: m.at })))); const log = (db.collectionLog || {})[w.id] || [];
    out({ ok: true, workerId: w.id, recruitedBy: w.recruitedBy || null, paused: !!w.paused, partnerId: w.partnerId, partner2: L.partner2Id || null, partnerName: ((db.partners || {})[w.partnerId] || {}).name, msgs: th.map((m) => (m.sys ? '[sys] ' : '') + m.name + ': ' + m.text), reminded: log.length, shop1Status: ((db.partners || {})[L.partnerId] || {}).status });
    return true;
  }
  const idb = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/inboxdbg$/);   // ما رآه صندوق الرسائل للمالك (تشخيص)
  if (idb && req.method === 'GET') { if (idb[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(d().__inboxDbg || null)); return true; }
  const ivs = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/invs$/);   // حالة كل الدعوات كما يراها الخادم (للتشخيص وللتحقق)
  if (ivs && req.method === 'GET') { if (ivs[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; } const N = require('./network'); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(Object.values(N.invites()).map((i) => { const v = N.view(i); return { name: i.name, type: i.type, by: i.by && i.by.type, status: v.status, n: v.stg && v.stg.n, bound: !!i.boundAt, done: !!i.doneAt, msgs: i.msgs || null, profile: v.profile }; }))); return true; }
  const trs = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/tree$/);   // شجرة الفريق كما يبنيها الخادم لدور في المختبر (للتحقق)
  if (trs && req.method === 'GET') {
    if (trs[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const rl = url.searchParams.get('role') || 'owner'; const u = db.users[(L.as || {})[rl] || (L.users || {})[rl]];
    const who = rl === 'owner' ? { role: 'owner' } : rl === 'area' ? { role: 'area' } : null; const flat = (n, lv) => [lv + n.kind + ':' + n.name + ':' + n.state].concat(...(n.children || []).map((c) => flat(c, lv + '-')));
    let out = { ok: false }; try { const T = require('./teamctl').tree(u, who); out = { ok: true, rows: [].concat(...T.roots.map((n) => flat(n, ''))) }; } catch (e) { out = { ok: false, error: e.message }; }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); return true;
  }
  const ssp = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/seedsupport$/);   // عميل المختبر يراسل الدعم (ليظهر صف «راسلنا» في رسائل المالك)
  if (ssp && req.method === 'POST') {
    if (ssp[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const uid = (L.users || {}).customer; const u = db.users[uid];
    if (u) { db.support = db.support || {}; const t = (db.support[uid] = db.support[uid] || { userId: uid, name: u.name || 'عميل', messages: [], at: 0, unread: 0 }); t.messages.push({ id: store.id('s'), from: 'user', text: 'السلام عليكم اريد المساعدة', at: Date.now() }); t.at = Date.now(); t.unread = (t.unread || 0) + 1; store.save(); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: !!u })); return true;
  }
  const srv = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/seedreview$/);   // رأي عميل بتعليق على آخر طلب منجز (ليظهر في ملف الفني)
  if (srv && req.method === 'POST') {
    if (srv[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const lab = new Set(Object.values(L.users || {}));
    const r0 = Object.values(db.requests || {}).filter((x) => lab.has(x.customerId) && x.status === 'done').sort((a, b) => b.createdAt - a.createdAt)[0];
    if (r0) { r0.review = { ...(r0.review || {}), workerRating: 4, comment: 'شغل نظيف وسريع، شكراً', at: Date.now() - 2 * 86400e3, lab: true }; store.save(); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: !!r0 })); return true;
  }
  const cst = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/(chatstate|seedoldchat)$/);   // المحادثة الموحّدة: قراءة ما يراه الخادم بين دورين + زرع رسائل قديمة بطلب سابق
  if (cst) {
    if (cst[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const q = url.searchParams; const out = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const uidOf = (r) => (L.as || {})[r] || (L.users || {})[r]; const CX = require('./chatx');
    if (cst[2] === 'seedoldchat') {
      const lab = new Set(Object.values(L.users || {})); const r0 = Object.values(db.requests || {}).filter((x) => lab.has(x.customerId) && x.assignedWorkerId).sort((a, b) => b.createdAt - a.createdAt)[0];
      const w = r0 && db.workers[r0.assignedWorkerId]; const pt = w && (db.partners || {})[w.partnerId];
      if (!r0 || !w || !pt) { out({ ok: false, error: 'لا طلب' }); return true; }
      const wp = 't.' + w.id; const k = r0.id + '|' + [wp, 's'].sort().join('~'); const yr = Date.now() - 365 * 86400e3;
      db.dms = db.dms || {}; db.dms[k] = { root: r0.id, pair: [wp, 's'].sort(), msgs: [{ id: 'old1', from: 's', text: 'رسالة قديمة من قبل سنة: لا تنسَ قطع الغيار', at: yr }, { id: 'old2', from: wp, text: 'تمام يا معلم، جهّزتها', at: yr + 3600e3 }], seen: {}, at: yr, uids: { [wp]: w.userId, s: pt.userId } };
      store.save(); out({ ok: true, root: r0.id }); return true;
    }
    const A = db.users[uidOf(q.get('a'))], B = db.users[uidOf(q.get('b'))]; if (!A || !B) { out({ ok: false, error: 'مستخدم غير موجود' }); return true; }
    const who = q.get('a') === 'owner' ? { role: 'owner' } : q.get('a') === 'area' ? { role: 'area' } : null;
    const v = CX.view(A, who, B.id, { mark: false, allowEmpty: true });
    out({ ok: v.ok, team: v.team, orders: v.orders, msgs: (v.msgs || []).map((m) => ({ text: m.text, photo: !!m.photo, tag: m.tag, mine: m.mine, old: Date.now() - m.at > 300 * 86400e3 })) }); return true;
  }
  const mk = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/mkinv$/);   // يجهّز دعوة بالمسار الحقيقي نفسه (network.add) من صاحب دور في المختبر، لتجهيز ما أثبته السيناريو السابق
  if (mk && req.method === 'POST') {
    if (mk[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const q = url.searchParams; const by0 = q.get('by'); const out = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const u = db.users[(L.as || {})[by0 === 'sup' ? 'area' : by0]];
    let by = null, extra = {};
    if (by0 === 'owner') by = { type: 'owner', id: 'owner', name: 'إدارة معلم' };
    else if (by0 === 'sup' && u) by = { type: 'supervisor', id: sha('email:' + u.email).slice(0, 10), name: u.name };
    else if (by0 === 'shop' && u) { const pt = Object.values(db.partners || {}).find((x) => x.userId === u.id); if (pt) { by = { type: 'shop', id: pt.id, name: pt.name }; extra = { shopPartnerId: pt.id }; } }
    else if (by0 === 'worker' && u) { const w = Object.values(db.workers || {}).find((x) => x.userId === u.id); const pt = w && db.partners[w.partnerId]; if (w && pt) { by = { type: 'worker', id: w.id, name: w.name }; extra = { shopPartnerId: pt.id, recruitedBy: w.id }; } }
    if (!by) { out({ ok: false, error: 'لا مُرسِل' }); return true; }
    const r = require('./network').add(q.get('type'), [{ name: q.get('name') || 'فلان (تجربة)', phone: q.get('phone') }], by, extra, (p0) => String(p0 || '').replace(/\D/g, '').replace(/^0/, '966'));
    store.save(); out({ ok: !!(r.added && r.added.length), r }); return true;
  }
  const upl = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/uploads$/);   // ما رُفع فعلاً من جوال دور: السجل في قاعدة البيانات + وجود الملف على القرص وحجمه
  if (upl && req.method === 'GET') {
    if (upl[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const rk = url.searchParams.get('role') || 'area'; const u = db.users[(L.as || {})[rk] || (L.users || {})[rk]];
    const sub = { photo: 'photos', id: 'ids', vehicle: 'private' }; const out = { ok: !!u, name: u && u.name, bio: u && u.bio, uploads: [], vehicle: null, idStatus: null, photo: null };
    const wk = u && Object.values(db.workers || {}).find((x) => x.userId === u.id); const V = (wk && wk.vehicle) || (u && u.vehicle); if (V) out.vehicle = { type: V.type, plate: V.plate, status: V.status };
    if (u) { out.idStatus = (wk && wk.idStatus && wk.idStatus !== 'none' ? wk.idStatus : null) || u.idStatus || null; out.photo = (wk && wk.photo) || u.photo || null; }
    for (const x of (u && u.uploads) || []) { let size = null; try { size = fs.statSync(path.join(dir, sub[x.kind], path.basename(x.file))).size; } catch (_) {} out.uploads.push({ kind: x.kind, bytes: x.bytes, onDisk: size }); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); return true;
  }
  const cp = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/compare$/);   // قاعدة «قروب واحد للجميع»: ما يراه كل دور في آخر طلب تجريبي
  if (cp && req.method === 'GET') {
    if (cp[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const db = d(); const L = db.lab5 || {}; const cf = require('./casefile'); const lab = new Set(Object.values(L.users || {}));
    const r0 = Object.values(db.requests || {}).filter((x) => lab.has(x.customerId)).sort((a, b) => b.createdAt - a.createdAt)[0];
    const out = {};
    if (r0) { const U = (k) => db.users[L.users[k]]; const W = { customer: [U('customer'), {}], worker: [U('worker'), {}], shop: [U('shop'), {}], area: [U('area'), { who: { role: 'area' }, inScope: () => true }], owner: [U('owner'), { who: { role: 'owner' } }] };
      for (const [k, [u, ctx]] of Object.entries(W)) { try { const c = cf.open(u, r0.id, ctx); out[k] = c ? cf.view(c).items.map((i) => i.id) : null; } catch (e) { out[k] = 'err ' + e.message; } } }
    L.lastCompare = out; store.save();
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); return true;
  }
  const sp = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/seedprofile$/);   // صورة ومعرض وسيارة لفني التجربة (ملفات حقيقية) لاختبار عرض الملف
  if (sp && req.method === 'POST') {
    if (sp[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const zlib = require('zlib'); const db = d(); const L = db.lab5 || {}; const w = db.workers[L.workerId];
    const png = (rgb) => { const W = 96, raw = Buffer.alloc((W * 3 + 1) * W); for (let y = 0; y < W; y++) { raw[y * (W * 3 + 1)] = 0; for (let x = 0; x < W; x++) { const o = y * (W * 3 + 1) + 1 + x * 3; const f = (x + y) % 32 < 16 ? 1 : 0.7; raw[o] = rgb[0] * f; raw[o + 1] = rgb[1] * f; raw[o + 2] = rgb[2] * f; } }
      const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
      const crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
      const ch = (t, b) => { const l = Buffer.alloc(4); l.writeUInt32BE(b.length); const tb = Buffer.concat([Buffer.from(t), b]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(tb)); return Buffer.concat([l, tb, c]); };
      const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(W, 4); ih[8] = 8; ih[9] = 2;
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); };
    if (!w) { res.writeHead(200); res.end('{"ok":false}'); return true; }
    const pdir = path.join(dir, 'photos'); fs.mkdirSync(pdir, { recursive: true });
    const put = (n, rgb) => { fs.writeFileSync(path.join(pdir, n), png(rgb)); return '/photos/' + n; };
    w.photo = put('lab-w-photo.png', [30, 150, 140]); w.gallery = [put('lab-w-g1.png', [200, 120, 40]), put('lab-w-g2.png', [60, 110, 200]), put('lab-w-g3.png', [150, 60, 170])];
    w.vehicle = { type: 'تويوتا هايلكس', color: 'أبيض', plate: 'ABC 1234', image: null, status: 'verified', at: Date.now() }; w.hasCar = true; store.save();
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); return true;
  }
  const od = url.pathname.match(/^\/lab5\/([a-f0-9]{24})\/overdue$/);   // يُقدّم مهلة أي شكوى مفتوحة لتنتهي فتُصعَّد تلقائياً (المحل ← المشرف ← المالك)
  if (od && req.method === 'POST') {
    if (od[1] !== secret(dir)) { res.writeHead(404); res.end(); return true; }
    const T = require('./tickets'); let n = 0;
    for (const t of Object.values(T.all())) if (['open_supervisor', 'open_area'].includes(t.status)) { t.dueAt = Date.now() - 1000; n++; }
    store.save(); try { T.sweep(); } catch (_) {}
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, n })); return true;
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
  if (!m[2]) { res.writeHead(200, H); res.end(page(m[1], url.searchParams.get('shell') === '3')); return true; }
  const role = m[2]; if (!ROLES.includes(role)) return no();
  const t = ensure(role, { sha, districts });
  const flags = ['intro_seen', 'tour_customer', 'tour_worker', 'tour_staff', 'lang_asked', 'est_later'];
  res.writeHead(200, { ...H, 'set-cookie': `${previewCookie()}; Path=/; Max-Age=2592000; HttpOnly;${LOCAL ? '' : ' Secure;'} SameSite=Lax` });
  res.end(`<!doctype html><meta charset="utf-8"><script>localStorage.setItem('flutter.token',${JSON.stringify(JSON.stringify(t))});${JSON.stringify(flags)}.forEach(function(k){localStorage.setItem('flutter.'+k,'true')});location.replace('/${url.searchParams.get("shell") === "3" ? "?shell=3" : ""}');</script>`);
  return true;
}

// بداية السيناريو من الصفر: تُلغى طلبات العالم التجريبي الجارية وتُغلق ملاحقاتها، والفني غير متصل
async function crowd() {
  const db = d(); const L = db.lab5; if (!L) return { ok: false, error: 'المختبر غير مهيّأ' };
  const http = require('http'); const out = [];
  for (let i = 1; i <= 3; i++) {
    const key = 'crowd' + i; let u = db.users[L.users[key]];
    if (!u) { u = { id: store.id('u'), phone: '9665000099' + (70 + i), createdAt: Date.now() }; db.users[u.id] = u; L.users[key] = u.id; }
    Object.assign(u, { role: 'customer', name: `عميل ${i + 1} (تجربة)`, test: true, lab: true, recOk: false });
    const t = store.token(); db.sessions[t] = u.id; store.save();
    const body = JSON.stringify({ craft: 'plumbing', lat: 21.5433 + i * 0.001, lng: 39.1728, desc: `تسريب مياه، عميل ${i + 1}` });
    out.push(await new Promise((ok) => { const rq = http.request({ host: '127.0.0.1', port: Number(process.env.PORT || 8080), path: '/api/requests', method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t, 'content-length': Buffer.byteLength(body) } }, (r) => { r.resume(); r.on('end', () => ok(r.statusCode === 200)); }); rq.on('error', () => ok(false)); rq.end(body); }));
  }
  return { ok: out.every(Boolean), n: out.filter(Boolean).length };
}

function reset() {
  const db = d(); const L = db.lab5; if (!L) return { ok: true, n: 0 };
  L.auto = true; L.as = {}; L.areaTurn = false;
  try { const inv = require('./network').invites(); for (const [k, v] of Object.entries(inv)) if (/\(تجربة\)/.test(v.name)) delete inv[k]; } catch (e) { /* لا شيء */ }   // دعوات التوظيف التجريبية تُمحى
  const lab = new Set(Object.values(L.users || {})); let n = 0; const now = Date.now();
  for (const r of Object.values(db.requests || {})) {
    if (lab.has(r.customerId) && r.status === 'done' && !r.review) r.review = { workerRating: 5, shopRating: null, comment: '', at: now, lab: true };   // طلب تجريبي لم يُقيَّم لا يبقى على خريطة العميل
    if (!lab.has(r.customerId) || ['done', 'cancelled', 'expired'].includes(r.status)) continue;
    r.status = 'cancelled'; r.cancelledAt = now; r.cancelReason = 'mistake'; r.followed = { kind: 'lab', at: now };
    if (r.chase && !r.chase.closedAt) { r.chase.closedAt = now; r.chase.outcome = 'lab-reset'; }
    n++;
  }
  const gone = new Set();
  for (const [id, r] of Object.entries(db.requests || {})) {   // قوائم نظيفة: تُحذف الطلبات التجريبية المنتهية (حسابات المختبر فقط) فلا تزاحم الطلب الجديد
    if (lab.has(r.customerId)) { delete db.requests[id]; gone.add(id); }
  }
  if (gone.size) {   // بقايا الطلبات المحذوفة (قيود وعمولات المختبر) تُحذف معها كي لا تبقى يتيمة
    db.ledger = (db.ledger || []).filter((e) => !gone.has(e.requestId));
    db.commissions = (db.commissions || []).filter((c) => !gone.has(c.requestId));
  }
  for (const k of Object.keys(db.staff || {})) if (/^lab-sup-/.test((db.staff[k] || {}).email || '')) delete db.staff[k];
  { const keep = new Set(Object.values(L.users || {}));   // بقايا الانضمام والتوظيف (فنيون/محلات/مستخدمون مدعوون) تُمحى فيعود العالم كما بدأ
    for (const [id, x] of Object.entries(db.workers || {})) if (x.test && x.userId && !keep.has(x.userId) && (db.users[x.userId] || {}).lab) delete db.workers[id];
    for (const [id, x] of Object.entries(db.partners || {})) if (x.test && id !== L.partnerId && x.userId && !keep.has(x.userId) && (db.users[x.userId] || {}).lab) delete db.partners[id];
    for (const [id, x] of Object.entries(db.shops || {})) if (x.test && x.lab && x.userId && !keep.has(x.userId)) delete db.shops[id];
    for (const [id, x] of Object.entries(db.users || {})) if (x.lab && !keep.has(id)) delete db.users[id];
    for (const [id, x] of Object.entries(db.workers || {})) if (id !== L.workerId && (x.test || /^lab5/.test(x.slug || '')) && !keep.has(x.userId)) delete db.workers[id];
    const NM = { shop: 'محل تجربة', worker: 'فني تجربة', area: 'مشرف تجربة', owner: 'مالك تجربة' };   // أسماء الأدوار تعود (سيناريو الملف الشخصي يضيف حرفاً)
    for (const [k, nm] of Object.entries(NM)) { const u = db.users[(L.users || {})[k]]; if (u) u.name = nm; }
    { const w0 = db.workers[L.workerId]; if (w0) w0.name = 'فني تجربة'; const pt0 = (db.partners || {})[L.partnerId]; if (pt0) pt0.name = 'محل تجربة'; }
    for (const k of ['worker', 'shop', 'area', 'owner', 'customer']) { const u = db.users[(L.users || {})[k]]; if (u) { delete u.uploads; delete u.photo; delete u.vehicle; delete u.idStatus; delete u.bio; } }   // ملف الفني يعود فارغاً: لا هوية ولا صورة ولا سيارة
    { const w1 = db.workers[L.workerId]; if (w1) { w1.idStatus = 'none'; delete w1.photo; delete w1.vehicle; delete w1.idPhoto; delete w1.bio; } }
    L.joinedWorkerId = null; L.joinedPartnerId = null; }
  const w = db.workers[L.workerId]; if (w) w.online = false;
  for (const c of db.commissions || []) if (c.workerId === L.workerId && c.status === 'due') c.status = 'void';   // لا «مستحق عليك» يزاحم الطلب الجديد
  for (const id of lab) if (db.users[id]) db.users[id].recOk = false;
  store.save(); return { ok: true, n };
}
// يحقن سائق الجوال في صفحة التطبيق على نطاقات الأدوار وحدها
function injectIndex(req, res, file) {
  if (!ROLES.some((r) => host(r) === String(req.headers.host || ''))) return false;
  const h = fs.readFileSync(file, 'utf8').replace('<head>', '<head><script src="/lab5/drv.js"></script>');   // في الرأس: قبل أن يطلب التطبيق الموقع
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }); res.end(h); return true;
}

// ── عالم الجوالات الخمسة: طلب عميلها التجريبي لا يمر إلا بمحلها ومشرفها ومالكها (أمر المالك 2026-12-11)
const isLabReq = (r) => !!(r && (d().users[r.customerId] || {}).lab);
const labShop = () => { const L = d().lab5; const p = L && (d().partners || {})[L.partnerId]; return p && p.status === 'active' ? p : null; };
const isLabShop = (pt) => !!(pt && d().lab5 && pt.id === d().lab5.partnerId);
const labSupId = () => crypto.createHash('sha256').update('email:lab-area@dalleni.invalid').digest('hex').slice(0, 10);
const LAB_H = [2 / 60, 4 / 60];   // دقيقتان حتى المشرف، وأربع حتى المالك

const autoOk = (r) => !isLabReq(r) || (d().lab5 || {}).auto !== false;
/** المختبر: يجعل قيود حصص المحل والمشرف لفنيّ التجربة «من الشهر الماضي» فتظهر مهمة الصرف الشهري (الاختبار لا ينتظر نهاية الشهر) */
function ageShares() {
  const db = d(); const L = db.lab5; if (!L) return 0; const before = require('./invoices').monthStart() - 86400e3; let n = 0;
  for (const e of db.ledger || []) if (e.workerId === L.workerId && e.status === 'accrued' && e.at > before) { e.at = before; n++; }
  for (const c of db.commissions || []) if (c.workerId === L.workerId && c.viaShop && c.at > before) { c.at = before; n++; }   // عمولات المحل تُقفل شهرها أيضاً
  store.save(); return n;
}
function agePaid() {
  const db = d(); const L = db.lab5; if (!L) return 0; let n = 0;
  for (const e of db.ledger || []) if (e.workerId === L.workerId && e.status === 'paid' && !e.ack) { e.paidAt = Date.now() - 4 * 86400e3; n++; }
  const k = require('./invoices').autoAck(); store.save(); return n + ':' + k;
}
module.exports = { ageShares, autoOk, handle, ensure, reset, injectIndex, ROLES, host, secret, isLabReq, labShop, isLabShop, labSupId, LAB_H };
