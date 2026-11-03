/* ===== بوسترات الإعلانات على Canvas (من factory/design/posters) =====
   تُحمَّل بعد common.js. كل قالب 1080×1080 بنص عربي يُركَّب بالكود، والرسوم SVG من /posters/*.svg.
   يلتقط renderCard: إن وُجد o.cat اختير قالب يناسب الفئة بحسب o.layout (ثابت لكل بطاقة). */
(function(){
var FONTS='https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&family=Lalezar&family=Reem+Kufi:wght@400;700&family=El+Messiri:wght@400;600;700&family=Cairo:wght@400;700;900&family=Almarai:wght@400;700;800&family=Changa:wght@400;700;800&display=swap';
var FAMS=[['900 80px Cairo'],['700 80px "El Messiri"'],['400 80px Lalezar'],['700 80px "Reem Kufi"'],['800 80px Almarai'],['800 80px Changa'],['900 80px Tajawal']];
var fontP=null;
function loadFonts(){if(fontP)return fontP;
  fontP=new Promise(function(r){var done=false;function fin(){if(!done){done=true;r()}}setTimeout(fin,3500);
    try{var l=document.createElement('link');l.rel='stylesheet';l.href=FONTS;l.onload=function(){Promise.all(FAMS.map(function(f){return document.fonts.load(f[0])})).then(fin,fin)};l.onerror=fin;document.head.appendChild(l)}catch(e){fin()}});
  return fontP}
var IMG={};
function bgArt(cat){return iconList().then(function(l){return (l.bg||[]).indexOf(cat)<0?null:new Promise(function(res){var im=new Image();im.onload=function(){res(im)};im.onerror=function(){res(null)};im.src='/posters/bg_'+cat+'.jpg?v=1'})})}
var ICONS=null;function iconList(){if(!ICONS)ICONS=fetch('/posters/icons.json?t='+Math.floor(Date.now()/60000)).then(function(r){return r.json()}).then(function(j){var l=j.png||[];l.bg=j.bg||[];return l}).catch(function(){return []});return ICONS}
function art(n){if(IMG[n])return IMG[n];return IMG[n]=iconList().then(function(png){return new Promise(function(res){var im=new Image(),svg=png.indexOf(n)<0;im.onload=function(){res(im)};im.onerror=function(){if(svg){res(null);return}var j=new Image();j.onload=function(){res(j)};j.onerror=function(){res(null)};j.src='/posters/'+n+'.svg?v=2'};im.src=svg?'/posters/'+n+'.svg?v=2':'/posters/'+n+'.png?v=1'})})}
function F(x,w,s,f){x.font=w+' '+s+'px '+f+', Tajawal, sans-serif'}
function wrap(x,t,mw){var ws=String(t||'').split(/\s+/).filter(Boolean),ls=[],c='';ws.forEach(function(w){var u=c?c+' '+w:w;if(x.measureText(u).width<=mw||!c)c=u;else{ls.push(c);c=w}});if(c)ls.push(c);return ls}
function fitT(x,t,mw,ml,s0,w,f,min){var s=s0,ls;for(;s>=(min||40);s-=4){F(x,w,s,f);ls=wrap(x,t,mw);if(ls.length<=ml)return {s:s,l:ls}}F(x,w,min||40,f);return {s:min||40,l:wrap(x,t,mw).slice(0,ml)}}
function RR(x,a,b,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(a,b,w,h,r);else x.rect(a,b,w,h)}
function putImg(x,im,cx,cy,w,sh){if(!im)return;var h=w*im.height/im.width;x.save();if(sh){x.shadowColor='rgba(0,0,0,'+(sh.a||.4)+')';x.shadowBlur=sh.b||30;x.shadowOffsetY=sh.y||20}x.drawImage(im,cx-w/2,cy-h/2,w,h);x.restore()}
function bigOf(t){t=String(t||'');var one=t.match(/(?:^|\s)(?:ب|بـ)?ريال\s+واحد(?:\s+فقط)?/);
  var re=/([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)\s*(%|٪|ريال|ر\.?\s?س)/,m=t.match(re);
  if(m){var pct=m[2]==='%'||m[2]==='٪';return {n:m[1],raw:m[0],pct:pct,unit:pct?'٪':'ريال',txt:pct?m[1]+'٪':m[1]}}
  if(one)return {n:'1',raw:one[0].trim(),pct:false,unit:'ريال',txt:'1'};
  return null}
/* ما يبقى من العنوان بعد سحب الرقم الكبير: يحذف النص الذي التُقط حرفياً (لا يمس «100 ريال» الثانية) ويمنع تكرار «خصم» مع الشارة */
function restOf(t,b){t=String(t||'');if(!b)return t;var r=t.replace(b.raw,' ');if(b.pct)r=r.replace(/(^|\s)خصم(\s|$)/,' ');r=r.replace(/\s+/g,' ').trim().replace(b.pct?/^(ب|بـ|بسعر)\s+/:/^(على|ب|بـ|بسعر)\s+/,'').replace(/\s+(بـ|ب|بسعر|فقط|على)$/,'').trim();return r||t}
function split2(x,t,mw,s,w,f){var r=fitT(x,t,mw,3,s,w,f);return r}
function foot(x,o,col,y,al,size){x.fillStyle=col;F(x,'700',size||28,'Tajawal');x.textAlign=al||'center';x.fillText('عروض — حيّك اليوم',al==='left'?64:(al==='right'?1016:540),y||1036);x.textAlign='center'}
function wlines(x,ls,cx,y,lh,cols){ls.forEach(function(l,i){x.fillStyle=cols?(cols[i]||cols[cols.length-1]):x.fillStyle;x.fillText(l,cx,y+i*lh)});return y+(ls.length-1)*lh}
function shadowText(x,l,cx,y,col,sh,dx,dy){x.fillStyle=sh;x.fillText(l,cx+dx,y+dy);x.fillStyle=col;x.fillText(l,cx,y)}
function nm(x,o,al,cx,y,col,size,font,w){F(x,w||'900',size,font||'Cairo');x.fillStyle=col;x.textAlign=al;var t=wrap(x,o.name,760)[0]||'';x.fillText(t,cx,y)}
function chipPill(x,t,a,b,w,h,bg,fg,size){x.fillStyle=bg;RR(x,a,b,w,h,h/2);x.fill();x.fillStyle=fg;F(x,'800',size,'Tajawal');x.textAlign='center';x.fillText(t,a+w/2,b+h/2+2)}

var P={};
P.fire=function(x,o,A){var g=x.createRadialGradient(540,670,0,540,670,860);g.addColorStop(0,'#ff9a2e');g.addColorStop(.38,'#f0541e');g.addColorStop(.78,'#a8200f');g.addColorStop(1,'#5c0d08');x.fillStyle=g;x.fillRect(0,0,1080,1080);
  x.save();x.translate(540,670);x.fillStyle='rgba(255,210,120,.16)';for(var k=0;k<26;k++){var a=k*Math.PI/13;x.beginPath();x.moveTo(0,0);x.arc(0,0,1500,a,a+Math.PI/26);x.closePath();x.fill()}x.restore();
  nm(x,o,'right',1016,100,'#fff',58);chipPill(x,'ينتهي قريباً',64,58,270,56,'#ffd23f','#5c0d08',30);
  var f=fitT(x,o.title,950,3,128,'900','Cairo'),ls=f.l;x.textAlign='right';x.direction='rtl';F(x,'900',f.s,'Cairo');var lh=f.s*1.06;
  ls.forEach(function(l,i){shadowText(x,l,1016,230+i*lh,i===ls.length-1&&ls.length>1?'#ffd23f':'#fff','rgba(90,10,5,.45)',0,8)});
  if(o.detail){F(x,'500',40,'Tajawal');x.fillStyle='#ffe9c7';x.fillText(wrap(x,o.detail,700)[0],1016,230+ls.length*lh+20)}
  putImg(x,A.burger,690,760,640,{a:.45,b:30,y:26});var b=bigOf(o.title+' '+(o.detail||''));
  if(b){x.save();x.translate(190,830);x.rotate(-.14);x.fillStyle='#ffd23f';x.shadowColor='rgba(0,0,0,.25)';x.shadowOffsetY=14;x.beginPath();x.arc(0,0,135,0,7);x.fill();x.shadowColor='transparent';x.setLineDash([14,10]);x.lineWidth=8;x.strokeStyle='#fff3b8';x.beginPath();x.arc(0,0,122,0,7);x.stroke();x.fillStyle='#7a1308';F(x,'900',b.txt.length>3?84:112,'Cairo');x.textAlign='center';x.fillText(b.txt,0,-6);if(b.unit&&!b.pct){F(x,'800',38,'Cairo');x.fillText(b.unit+' فقط',0,70)}x.restore()}
  foot(x,o,'#ffe9c7',1040)};
P.pizza=function(x,o,A){x.fillStyle='#d62b1f';x.fillRect(0,0,1080,1080);x.fillStyle='rgba(255,255,255,.55)';for(var i=0;i<9;i++){x.fillRect(0,i*120,1080,60);x.fillRect(i*120,0,60,1080)}
  x.save();x.translate(540,215);x.rotate(-.035);x.fillStyle='#7e150e';RR(x,-450,-150+12,900,330,28);x.fill();x.fillStyle='#fff';RR(x,-450,-150,900,330,28);x.fill();
  nm(x,o,'center',0,-95,'#7e150e',36,'Tajawal','800');var f=fitT(x,o.title,820,2,128,'400','Lalezar'),ls=f.l;F(x,'400',f.s,'Lalezar');x.fillStyle='#d62b1f';x.textAlign='center';ls.forEach(function(l,i){x.fillText(l,0,(ls.length>1?-10:30)+i*f.s*1.02)});x.restore();
  putImg(x,A.pizza,540,690,660,{a:.28,b:0,y:26});var b=bigOf(o.title+' '+(o.detail||''));
  if(b){x.save();x.translate(930,880);x.rotate(.17);x.fillStyle='#1d8a3a';x.beginPath();x.arc(0,0,115,0,7);x.fill();x.lineWidth=8;x.strokeStyle='#fff';x.stroke();x.fillStyle='#fff';x.textAlign='center';F(x,'800',28,'Tajawal');x.fillText(b.pct?'خصم':'تبدأ من',0,-62);F(x,'400',78,'Lalezar');x.fillText(b.txt,0,10);F(x,'800',28,'Tajawal');x.fillText(b.pct?'':'ريال',0,64);x.restore()}
  x.fillStyle='#fff';RR(x,50,950,420,58,29);x.fill();F(x,'800',26,'Tajawal');x.fillStyle='#7e150e';x.textAlign='center';x.fillText(o.detail?wrap(x,o.detail,380)[0]:'عروض',260,981)};
P.coffee=function(x,o,A){var g=x.createRadialGradient(540,410,0,540,410,760);g.addColorStop(0,'#4a2b1b');g.addColorStop(.7,'#2a160d');g.addColorStop(1,'#241209');x.fillStyle=g;x.fillRect(0,0,1080,1080);
  F(x,'700',46,'El Messiri');var t=wrap(x,o.name,700)[0]||'',w=x.measureText(t).width;x.fillStyle='#d9a85c';x.textAlign='center';x.fillText(t,540,100);x.fillRect(540-w/2-100,96,80,2);x.fillRect(540+w/2+20,96,80,2);
  putImg(x,A.cup,540,380,480,{a:.55,b:24,y:30});var f=fitT(x,o.title,900,3,112,'700','El Messiri'),ls=f.l,lh=f.s*1.1;F(x,'700',f.s,'El Messiri');x.textAlign='center';x.direction='rtl';
  ls.forEach(function(l,i){x.fillStyle=i===ls.length-1&&ls.length>1?'#d9a85c':'#f3e6d3';x.fillText(l,540,720+i*lh)});
  if(o.detail){F(x,'400',34,'El Messiri');x.fillStyle='#cdbba3';x.fillText(wrap(x,o.detail,860)[0],540,720+ls.length*lh+16)}foot(x,o,'#9c8670',1040,'center',24)};
P.pop=function(x,o,A){x.fillStyle='#ffe9b8';x.fillRect(0,0,1080,1080);function box(a,b,w,h,r,bg){x.fillStyle='#111';RR(x,a+12,b+12,w,h,r);x.fill();x.fillStyle=bg;RR(x,a,b,w,h,r);x.fill();x.lineWidth=7;x.strokeStyle='#111';x.stroke()}
  F(x,'900',38,'Cairo');var nt=wrap(x,o.name,560)[0]||'',nw=x.measureText(nt).width+60;box(1016-nw,60,nw,76,14,'#fff');x.fillStyle='#111';x.textAlign='center';x.fillText(nt,1016-nw/2,100);
  var b=bigOf(o.title);box(64,170,952,470,36,'#ff6fa5');x.fillStyle='#111';x.textAlign='center';
  if(b){F(x,'900',b.txt.length>3?330:430,'Cairo');x.fillText(b.txt,600,415)}else{var f=fitT(x,o.title,720,3,130,'900','Cairo');F(x,'900',f.s,'Cairo');f.l.forEach(function(l,i){x.fillText(l,600,405-(f.l.length-1)*f.s*.55+i*f.s*1.1)})}
  x.save();x.translate(135,240);x.rotate(.21);x.fillStyle='#111';x.beginPath();x.arc(10,10,80,0,7);x.fill();x.fillStyle='#ffd23f';x.beginPath();x.arc(0,0,80,0,7);x.fill();x.lineWidth=7;x.strokeStyle='#111';x.stroke();x.fillStyle='#111';F(x,'900',34,'Cairo');x.fillText('اليوم',0,-16);x.fillText('فقط',0,24);x.restore();
  var ht=b?(o.detail||o.title):(o.detail||'اعرض الشاشة عند الطلب');box(64,690,952,130,28,'#7bdff2');x.fillStyle='#111';var f2=fitT(x,b?o.title:ht,880,1,72,'900','Cairo',36);F(x,'900',f2.s,'Cairo');x.textAlign='center';x.fillText(f2.l[0]||'',540,758);
  F(x,'700',34,'Cairo');x.textAlign='right';x.fillStyle='#111';x.fillText(o.detail&&b?wrap(x,o.detail,700)[0]:'',1016,900);foot(x,o,'#555',990,'left',28)};
P.barber=function(x,o,A){var g=x.createRadialGradient(540,430,0,540,430,760);g.addColorStop(0,'#16254a');g.addColorStop(.7,'#0a1024');g.addColorStop(1,'#080c1c');x.fillStyle=g;x.fillRect(0,0,1080,1080);
  x.lineWidth=4;x.strokeStyle='#e6c46d';x.strokeRect(36,36,1008,1008);x.lineWidth=1.5;x.strokeStyle='rgba(230,196,109,.55)';x.strokeRect(52,52,976,976);
  F(x,'800',44,'Cairo');var t=wrap(x,o.name,640)[0]||'',w=x.measureText(t).width;x.fillStyle='#e6c46d';x.textAlign='center';x.fillText(t,540,120);x.fillRect(540-w/2-132,118,110,3);x.fillRect(540+w/2+22,118,110,3);
  x.fillStyle='#0a1024';x.beginPath();x.arc(540,320,166,0,7);x.fill();x.fillStyle='#e6c46d';x.beginPath();x.arc(540,320,150,0,7);x.fill();x.save();x.translate(540,320);x.rotate(-.14);if(A.comb){var w2=200,h2=w2*A.comb.height/A.comb.width;x.drawImage(A.comb,-w2/2,-h2/2,w2,h2)}x.restore();
  var f=fitT(x,o.title,860,2,118,'900','Cairo'),ls=f.l;F(x,'900',f.s,'Cairo');x.textAlign='center';x.direction='rtl';ls.forEach(function(l,i){x.fillStyle=i===ls.length-1&&ls.length>1?'#e6c46d':'#fff';x.fillText(l,540,580+i*f.s*1.05)});
  if(o.detail){F(x,'500',36,'Cairo');x.fillStyle='#cfd6ea';x.fillText(wrap(x,o.detail,860)[0],540,580+ls.length*f.s*1.05+10)}
  var b=bigOf(o.title+' '+(o.detail||''));if(b){x.fillStyle='#e6c46d';x.beginPath();x.moveTo(310,880);x.lineTo(770,880);x.lineTo(790,936);x.lineTo(770,992);x.lineTo(310,992);x.lineTo(290,936);x.closePath();x.fill();x.fillStyle='#0a1024';F(x,'900',80,'Cairo');x.fillText(b.txt+(b.unit&&!b.pct?' '+b.unit:b.pct?'':''),540,944)}foot(x,o,'#9aa6c8',1034,'center',26)};
P.editorial=function(x,o,A){x.fillStyle='#efe7dc';x.fillRect(0,0,1080,1080);x.lineWidth=2;x.strokeStyle='#161616';x.strokeRect(40,40,1000,1000);x.fillStyle='#e8b4a0';x.beginPath();x.arc(370,430,280,0,7);x.fill();
  var b=bigOf(o.title);x.fillStyle='#161616';x.textAlign='center';if(b){F(x,'700',b.txt.length>3?330:420,'Reem Kufi');x.fillText(b.txt,330,470)}else{var f0=fitT(x,(o.title||'').split(/\s+/)[0]||'عرض',560,1,300,'700','Reem Kufi');F(x,'700',f0.s,'Reem Kufi');x.fillText(f0.l[0],330,470)}
  putImg(x,A.hanger,890,290,200);F(x,'400',30,'Reem Kufi');x.textAlign='right';x.fillText(wrap(x,o.name,500)[0]||'',990,120);x.fillRect(90,700,900,2);
  var f=fitT(x,o.title,860,2,104,'700','Reem Kufi'),ls=f.l;F(x,'700',f.s,'Reem Kufi');x.textAlign='right';x.direction='rtl';ls.forEach(function(l,i){x.fillText(l,990,790+i*f.s*1.05)});
  if(o.detail){F(x,'400',42,'Reem Kufi');x.fillText(wrap(x,o.detail,860)[0],990,790+ls.length*f.s*1.05+30)}
  x.fillStyle='#161616';F(x,'400',28,'Reem Kufi');var cw=x.measureText('عروض — حيّك اليوم').width+60;x.fillRect(90,940,cw,56);x.fillStyle='#efe7dc';x.textAlign='left';x.fillText('عروض — حيّك اليوم',120,972);x.textAlign='center'};
P.neon=function(x,o,A){x.fillStyle='#0a0a12';x.fillRect(0,0,1080,1080);x.save();var m=x.createRadialGradient(540,540,200,540,540,700);m.addColorStop(0,'rgba(255,255,255,.07)');m.addColorStop(1,'rgba(255,255,255,0)');x.strokeStyle='rgba(255,255,255,.06)';x.lineWidth=2;for(var i=0;i<=18;i++){x.beginPath();x.moveTo(i*60,0);x.lineTo(i*60,1080);x.stroke();x.beginPath();x.moveTo(0,i*60);x.lineTo(1080,i*60);x.stroke()}x.restore();
  function glow(c,bl){x.shadowColor=c;x.shadowBlur=bl}x.textAlign='center';x.direction='rtl';x.save();glow('#35f0ff',22);F(x,'700',44,'Changa');x.fillStyle='#35f0ff';x.fillText(wrap(x,o.name,800)[0]||'',540,100);x.restore();
  var b=bigOf(o.title),f=fitT(x,b?(restOf(o.title,b)||'موسم التصفية'):o.title,880,2,170,'800','Changa');x.save();glow('#ff2bd6',40);x.fillStyle='#ffe3fb';F(x,'800',f.s,'Changa');f.l.forEach(function(l,i){x.fillText(l,540,260+i*f.s*1.05)});x.restore();
  x.save();glow('#35f0ff',26);x.lineWidth=8;x.strokeStyle='#35f0ff';RR(x,150,540,780,290,40);x.stroke();x.restore();
  if(b){x.save();glow('#35f0ff',34);x.fillStyle='#e6ffff';F(x,'800',230,'Changa');x.fillText(b.txt,560,700);x.restore();x.save();glow('#ff2bd6',20);x.fillStyle='#ff2bd6';F(x,'700',70,'Changa');x.fillText(b.pct?'خصم':'ريال',250,690);x.restore()}else if(o.detail){x.fillStyle='#e6ffff';F(x,'700',60,'Changa');wrap(x,o.detail,700).slice(0,2).forEach(function(l,i){x.fillText(l,540,650+i*80)})}
  if(o.detail&&b){x.fillStyle='#cfc8e8';F(x,'700',42,'Changa');x.fillText(wrap(x,o.detail,900)[0],540,900)}foot(x,o,'#7d7a96',1040,'center',24)};
P.sale=function(x,o,A){x.fillStyle='#ffd200';x.fillRect(0,0,1080,1080);x.fillStyle='#d90f1c';x.fillRect(0,0,1080,130);x.fillStyle='#8c0a12';x.fillRect(0,130,1080,8);x.fillStyle='#fff';F(x,'400',62,'Lalezar');x.textAlign='center';x.fillText(wrap(x,o.name,900)[0]||'',540,70);
  var f=fitT(x,o.title,960,3,170,'400','Lalezar'),ls=f.l,lh=f.s*1.05;F(x,'400',f.s,'Lalezar');x.direction='rtl';ls.forEach(function(l,i){var y=250+i*lh;x.fillStyle='rgba(0,0,0,.18)';x.fillText(l,540+10,y+10);x.fillStyle='#fff';x.fillText(l,540+6,y+6);x.fillStyle='#d90f1c';x.fillText(l,540,y)});
  if(o.detail){F(x,'400',54,'Lalezar');x.fillStyle='#1b1b1b';x.fillText(wrap(x,o.detail,900)[0],540,250+ls.length*lh+30)}
  var b=bigOf(o.title+' '+(o.detail||''));putImg(x,A.basket,800,835,400,{a:0});if(A.star&&b){putImg(x,A.star,250,810,330,{a:.25,b:0,y:10});{x.fillStyle='#fff';F(x,'400',b.txt.length>3?72:100,'Lalezar');x.fillText(b.txt,250,790);F(x,'400',40,'Lalezar');x.fillStyle='#ffd200';x.fillText(b.pct?'خصم':'ريال',250,862)}}
  x.fillStyle='#1b1b1b';x.fillRect(0,984,1080,96);x.fillStyle='#ffd200';F(x,'400',44,'Lalezar');x.fillText('العرض ساري حتى نفاد الكمية',540,1034)};
P.green=function(x,o,A){x.fillStyle='#fff';x.fillRect(0,0,1080,1080);x.fillStyle='#dff3e0';x.fillRect(0,0,1080,590);
  F(x,'800',38,'Almarai');x.fillStyle='#2a7d3a';x.textAlign='right';x.fillText(wrap(x,o.name,640)[0]||'',1016-26,75);var w=x.measureText(wrap(x,o.name,640)[0]||'').width;x.fillStyle='#2f9e44';x.beginPath();x.arc(1016-w-48,68,7,0,7);x.fill();chipPill(x,'طازج كل صباح',64,44,300,56,'#2f9e44','#fff',28);
  putImg(x,A.fruit,540,350,1080,{a:.28,b:18,y:18});var f=fitT(x,o.title,900,2,104,'800','Almarai'),ls=f.l;F(x,'800',f.s,'Almarai');x.fillStyle='#173f20';x.textAlign='right';x.direction='rtl';ls.forEach(function(l,i){x.fillText(l,1016,720+i*f.s*1.08)});
  if(o.detail){F(x,'700',40,'Almarai');x.fillStyle='#5b6b5e';x.fillText(wrap(x,o.detail,900)[0],1016,720+ls.length*f.s*1.08+25)}
  var b=bigOf(o.title+' '+(o.detail||''));if(b){F(x,'800',64,'Almarai');var t=b.pct?b.txt+' خصم':b.txt+' ريال',tw=x.measureText(t).width+72;x.fillStyle='#ffb703';RR(x,1016-tw,930,tw,96,18);x.fill();x.fillStyle='#173f20';x.textAlign='center';x.fillText(t,1016-tw/2,982)}foot(x,o,'#6c7b6f',1010,'left',26)};
P.pharm=function(x,o,A){x.fillStyle='#f4fbf8';x.fillRect(0,0,1080,1080);var g=x.createLinearGradient(0,0,1080,600);g.addColorStop(0,'#17b99c');g.addColorStop(1,'#0b7a68');x.fillStyle=g;x.fillRect(0,0,1080,600);x.save();x.beginPath();x.rect(0,0,1080,600);x.clip();x.strokeStyle='rgba(255,255,255,.08)';x.lineWidth=60;x.beginPath();x.arc(100,80,260,0,7);x.stroke();x.fillStyle='rgba(255,255,255,.08)';x.beginPath();x.arc(930,440,150,0,7);x.fill();x.restore();
  x.textAlign='center';F(x,'800',44,'Almarai');x.fillStyle='rgba(255,255,255,.95)';x.fillText(wrap(x,o.name,900)[0]||'',540,85);
  var b=bigOf(o.title+' '+(o.detail||''));if(b){F(x,'900',b.txt.length>3?280:360,'Almarai');x.fillStyle='rgba(0,0,0,.14)';x.fillText(b.txt,540,328);x.fillStyle='#fff';x.fillText(b.txt,540,318);chipPill(x,b.pct?'خصم':'ريال',420,455,240,76,'#ffd23f','#0b4f45',60)}else{var f0=fitT(x,o.title,900,2,150,'900','Almarai');F(x,'900',f0.s,'Almarai');x.fillStyle='#fff';f0.l.forEach(function(l,i){x.fillText(l,540,270+i*f0.s*1.05)})}
  putImg(x,A.bottle1,130,b?470:505,b?150:120,{a:.25,b:14,y:16});putImg(x,A.bottle2,950,b?480:515,b?130:105,{a:.25,b:14,y:16});if(A.wave)x.drawImage(A.wave,0,560,1080,80);
  var f=fitT(x,b?o.title:(o.detail||'عرض الأسبوع'),900,2,78,'900','Almarai',44);F(x,'900',f.s,'Almarai');x.fillStyle='#0b4f45';x.direction='rtl';f.l.forEach(function(l,i){x.fillText(l,540,730+i*f.s*1.1)});
  if(o.detail&&b){F(x,'700',34,'Almarai');x.fillStyle='#0b6a5b';x.fillText(wrap(x,o.detail,860)[0],540,730+f.l.length*f.s*1.1+30)}
  x.fillStyle='#0b4f45';RR(x,240,900,600,76,20);x.fill();x.fillStyle='#fff';F(x,'800',34,'Almarai');x.fillText('اعرض هذه الشاشة في الصيدلية',540,940);foot(x,o,'#0b6a5b',1036,'center',24)};
P.health=function(x,o,A){var g=x.createLinearGradient(0,0,300,1080);g.addColorStop(0,'#0e2238');g.addColorStop(1,'#0a1626');x.fillStyle=g;x.fillRect(0,0,1080,1080);x.strokeStyle='rgba(61,217,235,.22)';x.lineWidth=2;x.beginPath();x.arc(-150,1000,450,0,7);x.stroke();x.beginPath();x.arc(150,860,310,0,7);x.stroke();
  F(x,'800',40,'Almarai');x.fillStyle='#3dd9eb';x.textAlign='right';x.fillText(wrap(x,o.name,640)[0]||'',1016,92);chipPill(x,'هذا الأسبوع',64,58,250,56,'#3dd9eb','#07202e',30);
  var f=fitT(x,o.title,950,3,112,'800','Almarai'),ls=f.l;F(x,'800',f.s,'Almarai');x.textAlign='right';x.direction='rtl';ls.forEach(function(l,i){x.fillStyle=i===ls.length-1&&ls.length>1?'#3dd9eb':'#fff';x.fillText(l,1016,260+i*f.s*1.1)});
  if(A.ecg){x.save();x.shadowColor='#3dd9eb';x.shadowBlur=14;x.drawImage(A.ecg,0,560,1080,200);x.restore()}
  var parts=String(o.detail||'').split(/[+،,\-–·]|\sو\s/).map(function(s){return s.trim()}).filter(Boolean).slice(0,3);if(!parts.length)parts=['بدون موعد'];var w=(952-20*(parts.length-1))/parts.length;
  parts.forEach(function(p,i){var xx=1016-w-(i*(w+20));x.fillStyle='rgba(61,217,235,.1)';RR(x,xx,830,w,120,22);x.fill();x.lineWidth=2;x.strokeStyle='rgba(61,217,235,.45)';x.stroke();x.fillStyle='#fff';var ff=fitT(x,p,w-24,2,38,'800','Almarai',24);F(x,'800',ff.s,'Almarai');x.textAlign='center';ff.l.forEach(function(l,j){x.fillText(l,xx+w/2,(ff.l.length>1?872:892)+j*ff.s*1.1)})});foot(x,o,'#7f98a8',1034,'center',24)};
P.bignum=function(x,o,A){x.fillStyle='#f1f1ee';x.fillRect(0,0,1080,1080);x.fillStyle='#111';x.textAlign='right';nm(x,o,'right',1016,100,'#111',38);F(x,'700',26,'Cairo');var lw=x.measureText('NEW · اليوم').width+40;x.lineWidth=3;x.strokeStyle='#111';RR(x,64,64,lw,48,24);x.stroke();x.textAlign='left';x.fillText('NEW · اليوم',84,96);
  var b=bigOf(o.title);x.textAlign='center';x.fillStyle='#111';if(b){F(x,'900',b.txt.length>3?420:560,'Cairo');x.fillText(b.txt,520,360);x.save();x.translate(840,520);x.rotate(-.07);x.fillStyle='#e63946';var t=b.pct?'خصم':'ريال فقط';F(x,'900',60,'Cairo');var tw=x.measureText(t).width+68;RR(x,-tw/2,-48,tw,100,14);x.fill();x.fillStyle='#fff';x.fillText(t,0,8);x.restore()}
  var f=fitT(x,o.title,900,3,104,'900','Cairo');F(x,'900',f.s,'Cairo');x.textAlign='right';x.direction='rtl';x.fillStyle='#111';var y0=b?700:420;f.l.forEach(function(l,i){x.fillText(l,1016,y0+i*f.s*1.04)});
  if(o.detail){F(x,'700',38,'Cairo');x.fillStyle='#555';x.fillText(wrap(x,o.detail,900)[0],1016,y0+f.l.length*f.s*1.04+22)}foot(x,o,'#666',1030,'left',24)};

/* قوالب عامة تتلوّن بلوحة هوية المحل: تنوّع بين المحلات مهما كانت الفئة */
function pal(o){return (window.cardPalette?cardPalette(o):['#f26a21','#ffb066','#fff7ee'])}
function title3(x,o,mw,ml,s0,col,font,y,lh,al,accent){var f=fitT(x,o.title,mw,ml,s0,'900',font);F(x,'900',f.s,font);x.textAlign=al||'center';x.direction='rtl';f.l.forEach(function(l,i){x.fillStyle=(accent&&i===f.l.length-1&&f.l.length>1)?accent:col;x.fillText(l,al==='right'?mw+((1080-mw)/2):540,y+i*f.s*(lh||1.08))});return y+f.l.length*f.s*(lh||1.08)}
P.coupon=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],ink=textOn(c0);x.fillStyle=mixHex('#f4ecdc',c1,.18);x.fillRect(0,0,1080,1080);
  x.fillStyle=c0;RR(x,70,150,940,780,36);x.fill();x.fillStyle=x.createPattern?mixHex(c0,'#000',.0):c0;x.fillStyle=mixHex('#f4ecdc',c1,.18);x.beginPath();x.arc(70,540,44,0,7);x.fill();x.beginPath();x.arc(1010,540,44,0,7);x.fill();
  x.strokeStyle=ink;x.globalAlpha=.5;x.setLineDash([14,12]);x.lineWidth=4;x.beginPath();x.moveTo(130,540);x.lineTo(950,540);x.stroke();x.setLineDash([]);x.globalAlpha=1;
  F(x,'900',54,'Cairo');x.fillStyle=ink;x.textAlign='center';x.fillText(wrap(x,o.name,780)[0]||'',540,225);chipPill(x,'كوبون',440,52,200,64,c1,textOn(c1),34);
  var b=bigOf(o.title);if(b){F(x,'900',b.txt.length>3?190:240,'Cairo');x.fillStyle=ink;x.fillText(b.txt,540,395)}else title3(x,o,820,2,110,ink,'Cairo',320,1.1);
  var y=title3(x,{title:b?(restOf(o.title,b)||o.title):(o.detail||'اعرض الشاشة عند الطلب')},820,2,76,ink,'Cairo',625,1.1);
  F(x,'700',32,'Tajawal');x.fillStyle=ink;x.globalAlpha=.85;x.fillText(b&&o.detail?wrap(x,o.detail,820)[0]:'',540,830);x.globalAlpha=1;foot(x,o,mixHex('#000',c0,.6),1010,'center',28)};
P.split=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],paper=lum(p[2])<.6?'#f6f1e8':p[2],ink=textOn(c0);x.fillStyle=paper;x.fillRect(0,0,1080,1080);x.fillStyle=c0;x.beginPath();x.moveTo(0,0);x.lineTo(470,0);x.lineTo(330,1080);x.lineTo(0,1080);x.closePath();x.fill();x.fillStyle=c1;x.beginPath();x.moveTo(470,0);x.lineTo(500,0);x.lineTo(360,1080);x.lineTo(330,1080);x.closePath();x.fill();
  var b=bigOf(o.title);x.textAlign='center';x.fillStyle=ink;x.save();x.translate(170,540);x.rotate(-Math.PI/2);if(b){F(x,'900',b.txt.length>3?300:380,'Cairo');x.fillText(b.txt,0,0)}else{F(x,'900',110,'Cairo');x.fillText('عرض',0,0)}x.restore();
  x.fillStyle=shade(c0,.5);F(x,'800',44,'Almarai');x.textAlign='right';x.fillText(wrap(x,o.name,500)[0]||'',1016,110);
  var tt=b?(restOf(o.title,b)||o.title):o.title;var f=fitT(x,tt,500,4,94,'900','Cairo');F(x,'900',f.s,'Cairo');x.direction='rtl';x.textAlign='right';x.fillStyle=shade(c0,.45);f.l.forEach(function(l,i){x.fillText(l,1016,300+i*f.s*1.12)});
  if(o.detail){F(x,'500',38,'Tajawal');x.fillStyle='#555';wrap(x,o.detail,500).slice(0,3).forEach(function(l,i){x.fillText(l,1016,300+f.l.length*f.s*1.12+30+i*50)})}foot(x,o,'#777',1030,'right',26)};
