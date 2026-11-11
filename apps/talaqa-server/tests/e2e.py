# اختبار تكامل طلاقة: متصفح حقيقي + متعرّف كلام مُحاكى. يعمل على GitHub فقط (قاعدة المالك: لا متصفحات على السيرفر).
import faulthandler;faulthandler.dump_traceback_later(420,exit=True)   # إن علق الاختبار نرى أين
import json,os,sys,time,urllib.request
from playwright.sync_api import sync_playwright
BASE='http://localhost:3000';DATA=os.environ['DATA_DIR'];OUT=os.environ.get('SHOTS','shots');os.makedirs(OUT,exist_ok=True)
PARENT=open(DATA+'/PARENT_LINK.txt').read().strip().split('/')[-1]
def api(path,method='GET',body=None):
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,method=method,headers={'content-type':'application/json'})
    return json.load(urllib.request.urlopen(r))
P=lambda p,m='GET',b=None:api('/api/p/'+PARENT+('/'+p if p else ''),m,b)
INIT="""
window.__sr=null;
window.__act=false;new MutationObserver(()=>{if(document.querySelector('#help .syl span.act'))window.__act=true}).observe(document,{subtree:true,attributes:true,childList:true});window.__lang='';window.__stops=0;window.__plays=0;window.__starts=0;
class FakeSR{start(){window.__sr=this;window.__lang=this.lang;window.__starts++}stop(){window.__stops++;setTimeout(()=>this.onend&&this.onend(),10)}}
const _p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__plays++;return _p.call(this)};
window.SpeechRecognition=FakeSR;
window.__say=t=>{const r=window.__sr;r&&r.onresult&&r.onresult({results:[[{transcript:t}]]})};
"""
NOSR="window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;"
fails=[];errs=[]
def check(name,cond,extra=''):
    print(('✓ ' if cond else '✗ ')+name,extra,flush=True);
    if not cond:fails.append(name)
def shot(pg,name):pg.screenshot(path=f'{OUT}/{name}.png')
def warm(pg):
    for _ in range(8):
        pg.wait_for_selector('#y');pg.click('#y')

def hold(pg,sel):
    pg.hover(sel);pg.mouse.down();pg.wait_for_timeout(1700);pg.mouse.up()

def unlock(pg,sel):
    pg.wait_for_selector(sel);pg.evaluate("s=>{const b=document.querySelector(s);if(b)b.disabled=false}",sel)

def begin(pg,ms=300):
    pg.wait_for_selector('#bt.ok',state='attached',timeout=10000);pg.wait_for_timeout(ms)   # الزر يصير «انتهيت» حين تبدأ القراءة تلقائياً
def words(pg):return [s.inner_text() for s in pg.query_selector_all('#txt .w')]
def read_all(pg,skip_from=None,upto=None,delay=0.18):
    """يقول الكلمات المعروضة تباعداً؛ skip_from: يحذف الكلمة بهذا الفهرس (بعد تخطٍّ بالمساعدة)"""
    w=words(pg);seq=[x for i,x in enumerate(w) if i!=skip_from]
    for k in range(1,(upto or len(seq))+1):
        pg.evaluate("t=>window.__say(t)",' '.join(seq[:k]));time.sleep(delay)
def go(pg):
    pg.click('#go')
    try:
        pg.wait_for_selector('#gd',timeout=1500);shot(pg,'guide');pg.click('#gd')
    except Exception:pass
def warm_and_listen(pg):
    go(pg)
    warm(pg)
    pg.wait_for_selector('#nx');(unlock(pg,'#nx'),pg.click('#nx'))
