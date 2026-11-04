var CATS={rest:'مطاعم',cafe:'مقاهي وحلويات',barber:'حلاقة وعناية',clothes:'ملبوسات',market:'سوبرماركت وبقالة',veg:'خضار وفواكه',service:'مغاسل وخدمات',other:'أخرى'};
var KW_SUGG={rest:['برجر','بروستد','شاورما','بيتزا','كبسة','مندي','وجبة عائلية','بطاطس'],cafe:['قهوة','لاتيه','شاهي','كيك','كرواسون','عصير','حلى','بارد'],barber:['حلاقة','ذقن','تنعيم'],market:['خبز','ماء','حليب','خضار'],veg:['خضار','فواكه','سلة'],clothes:['ثوب','عباءة'],service:['كي','غسيل'],other:[]};
var CAT_ICON={rest:'🍽️',cafe:'☕',barber:'💈',clothes:'👕',market:'🛒',veg:'🥬',service:'🔧',other:'🏪'};
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function h(tag,attrs,kids){var e=document.createElement(tag);attrs=attrs||{};for(var k in attrs){if(k==='class')e.className=attrs[k];else if(k==='text')e.textContent=attrs[k];else if(k.indexOf('on')===0)e[k]=attrs[k];else if(attrs[k]!==null&&attrs[k]!==undefined&&attrs[k]!==false)e.setAttribute(k,attrs[k]===true?'':attrs[k])}(kids||[]).forEach(function(c){if(c!=null)e.appendChild(typeof c==='string'?document.createTextNode(c):c)});return e}
function api(method,url,body,sess){var hd={'Content-Type':'application/json'};if(sess)hd.Authorization='Bearer '+sess;return fetch(url,{method:method,headers:hd,body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw new Error(j.error||'تعذّر');return j})})}
function toast(t){var e=h('div',{class:'toast',text:t});document.body.appendChild(e);setTimeout(function(){e.remove()},2400)}
function timeLeft(ends,now){var m=Math.max(0,Math.round((ends-now)/60000));if(m<60)return m+' د';var hh=Math.floor(m/60);if(hh<24)return hh+' س'+(m%60?' '+(m%60)+' د':'');var d=Math.floor(hh/24);return d+' يوم'}
function mapsLink(lat,lng,name){return lat!=null?'https://www.google.com/maps/search/?api=1&query='+lat+','+lng:'https://www.google.com/maps/search/'+encodeURIComponent((name||'')+' لبن الرياض')}
function copy(t){if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t).then(function(){toast('تم النسخ')},function(){fb()});fb();function fb(){var a=h('textarea',{});a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');toast('تم النسخ')}catch(e){toast('انسخ يدوياً')}a.remove()}}
function vid(){try{var v=localStorage.getItem('al_vid');if(!v){v=(self.crypto&&crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now()).replace(/-/g,'').slice(0,32);localStorage.setItem('al_vid',v)}return v}catch(e){return 'anon'}}
function loadLeaflet(cb){if(window.L)return cb();var c=h('link',{rel:'stylesheet',href:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'});document.head.appendChild(c);var s=h('script',{src:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'});s.onload=cb;s.onerror=function(){toast('تعذّر تحميل الخريطة')};document.head.appendChild(s)}
var LABAN=[24.6535,46.5850];
function mkPin(color){return L.divIcon({className:'',html:'<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center"><div style="width:28px;height:28px;border-radius:50%;background:'+color+';border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5)"></div></div>',iconSize:[44,44],iconAnchor:[22,22],popupAnchor:[0,-16]})}
function stickerWindow(url,title){loadQR(function(){var qr=qrcode(0,'M');qr.addData(url);qr.make();var svg=qr.createSvgTag({cellSize:8,margin:2});var w=window.open('','_blank');if(!w){toast('اسمح بالنوافذ المنبثقة');return}w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>ملصق</title><style>body{font-family:Tahoma,sans-serif;text-align:center;margin:0;padding:30px}.s{border:6px solid #f26a21;border-radius:28px;max-width:520px;margin:auto;padding:26px}h1{color:#f26a21;margin:0;font-size:44px}h2{margin:6px 0 16px;font-size:26px}svg{width:340px;height:340px}p{font-size:22px;margin:12px 0 0}small{color:#555}</style></head><body><div class="s"><h1>عروض</h1><h2>'+(title||'عروض حيّنا اليوم')+'</h2>'+svg+'<p>امسح الباركود وشوف عروض اليوم</p><small>بلا تحميل · مجاناً</small></div><script>setTimeout(function(){print()},400)<\/script></body></html>');w.document.close()})}
function loadQR(cb){if(window.qrcode)return cb();var s=h('script',{src:'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'});s.onload=cb;s.onerror=function(){toast('تعذّر تحميل مولّد الباركود')};document.head.appendChild(s)}

/* ===== v2: صور وشعارات وبطاقة العرض ===== */
function logoUrl(s){return s&&s.logo?'/m/logo/'+s.id+'?v='+(s.lv||0):null}
function avatar(s,size){var u=logoUrl(s),w=h('span',{style:'display:inline-flex;align-items:center;justify-content:center;width:'+size+'px;height:'+size+'px;border-radius:50%;background:var(--chip);overflow:hidden;flex:none;font-weight:800;color:var(--acc)'});
  if(u)w.appendChild(h('img',{src:u,alt:'',style:'width:100%;height:100%;object-fit:cover'}));else w.textContent=(s&&s.name?s.name.trim().charAt(0):'•');return w}
function resizeImage(file,max){return new Promise(function(res,rej){var u=URL.createObjectURL(file),im=new Image();im.onload=function(){var r=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*r);c.height=Math.round(im.height*r);var x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){b?res(b):rej(new Error('تعذّر معالجة الصورة'))},file.type==='image/jpeg'?'image/jpeg':'image/png',.92)};im.onerror=function(){rej(new Error('ملف غير صالح'))};im.src=u})}
function uploadRaw(url,blob){return fetch(url,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:blob}).then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok)throw new Error(j.error||'تعذّر الرفع');return j})})}
function shade(hex,f){var n=parseInt(hex.slice(1),16),r=n>>16,g=(n>>8)&255,b=n&255;function c(v){return Math.max(0,Math.min(255,Math.round(v*f)))}return '#'+((1<<24)+(c(r)<<16)+(c(g)<<8)+c(b)).toString(16).slice(1)}
function wrapText(ctx,text,maxW){var words=String(text).split(' '),lines=[],cur='';words.forEach(function(w){var t=cur?cur+' '+w:w;if(ctx.measureText(t).width<=maxW||!cur)cur=t;else{lines.push(cur);cur=w}});if(cur)lines.push(cur);return lines}
/* ===== بطاقة العرض: ستة قوالب مختلفة التركيب، بألوان هوية المحل =====
   o = {name,title,detail,logo(url),color,palette:[أساسي،مميّز،فاتح],layout} */