P.burst=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],paper=lum(p[2])<.6?'#fff7ee':p[2];x.fillStyle=c0;x.fillRect(0,0,1080,1080);x.save();x.translate(540,560);x.fillStyle=c1;x.globalAlpha=.32;for(var k=0;k<20;k++){var a=k*Math.PI/10;x.beginPath();x.moveTo(0,0);x.arc(0,0,1100,a,a+Math.PI/20);x.closePath();x.fill()}x.restore();x.globalAlpha=1;
  x.fillStyle='rgba(0,0,0,.2)';x.beginPath();x.arc(540,580,382,0,7);x.fill();x.fillStyle=paper;x.beginPath();x.arc(540,560,380,0,7);x.fill();x.lineWidth=12;x.strokeStyle=c1;x.beginPath();x.arc(540,560,352,0,7);x.stroke();
  F(x,'900',50,'Cairo');x.fillStyle=textOn(c0);x.textAlign='center';x.fillText(wrap(x,o.name,860)[0]||'',540,100);
  var b=bigOf(o.title);var ink=shade(c0,.5);if(b){F(x,'900',b.txt.length>3?200:260,'Cairo');x.fillStyle=c0;x.fillText(b.txt,540,470);F(x,'800',58,'Almarai');x.fillStyle=ink;x.fillText(b.pct?'خصم':'ريال فقط',540,610)}
  var tt=b?(restOf(o.title,b)):o.title;if(tt){var f=fitT(x,tt,560,b?2:4,b?52:96,'900','Cairo',36);F(x,'900',f.s,'Cairo');x.fillStyle=ink;x.direction='rtl';var y0=b?700:560-(f.l.length-1)*f.s*.55;f.l.forEach(function(l,i){x.fillText(l,540,y0+i*f.s*1.1)})}
  if(o.detail){F(x,'700',36,'Tajawal');x.fillStyle=textOn(c0);x.fillText(wrap(x,o.detail,900)[0],540,1000)}foot(x,o,textOn(c0),1050,'center',24)};
