'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const E=require('../site/engine.js');
const SITE=path.join(__dirname,'..','site'),DATA=process.env.DATA_DIR||path.join(__dirname,'..','data'),DB=path.join(DATA,'db.json');
const ORIGIN=process.env.ORIGIN||'https://talaqa.wardyat.net';
const C=JSON.parse(fs.readFileSync(path.join(SITE,'content.json'),'utf8'));
let CEN={kids:{a:[],b:[]}};try{CEN=JSON.parse(fs.readFileSync(path.join(SITE,'content_en.json'),'utf8'))}catch(e){}
const ITEMS={};for(const k of Object.keys(C.kids))for(const it of C.kids[k]){it.lang='ar';it.track=k;ITEMS[it.id]=it}
for(const k of Object.keys(CEN.kids))for(const it of CEN.kids[k])ITEMS[it.id]=it;
const langOf=k=>k.lang==='en'?'en':'ar';
fs.mkdirSync(DATA,{recursive:true});
const rid=(n=12)=>crypto.randomBytes(n).toString('base64url');
const trackOf=age=>age<=11?'a':'b';
const DEF=(id,name,track,lang)=>({id,name,lang:lang==='en'?'en':'ar',track,age:track==='a'?9:14,level:track==='a'?1:2,tash:'auto',font:40,ruler:false,face:'naskh',helpDelay:6,autoHelp:true,lock:false,placed:false,levelLog:[],log:[]});
let db={parent:rid(),ik:rid(18),kids:{a:DEF('a','الصغير','a'),b:DEF('b','الكبير','b')},diag:[]};
try{db=Object.assign(db,JSON.parse(fs.readFileSync(DB,'utf8')))}catch(e){}
for(const [id,k] of Object.entries(db.kids)){const d=DEF(id,k.name,k.track||(id==='b'?'b':'a'),k.lang);for(const f of Object.keys(d))if(k[f]===undefined)k[f]=d[f];if(k.helpDelay===4)k.helpDelay=6;if(k.log.length&&!k.placedSet){k.placed=true;k.placedSet=1}}
const save=()=>{fs.writeFileSync(DB+'.tmp',JSON.stringify(db));fs.renameSync(DB+'.tmp',DB);};save();
try{fs.writeFileSync(path.join(DATA,'PARENT_LINK.txt'),'/p/'+db.parent+'\n')}catch(e){}
const today=()=>new Date(Date.now()+3*3600e3).toISOString().slice(0,10);
const add=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ───── جلسة: تحقق وتلخيص ─────
const stallOf=(r,n)=>Number.isInteger(r.stall)&&r.stall>=0&&r.stall<n?{stall:r.stall}:{};   // الكلمة التي توقف عندها الولد توقفاً طويلاً فأُنهيت الجلسة
function cleanRun(r,n){const secs=clamp(Math.round(+r.secs||0),1,1800);
 if(r.mode==='plain')return{mode:'plain',secs,w:new Array(n).fill(0),errs:[]};   // نص فقط بلا استماع (طلب المالك): لا دقة ولا سرعة تُقاس
 if(r.mode==='live'&&Array.isArray(r.w)&&r.w.length===n){
  const w=r.w.map(x=>clamp(x|0,0,15)),g=(Array.isArray(r.g)?r.g:[]).slice(0,n).map(x=>clamp(x|0,0,600));
  const subs=(Array.isArray(r.subs)?r.subs:[]).slice(0,12).filter(s=>Array.isArray(s)&&s[0]>=0&&s[0]<n).map(s=>[s[0]|0,String(s[1]||'').slice(0,30)]);
  return{mode:'live',secs,w,g,subs,helps:clamp(+r.helps|0,0,99),...stallOf(r,n)}}
 if(r.mode==='guided'&&Array.isArray(r.w)&&r.w.length===n){   // قراءة موجَّهة تسلسلية (بلا تفريغ صوتي): زمن كل كلمة محفوظ
  const w=r.w.map(x=>clamp(x|0,0,15)),g=(Array.isArray(r.g)?r.g:[]).slice(0,n).map(x=>clamp(x|0,0,600));
  return{mode:'guided',secs,w,g,subs:[],helps:clamp(+r.helps|0,0,99),...stallOf(r,n)}}
 const errs=[...new Set((r.errs||[]).map(Number).filter(i=>i>=0&&i<n))];
 const w=new Array(n).fill(0);errs.forEach(i=>w[i]=1);return{mode:'manual',secs,w,errs}}
const sumOf=run=>E.summarize(run.w,run.secs);
// قراءة موجَّهة صحيحة: مرّ على كل الكلمات وبزمن لا يقل عن الحد المعقول (≈0.55ث للكلمة) فلا تقفز
const guidedOk=(r,n)=>r.mode==='guided'&&r.w.every(c=>(c&3)===0)&&r.secs>=Math.ceil(n*0.55);
function streak(k){const days=new Set(k.log.filter(s=>s.kind!=='invalid').map(s=>s.date));let d=today(),n=0;if(!days.has(d))d=add(d,-1);while(days.has(d)){n++;d=add(d,-1)}return n}