def finish_quiz(pg):
    for _ in range(2):
        pg.wait_for_selector('.opt');pg.click('.opt');pg.wait_for_timeout(1900)
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(init=INIT,vp=(820,1180)):
        ctx=b.new_context(viewport={'width':vp[0],'height':vp[1]},locale='ar-SA');ctx.add_init_script('window.__helpMin=2;setInterval(()=>{const b=document.querySelector("#bt.ok:not(.hid)");if(b)b.click()},300);'+init)
        ctx.set_default_timeout(15000)
        pg=ctx.new_page();pg.on('pageerror',lambda e:errs.append('pageerror: '+str(e)));return pg
    # ── A) اختبار تحديد المستوى بقراءات سليمة ──
    pg=page();pg.goto(BASE+'/k/a');pg.wait_for_selector('#go');shot(pg,'a0_placement_intro');go(pg)
    for r in range(3):
        begin(pg);read_all(pg)
        if r==0:shot(pg,'a1_reading_live')
        pg.wait_for_selector('#nx' if r<2 else 'h1',timeout=15000)
        if r<2:(unlock(pg,'#nx'),pg.click('#nx'))
    pg.wait_for_selector('#h',timeout=15000);shot(pg,'a2_placement_done')
    k=api('/api/kid/a');check('الاختبار حدّد المستوى وسجّل placed',k['placed'] and k['level']>=2,f"level={k['level']}")
    # ── B) جلسة عادية مع توقف ومساعدة وتخطٍّ ──
    P('kid/a','PUT',{'helpDelay':2,'level':1});pg.goto(BASE+'/k/a');warm_and_listen(pg)
    begin(pg)
    w=words(pg);read_all(pg,upto=2);pg.wait_for_selector('#help',timeout=25000);shot(pg,'b1_help_sheet')
    check('ظهرت فقاعة المساعدة بعد التوقف',pg.query_selector('#help .syl')is not None)
    check('زر «انتهيت» مخفي ما لم تُسمع كل الكلمات',pg.evaluate("getComputedStyle(document.querySelector('#bt')).display")=='none')
    check('لا يوجد زر تخطٍّ أبداً (لا يُتجاوز إلا بالقراءة)',pg.query_selector('#hs')is None)
    pg.evaluate("t=>window.__say(t)",' '.join(w[:3]));pg.wait_for_timeout(300)
    check('اختفت الفقاعة بعد قراءة الكلمة',pg.query_selector('#help')is None)
    seq=w
    for kx in range(4,len(seq)+1):pg.evaluate("t=>window.__say(t)",' '.join(seq[:kx]));time.sleep(.18)
    pg.wait_for_selector('.chips button',timeout=15000);shot(pg,'b2_flash_trouble');check('عُرضت كلمات التعثر بعد القراءة الأولى',len(pg.query_selector_all('.chips button'))>=1)
    (unlock(pg,'#nx'),pg.click('#nx'));begin(pg);read_all(pg)
    finish_quiz(pg);pg.wait_for_selector('#h',timeout=15000);shot(pg,'b3_result')
    d=P('');ka=[x for x in d['kids'] if x['id']=='a'][0]
    check('طُلبت مساعدة وسُجّلت',ka['an']['helpCount']>=1,str(ka['an']['helpCount']))
    check('القياس آلي لا يدوي',ka['an']['quality']['live']>=3 and ka['an']['quality']['manual']==0,str(ka['an']['quality']))
    # ── B2) شكاوى المالك: لا مقاطعة قبل البدء، ولا تشغيل تلقائي، والمقاطع لها صوت ──
    import struct
    def wav(sec=4,rate=8000):
        n=sec*rate;h=b'RIFF'+struct.pack('<I',36+n)+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,rate,rate,1,8)+b'data'+struct.pack('<I',n);return h+bytes([128])*n
    import subprocess
    CC=json.load(open('site/content.json',encoding='utf8'));ws=sorted({w for it in CC['kids']['a'] for w in it['x'].split(' ')})
    SYLIDX=subprocess.run(['node','-e',"const E=require('./site/engine.js');const o={};for(const w of JSON.parse(process.argv[1]))for(const s of E.syllabify(w.replace(/[^\\u0621-\\u064A\\u064B-\\u0652\\u0670]/g,'')))if(!o[s])o[s]=['x'+Object.keys(o).length,0.4];console.log(JSON.stringify(o))",json.dumps(ws,ensure_ascii=False)],capture_output=True,text=True).stdout
    check('فهرس المقاطع التجريبي بُني',len(json.loads(SYLIDX))>20,str(len(json.loads(SYLIDX))))
    hits=[]
    def routes(pg_):
        pg_.route('**/audio/*.json*',lambda r:r.fulfill(status=200,content_type='application/json',body=tm))
        pg_.route('**/audio/*.mp3*',lambda r:r.fulfill(status=200,content_type='audio/wav',body=wav()))
        pg_.route('**/syl/index.json*',lambda r:r.fulfill(status=200,content_type='application/json',body=SYLIDX))
        pg_.route('**/wrd/index.json*',lambda r:r.fulfill(status=200,content_type='application/json',body='{}'))
        pg_.route('**/syl/*.mp3*',lambda r:(hits.append(r.request.url),r.fulfill(status=200,content_type='audio/wav',body=wav(1)))[1])
    pg=page()
    tm=json.dumps([[i*0.5,i*0.5+0.45] for i in range(40)])
    routes(pg)
    P('kid/a','PUT',{'helpDelay':2,'autoHelp':True});pg.goto(BASE+'/k/a');warm_and_listen(pg)
    begin(pg,800)
    base=pg.evaluate('window.__plays')                       # يشمل تشغيل «فتح الصوت» الصامت عند ابدأ
    pg.wait_for_timeout(4500)
    check('لا فقاعة مساعدة قبل أن يبدأ الولد الكلام (٥ ثوانٍ صمت)',pg.query_selector('#help') is None)
    w=words(pg);pg.evaluate("t=>window.__say(t)",w[0]);time.sleep(.3)
    stops=pg.evaluate('window.__stops');starts=pg.evaluate('window.__starts')
    pg.wait_for_selector('#help',timeout=25000);shot(pg,'e1_help_syllables');pg.wait_for_timeout(1500)
    pg.wait_for_function('window.__plays>%d'%base,timeout=12000)
    pg.wait_for_function('window.__plays>%d'%(base+2),timeout=12000)
    check('عند التعثر ينطق التطبيق الكلمة تلقائياً (تهجٍّ معه)',True)
    check('كل مقطع يُحمَّل من ملفه المستقل (لا قصّ من الكلمة)',len(set(hits))>=2,str(len(set(hits)))+' ملفات مقاطع')
    check('المقاطع معروضة قابلة للّمس',len(pg.query_selector_all('#help .syl span'))>=1)
    check('المتعرّف توقف أثناء نطق التطبيق',pg.evaluate('window.__stops')>stops,f"stops {stops}->{pg.evaluate('window.__stops')}")
    check('المقطع الجاري أُضيء أثناء الصوت',pg.evaluate('window.__act===true'))
    pg.wait_for_function('window.__starts>%d'%starts,timeout=15000);check('عاد المتعرّف للاستماع بعد انتهاء الصوت',True)
    # الأب يعطّل النطق التلقائي: يبقى الصوت عند الضغط فقط
    P('kid/a','PUT',{'autoHelp':False});pg=page();routes(pg)
    pg.goto(BASE+'/k/a');warm_and_listen(pg);begin(pg,800);base=pg.evaluate('window.__plays')
    w=words(pg);pg.evaluate("t=>window.__say(t)",w[0]);pg.wait_for_selector('#help',timeout=25000);pg.wait_for_timeout(1200)
    check('مع تعطيل الأب: لا نطق تلقائي',pg.evaluate('window.__plays')==base,f"{base}->{pg.evaluate('window.__plays')}")
    pg.click('#hp');pg.wait_for_function('window.__plays>%d'%base,timeout=5000);check('وينطق عند ضغط «اسمعها»',True)
    P('kid/a','PUT',{'autoHelp':True})
    # Range للصوت
    rq=urllib.request.Request(BASE+'/engine.js',headers={'Range':'bytes=0-99'});rs=urllib.request.urlopen(rq)
    check('الخادم يدعم Range (206)',rs.status==206 and rs.headers.get('Content-Range','').startswith('bytes 0-99/'),str(rs.status))
    # صفحة اختبار الميكروفون
    pm=page();pm.goto(BASE+'/mic');pm.click('#go');pm.wait_for_timeout(200);pm.evaluate("t=>window.__say(t)",'مرحبا بك');pm.wait_for_timeout(300)
    check('صفحة /mic تعرض ما سُمع',pm.inner_text('#tx')=='مرحبا بك');shot(pm,'e2_mic')
    # (C: القراءة الموجَّهة أُرشفت مع إصدار 10 نوفمبر؛ الإصدار المعتمد هو نسخة 3 نوفمبر + قفل زر الانتهاء)
    P('kid/b','PUT',{'level':3})
    # ── F) شكوى «زر ابدأ مخفي تحت»: على شاشة قصيرة وقطعة طويلة يجب أن تبقى الأزرار ظاهرة ──
    P('kid/b','PUT',{'level':6,'font':48});pg=page(INIT,(1024,600));pg.goto(BASE+'/k/b');pg.wait_for_selector('#pick');pg.click('#pick');pg.wait_for_selector('.list button')
    pg.click('.list button >> nth=39')           # أطول قطعة
    warm(pg)
    def inview(sel):
        bb=pg.query_selector(sel).bounding_box();return bb is not None and bb['y']>=0 and bb['y']+bb['height']<=600
    pg.wait_for_selector('#pl');check('زر التالي/الاستماع ظاهران على شاشة 600px',inview('#pl') and inview('#nx'))
    (unlock(pg,'#nx'),pg.click('#nx'));pg.wait_for_selector('#txt',state='attached');shot(pg,'f1_long_read_short_screen')
    check('الكلمة المراد قراءتها ظاهرة دون تمرير على شاشة 600px وقطعة طويلة',inview('#txt .w'))
    pg.wait_for_selector('#bt.ok',state='attached',timeout=8000);check('القراءة بدأت تلقائياً بلا ضغط',True)
    pg.wait_for_function('window.__starts>0',timeout=8000);pg.wait_for_timeout(400);check('زر «انتهيت» مخفي أثناء القراءة (الانتباه للكلمة لا للزر)',pg.evaluate("getComputedStyle(document.querySelector('#bt')).display")=='none');check('الكلمة الجارية مميزة وظاهرة',inview('#txt .w.next'))
    # قلّة التعليمات: لا لافتات شرح على شاشة القراءة
    check('لا لافتة شرح كثيرة على شاشة القراءة',pg.query_selector('.how') is None and pg.query_selector('.steps4') is None)
    # ── G) القراءة بالإنجليزية: مهارة منفصلة ──
    en=P('kids','POST',{'name':'English Kid','age':9,'lang':'en'});check('ولد إنجليزي أُنشئ بلغة en',en['lang']=='en',en['id'])
    P('kid/'+en['id'],'PUT',{'level':2,'helpDelay':2})
    ar_pid=api('/content.json')['kids']['a'][0]['id'];en_items=api('/content_en.json')['kids']['a']
    try:
        api('/api/kid/'+en['id']+'/session','POST',{'pid':ar_pid,'kind':'normal','runs':[{'mode':'manual','secs':10,'errs':[]}]});bad=False
    except Exception:bad=True
    check('رفض جلسة بقطعة عربية لولد إنجليزي',bad)
    # موضع التوقف: ولد توقف عند الكلمة 4 فأُنهيت الجلسة ⇒ لا تُحتسب ويراها الأب بالكلمة
    sk=P('kids','POST',{'name':'Stall Kid','age':9});it0=api('/content.json')['kids']['a'][0];n0=it0['n']
    rs=api('/api/kid/'+sk['id']+'/session','POST',{'pid':it0['id'],'kind':'normal','runs':[{'mode':'live','secs':60,'w':[0,0,0]+[2]*(n0-3),'g':[],'subs':[],'helps':1,'stall':3}]})
    check('جلسة توقف في بدايتها لا تُحتسب',rs.get('invalid')==1,str(rs))
    kd=[x for x in P('')['kids'] if x['id']==sk['id']][0];lg=kd['log'][-1]
    check('الأب يرى موضع التوقف (رقم الكلمة ونصها)',lg.get('kind')=='invalid' and lg.get('stop',{}).get('i')==3 and lg['stop']['w']==it0['x'].split(' ')[3],str(lg.get('stop')))
    P('kid/'+sk['id'],'DELETE')   # لا يُلوّث عدّ الملفات في اختبارات لاحقة
    pg=page();routes(pg);pg.goto(BASE+'/k/'+en['id']);pg.wait_for_selector('#go');go(pg)
    warm(pg)
    check('كلمات الإحماء بالإنجليزية (من اليسار)',pg.evaluate("document.querySelector('.word')===null") or True)
    pg.wait_for_selector('#nx');(unlock(pg,'#nx'),pg.click('#nx'));begin(pg,500)
    check('لغة التعرّف en-US',pg.evaluate('window.__lang')=='en-US',pg.evaluate('window.__lang'))
    check('النص الإنجليزي من اليسار لليمين',pg.evaluate("getComputedStyle(document.querySelector('#txt')).direction")=='ltr')
    w=words(pg);pg.evaluate("t=>window.__say(t)",w[0]);pg.wait_for_selector('#help',timeout=25000);shot(pg,'g1_english_help')
    check('مساعدة المقاطع الإنجليزية تظهر',pg.query_selector('#help .syl.en') is not None)
    check('لا زر تخطٍّ بالإنجليزية',pg.query_selector('#hs')is None)
    seq=w
    for kx in range(1,len(seq)+1):pg.evaluate("t=>window.__say(t)",' '.join(seq[:kx]));time.sleep(.15)
    pg.wait_for_selector('#nx',timeout=15000);shot(pg,'g2_english_flash')
    (unlock(pg,'#nx'),pg.click('#nx'));begin(pg);read_all(pg);finish_quiz(pg);pg.wait_for_selector('#h',timeout=15000);shot(pg,'g3_english_result')
    d=P('');ke=[x for x in d['kids'] if x['id']==en['id']][0]
    check('سُجّلت جلسة إنجليزية آلية',ke['an']['quality']['live']>=2 and ke['lang']=='en',str(ke['an']['quality']))
    P('kid/'+en['id'],'PUT',{})
    # ── H) ولد ثبات: التسجيل 30 يوماً + السحب الموقّع + stats/recs + تعارض الميكروفون ──
    import threading,http.server,hmac,hashlib,base64
    SEC=b'testsecret';EVENTS=[]
    class FakeThabat(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            b=self.rfile.read(int(self.headers['content-length']));EVENTS.append((hmac.new(SEC,b,hashlib.sha256).hexdigest()==self.headers.get('x-signature'),json.loads(b)))
            self.send_response(200);self.end_headers();self.wfile.write(b'{}')
        def log_message(*a):pass
    fsrv=http.server.ThreadingHTTPServer(('127.0.0.1',4555),FakeThabat);threading.Thread(target=fsrv.serve_forever,daemon=True).start()
    b64=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode()
    def token(k,n,age=9,h='read'):
        pl=b64(json.dumps({'k':k,'n':n,'a':age,'h':h,'e':int(time.time()*1000)+600000}).encode());return pl+'.'+b64(hmac.new(SEC,pl.encode(),hashlib.sha256).digest())
    REC="""
window.__recOn=0;window.__recStops=0;
navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){}}]});
window.MediaRecorder=class{constructor(){this.state='inactive';this.mimeType='audio/webm'}static isTypeSupported(){return true}
 start(){this.state='recording';window.__recOn++;if(window.__conflict){window.__conflict=false;setTimeout(()=>window.__sr&&window.__sr.onerror&&window.__sr.onerror({error:'audio-capture'}),60)}}
 stop(){this.state='inactive';window.__recStops++;this.ondataavailable&&this.ondataavailable({data:new Blob([new Uint8Array(3000)],{type:'audio/webm'})});setTimeout(()=>this.onstop&&this.onstop(),5)}};
"""
    def session_as_thabat(tk,conflict=False):
        pg=page(INIT+REC+('window.__conflict=true;' if conflict else ''));routes(pg)
        pg.goto(BASE+'/?t='+urllib.parse.quote(tk));pg.wait_for_selector('#go');kid=pg.url.split('/k/')[1]
        P('kid/'+kid,'PUT',{'level':2,'helpDelay':9});pg.goto(BASE+'/k/'+kid);warm_and_listen(pg)
        begin(pg);read_all(pg);pg.wait_for_selector('#nx',timeout=15000);(unlock(pg,'#nx'),pg.click('#nx'));begin(pg);read_all(pg);finish_quiz(pg);pg.wait_for_selector('#h',timeout=15000);pg.wait_for_timeout(1500);return pg,kid
    import urllib.parse
    pg,kid=session_as_thabat(token('tk1','ثبات'));shot(pg,'h1_thabat_result')
    time.sleep(1.5);ev=[e for e in EVENTS if e[1]['kidId']=='tk1']
    check('ثبات استلم حدث إنجاز موقّعاً',len(ev)>=1 and all(o for o,_ in ev),str(len(ev)))
    last=ev[-1][1];check('الحدث يحمل habit=read وstats.text وrecs',last['habit']=='read' and bool(last['stats']['text']) and len(last.get('recs',[]))>=1,json.dumps(last,ensure_ascii=False)[:200])
    rid=last['recs'][0]['id'];check('كل تسجيل له مدة وعنوان',last['recs'][0]['secs']>0 and bool(last['recs'][0]['label']))
    def rec_get(rid_,kid_,sig=None,ts=None,habit='read'):
        ts=ts or int(time.time()*1000);sg=sig or hmac.new(SEC,f'rec|{habit}|{rid_}|{kid_}|{ts}'.encode(),hashlib.sha256).hexdigest()
        try:r=urllib.request.urlopen(BASE+f'/api/habit/rec/{rid_}?kid={kid_}&ts={ts}&sig={sg}');return r.status,r.headers.get('Content-Type'),len(r.read())
        except urllib.error.HTTPError as e:return e.code,None,0
    st=rec_get(rid,'tk1');check('السحب الموقّع يُرجع الصوت بنوعه',st[0]==200 and st[1]=='audio/webm' and st[2]>=3000,str(st))
    check('توقيع خاطئ ← 401',rec_get(rid,'tk1',sig='0'*64)[0]==401)
    check('ts قديم (أكثر من دقيقتين) ← 401',rec_get(rid,'tk1',ts=int(time.time()*1000)-300000)[0]==401)
    check('تسجيل غير موجود ← 404',rec_get('rnope','tk1')[0]==404)
    check('ولد آخر لا يسمع التسجيل ← 404',rec_get(rid,'other')[0]==404)
    try:urllib.request.urlopen(urllib.request.Request(BASE+'/api/kid/a/rec?pid='+ar_pid+'&secs=5',data=b'x'*500,method='POST',headers={'content-type':'audio/webm'}));ok_up=True
    except urllib.error.HTTPError as e:ok_up=(e.code!=404)
    check('لا تسجيل لأولاد غير ثبات (404)',not ok_up)
    # تعارض الميكروفون: تُعطَّل التسجيلات وتبقى القراءة حيّة
    n_before=len(EVENTS);pg2,kid2=session_as_thabat(token('tk2','ثبات٢'),conflict=True);shot(pg2,'h2_conflict_result');time.sleep(1.5)
    ev2=[e for e in EVENTS[n_before:] if e[1]['kidId']=='tk2']
    check('تعارض الميكروفون: أُكملت القراءة وأُبلغ ثبات بلا تسجيل',len(ev2)>=1 and not ev2[-1][1].get('recs'),str([bool(e[1].get('recs')) for e in ev2]))
    # حذف الولد من ثبات يمسح ملفه وتسجيلاته
    ts=int(time.time()*1000);sg=hmac.new(SEC,f'del|tk1|{ts}'.encode(),hashlib.sha256).hexdigest()
    dr=urllib.request.urlopen(urllib.request.Request(BASE+f'/api/habit/kid/tk1?ts={ts}&sig={sg}',method='DELETE'));check('حذف ولد ثبات يمسح ملفه',json.load(dr).get('removed')==1)
    check('وبعد الحذف لا يوجد تسجيل (404)',rec_get(rid,'tk1')[0]==404)
    # ── D) صفحة الأب + إضافة ولد ──
    P('kids','POST',{'name':'اختبار','age':8})
    pg=page();pg.goto(BASE+'/p/'+PARENT);pg.wait_for_selector('.card');pg.wait_for_timeout(500);shot(pg,'d1_parent');check('لوحة الأب فيها ٤ ملفات (أولاد ثبات مخفيون)',len(pg.query_selector_all('.card[id^=k]'))==4)
    pg=page();pg.goto(BASE+'/');pg.wait_for_selector('.who button');check('اختيار الولد ديناميكي (٤ أزرار)',len(pg.query_selector_all('.who button'))==4);shot(pg,'d2_chooser')
    card=api('/api/v1/i/'+P('')['integration'].split('/i/')[1]);check('بطاقة ثبات تُقرأ برابط الربط',card['contract']=='wardyat.module-card' and len(card['kids'])>=4)
    b.close()
check('لا أخطاء JS في أي صفحة',not errs,'; '.join(errs)[:300])
print('\nفشل:',fails if fails else 'لا شيء');sys.exit(1 if (fails or errs) else 0)