P.banner=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],paper=lum(p[2])<.6?'#f6f1e8':p[2];x.fillStyle=paper;x.fillRect(0,0,1080,1080);x.save();x.globalAlpha=.1;x.fillStyle=c0;for(var k=-2;k<10;k++){x.beginPath();x.moveTo(k*160,0);x.lineTo(k*160+70,0);x.lineTo(k*160-410,1080);x.lineTo(k*160-480,1080);x.fill()}x.restore();
  x.fillStyle=c1;x.beginPath();x.moveTo(1080,0);x.lineTo(1080,330);x.lineTo(750,0);x.fill();F(x,'900',46,'Cairo');x.fillStyle=shade(c0,.5);x.textAlign='right';x.fillText(wrap(x,o.name,640)[0]||'',1016-120,100);
  x.save();x.translate(540,520);x.rotate(-.06);x.fillStyle='rgba(0,0,0,.2)';x.fillRect(-600,-195+14,1200,420);x.fillStyle=c0;x.fillRect(-600,-195,1200,420);x.fillStyle=c1;x.fillRect(-600,-195,1200,16);x.fillRect(-600,209,1200,16);var f=fitT(x,o.title,860,3,108,'900','Cairo');F(x,'900',f.s,'Cairo');x.fillStyle=textOn(c0);x.textAlign='center';x.direction='rtl';f.l.forEach(function(l,i){x.fillText(l,0,15-(f.l.length-1)*f.s*.55+i*f.s*1.1)});x.restore();
  if(o.detail){F(x,'700',42,'Tajawal');x.fillStyle=shade(c0,.5);x.textAlign='center';wrap(x,o.detail,860).slice(0,2).forEach(function(l,i){x.fillText(l,540,830+i*54)})}foot(x,o,shade(c0,.5),1040,'center',28)};