// ───── المستوى التلقائي: يضعه التطبيق، والأب يستطيع التعديل أو القفل ─────
const good=s=>s.acc>=92&&s.trouble<=12, bad=s=>s.acc<75||s.trouble>35;
function levelAfter(k){if(k.lock)return null;
 const since=(k.levelLog.length?k.levelLog[k.levelLog.length-1].ts:0);
 const L=k.log.filter(s=>s.kind==='normal'&&!s.plain&&s.ts>since&&s.lvl===k.level);
 const last3=L.slice(-3),last2=L.slice(-2);let to=null,why='';
 if(last3.length===3&&last3.every(s=>good(s.sum))&&k.level<6){to=k.level+1;why='آخر ٣ جلسات بدقة وسلاسة عاليتين'}
 else if(last2.length===2&&last2.every(s=>bad(s.sum))&&k.level>1){to=k.level-1;why='صعوبة في آخر جلستين'}
 if(!to)return null;const ch={ts:Date.now(),date:today(),from:k.level,to,why,auto:true};k.level=to;k.levelLog.push(ch);return ch}
function finishPlacement(k){const P=k.log.filter(s=>s.kind==='placement').slice(-3);if(!P.length)return null;
 let lv=0;for(const s of P)if(s.sum.acc>=88&&s.sum.trouble<=18)lv=Math.max(lv,s.pl);
 const to=Math.max(1,lv||1);const ch={ts:Date.now(),date:today(),from:k.level,to,why:'اختبار تحديد المستوى',auto:true};k.level=to;k.placed=true;k.levelLog.push(ch);return ch}