var LAYOUTS={poster:'ملصق ضخم',ribbon:'شريط قطري',badge:'شارة دائرية',kraft:'ورق كرافت',neon:'لافتة نيون',magazine:'غلاف مجلة'};
function hexRgb(h){var n=parseInt(h.slice(1),16);return [n>>16,(n>>8)&255,n&255]}
function lum(h){var c=hexRgb(h).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function textOn(h){return lum(h)>.45?'#1c1a17':'#ffffff'}
function mixHex(a,b,t){var x=hexRgb(a),y=hexRgb(b);return '#'+[0,1,2].map(function(i){return Math.round(x[i]*(1-t)+y[i]*t).toString(16).padStart(2,'0')}).join('')}
function cardPalette(o){var p=(o.palette||[]).filter(function(x){return /^#[0-9a-f]{6}$/i.test(x||'')});if(p.length<2){var c0=/^#[0-9a-f]{6}$/i.test(o.color||'')?o.color:'#f26a21';p=[c0,shade(c0,1.45),'#fff7ee']}return [p[0],p[1],p[2]||'#fff7ee']}
function rrect(x,a,b,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(a,b,w,h,r);else x.rect(a,b,w,h)}
function fontSet(x,size,wt){x.font=(wt||'800')+' '+size+'px Tajawal, sans-serif'}
function linesOf(x,text,maxW,maxL){return wrapText(x,text||'',maxW).slice(0,maxL||3)}
function fit(x,text,maxW,maxL,start){var sz=start,ls=[];for(;sz>=40;sz-=4){fontSet(x,sz);ls=wrapText(x,text||'',maxW);if(ls.length<=maxL)return {size:sz,lines:ls}}return {size:40,lines:ls.slice(0,maxL)}}
function drawLines(x,ls,cx,y0,lh,align){ls.forEach(function(l,i){x.fillText(l,cx,y0+i*lh)});return y0+(ls.length-1)*lh}
function logoDisc(x,img,name,cx,cy,r,bg,ring,fg){x.save();x.fillStyle=bg;x.beginPath();x.arc(cx,cy,r,0,7);x.fill();if(ring){x.lineWidth=8;x.strokeStyle=ring;x.stroke()}
  if(img){x.beginPath();x.arc(cx,cy,r-10,0,7);x.clip();var k=Math.max((2*r-20)/img.width,(2*r-20)/img.height),w=img.width*k,hh=img.height*k;x.drawImage(img,cx-w/2,cy-hh/2,w,hh)}
  else{x.fillStyle=fg||'#333';x.textAlign='center';x.textBaseline='middle';fontSet(x,r*1.15);x.fillText((name||'•').trim().charAt(0),cx,cy+r*.06)}x.restore();x.direction='rtl';x.textAlign='center';x.textBaseline='middle'}
function seeded(seed){var t=seed>>>0;return function(){t+=0x6D2B79F5;var r=Math.imul(t^t>>>15,1|t);r^=r+Math.imul(r^r>>>7,61|r);return((r^r>>>14)>>>0)/4294967296}}
var LAYOUT_DRAW={
 poster:function(x,o,P,img){var c0=P[0],c1=P[1],ink=textOn(c0);x.fillStyle=c0;x.fillRect(0,0,1080,1080);
  x.globalAlpha=.22;x.fillStyle=c1;x.beginPath();x.arc(930,130,390,0,7);x.fill();x.globalAlpha=.12;x.fillStyle='#fff';x.beginPath();x.arc(100,980,320,0,7);x.fill();x.globalAlpha=1;
  logoDisc(x,img,o.name,165,165,98,'#fff',c1,c0);x.fillStyle=ink;fontSet(x,60);var nl=linesOf(x,o.name,640,2);x.textAlign='right';x.direction='rtl';nl.forEach(function(l,i){x.fillText(l,1010,140+i*70)});x.textAlign='center';
  var F=fit(x,o.title,920,3,122),tl=F.lines,lh=F.size*1.13;fontSet(x,F.size);var y=drawLines(x,tl,540,525-(tl.length-1)*lh/2,lh);
  x.fillStyle=c1;rrect(x,340,y+F.size*.7,400,18,9);x.fill();if(o.detail){x.fillStyle=ink;x.globalAlpha=.9;fontSet(x,44,'500');drawLines(x,linesOf(x,o.detail,880,2),540,y+F.size*.7+66,52);x.globalAlpha=1}
  x.fillStyle=shade(c0,.55);x.fillRect(0,950,1080,130);x.fillStyle=c1;fontSet(x,50);x.fillText('عروض',540,1000);x.fillStyle='#fff';x.globalAlpha=.8;fontSet(x,30,'500');x.fillText('اعرض هذه الشاشة عند الكاشير',540,1044);x.globalAlpha=1},
 ribbon:function(x,o,P,img){var c0=P[0],c1=P[1],c2=lum(P[2])<.5?'#f7f3ec':P[2];x.fillStyle=c2;x.fillRect(0,0,1080,1080);
  x.save();x.globalAlpha=.07;x.fillStyle=c0;for(var k=-2;k<9;k++){x.beginPath();x.moveTo(k*170,0);x.lineTo(k*170+80,0);x.lineTo(k*170-420,1080);x.lineTo(k*170-500,1080);x.fill()}x.restore();
  logoDisc(x,img,o.name,150,150,95,'#fff',c0,c0);x.fillStyle=shade(c0,.5);fontSet(x,68);x.textAlign='right';linesOf(x,o.name,640,2).forEach(function(l,i){x.fillText(l,1010,125+i*76)});x.textAlign='center';
  x.save();x.translate(540,585);x.rotate(-.2);x.fillStyle=c1;x.fillRect(-900,-215,1800,24);x.fillRect(-900,191,1800,24);x.fillStyle=c0;x.fillRect(-900,-185,1800,370);x.fillStyle=textOn(c0);var F=fit(x,o.title,820,3,86),tl=F.lines,lh=F.size*1.12;fontSet(x,F.size);drawLines(x,tl,0,-(tl.length-1)*lh/2,lh);x.restore();
  if(o.detail){x.fillStyle=shade(c0,.55);fontSet(x,40,'500');drawLines(x,linesOf(x,o.detail,880,2),540,905,52)}x.fillStyle=c0;fontSet(x,44);x.fillText('عروض',540,1030)},
 badge:function(x,o,P,img){var c0=P[0],c1=P[1],c2=lum(P[2])<.5?'#fff7ee':P[2];var g=x.createLinearGradient(0,0,0,1080);g.addColorStop(0,c0);g.addColorStop(1,shade(c0,.62));x.fillStyle=g;x.fillRect(0,0,1080,1080);
  var cx=540,cy=600;x.fillStyle=c1;for(var k=0;k<44;k++){var a=k/44*Math.PI*2;x.beginPath();x.arc(cx+Math.cos(a)*392,cy+Math.sin(a)*392,8,0,7);x.fill()}
  x.fillStyle=c2;x.beginPath();x.arc(cx,cy,340,0,7);x.fill();x.lineWidth=18;x.strokeStyle=c1;x.beginPath();x.arc(cx,cy,322,0,7);x.stroke();
  x.fillStyle=shade(c0,.55);var F=fit(x,o.title,500,4,78),tl=F.lines,lh=F.size*1.15,y0=cy-(tl.length-1)*lh/2-(o.detail?30:0);fontSet(x,F.size);var ye=drawLines(x,tl,cx,y0,lh);
  if(o.detail){x.fillStyle=shade(c0,.7);x.globalAlpha=.85;fontSet(x,32,'500');drawLines(x,linesOf(x,o.detail,450,2),cx,ye+F.size*.55+34,40);x.globalAlpha=1}
  logoDisc(x,img,o.name,130,130,78,'#fff',c1,c0);x.fillStyle=textOn(c0);fontSet(x,64);x.textAlign='right';linesOf(x,o.name,700,2).forEach(function(l,i){x.fillText(l,1010,120+i*72)});x.textAlign='center';
  x.fillStyle=c1;fontSet(x,42);x.fillText('عروض',540,1046)},
 kraft:function(x,o,P,img){var c0=P[0],c1=P[1],paper=mixHex('#e6d3ae',P[2],.35),ink=shade(c0,.5);x.fillStyle=paper;x.fillRect(0,0,1080,1080);
  var rnd=seeded((o.name||'x').length*977+13);x.fillStyle='#6b4a1e';for(var k=0;k<2600;k++){x.globalAlpha=.05+rnd()*.08;x.fillRect(rnd()*1080,rnd()*1080,1+rnd()*3,1+rnd()*2)}x.globalAlpha=1;
  x.save();x.setLineDash([22,14]);x.lineWidth=6;x.strokeStyle=c0;rrect(x,46,46,988,988,26);x.stroke();x.restore();
  x.lineWidth=7;x.strokeStyle=c0;rrect(x,230,95,740,120,18);x.stroke();x.fillStyle=c0;fontSet(x,62);x.fillText(linesOf(x,o.name,700,1)[0]||'',600,157);logoDisc(x,img,o.name,140,155,84,paper,c0,c0);
  x.fillStyle=ink;var F=fit(x,o.title,860,3,108),tl=F.lines,lh=F.size*1.13;fontSet(x,F.size);var y=drawLines(x,tl,540,470-(tl.length-1)*lh/2,lh);
  x.fillStyle=c1;for(var d=-1;d<=1;d++){x.beginPath();x.arc(540+d*44,y+F.size*.62+10,10,0,7);x.fill()}
  if(o.detail){x.fillStyle=ink;x.globalAlpha=.85;fontSet(x,40,'500');drawLines(x,linesOf(x,o.detail,780,2),540,y+F.size*.62+70,52);x.globalAlpha=1}
  x.save();x.translate(860,915);x.rotate(-.2);x.lineWidth=8;x.strokeStyle=c1;x.beginPath();x.arc(0,0,98,0,7);x.stroke();x.lineWidth=3;x.beginPath();x.arc(0,0,82,0,7);x.stroke();x.fillStyle=c1;fontSet(x,38);x.fillText('لأهل لبن',0,0);x.restore();
  x.fillStyle=ink;fontSet(x,44);x.fillText('عروض',380,960)},
 neon:function(x,o,P,img){var c0=P[0],c1=P[1],bg=lum(P[2])<.2?P[2]:mixHex('#0d0a14',c0,.1);x.fillStyle=bg;x.fillRect(0,0,1080,1080);
  var g=x.createRadialGradient(540,1080,40,540,1080,700);g.addColorStop(0,c0+'55');g.addColorStop(1,c0+'00');x.fillStyle=g;x.fillRect(0,0,1080,1080);
  function glow(col,blur){x.shadowColor=col;x.shadowBlur=blur;x.strokeStyle=col;x.fillStyle=mixHex(col,'#ffffff',.55)}
  x.save();glow(c0,34);x.lineWidth=10;rrect(x,70,240,940,650,60);x.stroke();x.restore();
  x.save();glow(c1,26);fontSet(x,68);x.fillText(linesOf(x,o.name,860,1)[0]||'',540,140);x.restore();
  x.save();glow(c0,46);var F=fit(x,o.title,820,3,112),tl=F.lines,lh=F.size*1.14;fontSet(x,F.size);var y=drawLines(x,tl,540,565-(tl.length-1)*lh/2,lh);x.restore();
  if(o.detail){x.save();x.fillStyle='#ffffffcc';fontSet(x,40,'500');drawLines(x,linesOf(x,o.detail,800,2),540,y+105,52);x.restore()}
  x.save();x.shadowColor=c0;x.shadowBlur=30;logoDisc(x,img,o.name,540,960,66,'#fff',c1,c0);x.restore();
  x.fillStyle='#ffffffaa';fontSet(x,32,'500');x.textAlign='right';x.fillText('عروض',1000,990);x.textAlign='center'},
 magazine:function(x,o,P,img){var c0=P[0],c1=P[1],paper=lum(P[2])<.7?'#f6f1e8':P[2],ink=shade(c0,.45);x.fillStyle=paper;x.fillRect(0,0,1080,1080);
  x.fillStyle=c0;x.fillRect(0,0,230,1080);x.fillStyle=c1;x.fillRect(230,0,14,1080);logoDisc(x,img,o.name,115,150,78,'#fff',c1,c0);
  x.fillStyle=ink;x.textAlign='right';fontSet(x,98);var nl=linesOf(x,o.name,700,2);if(nl.length>1)fontSet(x,78);nl.forEach(function(l,i){x.fillText(l,1020,150+i*92)});
  var ry=150+(nl.length-1)*92+78;x.fillStyle=c0;x.fillRect(300,ry,720,8);x.fillRect(300,ry+16,720,3);x.fillStyle='#6b6b6b';fontSet(x,30,'500');x.fillText('عدد اليوم · حيّ لبن',1020,ry+60);
  x.fillStyle=ink;var F=fit(x,o.title,700,4,98),tl=F.lines,lh=F.size*1.14;fontSet(x,F.size);var y=drawLines(x,tl,1020,Math.max(ry+190,430),lh);
  x.fillStyle=c1;rrect(x,720,y+F.size*.55,300,14,7);x.fill();if(o.detail){x.fillStyle='#3a3a3a';fontSet(x,38,'500');drawLines(x,linesOf(x,o.detail,700,3),1020,y+F.size*.55+70,50)}
  x.fillStyle=ink;fontSet(x,46);x.fillText('عروض',1020,985);x.fillStyle='#6b6b6b';fontSet(x,30,'500');x.fillText('اعرض هذه الشاشة عند الكاشير',1020,1038);x.textAlign='center'}};
function renderCard(o){
  var font=document.fonts&&document.fonts.load?Promise.all([document.fonts.load('800 80px Tajawal'),document.fonts.load('500 40px Tajawal')]).catch(function(){}):Promise.resolve();
  return font.then(function(){return new Promise(function(res){var c=document.createElement('canvas');c.width=1080;c.height=1080;var x=c.getContext('2d'),P=cardPalette(o),ly=LAYOUT_DRAW[o.layout]?o.layout:'poster';
    x.direction='rtl';x.textAlign='center';x.textBaseline='middle';
    function go(img){try{LAYOUT_DRAW[ly](x,o,P,img)}catch(e){x.fillStyle=P[0];x.fillRect(0,0,1080,1080)}res(c)}
    if(o.logo){var im=new Image();im.onload=function(){go(im)};im.onerror=function(){go(null)};im.src=o.logo}else go(null)})})}
/* استخراج لوحة ألوان من صورة/شعار (للاقتراح فقط؛ الأفضل تحديدها يدوياً من لافتة المحل) */
function extractPalette(blob,n){n=n||3;return new Promise(function(res){var u=URL.createObjectURL(blob),im=new Image();im.onload=function(){var c=document.createElement('canvas');c.width=c.height=64;var x=c.getContext('2d');x.drawImage(im,0,0,64,64);URL.revokeObjectURL(u);var d=x.getImageData(0,0,64,64).data,bk={};
  for(var i=0;i<d.length;i+=4){var r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),v=mx/255,sat=mx?(mx-mn)/mx:0,w=(v>.12&&v<.97)?.15+sat*sat*1.6:.05,k=(r>>5)+','+(g>>5)+','+(b>>5),o=bk[k]||(bk[k]=[0,0,0,0]);o[0]+=w;o[1]+=r*w;o[2]+=g*w;o[3]+=b*w}
  var arr=Object.keys(bk).map(function(k){return bk[k]}).sort(function(a,b){return b[0]-a[0]}),out=[];
  arr.forEach(function(o){if(out.length>=n)return;var c=[Math.round(o[1]/o[0]),Math.round(o[2]/o[0]),Math.round(o[3]/o[0])];if(out.every(function(p){return Math.pow(p[0]-c[0],2)+Math.pow(p[1]-c[1],2)+Math.pow(p[2]-c[2],2)>3500}))out.push(c)});
  res(out.map(function(c){return '#'+c.map(function(v){return v.toString(16).padStart(2,'0')}).join('')}))};im.onerror=function(){res([])};im.src=u})}
/* هوية افتراضية لمحل بلا هوية: لوحة من بنك متنوع + أقل قالب استعمالاً بين العروض القائمة */
var PAL_BANK=[['#d63a0b','#f2b134','#fff4e6'],['#1a7f8e','#ecd6af','#fbf6ec'],['#1d8a3f','#f2c230','#f4f8ee'],['#6b3fa0','#f0c75e','#f7f1ff'],['#c8102e','#f5b700','#fff4de'],['#1f5fbf','#c9923f','#f6f1e6'],['#8a5a3b','#d9a066','#f3efe6'],['#e6179a','#ffd6ef','#1a0a14']];
var SUBJ={market:'a basket of fresh fruit and vegetables',veg:'a basket of fresh fruit and vegetables',cafe:'a steaming specialty coffee cup and a pastry',rest:'a hot meal tray with sides',barber:'a classic barber chair with scissors and a comb',clothes:'a stylish shirt on a wooden hanger',service:'a neatly folded stack of fresh laundry',other:'a gift bag with a ribbon'};
function autoBrand(s,allShops){var used={};(allShops||[]).forEach(function(x){if(x.id!==s.id&&x.brand&&(x.offers_live>0||(x.proposal&&x.proposal.approved)))used[x.brand.layout]=(used[x.brand.layout]||0)+1});
  var keys=Object.keys(LAYOUTS).sort(function(a,b){return (used[a]||0)-(used[b]||0)||((s.id*7+a.length)%5)-((s.id*7+b.length)%5)});
  return {palette:PAL_BANK[s.id%PAL_BANK.length].slice(),layout:keys[0],moodAr:'',moodEn:'',subject:SUBJ[s.cat]||SUBJ.other,texture:''}}
function canvasBlob(c){return new Promise(function(r){c.toBlob(r,'image/png')})}
function fetchBlob(url){return fetch(url).then(function(r){if(!r.ok)throw new Error('تعذّر التحميل');return r.blob()})}
function sharePack(files,text){
  if(navigator.canShare&&navigator.canShare({files:files})&&navigator.share)return navigator.share({files:files,text:text}).then(function(){return 'shared'},function(e){if(e&&e.name==='AbortError')return 'cancel';throw e});
  files.forEach(function(f){var a=h('a',{href:URL.createObjectURL(f),download:f.name});document.body.appendChild(a);a.click();a.remove()});return Promise.resolve('downloaded')}
var LAYOUT_EN={poster:'a bold poster: the offer as a giant headline filling the upper two thirds on a solid brand-colour field, one large simple shape accent, and the shop name on a solid bar at the bottom',
 ribbon:'a dynamic diagonal ribbon crossing the card from lower-left to upper-right carrying the offer text, the shop name in the corner on a light background with a faint diagonal stripe pattern',
 badge:'a large circular seal/badge in the centre carrying the offer text, surrounded by a ring of small repeating dots, the shop name above it, on a gradient brand-colour background',
 kraft:'a handmade kraft-paper label look: textured beige paper with fibres, a dashed stitched border, ink-stamp style typography, the shop name inside a stamped outline box and a round rubber stamp in a corner',
 neon:'a night-time neon sign look: a dark glossy background, glowing neon-tube lettering for the offer inside a glowing rounded frame, the shop name as a smaller neon sign, soft light reflections',
 magazine:'a premium magazine-cover layout: the shop name as the masthead across the top with a thick and a thin rule below it, the offer as the cover headline in large type, a vertical solid colour block on one side, generous empty space'};
function geminiPrompt(o){
  var br=o.brand||null,idx=2,photoN=o.hasPhoto?idx++:0,logoN=o.hasLogo?idx++:0,n=idx-1,pal=(br&&br.palette&&br.palette.length>=2)?br.palette:null;
  var items={market:'a basket of fresh fruit and vegetables',veg:'a basket of fresh fruit and vegetables',cafe:'a coffee cup and a pastry',rest:'a meal tray',barber:'scissors and a comb',clothes:'a folded shirt on a hanger',service:'a clothes hanger',other:'a shopping bag and a gift box'};
  var subject=(br&&br.subject)||items[o.cat]||items.other;
  var names=['primary','accent','neutral','extra'];
  var t='I attached '+n+' image'+(n>1?'s':'')+'. Image 1 is a blank square 1:1 (1080x1080) canvas: draw the new picture ON this canvas, keeping exactly its square shape and filling it edge to edge. '
   +(photoN?'Image '+photoN+' is a real photo of the shop «'+o.name+'»: study its real materials, lighting and atmosphere and let them guide the mood; do NOT copy people, car plates or the photo\u2019s framing. ':'')
   +(logoN?'Image '+logoN+' is the shop\u2019s official logo: place it exactly as given, clean and fully visible; do not redraw, recolour or alter it. ':'Do not invent any logo. ')
   +'Now draw this scene: a premium social-media offer card with a distinct identity for THIS shop only. ';
  if(br){t+='Layout: '+(LAYOUT_EN[br.layout]||LAYOUT_EN.poster)+'. '
    +(pal?'Brand colours, use exactly these and no other dominant colour: '+pal.map(function(c,i){return names[i]+' '+c}).join(', ')+'. ':'')
    +(br.moodEn?'Mood: '+br.moodEn+'. ':'')+(br.texture?'Background texture: '+br.texture+'. ':'')
    +'One illustration only: '+subject+', drawn as clean flat vector in the brand colours, placed so it supports the layout. '}
  else t+='Use the shop\u2019s own colours. One illustration: '+subject+'. ';
  t+='Text, spelled exactly as given and right-to-left: the shop name «'+o.name+'»; the offer «'+o.title+'»; '+(o.detail?'a smaller line «'+o.detail+'»; ':'')+'and a small tag «عروض». '
   +'Style: modern flat vector, bold rounded shapes, premium and calm, no outline strokes. Do not use orange or any colour outside the brand colours. Do not add a generic coffee-cup icon unless the illustration says so. No extra words, no extra numbers, no watermark, no human faces. Keep every important element at least 8% away from every edge.';
  return t}

/* ===== v3: مظهر، أيقونات، شريط علوي وسفلي، ورقة سفلية، تثبيت كتطبيق ===== */
var ICONS={
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/>',
 tasks:'<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9"/>',
 send:'<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
 store:'<path d="M3 9l1-5h16l1 5"/><path d="M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
 more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
 tag:'<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.4"/>',
 pin:'<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
 chart:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
 moon:'<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>',
 box:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 download:'<path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/>',
 check:'<path d="M20 6L9 17l-5-5"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="9" r="1.6"/><path d="M21 16l-5-5-9 9"/>'};
function icon(n){var s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.innerHTML=ICONS[n]||'';return s}
function getTheme(){try{return localStorage.getItem('al_theme')||'auto'}catch(e){return 'auto'}}
function applyTheme(m){var r=document.documentElement;if(m==='light'||m==='dark')r.setAttribute('data-theme',m);else r.removeAttribute('data-theme');
  var dark=m==='dark'||(m!=='light'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);var mt=document.querySelector('meta[name=theme-color]');if(!mt){mt=document.createElement('meta');mt.name='theme-color';document.head.appendChild(mt)}mt.content=dark?'#17131a':'#fbf7f0'}
function setTheme(m){try{localStorage.setItem('al_theme',m)}catch(e){}applyTheme(m)}
applyTheme(getTheme());
function themeSeg(){var w=h('div',{class:'seg'});function d(){w.replaceChildren();[['auto','تلقائي'],['light','نهاري'],['dark','ليلي']].forEach(function(p){w.appendChild(h('button',{class:getTheme()===p[0]?'on':'',text:p[1],onclick:function(){setTheme(p[0]);d()}}))})}d();return w}
function appbar(title,sub,right){return h('div',{class:'appbar'},[h('div',{class:'wrap'},[h('div',{class:'ttl'},[title,sub?h('span',{class:'sub',text:sub}):null])].concat(right||[]))])}
/* items:[{id,label,icon,dot}] dot: عدد (>0) أو true للنقطة */
function navBar(el,items,cur,pick){el.replaceChildren();items.forEach(function(it){var b=h('button',{class:it.id===cur?'on':'',onclick:function(){pick(it.id)}},[icon(it.icon),it.label]);
  if(it.dot){b.appendChild(h('span',{class:'dot'+(it.dot===true?' pip':' pulse'),text:it.dot===true?'':String(it.dot>9?'9+':it.dot)}))}el.appendChild(b)})}
function sheet(title,nodes){var m=h('div',{class:'modal',onclick:function(e){if(e.target===m)m.remove()}});m.appendChild(h('div',{},[h('div',{class:'row',style:'margin-bottom:6px'},[h('h3',{class:'grow',text:title}),h('button',{class:'btn sec sm',text:'إغلاق',onclick:function(){m.remove()}})])].concat(nodes)));document.body.appendChild(m);return m}
/* تثبيت كتطبيق: manifest خاص بالصفحة + عامل خدمة بسيط */
function pwa(manifestHref){var l=document.querySelector('link[rel=manifest]');if(!l){l=document.createElement('link');l.rel='manifest';document.head.appendChild(l)}l.href=manifestHref;
  [['apple-mobile-web-app-capable','yes'],['mobile-web-app-capable','yes'],['apple-mobile-web-app-status-bar-style','default']].forEach(function(p){var m=document.createElement('meta');m.name=p[0];m.content=p[1];document.head.appendChild(m)});
  var a=document.createElement('link');a.rel='apple-touch-icon';a.href='/icons/icon-180.png';document.head.appendChild(a);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(function(){})}
var DEFERRED=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();DEFERRED=e});
function installNodes(){var st=window.matchMedia&&matchMedia('(display-mode: standalone)').matches||navigator.standalone;if(st)return [h('div',{class:'mute',text:'التطبيق مثبّت ✓'})];
  var ios=/iphone|ipad|ipod/i.test(navigator.userAgent);return [DEFERRED?h('button',{class:'btn big',text:'ثبّت التطبيق على شاشتك',onclick:function(){DEFERRED.prompt()}}):h('div',{class:'mute',text:ios?'لتثبيته: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».':'لتثبيته: قائمة المتصفح ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'})]}

function canvasBlobJpg(c){return new Promise(function(r){c.toBlob(r,'image/jpeg',.9)})}

/* روابط عميقة: عند فتح رابط من التطبيق يُنقل إلى مساره داخل الموقع */
(function(){try{var C=window.Capacitor,A=C&&C.Plugins&&C.Plugins.App;if(A&&A.addListener)A.addListener('appUrlOpen',function(e){try{var u=new URL(e.url);if(u.host===location.host&&u.pathname+u.search!==location.pathname+location.search)location.href=u.pathname+u.search}catch(x){}})}catch(e){}})();