/* ===== قوالب «البطل» (hero): مشهد بعمق وإضاءة وعنصر رئيسي كبير وشارة خصم، على نمط إعلانات جيمناي =====
   العنصر الرئيسي: أيقونة الفئة (PNG جيمناي إن توفّرت، وإلا SVG). خلفية جيمناي اختيارية: posters/bg_<فئة>.jpg إن وُجدت في icons.json. */
var HERO_ICON={rest:'burger',cafe:'cup',market:'basket',veg:'fruit',barber:'comb',clothes:'hanger'};
function heroName(o){if(o.cat==='rest'&&/بيتزا|pizza/i.test(o.name+' '+o.title))return 'pizza';return HERO_ICON[o.cat]||null}
function seedR(o){var h=0,t=(o.name||'')+(o.title||'');for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))>>>0;return function(){h=(h*1664525+1013904223)>>>0;return h/4294967296}}
function burstPath(x,cx,cy,R,r,n){x.beginPath();for(var i=0;i<n*2;i++){var a=Math.PI*i/n-Math.PI/2,rad=i%2?r:R;x[i?'lineTo':'moveTo'](cx+Math.cos(a)*rad,cy+Math.sin(a)*rad)}x.closePath()}
function heroBg(x,o,c0,c1,hx,hy,bgImg){
  var dark=mixHex(c0,'#000000',.55),mid=mixHex(c0,'#000000',.15),hi=mixHex(c1,'#ffffff',.25);
  if(bgImg){var s=Math.max(1080/bgImg.width,1080/bgImg.height);x.drawImage(bgImg,(1080-bgImg.width*s)/2,(1080-bgImg.height*s)/2,bgImg.width*s,bgImg.height*s);var sc=x.createLinearGradient(1080,0,0,0);sc.addColorStop(0,'rgba(0,0,0,.62)');sc.addColorStop(.55,'rgba(0,0,0,.22)');sc.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=sc;x.fillRect(0,0,1080,1080);return}
  var g=x.createRadialGradient(hx,hy,60,540,540,980);g.addColorStop(0,hi);g.addColorStop(.38,mid);g.addColorStop(1,dark);x.fillStyle=g;x.fillRect(0,0,1080,1080);
  x.save();x.translate(hx,hy);x.fillStyle='#ffffff';x.globalAlpha=.07;for(var k=0;k<14;k++){var a=k*Math.PI/7;x.beginPath();x.moveTo(0,0);x.arc(0,0,1300,a,a+Math.PI/14);x.closePath();x.fill()}x.restore();
  var R=seedR(o);for(var i=0;i<16;i++){var cx=R()*1080,cy=R()*1080,r=18+R()*70;x.globalAlpha=.05+R()*.1;x.fillStyle='#fff';x.beginPath();x.arc(cx,cy,r,0,7);x.fill()}x.globalAlpha=1;
  var v=x.createRadialGradient(540,540,420,540,540,860);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.35)');x.fillStyle=v;x.fillRect(0,0,1080,1080)}
