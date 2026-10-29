// صفحة الدورة المصغرة التفاعلية: شرائح بالرموز ثم اختبار سريع؛ ?print=1 يعرضها كلها متتابعة لتصدير PDF.
const { COURSES } = require('./journeys');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PASS = 0.7;
const need = (c) => Math.ceil(c.quiz.length * PASS);

function page(role, print) {
  const c = COURSES[role]; if (!c) return null;
  const slides = c.slides.map((s, i) => `<section class="sl" data-i="${i}"><div class="ic">${s.i}</div><h2>${esc(s.t)}</h2><ul>${s.p.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('');
  const quiz = c.quiz.map((q, i) => `<section class="sl qz" data-q="${i}"><div class="ic">❓</div><h2>${esc(q.q)}</h2>${q.a.map((a, j) => `<button class="ans" data-j="${j}" data-ok="${q.ok}">${esc(a)}</button>`).join('')}<p class="why" hidden>${esc(q.why)}</p></section>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.title)}</title>
<style>:root{--g:#1b5e20;--bg:#f4f7f3;--tx:#1d2a1f}*{box-sizing:border-box}body{margin:0;font-family:system-ui,Tahoma,sans-serif;background:var(--bg);color:var(--tx)}
header{background:var(--g);color:#fff;padding:16px}header h1{margin:0;font-size:20px}header p{margin:6px 0 0;opacity:.9;font-size:14px}
main{max-width:640px;margin:0 auto;padding:16px}.sl{background:#fff;border-radius:18px;padding:22px;margin-bottom:14px;box-shadow:0 2px 8px #0001;display:none}
.sl.on{display:block}.ic{font-size:44px}h2{margin:8px 0 12px;font-size:21px}li{margin:8px 0;line-height:1.7;font-size:16px}
.bar{height:6px;background:#dfe7dd;border-radius:3px;margin:0 0 12px}.bar i{display:block;height:100%;background:var(--g);border-radius:3px;width:0}
.nav{display:flex;gap:10px}.nav button,.ans{flex:1;padding:13px;border-radius:12px;border:0;background:var(--g);color:#fff;font-size:16px;cursor:pointer}.nav .b{background:#cfd8cc;color:#243}
.ans{display:block;width:100%;margin:8px 0;background:#eef3ec;color:var(--tx);text-align:right;border:1px solid #cfd6d1}.ans.ok{background:#c8e6c9}.ans.no{background:#ffcdd2}.why{color:#355;line-height:1.7}
.done{text-align:center}[hidden]{display:none!important}@media print{.done{display:none!important}header{background:#fff;color:#000;border-bottom:2px solid #000}.sl{display:block!important;break-inside:avoid;box-shadow:none;border:1px solid #bbb}.nav,.bar,.ans.no{display:none}.ans{background:#fff;border:1px solid #bbb}.why{display:block!important}}
</style></head><body><header><h1>${esc(c.title)}</h1><p>${esc(c.intro)}</p></header><main>
<div class="bar"><i id="pr"></i></div>${slides}${quiz}
<section class="sl done" id="end"><div class="ic" id="ei">🎉</div><h2 id="eh">أتممت الدورة</h2><p id="ep"></p><button class="ans" id="retry" hidden style="text-align:center;background:var(--g);color:#fff">أعد الاختبار</button></section>
<div class="nav"><button class="b" id="prev">السابق</button><button id="next">التالي</button></div></main>
<script>const P=${print ? 'true' : 'false'};const all=[...document.querySelectorAll('.sl')];const qs=[...document.querySelectorAll('.qz')];const NEED=${need(c)};const first=all.indexOf(qs[0]);const last=all.length-1;let k=0;const pr=document.getElementById('pr');const nx=document.getElementById('next');let ans={};let sent=0;
function answered(){return !qs.length||qs.every((q,i)=>ans[i]!==undefined)}
function show(){all.forEach((s,i)=>s.classList.toggle('on',i===k||P));pr.style.width=(k/last*100)+'%';document.getElementById('prev').style.visibility=k&&k!==last?'visible':'hidden';nx.style.visibility=k<last?'visible':'hidden';const onq=all[k].classList.contains('qz');nx.disabled=onq&&ans[qs.indexOf(all[k])]===undefined;nx.style.opacity=nx.disabled?.4:1;if(!onq&&k<first)try{localStorage.setItem('lrn_${role}',k)}catch(e){}}
function result(){const sc=qs.filter((q,i)=>ans[i]===+q.querySelector('.ans').dataset.ok).length;const ok=sc>=NEED;document.getElementById('ei').textContent=ok?'🎉':'📚';document.getElementById('eh').textContent=ok?'أتممت الدورة':'لم تبلغ درجة النجاح';document.getElementById('ep').textContent='نتيجتك '+sc+' من '+qs.length+' — المطلوب '+NEED+(ok?'. سُجّل إتمامك وننتقل معك للخطوة التالية.':'. راجع الشرائح وأعد الاختبار.');document.getElementById('retry').hidden=ok;if(ok)finish()}
function finish(){const c=new URLSearchParams(location.search).get('c');if(!c||sent||P)return;sent=1;fetch('/api/learn/done',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:c,course:'${role}',answers:qs.map((q,i)=>ans[i])})}).catch(()=>{sent=0})}
nx.onclick=()=>{k=Math.min(last,k+1);show();scrollTo(0,0);if(k===last)result()};document.getElementById('prev').onclick=()=>{k=Math.max(0,k-1);show()};
document.getElementById('retry').onclick=()=>{ans={};qs.forEach(q=>{delete q.dataset.done;q.querySelector('.why').hidden=true;q.querySelectorAll('.ans').forEach(b=>b.classList.remove('ok','no'))});k=first;show();scrollTo(0,0)};
qs.forEach((q,i)=>q.querySelectorAll('.ans').forEach(b=>b.onclick=()=>{if(q.dataset.done)return;q.dataset.done=1;ans[i]=+b.dataset.j;const ok=+b.dataset.j===+b.dataset.ok;b.classList.add(ok?'ok':'no');if(!ok)q.querySelector('[data-j="'+b.dataset.ok+'"]').classList.add('ok');q.querySelector('.why').hidden=false;show()}));
try{k=Math.min(first-1<0?0:first-1,+localStorage.getItem('lrn_${role}')||0)}catch(e){}show();</script></body></html>`;
}
module.exports = { page, need };
