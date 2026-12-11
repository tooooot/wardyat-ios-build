// «مراقبة السكرتير» (طلب المالك 2026-12-11): صفحة سرية حية ترى فيها سكرتير كل عضو — الإدارة والمحلات والفنيين — كما يراه هو الآن.
// الرابط /sec/<diag_secret>، والبيانات /sec/<سر>/list، تتحدث كل 15 ثانية. قراءة فقط: لا تنفّذ أي حل.
const d = () => require('./store').data();

function list(fx) {
  const T = require('./tasks'); const out = []; const now = Date.now();
  const slim = (items) => items.map((t) => ({ sev: t.sev || '', what: t.what || '', why: t.why || '', todo: t.todo || '', fix: (t.fix && t.fix.label) || '', look: (t.look || []).map((l) => l.label).filter(Boolean), alts: (t.alts || []).map((a) => a.label).filter(Boolean) }));
  const seen = (uid) => { const u = uid && d().users[uid]; return (u && (u.seenAt || u.lastSeenAt)) || 0; };
  // عين معلم: لقطات المشاكل (بموافقة صاحبها) لكل عضو، الأحدث أولاً
  const shots = {};
  try {
    const fs = require('fs'); const path = require('path');
    for (const l of fs.readFileSync(path.join(fx.dir, 'screens', 'index.jsonl'), 'utf8').split('\n')) {
      if (!l) continue; let j; try { j = JSON.parse(l); } catch (e) { continue; }
      if (!j.uid || now - j.at > 3 * 864e5 || !fs.existsSync(path.join(fx.dir, 'screens', j.file))) continue;
      (shots[j.uid] = shots[j.uid] || []).unshift({ at: j.at, why: j.why || '', file: j.file, problem: !!j.problem });
    }
  } catch (e) { /* لا لقطات بعد */ }
  const sh = (uid) => (shots[uid] || []).slice(0, 40);
  for (const u of fx.staff()) {
    const who = fx.identity(u); if (!who || !['owner', 'area'].includes(who.role)) continue;
    let items = []; try { items = T.list({ ...who, cap: 2 }, fx.scope, fx.ctx(who)).items; } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: who.role === 'owner' ? 'المالك' : 'مشرف', name: u.name || who.name || String(u.email || '').replace(/^(.).*@/, '$1***@'), seen: seen(u.id), shots: sh(u.id), eye: d().users[u.id] ? d().users[u.id].eyeOk : null, rec: d().users[u.id] ? d().users[u.id].recOk : null, items: slim(items) });
  }
  for (const pt of Object.values(d().partners || {}).filter((p) => p.userId && !p.test && !p.removedAt)) {
    let items = []; try { items = T.forShop(pt); } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: 'محل', name: pt.name || '', seen: seen(pt.userId), shots: sh(pt.userId), eye: d().users[pt.userId] ? d().users[pt.userId].eyeOk : null, rec: d().users[pt.userId] ? d().users[pt.userId].recOk : null, items: slim(items) });
  }
  for (const w of Object.values(d().workers).filter((w) => w.userId && !w.test && !w.removedAt)) {
    let items = []; try { items = T.forWorker(w); } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: 'فني', name: w.name || '', seen: seen(w.userId), online: !!w.online, frozen: !!w.hold, shots: sh(w.userId), eye: d().users[w.userId] ? d().users[w.userId].eyeOk : null, rec: d().users[w.userId] ? d().users[w.userId].recOk : null, items: slim(items) });
  }
  const order = { 'المالك': 0, 'مشرف': 1, 'محل': 2, 'فني': 3 };
  out.sort((a, b) => order[a.kind] - order[b.kind] || b.items.length - a.items.length || (b.shots.length - a.shots.length) || a.name.localeCompare(b.name, 'ar'));
  return { at: now, shotsN: out.reduce((n, p) => n + p.shots.length, 0), people: out, total: out.reduce((s, p) => s + p.items.length, 0) };
}