function heroObj(x,im,hx,hy,w,rot){
  var gl=x.createRadialGradient(hx,hy,20,hx,hy,w*.78);gl.addColorStop(0,'rgba(255,255,255,.55)');gl.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=gl;x.beginPath();x.arc(hx,hy,w*.78,0,7);x.fill();
  if(!im)return;var h=w*im.height/im.width;
  x.save();x.fillStyle='rgba(0,0,0,.3)';x.filter='blur(18px)';x.beginPath();x.ellipse(hx,hy+h*.46,w*.36,h*.06,0,0,7);x.fill();x.restore();
  x.save();x.translate(hx,hy);x.rotate(rot||0);x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=44;x.shadowOffsetY=26;x.drawImage(im,-w/2,-h/2,w,h);x.restore()}
function heroText(x,o,c0,c1,col,maxW,right,top){
  var b=bigOf(o.title),tt=b?(restOf(o.title,b).replace(/\s+(بـ|ب|بسعر|فقط)$/,'')||o.title):o.title;
  var f=fitT(x,tt,maxW,4,92,'900','Cairo',48);F(x,'900',f.s,'Cairo');x.textAlign='right';x.direction='rtl';
  f.l.forEach(function(l,i){var y=top+i*f.s*1.12;x.fillStyle='rgba(0,0,0,.35)';x.fillText(l,right+4,y+6);x.fillStyle=col;x.fillText(l,right,y)});
  var y2=top+f.l.length*f.s*1.12+10;if(o.detail){F(x,'600',34,'Tajawal');x.fillStyle=col;x.globalAlpha=.88;wrap(x,o.detail,maxW).slice(0,2).forEach(function(l,i){x.fillText(l,right,y2+i*44)});x.globalAlpha=1}
  return b}
