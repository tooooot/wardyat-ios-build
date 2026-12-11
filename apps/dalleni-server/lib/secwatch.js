// «مراقبة السكرتير» (طلب المالك 2026-12-11): صفحة سرية حية ترى فيها سكرتير كل عضو — الإدارة والمحلات والفنيين — كما يراه هو الآن.
// الرابط /sec/<diag_secret>، والبيانات /sec/<سر>/list، تتحدث كل 15 ثانية. قراءة فقط: لا تنفّذ أي حل.
const d = () => require('./store').data();

function list(fx) {
  const T = require('./tasks'); const out = []; const now = Date.now();
  const slim = (items) => items.map((t) => ({ sev: t.sev || '', what: t.what || '', why: t.why || '', todo: t.todo || '', fix: (t.fix && t.fix.label) || '' }));
  const seen = (uid) => { const u = uid && d().users[uid]; return (u && (u.lastSeenAt || u.lastLoginAt)) || 0; };
  for (const u of fx.staff()) {
    const who = fx.identity(u); if (!who || !['owner', 'area'].includes(who.role)) continue;
    let items = []; try { items = T.list({ ...who, cap: 2 }, fx.scope, fx.ctx(who)).items; } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: who.role === 'owner' ? 'المالك' : 'مشرف', name: who.name || u.name || '', seen: seen(u.id), items: slim(items) });
  }
  for (const pt of Object.values(d().partners || {}).filter((p) => p.userId && !p.test && !p.removedAt)) {
    let items = []; try { items = T.forShop(pt); } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: 'محل', name: pt.name || '', seen: seen(pt.userId), items: slim(items) });
  }
  for (const w of Object.values(d().workers).filter((w) => w.userId && !w.test && !w.removedAt)) {
    let items = []; try { items = T.forWorker(w); } catch (e) { items = [{ sev: 'critical', what: 'تعذّر حساب مهامه: ' + e.message }]; }
    out.push({ kind: 'فني', name: w.name || '', seen: seen(w.userId), online: !!w.online, frozen: !!w.hold, items: slim(items) });
  }
  const order = { 'المالك': 0, 'مشرف': 1, 'محل': 2, 'فني': 3 };
  out.sort((a, b) => order[a.kind] - order[b.kind] || b.items.length - a.items.length || a.name.localeCompare(b.name, 'ar'));
  return { at: now, people: out, total: out.reduce((s, p) => s + p.items.length, 0) };
}

const PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>مراقبة السكرتير</title><style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f4f6fb;color:#1a2033}
header{position:sticky;top:0;background:#233d7b;color:#fff;padding:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;z-index:2}
header h1{font-size:18px;margin:0;flex:1}#st{font-size:13px;opacity:.85}
.f{display:flex;gap:6px;flex-wrap:wrap;padding:10px 16px}.f button{border:1px solid #c5cbe0;background:#fff;border-radius:99px;padding:7px 14px;font-size:14px;cursor:pointer}.f button.on{background:#233d7b;color:#fff;border-color:#233d7b}
#q{flex:1;min-width:140px;border:1px solid #c5cbe0;border-radius:99px;padding:7px 14px;font-size:14px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px;padding:0 16px 24px}
.p{background:#fff;border-radius:14px;padding:12px;box-shadow:0 1px 3px #0001;border-top:4px solid #c5cbe0}.p.has{border-top-color:#f57c00}.p.crit{border-top-color:#e53935}
.h{display:flex;gap:8px;align-items:center}.h b{font-size:16px;flex:1}.k{font-size:12px;background:#eef1f8;border-radius:99px;padding:2px 9px}.n{font-weight:900;font-size:18px}
.m{font-size:12px;color:#667;margin:4px 0 6px}.t{border-right:3px solid #5c6bc0;padding:6px 8px;margin-top:6px;background:#fafbff;border-radius:6px}.t.critical{border-color:#e53935}.t.warn{border-color:#f57c00}
.t .w{font-weight:800;font-size:14px}.t .d{font-size:13px;color:#555e75}.t .x{font-size:12px;color:#1e8e3e;margin-top:2px}.ok{color:#1e8e3e;font-size:14px}
</style></head><body><header><h1>مراقبة السكرتير</h1><span id="st">…</span></header>
<div class="f" id="f"></div><main id="m"></main><script>
var K='الكل',D=null,Q='';var B=location.pathname.replace(/\\/$/,'');
function ago(t){if(!t)return'لم يُرَ';var m=Math.round((Date.now()-t)/60000);return m<1?'الآن':m<60?'قبل '+m+' د':m<1440?'قبل '+Math.round(m/60)+' س':'قبل '+Math.round(m/1440)+' يوم'}
function e(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function draw(){if(!D)return;var kinds=['الكل','بمهام','المالك','مشرف','محل','فني'];
document.getElementById('f').innerHTML=kinds.map(function(k){return'<button class="'+(k==K?'on':'')+'" onclick="K=\\''+k+'\\';draw()">'+k+'</button>'}).join('')+'<input id="q" placeholder="ابحث بالاسم" value="'+e(Q)+'" oninput="Q=this.value;draw();this.focus()">';
var ps=D.people.filter(function(p){return(K=='الكل'||(K=='بمهام'?p.items.length:p.kind==K))&&(!Q||p.name.indexOf(Q)>-1)});
document.getElementById('m').innerHTML=ps.map(function(p){var c=p.items.some(function(t){return t.sev=='critical'});
return'<div class="p '+(p.items.length?'has ':'')+(c?'crit':'')+'"><div class="h"><b>'+e(p.name||'بلا اسم')+'</b><span class="k">'+p.kind+'</span><span class="n">'+p.items.length+'</span></div><div class="m">'+ago(p.seen)+(p.kind=='فني'?(p.online?' · متصل':' · غير متصل')+(p.frozen?' · مجمّد':''):'')+'</div>'+
(p.items.length?p.items.map(function(t,i){return'<div class="t '+e(t.sev)+'"><div class="w">'+(i+1)+'. '+e(t.what)+'</div>'+(t.why?'<div class="d">'+e(t.why)+'</div>':'')+(t.todo?'<div class="d">المطلوب: '+e(t.todo)+'</div>':'')+(t.fix?'<div class="x">زر الحل: '+e(t.fix)+'</div>':'')+'</div>'}).join(''):'<div class="ok">لا مهمة تنتظره</div>')+'</div>'}).join('')}
function load(){fetch(B+'/list',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){D=j;var w=j.people.filter(function(p){return p.items.length}).length;document.getElementById('st').textContent=j.people.length+' عضواً · '+w+' عندهم مهام · '+j.total+' مهمة · '+new Date(j.at).toLocaleTimeString('ar-SA');draw()}).catch(function(){document.getElementById('st').textContent='تعذّر التحديث، نعيد المحاولة'})}
load();setInterval(load,15000);
</script></body></html>`;

module.exports = { list, PAGE };