const PAGE = String.raw`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>مراقبة السكرتير</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;600;700;900&family=Material+Symbols+Rounded:opsz,wght,FILL@24,500,0&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;font-family:"Noto Kufi Arabic",system-ui,sans-serif;background:#f6f7fb;color:#1a2033}
.ms{font-family:"Material Symbols Rounded";font-weight:normal;font-style:normal;font-size:20px;line-height:1;display:inline-block;vertical-align:middle;-webkit-font-feature-settings:"liga";font-feature-settings:"liga"}
header{position:sticky;top:0;z-index:3;background:#233d7b;color:#fff;padding:14px 16px 12px;text-align:center}
header h1{margin:0;font-size:20px;font-weight:700}#st{font-size:12.5px;opacity:.85;margin-top:2px}
.f{display:flex;gap:6px;overflow-x:auto;padding:10px 12px;background:#fff;border-bottom:1px solid #e3e6ef;position:sticky;top:62px;z-index:2}
.f button{flex:none;border:1.5px solid #233d7b;background:#fff;color:#233d7b;border-radius:99px;padding:6px 14px;font:600 13.5px "Noto Kufi Arabic",sans-serif;cursor:pointer}
.f button.on{background:#233d7b;color:#fff}.f input{flex:1;min-width:120px;border:1.5px solid #c9cfe0;border-radius:99px;padding:6px 14px;font:13.5px "Noto Kufi Arabic",sans-serif}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:18px;padding:14px;max-width:1500px;margin:auto}
.who{display:flex;align-items:center;gap:10px;margin:0 4px 8px}
.av{width:40px;height:40px;border-radius:50%;background:#e8ebf5;color:#233d7b;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:17px;flex:none}
.who .nm{font-weight:900;font-size:16px;line-height:1.3}.who .mt{font-size:12.5px;color:#667085}
.chip{font-size:11.5px;font-weight:700;border-radius:99px;padding:1px 9px;background:#e8ebf5;color:#233d7b;margin-inline-start:6px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-inline-start:6px;vertical-align:middle}
.card{background:#fffbeb;border:2.5px solid var(--c);border-radius:16px;padding:16px;box-shadow:0 1px 2px #0000000d}
.top{display:flex;align-items:center;gap:6px}.top b{font-size:15px;font-weight:900}.top .pos{margin-inline-start:auto;font-size:14px;font-weight:900;color:var(--c)}
.bar{height:6px;border-radius:99px;background:#e6e1cf;margin-top:6px;overflow:hidden}.bar i{display:block;height:100%;background:#43a047}
.what{font-size:21px;font-weight:900;line-height:1.35;margin-top:14px}.why{font-size:15px;color:#555e75;margin-top:4px}
.todo{display:flex;gap:8px;align-items:flex-start;background:#fff;border:1px solid #e6e1cf;border-radius:12px;padding:12px;margin-top:12px;font-size:16px;font-weight:700;line-height:1.5}.todo .ms{color:#f9a825}
.lh{font-size:13.5px;font-weight:900;color:#555e75;margin-top:12px}.looks{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.look{border:1px solid #c9cfe0;background:#fff;border-radius:22px;padding:8px 12px;font-size:13.5px;font-weight:700;color:#233d7b}
.fix{margin-top:14px;min-height:56px;border-radius:28px;background:#ffd13c;color:#1a2033;display:flex;align-items:center;justify-content:center;gap:8px;font-size:18px;font-weight:900;padding:8px 14px;text-align:center}
.row{display:flex;gap:8px;margin-top:8px}.ob{flex:1;min-height:46px;border:1.5px solid #233d7b;border-radius:23px;background:#fff;color:#233d7b;display:flex;align-items:center;justify-content:center;gap:6px;font:600 14px "Noto Kufi Arabic",sans-serif;cursor:pointer}
.ob:disabled{opacity:.35;cursor:default}.alts{margin-top:6px}.alt{border:1px solid #c9cfe0;background:#fff;border-radius:23px;min-height:46px;display:flex;align-items:center;justify-content:center;margin-top:6px;font-size:14.5px;font-weight:700;color:#233d7b;padding:6px 10px;text-align:center}
.empty{background:#e8f5e9;border-radius:16px;padding:18px;display:flex;align-items:center;gap:12px;font-size:16px;font-weight:700}.empty .ms{color:#43a047;font-size:36px}
.ro{font-size:11.5px;color:#8a90a2;text-align:center;margin-top:8px}
</style></head><body><header><h1>مراقبة السكرتير</h1><div id="st">…</div></header>
<div class="f" id="f"></div><main id="m"></main><script>
var K='بمهام',D=null,Q='',P={},A={};var B=location.pathname.replace(/\/$/,'');
var SEV={critical:'#e53935',warn:'#f57c00'};function col(s){return SEV[s]||'#5c6bc0'}
var KC={'المالك':'#7b1fa2','مشرف':'#00897b','محل':'#ef6c00','فني':'#233d7b'};
function ago(t){if(!t)return'لم يدخل بعد';var m=Math.round((Date.now()-t)/60000);return m<1?'دخل الآن':m<60?'دخل قبل '+m+' د':m<1440?'دخل قبل '+Math.round(m/60)+' س':'دخل قبل '+Math.round(m/1440)+' يوم'}
function e(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function key(p){return p.kind+'|'+p.name}
function go(k,d){var p=D.people.find(function(x){return key(x)==k});var n=p.items.length;P[k]=((P[k]||0)+d+n)%n;A[k]=0;draw()}
function shotsH(p){var eye=p.rec===true?'تصوير الشاشات: وافق':p.rec===false?'تصوير الشاشات: رفض'+(p.eye===true?' (لقطات الأعطال فقط)':''):'تصوير الشاشات: لم يُسأل بعد'+(p.eye===true?' (لقطات الأعطال فقط)':'');
 if(!p.shots||!p.shots.length)return'<div class="mt" style="margin:6px 2px">'+eye+' · لا لقطات</div>';
 return'<div class="mt" style="margin:6px 2px">'+eye+' · '+p.shots.length+' لقطة (الأحدث أولاً، تُحذف بعد 3 أيام)</div><div style="display:flex;gap:8px;overflow-x:auto;padding:4px 0 8px">'+p.shots.map(function(x){return'<a href="'+B+'/shot/'+e(x.file)+'" target="_blank" style="flex:0 0 auto;width:120px;text-decoration:none;color:inherit"><img loading="lazy" src="'+B+'/shot/'+e(x.file)+'" style="width:120px;border-radius:10px;border:1px solid #dde3f0;display:block"><div style="font-size:11px;margin-top:3px;color:'+(x.problem?'#c62828':'#555e75')+'">'+e(x.why)+'</div><div style="font-size:10.5px;color:#8a90a2">'+new Date(x.at).toLocaleString('ar-SA',{weekday:'short',hour:'numeric',minute:'2-digit'})+'</div></a>'}).join('')+'</div>'}
function card(p){var k=key(p),n=p.items.length;
 var head='<div class="who"><div class="av" style="color:'+KC[p.kind]+'">'+e((p.name||'؟').trim().charAt(0))+'</div><div><div class="nm">'+e(p.name||'بلا اسم')+'<span class="chip" style="color:'+KC[p.kind]+'">'+p.kind+'</span></div><div class="mt">'+ago(p.seen)+(p.kind=='فني'?'<span class="dot" style="background:'+(p.online?'#43a047':'#b0b6c3')+'"></span> '+(p.online?'متصل':'غير متصل')+(p.frozen?' · <b style="color:#c5392b">مجمّد</b>':''):'')+'</div></div></div>';
 head+=shotsH(p);if(!n)return'<section>'+head+'<div class="empty"><span class="ms">check_circle</span>لا مهمة تنتظره الآن</div></section>';
 var i=Math.min(P[k]||0,n-1),t=p.items[i],c=col(t.sev);
 var h='<section>'+head+'<div class="card" style="--c:'+c+'"><div class="top"><span class="ms">support_agent</span><b>السكرتير</b><span class="pos">المهمة '+(i+1)+' من '+n+'</span></div><div class="bar"><i style="width:'+Math.round(i/n*100)+'%"></i></div>';
 h+='<div class="what">'+e(t.what)+'</div>'+(t.why?'<div class="why">'+e(t.why)+'</div>':'');
 if(t.todo)h+='<div class="todo"><span class="ms">lightbulb</span><div>'+e(t.todo)+'</div></div>';
 if(t.look&&t.look.length)h+='<div class="lh">اطّلع قبل القرار</div><div class="looks">'+t.look.map(function(l){return'<span class="look">'+e(l)+'</span>'}).join('')+'</div>';
 if(t.fix)h+='<div class="fix"><span class="ms">arrow_back</span>'+e(t.fix)+'</div>';
 h+='<div class="row">'+(t.alts&&t.alts.length?'<button class="ob" onclick="A[\''+e(k).replace(/'/g,"\\'")+'\']=!A[\''+e(k).replace(/'/g,"\\'")+'\'];draw()"><span class="ms">tune</span>حلول أخرى</button>':'')+(n>1?'<button class="ob" onclick="go(\''+e(k).replace(/'/g,"\\'")+'\',1)"><span class="ms">skip_previous</span>لاحقاً، التالية</button>':'')+'</div>';
 if(A[k]&&t.alts)h+='<div class="alts">'+t.alts.map(function(a){return'<div class="alt">'+e(a)+'</div>'}).join('')+'</div>';
 return h+'<div class="ro">عرض فقط كما يراه '+e(p.name)+' — لا ينفّذ من هنا</div></div></section>'}
function draw(){if(!D)return;var kinds=['بمهام','بلقطات','الكل','المالك','مشرف','محل','فني'];
 var f=document.getElementById('f');if(!f.dataset.b){f.dataset.b=1;f.innerHTML=kinds.map(function(k){return'<button data-k="'+k+'">'+k+'</button>'}).join('')+'<input id="q" placeholder="ابحث بالاسم">';f.onclick=function(ev){var k=ev.target.dataset&&ev.target.dataset.k;if(k){K=k;draw()}};document.getElementById('q').oninput=function(){Q=this.value;draw()}}
 [].forEach.call(f.querySelectorAll('button'),function(b){b.className=b.dataset.k==K?'on':''});
 var ps=D.people.filter(function(p){return(K=='الكل'||(K=='بمهام'?p.items.length:K=='بلقطات'?p.shots.length:p.kind==K))&&(!Q||p.name.indexOf(Q)>-1)});
 document.getElementById('m').innerHTML=ps.length?ps.map(card).join(''):'<div class="empty"><span class="ms">check_circle</span>لا أحد هنا</div>'}
function load(){fetch(B+'/list',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){D=j;var w=j.people.filter(function(p){return p.items.length}).length;document.getElementById('st').textContent=j.people.length+' عضواً · '+w+' عندهم مهام · '+j.total+' مهمة · '+(j.shotsN||0)+' لقطة · تحدّث '+new Date(j.at).toLocaleTimeString('ar-SA',{hour:'numeric',minute:'2-digit'});draw()}).catch(function(){document.getElementById('st').textContent='تعذّر التحديث، نعيد المحاولة'})}
load();setInterval(load,15000);
</script></body></html>`;

module.exports = { list, PAGE };