function heroBadge(x,b,cx,cy,c0){
  var gold='#ffd23f';x.save();x.shadowColor='rgba(0,0,0,.4)';x.shadowBlur=26;x.shadowOffsetY=12;burstPath(x,cx,cy,150,128,18);x.fillStyle=gold;x.fill();x.restore();
  x.lineWidth=6;x.strokeStyle='rgba(255,255,255,.75)';burstPath(x,cx,cy,136,118,18);x.stroke();
  var ink=mixHex(c0,'#000000',.55);x.fillStyle=ink;x.textAlign='center';F(x,'900',b.txt.length>3?78:104,'Cairo');x.fillText(b.txt,cx,cy-8);F(x,'800',34,'Almarai');x.fillText(b.pct?'خصم':(b.unit||'عرض'),cx,cy+62)}
P.hero=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],im=A.icon,hx=im?330:540,hy=im?620:540;
  heroBg(x,o,c0,c1,hx,hy,A.bg);heroObj(x,im,hx,hy,im?600:0,-.1);
  F(x,'900',40,'Cairo');var nmT=wrap(x,o.name,430)[0]||'',w=Math.min(520,x.measureText(nmT).width+80);
  x.fillStyle='rgba(255,255,255,.2)';RR(x,1016-w,56,w,72,36);x.fill();x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=3;x.stroke();x.fillStyle='#fff';x.textAlign='center';x.fillText(nmT,1016-w/2,94);
  var tx=im?620:1016,right=im?1016:900,maxW=im?430:760,col='#ffffff',b=heroText(x,o,c0,c1,col,maxW,right,im?400:620);
  if(b)heroBadge(x,b,im?560:540,im?250:330,c0);
  x.fillStyle='rgba(255,255,255,.92)';RR(x,1016-500,930,500,78,39);x.fill();x.fillStyle=mixHex(c0,'#000000',.45);F(x,'800',32,'Tajawal');x.textAlign='center';x.fillText('اعرض الشاشة عند الكاشير',1016-250,970);
  x.fillStyle='rgba(255,255,255,.75)';F(x,'700',26,'Tajawal');x.textAlign='left';x.fillText('عروض',64,1030)};