// ───── تحليل مناطق التعثر ─────
const ZL={digraph:'الحروف المركّبة (th, sh, ch…)',vowelteam:'تتابع حروف العلة (ea, oo, ou…)',silent_e:'e الصامتة في آخر الكلمة',double:'الحروف المضاعفة',ending:'النهايات (ing, ed, tion…)',blend:'تجمّع الحروف (bl, st, tr…)',irregular:'الكلمات غير المنتظمة (ight, ough…)',long:'الكلمات الطويلة (٦ حروف فأكثر)',short:'الكلمات القصيرة',shadda:'الكلمات المشدّدة',tanween:'التنوين',hamza:'الهمزة',al:'«ال» التعريف',hard:'الحروف الثقيلة (ذ ث ظ ض ص ط غ خ)',madd:'حروف المد في آخر الكلمة'};
function analytics(k){const L=k.log.filter(s=>s.runs&&s.runs.length&&s.sum).slice(-30);
 let tot=0,tr=0;const F={},W={},CF={};let live=0,manual=0,hes=0,help=0;
 for(const s of L){const it=ITEMS[s.pid];if(!it)continue;const ws=it.x.split(' ');
  for(const r of s.runs){if(r.mode!=='live'&&r.mode!=='guided'){manual++;continue}live++;
   r.w.forEach((c,i)=>{const t=(c&3)!==0||(c&12)!==0;tot++;if(t)tr++;if(c&4)hes++;if(c&8)help++;
    const wd=ws[i]||'';for(const f of E.features(wd)){const o=F[f]||(F[f]={n:0,t:0});o.n++;if(t)o.t++}
    if(t){const nw=E.norm(wd);if(nw.length>1){const o=W[nw]||(W[nw]={w:wd,c:0});o.c++}}});
   for(const [i,h] of r.subs||[]){for(const p of E.confusion(E.norm(ws[i]||''),h))CF[p]=(CF[p]||0)+1}}}
 const base=tot?tr/tot:0;
 const zones=Object.entries(F).filter(([,o])=>o.n>=8).map(([f,o])=>({key:f,label:ZL[f]||f,n:o.n,rate:Math.round(o.t/o.n*100),lift:base?+(o.t/o.n/base).toFixed(2):0}))
  .filter(z=>z.rate>=Math.round(base*125)&&z.rate>=Math.round(base*100)+8).sort((a,b)=>b.lift-a.lift).slice(0,4);
 const weak=Object.values(W).filter(o=>o.c>=2).sort((a,b)=>b.c-a.c).slice(0,12).map(o=>({w:E.isEn(o.w)?o.w.replace(/[^A-Za-z']/g,''):o.w.replace(/[^\u0621-\u064A\u064B-\u0652\u0670]/g,''),c:o.c}));
 const conf=Object.entries(CF).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([p,c])=>({a:p[0],b:p[1],c}));
 const d=db.diag.filter(x=>x.kid===k.id).slice(-60);
 return{zones,weak,conf,troubleRate:Math.round(base*100),hesRate:tot?Math.round(hes/tot*100):0,helpCount:help,wordsMeasured:tot,
  quality:{live,manual,srErrors:d.filter(x=>x.ev==='sr_error').length,srUnsupported:d.some(x=>x.ev==='sr_unsupported')},
  trend:L.slice(-12).map(s=>({date:s.date,acc:s.sum.acc,trouble:s.sum.trouble,wcpm:s.sum.wcpm,lvl:s.lvl,kind:s.kind}))}}

function summary(k){const t=today();
 const done=[...new Set(k.log.filter(s=>s.kind==='normal').map(s=>s.pid))];
 return{id:k.id,name:k.name,thabat:!!k.thabat,lang:langOf(k),track:k.track,age:k.age,level:k.level,tash:k.tash,font:k.font,ruler:k.ruler,face:k.face,helpDelay:k.helpDelay,autoHelp:k.autoHelp!==false,lock:k.lock,placed:k.placed,done,
  streak:streak(k),doneToday:k.log.some(s=>s.date===t&&s.kind==='normal'),days7:new Set(k.log.filter(s=>s.kind!=='invalid'&&s.date>=add(t,-6)).map(s=>s.date)).size,
  levelLog:k.levelLog.slice(-5),recent:k.log.filter(s=>s.kind==='normal').slice(-14).map(s=>({date:s.date,pid:s.pid,wcpm:s.sum.wcpm,acc:s.sum.acc}))}}

// ───── ثبات (خامل حتى يُضبط THABAT_HABIT_SECRET) — انظر INTEGRATION.md ─────
const THABAT_URL=(process.env.THABAT_URL||'https://thabat.wardyat.net').replace(/\/$/,''),HSECRET=process.env.THABAT_HABIT_SECRET||'';
function thabatKid(token){if(!HSECRET||!token)return null;const [pl,sg]=String(token).split('.');if(!pl||!sg)return null;
 const want=crypto.createHmac('sha256',HSECRET).update(pl).digest(),got=Buffer.from(sg,'base64url');
 if(got.length!==want.length||!crypto.timingSafeEqual(got,want))return null;
 let o;try{o=JSON.parse(Buffer.from(pl,'base64url').toString('utf8'))}catch(e){return null}
 if(!o||!['read','read_en'].includes(o.h)||!(o.e>Date.now())||!o.k)return null;
 const lang=o.h==='read_en'?'en':'ar';
 let k=Object.values(db.kids).find(x=>x.thabat===o.k&&langOf(x)===lang);
 if(!k){const age=clamp(+o.a||10,5,18),id='t'+rid(5);k=DEF(id,String(o.n||'').slice(0,20)||'ولد',trackOf(age),lang);k.age=age;k.thabat=o.k;k.id=id;if(o.lv>=1&&o.lv<=6){k.level=o.lv|0;k.placed=true}db.kids[id]=k}
 else if(o.n)k.name=String(o.n).slice(0,20);
 save();return k}
// ───── إبلاغ ثبات (v2): إنجاز اليوم + stats + قائمة التسجيلات؛ إعادة الإرسال آمنة عندهم (تُضاف التسجيلات ولا يتكرر الإنجاز) ─────
const RECS=path.join(DATA,'recs');fs.mkdirSync(RECS,{recursive:true});db.recs=db.recs||[];
const arN=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
function statsText(k,ss){const last=ss[ss.length-1];if(!last)return '';const a=analytics(k),sm=last.sum,trouble=Math.round(sm.trouble/100*sm.n);
 let t=`المستوى ${arN(k.level)} · ${arN(sm.wcpm)} كلمة/د · ${trouble?arN(trouble)+' تعثّرات':'بلا تعثّر'}`;
 if(a.zones&&a.zones.length)t+=' · '+a.zones[0].label;if(last.stop)t+=' · '+stopText(last);return t.slice(0,160)}
const stopText=s=>s.stop?`وقف عند «${s.stop.w}» (${arN(s.stop.i+1)} من ${arN(s.stop.n)})`:'';
function thabatBody(k){const t=today(),all=k.log.filter(s=>s.date===t),ss=all.filter(s=>s.kind==='normal'),hb=langOf(k)==='en'?'read_en':'read';
 if(!ss.length){   // لا جلسة محتسبة اليوم: إن وُجدت محاولة لم تُحتسب نُبلغ الأب بموضع التوقف (غير مؤكَّدة: لا نقاط، واليوم لا يُعدّ منجزاً)
  const bad=all.filter(s=>s.kind==='invalid');if(!bad.length)return null;const l=bad[bad.length-1];
  const recs0=db.recs.filter(r=>r.kid===k.id&&r.day===t).sort((a,b)=>b.t-a.t).slice(0,10).map(r=>({id:r.id,secs:r.secs,label:r.label,t:r.t}));
  const b0={kidId:k.thabat,habit:hb,date:t,units:0,secs:Math.min(3600,l.runs.reduce((a,r)=>a+r.secs,0)),confirmed:false,stats:{text:l.stop?'لم تكتمل: '+stopText(l):'لم تُحتسب: لم تُسمَع قراءة كافية'}};
  if(recs0.length)b0.recs=recs0;return JSON.stringify(b0)}
 const units=ss.reduce((a,s)=>a+(ITEMS[s.pid]?ITEMS[s.pid].n:0),0),secs=Math.min(3600,ss.reduce((a,s)=>a+s.runs.reduce((b,r)=>b+r.secs,0),0));
 const recs=db.recs.filter(r=>r.kid===k.id&&r.day===t).sort((a,b)=>b.t-a.t).slice(0,10).map(r=>({id:r.id,secs:r.secs,label:r.label,t:r.t}));
 const last=ss[ss.length-1],stats=last.plain?{text:'قرأ النص: «'+(ITEMS[last.pid]?ITEMS[last.pid].t:'')+'»',level:k.level}:{text:statsText(k,ss),level:k.level,wcpm:last.sum.wcpm,acc:last.sum.acc};
 const body={kidId:k.thabat,habit:langOf(k)==='en'?'read_en':'read',date:t,units,secs,confirmed:true,stats};if(recs.length)body.recs=recs;return JSON.stringify(body)}
async function thabatSend(k){if(!HSECRET||!k||!k.thabat)return;const body=thabatBody(k);if(!body)return;
 try{const r=await fetch(THABAT_URL+'/api/v2/habit-events',{method:'POST',headers:{'content-type':'application/json','x-signature':crypto.createHmac('sha256',HSECRET).update(body).digest('hex')},body,signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error('http '+r.status);k.dirty=false}catch(e){k.dirty=true;console.error('thabat send failed',e.message)}
 save()}
setInterval(()=>{for(const k of Object.values(db.kids))if(k.thabat&&k.dirty)thabatSend(k)},5*60e3).unref();
// ───── تسجيلات القراءة (أولاد ثبات فقط): على خادمنا 30 يوماً، لا تُرسل لأي جهة خارجية ─────
const REC_DAYS=30,REC_MAX=2e6,REC_PER_KID=60;
const dropRec=r=>{try{fs.unlinkSync(path.join(RECS,r.id+'.bin'))}catch(e){}};
function purgeRecs(){const cut=Date.now()-REC_DAYS*864e5;const keep=[];let n=0;for(const r of db.recs){if(r.t<cut){dropRec(r);n++}else keep.push(r)}
 const known=new Set(keep.map(r=>r.id));try{for(const f of fs.readdirSync(RECS))if(f.endsWith('.bin')&&!known.has(f.slice(0,-4))){fs.unlinkSync(path.join(RECS,f));n++}}catch(e){}
 if(n){db.recs=keep;save()}}
purgeRecs();setInterval(purgeRecs,6*3600e3).unref();
const dropKidRecs=kid=>{const mine=db.recs.filter(r=>r.kid===kid);mine.forEach(dropRec);db.recs=db.recs.filter(r=>r.kid!==kid)};
const sigOk=(msg,sig,ts)=>{if(!HSECRET||!/^\d{10,14}$/.test(String(ts))||Math.abs(Date.now()-+ts)>120e3)return false;
 const want=crypto.createHmac('sha256',HSECRET).update(msg).digest(),got=Buffer.from(String(sig||''),'hex');return got.length===want.length&&crypto.timingSafeEqual(got,want)};
const rawBody=(req,max)=>new Promise(ok=>{const ch=[];let n=0;req.on('data',c=>{n+=c.length;if(n<=max)ch.push(c)});req.on('end',()=>ok(n>max?null:Buffer.concat(ch)));req.on('error',()=>ok(null))});
function card(){const t=today();return{contract:'wardyat.module-card',version:1,module:{id:'talaqa',title:'انطلاقة',subtitle:'تدريب القراءة',icon:'📖',url:ORIGIN},family:{name:'انطلاقة'},generatedAt:new Date().toISOString(),
 kids:Object.values(db.kids).map(k=>{const a=analytics(k),last=k.log.filter(s=>s.kind==='normal').slice(-1)[0];
  return{ref:k.id,name:k.name,deepLink:ORIGIN+'/k/'+k.id,today:{done:k.log.some(s=>s.date===t&&s.kind==='normal'),label:k.log.some(s=>s.date===t&&s.kind==='normal')?'أنهى تمرين اليوم':'لم يقرأ اليوم'},
   headline:last?`المستوى ${k.level} · ${last.sum.wcpm} كلمة/دقيقة · دقة ${last.sum.acc}%`:'لم يبدأ بعد',
   metrics:[{key:'level',label:'المستوى',value:k.level,unit:'level'},{key:'wcpm',label:'كلمات صحيحة في الدقيقة',value:last?last.sum.wcpm:null,unit:'wpm'},{key:'acc',label:'الدقة',value:last?last.sum.acc:null,unit:'percent'},{key:'days7',label:'أيام التمرين (آخر ٧)',value:new Set(k.log.filter(s=>s.date>=add(t,-6)).map(s=>s.date)).size,unit:'day'}],
   attention:[...(a.zones.length?[{type:'stumble_zones',label:'مناطق التعثر',items:a.zones.map(z=>z.label)}]:[]),...(a.weak.length?[{type:'weak_words',label:'كلمات تحتاج دعماً',items:a.weak.slice(0,8).map(w=>w.w)}]:[])]}})}}

// ───── HTTP ─────
const body=(req,max=80000)=>new Promise((ok,no)=>{let b='';req.on('data',c=>{b+=c;if(b.length>max){no(new Error('big'));req.destroy()}});req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch(e){no(e)}})});
const J=(res,o,c=200,h={})=>{res.writeHead(c,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...h});res.end(JSON.stringify(o))};
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.mp3':'audio/mpeg','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const WEB_OPEN=process.env.WEB_OPEN==='1';   // الويب مغلق (قرار المالك 2026-11-15): يُخدَّم فقط الصوت والخطوط للتطبيق؛ WEB_OPEN=1 للاختبارات
function webT(req){if(WEB_OPEN)return true;try{const sec=fs.readFileSync(path.join(DATA,'webtest.secret'),'utf8').trim();if(!sec||!req)return false;if(new URL(req.url,'http://x').searchParams.get('wt')===sec)return 'set:'+sec;return (req.headers.cookie||'').split(/;\s*/).includes('wt='+sec)}catch(e){return false}}
function stat(res,rel,req){const wt=webT(req);if(typeof wt==='string')res.setHeader('Set-Cookie','wt='+wt.slice(4)+'; Path=/; Max-Age=7200; Secure; SameSite=None');if(!wt&&!/^\/(audio|syl|wrd|wrd_en|fonts)\//.test('/'+String(rel).replace(/^\/+/,''))){res.writeHead(404,{'content-type':'text/plain'});return res.end('404')}
  const f=path.join(SITE,path.normalize(rel).replace(/^(\.\.[\/\\])+/,''));if(!f.startsWith(SITE)){res.writeHead(403);return res.end()}
 fs.stat(f,(e,st)=>{if(e||!st.isFile()){res.writeHead(404);return res.end('404')}const x=path.extname(f);
  const h={'content-type':MIME[x]||'application/octet-stream','cache-control':(x==='.mp3'||x==='.woff2')?'public, max-age=604800':'no-cache','x-robots-tag':'noindex, nofollow','accept-ranges':'bytes'};
  const rg=req&&req.headers.range&&/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);   // الصوت يحتاج Range ليقفز إلى كلمة بعينها
  if(rg){let a=rg[1]===''?Math.max(0,st.size-(+rg[2]||0)):+rg[1],b=rg[1]===''||rg[2]===''?st.size-1:Math.min(+rg[2],st.size-1);
   if(a>b||a>=st.size){res.writeHead(416,{'content-range':'bytes */'+st.size});return res.end()}
   res.writeHead(206,{...h,'content-range':`bytes ${a}-${b}/${st.size}`,'content-length':b-a+1});return fs.createReadStream(f,{start:a,end:b}).pipe(res)}
  res.writeHead(200,{...h,'content-length':st.size});fs.createReadStream(f).pipe(res)})}
const kidOf=id=>db.kids[id]||null;
function errReport(days){const cut=Date.now()-(days||14)*864e5,g={},ok={};for(const d of db.diag){if(d.ts<cut)continue;const pf=(d.pf||'?')+(d.nat?'/app':'/web');if(d.ev==='read_ok'){ok[pf]=(ok[pf]||0)+1;continue}const k=d.ev+'|'+d.msg+'|'+pf,x=g[k]||(g[k]={ev:d.ev,msg:d.msg,platform:pf,n:0,kids:new Set(),first:d.ts,last:d.ts,ua:d.ua,v:d.v});x.n++;x.kids.add(d.kid);x.last=d.ts;x.ua=d.ua||x.ua}return{days:days||14,readsHeard:ok,groups:Object.values(g).map(x=>({...x,kids:x.kids.size,first:new Date(x.first).toISOString(),last:new Date(x.last).toISOString()})).sort((a,b)=>b.n-a.n)}}
const CORS_OK=new Set(['capacitor://localhost','https://localhost','http://localhost','ionic://localhost']);
function cors(q,r){const o=q.headers.origin;if(o&&(CORS_OK.has(o)||(process.env.CORS_LOCALHOST_ANYPORT==='1'&&/^http:\/\/localhost:\d+$/.test(o)))){r.setHeader('Access-Control-Allow-Origin',o);r.setHeader('Vary','Origin');r.setHeader('Access-Control-Allow-Headers','content-type,authorization,x-signature,x-session');r.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');r.setHeader('Access-Control-Max-Age','600');if(q.method==='OPTIONS'){r.statusCode=204;r.end();return true}}return false}
http.createServer(async(req,res)=>{try{if(cors(req,res))return;
 const u=new URL(req.url,'http://x'),p=u.pathname;let m;
 if(req.method==='GET'&&p==='/api/audio-list'){if(!global.__AL){const o=[];for(const d of['audio','syl','wrd','wrd_en']){const w=(dd)=>{for(const e of fs.readdirSync(path.join(SITE,dd),{withFileTypes:true})){if(e.isDirectory())w(dd+'/'+e.name);else if(/\.mp3$/.test(e.name))o.push(dd+'/'+e.name)}};try{w(d)}catch(e){}}global.__AL=o}return J(res,{files:global.__AL})}
 if(req.method==='GET'&&p==='/api/kids')return J(res,Object.values(db.kids).filter(k=>!k.thabat).map(k=>({id:k.id,name:k.name,track:k.track,lang:langOf(k)})));   // أولاد ثبات لا يظهرون في قائمة الاختيار
 if(req.method==='GET'&&(m=p.match(/^\/api\/kid\/([\w-]+)$/))){const k=kidOf(m[1]);return k?J(res,summary(k)):J(res,{error:'nf'},404)}
 if(req.method==='POST'&&(m=p.match(/^\/api\/kid\/([\w-]+)\/session$/))){
  const k=kidOf(m[1]);if(!k)return J(res,{error:'nf'},404);const b=await body(req),it=ITEMS[b.pid];
  if(!it||it.track!==k.track||it.lang!==langOf(k))return J(res,{error:'pid'},400);
  const runs=(Array.isArray(b.runs)?b.runs:[]).slice(0,3).map(r=>cleanRun(r,it.n));if(!runs.length)return J(res,{error:'runs'},400);
  const plain=runs[runs.length-1].mode==='plain';
  const sum=sumOf(runs[runs.length-1]),kind=plain?(runs[runs.length-1].secs>=it.n*0.4?'normal':'invalid'):b.kind==='placement'?'placement':(sum.acc>=60&&(runs[runs.length-1].mode==='live'||(runs[runs.length-1].mode==='guided'&&guidedOk(runs[runs.length-1],it.n))||!k.thabat)?'normal':'invalid');   // تخطٍّ متواصل أو لا قراءة فعلية ⇒ لا تُحتسب
  const wm=b.warm&&+b.warm.n?{ok:Math.min(+b.warm.ok||0,+b.warm.n),n:+b.warm.n}:null,q=b.q&&+b.q.n?{ok:Math.min(+b.q.ok||0,+b.q.n),n:+b.q.n}:null;
  const lr=runs[runs.length-1],stop=lr.stall!=null?{i:lr.stall,w:it.x.split(' ')[lr.stall],n:it.n}:undefined;
  k.log.push({date:today(),ts:Date.now(),pid:it.id,kind,pl:it.l,lvl:k.level,runs,sum,warm:wm,q,...(plain?{plain:1}:{}),...(stop?{stop}:{})});if(k.log.length>1500)k.log.shift();
  const ch=kind==='normal'&&!plain?levelAfter(k):null;save();if(kind!=='placement'&&k.thabat)thabatSend(k);
  return J(res,{ok:1,invalid:kind==='invalid'?1:0,sums:runs.map(sumOf),level:k.level,levelChange:ch,streak:streak(k)})}
 if(req.method==='POST'&&(m=p.match(/^\/api\/kid\/([\w-]+)\/placement$/))){const k=kidOf(m[1]);if(!k)return J(res,{error:'nf'},404);
  const ch=finishPlacement(k);k.placed=true;save();return J(res,{ok:1,level:k.level,change:ch})}
 if(req.method==='POST'&&(m=p.match(/^\/api\/kid\/([\w-]+)\/rec$/))){
  const k=kidOf(m[1]);if(!k||!k.thabat)return J(res,{error:'nf'},404);
  const ct=String(req.headers['content-type']||'').split(';')[0].toLowerCase();if(!/^(audio|video)\/(webm|mp4|ogg|mpeg|x-m4a|aac|wav)$/.test(ct))return J(res,{error:'type'},400);
  const buf=await rawBody(req,REC_MAX);if(!buf||!buf.length)return J(res,{error:'size'},413);
  const it=ITEMS[u.searchParams.get('pid')];if(!it||it.lang!==langOf(k))return J(res,{error:'pid'},400);
  const id='r'+rid(10),secs=clamp(Math.round(+u.searchParams.get('secs')||0),0,1800),label=String(u.searchParams.get('label')||it.t).slice(0,60);
  fs.writeFileSync(path.join(RECS,id+'.bin'),buf);db.recs.push({id,kid:k.id,mime:ct,t:Date.now(),day:today(),secs,label,bytes:buf.length});
  const mine=db.recs.filter(r=>r.kid===k.id);while(mine.length>REC_PER_KID){const o=mine.shift();dropRec(o);db.recs=db.recs.filter(r=>r!==o)}
  save();thabatSend(k);return J(res,{ok:1,id})}
 if(req.method==='GET'&&(m=p.match(/^\/api\/habit\/rec\/([\w-]{1,64})$/))){   // سحب ثبات للتسجيل (موقّع، دقيقتان)
  const id=m[1],kidT=u.searchParams.get('kid')||'',ts=u.searchParams.get('ts'),sig=u.searchParams.get('sig');
  if(!(sigOk(`rec|read|${id}|${kidT}|${ts}`,sig,ts)||sigOk(`rec|read_en|${id}|${kidT}|${ts}`,sig,ts)))return J(res,{error:'sig'},401);
  const r=db.recs.find(x=>x.id===id),k=r&&db.kids[r.kid];if(!r||!k||k.thabat!==kidT||r.t<Date.now()-REC_DAYS*864e5)return J(res,{error:'nf'},404);
  let buf;try{buf=fs.readFileSync(path.join(RECS,id+'.bin'))}catch(e){return J(res,{error:'nf'},404)}
  res.writeHead(200,{'content-type':r.mime,'content-length':buf.length,'cache-control':'no-store'});return res.end(buf)}
 if(req.method==='GET'&&p==='/api/habit/errors'){const ts=u.searchParams.get('ts');if(!sigOk(`errs|${ts}`,u.searchParams.get('sig'),ts))return J(res,{error:'sig'},401);return J(res,errReport(+u.searchParams.get('days')||14))}
 if(req.method==='DELETE'&&(m=p.match(/^\/api\/habit\/kid\/([\w-]{1,64})$/))){   // ثبات يبلّغ بحذف الولد فنمسح ملفه وتسجيلاته
  const kidT=m[1],ts=u.searchParams.get('ts');if(!sigOk(`del|${kidT}|${ts}`,u.searchParams.get('sig'),ts))return J(res,{error:'sig'},401);
  const ids=Object.values(db.kids).filter(k=>k.thabat===kidT).map(k=>k.id);ids.forEach(id=>{dropKidRecs(id);delete db.kids[id]});save();return J(res,{ok:1,removed:ids.length})}
 if(req.method==='POST'&&p==='/api/lab'){const b=await body(req,60000);const fs=require('fs'),d=require('path').join(process.env.DATA_DIR||'/data','lab');fs.mkdirSync(d,{recursive:true});fs.writeFileSync(d+'/'+Date.now()+'-m'+String(b.mode||'').replace(/[^\w]/g,'').slice(0,4)+'.json',JSON.stringify(b));const fl=fs.readdirSync(d).sort();while(fl.length>60)fs.unlinkSync(d+'/'+fl.shift());return J(res,{ok:1})}
if(req.method==='POST'&&p==='/api/vaudio'){const chunks=[];let n=0;await new Promise(ok=>{req.on('data',c=>{n+=c.length;if(n<6e6)chunks.push(c)});req.on('end',ok);req.on('error',ok)});if(n<6e6&&n>1000){const fs=require('fs'),d=require('path').join(process.env.DATA_DIR||'/data','vaudio');fs.mkdirSync(d,{recursive:true});const kid=String(new URL(req.url,'http://x').searchParams.get('kid')||'').replace(/[^\w]/g,'').slice(0,12);fs.writeFileSync(d+'/'+Date.now()+'-'+kid+'.pcm',Buffer.from(Buffer.concat(chunks).toString(),'base64'));const fl=fs.readdirSync(d).sort();while(fl.length>12)fs.unlinkSync(d+'/'+fl.shift())}return J(res,{ok:1})}
if(req.method==='POST'&&p==='/api/diag'){const b=await body(req,4000);db.diag.push({ts:Date.now(),kid:String(b.kid||'').slice(0,12),ev:String(b.ev||'').slice(0,30),msg:String(b.msg||'').slice(0,160),pf:String(b.pf||'').slice(0,8),nat:!!b.nat,sr:!!b.sr,v:String(b.v||'').slice(0,16),ua:String(req.headers['user-agent']||'').slice(0,90)});if(db.diag.length>1500)db.diag.splice(0,db.diag.length-1500);save();return J(res,{ok:1})}
 if(req.method==='GET'&&(m=p.match(/^\/api\/v1\/i\/([\w-]+)$/))){if(m[1]!==db.ik)return J(res,{error:'nf'},404);return J(res,card(),200,{'x-contract-version':'1','access-control-allow-origin':'https://ayah.wardyat.net'})}
 if((m=p.match(/^\/api\/p\/([\w-]+)(?:\/(.*))?$/))){
  if(m[1]!==db.parent)return J(res,{error:'no'},403);const rest=m[2]||'';let mm;
  if(req.method==='GET'&&rest==='errors')return J(res,errReport(+u.searchParams.get('days')||14));
  if(req.method==='GET'&&!rest)return J(res,{kids:Object.values(db.kids).filter(k=>!k.thabat).map(k=>({...summary(k),an:analytics(k),log:k.log.slice(-40).map(s=>({date:s.date,pid:s.pid,kind:s.kind,lvl:s.lvl,sum:s.sum,q:s.q,mode:s.runs[s.runs.length-1].mode,stop:s.stop}))})),total:{ar:Object.fromEntries(Object.entries(C.kids).map(([k,v])=>[k,v.length])),en:Object.fromEntries(Object.entries(CEN.kids).map(([k,v])=>[k,v.length]))},integration:ORIGIN+'/api/v1/i/'+db.ik,thabatActive:!!HSECRET});
  if(req.method==='POST'&&rest==='kids'){const b=await body(req),name=String(b.name||'').trim().slice(0,20),age=clamp(+b.age||9,5,18);if(!name)return J(res,{error:'name'},400);
   if(Object.keys(db.kids).length>=12)return J(res,{error:'max'},400);const id='k'+rid(5),k=DEF(id,name,trackOf(age),b.lang);k.age=age;db.kids[id]=k;save();return J(res,summary(k))}
  if(req.method==='PUT'&&(mm=rest.match(/^kid\/([\w-]+)$/))){const k=kidOf(mm[1]);if(!k)return J(res,{error:'nf'},404);const b=await body(req);
   if(typeof b.name==='string')k.name=b.name.trim().slice(0,20)||k.name;
   if(b.age>=5&&b.age<=18){k.age=Math.round(b.age);const tr=trackOf(k.age);if(tr!==k.track){k.track=tr;k.placed=false}}   // تغيّر العمر يغيّر مسار القطع ويعيد تحديد المستوى
   if(b.level>=1&&b.level<=6&&Math.round(b.level)!==k.level){k.levelLog.push({ts:Date.now(),date:today(),from:k.level,to:Math.round(b.level),why:'تعديل الأب',auto:false});k.level=Math.round(b.level);k.placed=true}
   if(['auto','full','partial','shadda','none'].includes(b.tash))k.tash=b.tash;
   if(b.font>=28&&b.font<=64)k.font=Math.round(b.font);
   if(typeof b.ruler==='boolean')k.ruler=b.ruler;
   if(typeof b.lock==='boolean')k.lock=b.lock;
   if(typeof b.autoHelp==='boolean')k.autoHelp=b.autoHelp;
   if(b.helpDelay>=2&&b.helpDelay<=10)k.helpDelay=Math.round(b.helpDelay);
   if(['naskh','readex'].includes(b.face))k.face=b.face;
   save();return J(res,summary(k))}
  if(req.method==='POST'&&(mm=rest.match(/^kid\/([\w-]+)\/redo-placement$/))){const k=kidOf(mm[1]);if(!k)return J(res,{error:'nf'},404);k.placed=false;save();return J(res,summary(k))}
  if(req.method==='DELETE'&&(mm=rest.match(/^kid\/([\w-]+)\/last$/))){const k=kidOf(mm[1]);if(!k)return J(res,{error:'nf'},404);k.log.pop();save();return J(res,summary(k))}
  if(req.method==='DELETE'&&(mm=rest.match(/^kid\/([\w-]+)$/))){if(!db.kids[mm[1]])return J(res,{error:'nf'},404);if(Object.keys(db.kids).length<=1)return J(res,{error:'last'},400);dropKidRecs(mm[1]);delete db.kids[mm[1]];save();return J(res,{ok:1})}
  if(req.method==='POST'&&rest==='integration/rotate'){db.ik=rid(18);save();return J(res,{integration:ORIGIN+'/api/v1/i/'+db.ik})}
  return J(res,{error:'nf'},404)}
 if(p==='/'&&u.searchParams.get('t')){const k=thabatKid(u.searchParams.get('t'));
  if(!k){res.writeHead(HSECRET?401:404,{'content-type':'text/plain;charset=utf-8'});return res.end(HSECRET?'رمز الدخول غير صالح أو انتهت صلاحيته. افتح طلاقة من ثبات مرة أخرى.':'ربط ثبات غير مفعّل بعد.')}
  res.writeHead(302,{location:'/k/'+k.id});return res.end()}
 if(p.startsWith('/p/'))return stat(res,'parent.html',req);
 if(p==='/mic')return stat(res,'mic.html',req);
 if(p==='/sylt')return stat(res,'sylt.html',req);
 if(/^\/k\/[\w-]+$/.test(p)||p==='/')return stat(res,'index.html',req);
 return stat(res,p.slice(1)||'index.html',req);
}catch(e){console.error(e.message);J(res,{error:'bad'},400)}}).listen(+process.env.PORT||3000,()=>console.log('talaqa up'));