P.hero2=function(x,o,A){var p=pal(o),c0=p[0],c1=p[1],im=A.icon;
  heroBg(x,o,c0,c1,540,370,A.bg);heroObj(x,im,540,im?375:340,im?430:0,.06);
  x.fillStyle='rgba(255,255,255,.2)';F(x,'900',40,'Cairo');var nmT=wrap(x,o.name,700)[0]||'',w=Math.min(800,x.measureText(nmT).width+80);RR(x,540-w/2,50,w,72,36);x.fill();x.fillStyle='#fff';x.textAlign='center';x.fillText(nmT,540,88);
  x.save();x.shadowColor='rgba(0,0,0,.3)';x.shadowBlur=40;x.shadowOffsetY=-10;x.fillStyle='#fffaf3';x.beginPath();x.moveTo(0,640);x.quadraticCurveTo(540,560,1080,640);x.lineTo(1080,1080);x.lineTo(0,1080);x.closePath();x.fill();x.restore();
  var ink=mixHex(c0,'#000000',.55),b=bigOf(o.title),tt=restOf(o.title,b);
  var f=fitT(x,tt,820,2,76,'900','Cairo',48);F(x,'900',f.s,'Cairo');x.fillStyle=ink;x.textAlign='center';x.direction='rtl';f.l.forEach(function(l,i){x.fillText(l,540,730+i*f.s*1.12)});
  if(o.detail&&730+f.l.length*f.s*1.12+16<925){F(x,'600',34,'Tajawal');x.fillStyle='#6b5d52';x.fillText(wrap(x,o.detail,820)[0]||'',540,730+f.l.length*f.s*1.12+16)}
  x.fillStyle=c0;RR(x,540-270,950,540,80,40);x.fill();x.fillStyle=textOn(c0);F(x,'800',32,'Tajawal');x.fillText('اعرض الشاشة عند الكاشير',540,991);
  if(b)heroBadge(x,b,880,230,c0)};
var GEN=['coupon','split','burst','banner'];
var BY_CAT={rest:['hero','fire','hero2','pizza','coupon','burst','split','banner'],cafe:['hero','coffee','hero2','pop','coupon','burst','split','banner'],barber:['hero','barber','hero2','bignum','coupon','split','burst','banner'],clothes:['hero','editorial','hero2','neon','split','coupon','burst','banner'],market:['hero','sale','hero2','green','coupon','burst','split','banner'],veg:['hero','green','hero2','sale','burst','coupon','split','banner'],service:['health','pharm','bignum','coupon','split','banner'],other:['bignum','sale','pharm','coupon','burst','split']};
['rest','cafe','barber','clothes','market','veg'].forEach(function(c){var o=BY_CAT[c].filter(function(k){return !/^hero/.test(k)}).slice(0,2);BY_CAT[c]=['hero','hero2','hero','hero2'].concat(o)});
var NEED={hero:[],hero2:[],fire:['burger'],pizza:['pizza'],coffee:['cup'],pop:[],barber:['comb'],editorial:['hanger'],neon:[],sale:['basket','star'],green:['fruit'],pharm:['wave','bottle1','bottle2'],health:['ecg'],bignum:[],coupon:[],split:[],burst:[],banner:[]};
var LAYS=['poster','ribbon','badge','kraft','neon','magazine'];
window.POSTERS=Object.keys(P);
window.posterFor=function(cat,layout,key){var l=BY_CAT[cat]||BY_CAT.other;if(key&&P[key])return key;return l[Math.max(0,LAYS.indexOf(layout))%l.length]};
var classic=window.renderCard;
window.renderCard=function(o){
  if(!o||!(o.cat||o.poster)||o.classic)return classic(o);
  var key=posterFor(o.cat,o.layout,o.poster);if(key==='pizza'&&!/بيتزا|pizza/i.test(o.name+' '+o.title+' '+(o.detail||'')))key=o.cat==='rest'&&/مشاو|مشويات|شواء|كباب|مندي|مظبي/.test(o.name+' '+o.title)?'coupon':'fire';o=Object.assign({},o,{detail:String(o.detail||'').replace(/\s*اعرض الشاشة عند (الطلب|الدفع|الكاشير)\.?/g,'').trim()});
  var need=(NEED[key]||[]).slice(),hn=/^hero/.test(key)?heroName(o):null;if(hn)need.push(hn);
  return loadFonts().then(function(){return Promise.all(need.map(art).concat(/^hero/.test(key)?[bgArt(o.cat)]:[]))}).then(function(imgs){
    var A={};need.forEach(function(n,i){A[n]=imgs[i]});if(hn)A.icon=A[hn];if(/^hero/.test(key))A.bg=imgs[need.length];
    var c=document.createElement('canvas');c.width=c.height=1080;var x=c.getContext('2d');x.direction='rtl';x.textAlign='center';x.textBaseline='middle';
    try{P[key](x,o,A)}catch(e){return classic(o)}return c})};

/* ===== مقاسات متعددة لنفس البطاقة =====
   sq 1080×1080 (عمودان)، wide 1600×400 = 4:1 (قائمة)، port 1080×1350 (4:5)، story 1080×1920 (9:16).
   المربع يُرسم بقوالبه كما هو؛ البقية تُركَّب منه بلا تشويه. */
window.CARD_FMTS={sq:{w:1080,h:1080,n:'مربع (عمودان)'},wide:{w:1600,h:400,n:'مستطيل 4:1 (قائمة)'},port:{w:1080,h:1350,n:'عمودي 4:5'},story:{w:1080,h:1920,n:'ستوري 9:16'}};
window.renderCardFmt=function(o,fmt){
  var d=window.CARD_FMTS[fmt];if(!d||fmt==='sq')return renderCard(o);
  return renderCard(o).then(function(sq){
    var c=document.createElement('canvas');c.width=d.w;c.height=d.h;var x=c.getContext('2d'),p=pal(o);
    x.direction='rtl';x.textBaseline='middle';
    if(fmt==='wide'){
      var g=x.createLinearGradient(d.w,0,0,0);g.addColorStop(0,p[0]);g.addColorStop(1,p[1]||p[0]);x.fillStyle=g;x.fillRect(0,0,d.w,d.h);
      var lum=function(h){var v=parseInt(String(h).replace('#','').slice(0,6),16)||0;return (0.299*(v>>16)+0.587*((v>>8)&255)+0.114*(v&255))/255},ink=lum(p[0])>0.62?'#1f2330':'#ffffff';
      x.save();RR(x,36,36,d.h-72,d.h-72,36);x.clip();x.drawImage(sq,36,36,d.h-72,d.h-72);x.restore();
      var L=d.h+20,R=d.w-56,mw=R-L;x.textAlign='right';x.fillStyle=ink;
      F(x,'700',40,'Tajawal');x.globalAlpha=.85;x.fillText(o.name||'',R,92,mw);x.globalAlpha=1;
      var f=fitT(x,o.title||'',mw,2,110,'900','Tajawal',54);F(x,'900',f.s,'Tajawal');x.fillStyle=ink;
      f.l.forEach(function(l,i){x.fillText(l,R,(f.l.length===1?250:215+i*(f.s*1.12)),mw)});
      return c}
    // عمودي/ستوري: خلفية مموّهة من البطاقة نفسها + المربع في الوسط + الاسم أعلاه
    x.fillStyle=p[0];x.fillRect(0,0,d.w,d.h);
    try{x.filter='blur(50px) saturate(1.2)'}catch(e){}
    var k=d.h/1080;x.drawImage(sq,(d.w-1080*k)/2,0,1080*k,d.h);x.filter='none';x.fillStyle='rgba(0,0,0,.18)';x.fillRect(0,0,d.w,d.h);
    var y=(d.h-1080)/2;x.drawImage(sq,0,y,1080,1080);
    return c})};
})();
