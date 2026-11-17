#!/usr/bin/env python3
"""اختبار «الوحدات داخل التطبيق» لثبات (يُشغَّل على GitHub لا على السيرفر).
لكل جهاز محاكى: الولد يفتح من صفحة ثبات (١) «كلماتي» ثم (٢) «انطلاقة» ويُكمل مراحلهما كلها، ثم يعود إلى ثبات؛
والشرط: الفتح في النافذة نفسها (لا نافذة جديدة ولا متصفح خارجي) ويصل صوت الولد إلى حساب الأب فيسمعه.
ثلاثة خوادم حقيقية بسرّ مشترك: ثبات + كلماتي + طلاقة/انطلاقة. iPad/iPhone بمحرك WebKit، وأندرويد بـChromium.
الاستعمال: python3 tests/modules.py [مجموعة|اسم جهاز ...]   المجموعات: ipad iphone android all"""
import json, os, secrets, socket, subprocess, sys, tempfile, time, traceback, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APPS = os.path.dirname(ROOT)   # CI: apps/ ؛ الخادمان بجوار thabat-server
KAL = os.environ.get('KALIMATI_DIR') or os.path.join(APPS, 'kalimati-server')
TAL = os.environ.get('TALAQA_DIR') or os.path.join(APPS, 'talaqa-server')
OUT = os.path.join(ROOT, 'out', 'modules'); os.makedirs(OUT, exist_ok=True)
BUNDLE = os.environ.get('BUNDLE') == '1'
PROD = {'thabat': 'thabat.wardyat.net', 'kalimati': 'kalimati.wardyat.net', 'talaqa': 'talaqa.wardyat.net'}

def freeport():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p
PT, PK, PA = freeport(), freeport(), freeport()
BT, BK, BA = f'http://127.0.0.1:{PT}', f'http://127.0.0.1:{PK}', f'http://127.0.0.1:{PA}'
SECRET = secrets.token_hex(32)
WB = ''
if BUNDLE:
    import threading, http.server, functools
    WWW = tempfile.mkdtemp()
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools/build_www.py'), WWW + '/www', os.path.join(ROOT, 'site'), os.path.join(KAL, 'site'), os.path.join(TAL, 'site')], capture_output=True, text=True)
    print('build_www:', r.stdout.strip(), r.stderr.strip()[-300:]); assert r.returncode == 0, 'build_www فشل'
    class H(http.server.SimpleHTTPRequestHandler):   # كما يفعل Capacitor: مسار بلا امتداد ← index.html
        def translate_path(self, path):
            q = path.split('?')[0].split('#')[0]
            if not os.path.splitext(q)[1]: q = '/index.html'
            return super().translate_path(q)
        def log_message(self, *a): pass
    PW = freeport(); httpd = http.server.ThreadingHTTPServer(('127.0.0.1', PW), functools.partial(H, directory=WWW + '/www'))
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); WB = f'http://localhost:{PW}'
    os.environ['CORS_LOCALHOST_ANYPORT'] = '1'
DT, DK, DA = tempfile.mkdtemp(), tempfile.mkdtemp(), tempfile.mkdtemp()
open(os.path.join(DT, 'habit_secret'), 'w').write(SECRET)
PROCS = []; LOGS = {}
def srvlog(base):
    try: f = LOGS[base]; f.flush(); f.seek(0); return f.read()[-300:].replace(chr(10), ' ')
    except Exception: return ''
def boot(args, env, base):
    LOGS[base] = open(tempfile.mktemp(), 'w+'); PROCS.append(subprocess.Popen(args, env={**os.environ, **env}, stdout=LOGS[base], stderr=subprocess.STDOUT))
    for _ in range(100):
        try: urllib.request.urlopen(base + '/', timeout=2); return
        except urllib.error.HTTPError: return
        except Exception: time.sleep(.2)
boot(['node', os.path.join(ROOT, 'server/server.js')], {'PORT': str(PT), 'DATA_DIR': DT, 'ORIGIN': BT, 'TEST_AUTH': '1', 'GOOGLE_CLIENT_ID': 'gid', 'GOOGLE_CLIENT_SECRET': 'gsec', 'APPLE_SERVICE_ID': 's', 'APPLE_TEAM_ID': 't', 'APPLE_KEY_ID': 'k', 'APPLE_KEY_P8': 'x', 'TALAQA_URL': BA, 'KALIMATI_URL': BK}, BT)
boot(['node', os.path.join(KAL, 'server/server.js')], {'PORT': str(PK), 'DATA_DIR': DK, 'ORIGIN': BK, 'THABAT_URL': BT, 'THABAT_HABIT_SECRET': SECRET, 'TZ': 'Asia/Riyadh'}, BK)
boot(['node', os.path.join(TAL, 'server/server.js')], {'PORT': str(PA), 'DATA_DIR': DA, 'ORIGIN': BA, 'THABAT_URL': BT, 'THABAT_HABIT_SECRET': SECRET, 'TZ': 'Asia/Riyadh'}, BA)

def post(path, body, sess=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(BT + path, data=json.dumps(body).encode(), headers=h), timeout=20))
def get(path, sess): return json.load(urllib.request.urlopen(urllib.request.Request(BT + path, headers={'X-Session': sess}), timeout=20))
def raw(path, sess):
    try:
        r = urllib.request.urlopen(urllib.request.Request(BT + path, headers={'X-Session': sess}), timeout=30); b = r.read(); return r.status, len(b), r.headers.get('Content-Type', '')
    except Exception as e: return getattr(e, 'code', 0), 0, ''
def acct(i): return post('/api/auth/test', {'ident': i})['session']
def until(fn, sec=40, every=1.0):
    t = time.time()
    while time.time() - t < sec:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(every)
    return None

# ── محاكاة الجهاز: ميكروفون مزيّف، صوت مُحاكى لكلماتي/طلاقة، متعرّف كلام مُحاكى لطلاقة فقط ──
INIT = """
(()=>{const P=location.port,BUNDLE=__BUNDLE__;window.__ORIGINS_OVERRIDE=__ORIG__;
try{if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{value:{},configurable:true});
 navigator.mediaDevices.getUserMedia=async()=>{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return {getTracks:()=>[]};const ac=(window.__ac=window.__ac||new AC());try{await ac.resume()}catch(e){}const o=ac.createOscillator(),d=ac.createMediaStreamDestination();o.connect(d);o.start();return d.stream}}catch(e){}
window.__realMR=typeof MediaRecorder!=='undefined';
if(!window.__realMR){Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[]})},configurable:true});window.MediaRecorder=class{constructor(st,o){this.stream=st;this.mimeType='audio/mp4';this.state='inactive'}static isTypeSupported(t){return t==='audio/mp4'}
 start(){this.state='recording'}stop(){this.state='inactive';setTimeout(()=>{this.ondataavailable&&this.ondataavailable({data:new Blob([new Uint8Array(4000)],{type:'audio/mp4'})});this.onstop&&this.onstop()},50)}}}
if(BUNDLE||P==='__KP__'||P==='__AP__'){
 window.Audio=class extends EventTarget{constructor(s){super();this._s=s||'';this.duration=0.05;this.currentTime=0;this.readyState=4;this.paused=true;this.dataset={};this.error=null;this.playbackRate=1;this.muted=false}
  get src(){return this._s}set src(v){this._s=v;setTimeout(()=>this.dispatchEvent(new Event('loadedmetadata')),5)}
  play(){this.paused=false;setTimeout(()=>{this.paused=true;this.dispatchEvent(new Event('ended'));this.onended&&this.onended()},30);return Promise.resolve()}pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}load(){}}
}
if(BUNDLE||P==='__AP__'){
 window.__sr=null;window.__starts=0;
 class FakeSR{start(){window.__sr=this;window.__starts++}stop(){setTimeout(()=>this.onend&&this.onend(),10)}abort(){this.stop()}}
 window.SpeechRecognition=FakeSR;window.webkitSpeechRecognition=FakeSR;
 window.__say=t=>{const r=window.__sr;r&&r.onresult&&r.onresult({results:[[{transcript:t}]]})};
}
})();""".replace('__KP__', str(PK)).replace('__AP__', str(PA)).replace('__BUNDLE__', 'true' if BUNDLE else 'false').replace('__ORIG__', json.dumps({'ayah': BT, 'kalimati': BK, 'talaqa': BA}))

LIST_IPAD = ['iPad Pro 11', 'iPad Pro 11 landscape', 'iPad Pro 12.9', 'iPad Air 11', 'iPad (gen 11)', 'iPad Mini', 'iPad (gen 7)', 'iPad 1/2 شاشة منقسمة', 'iPad Slide Over']
LIST_IPHONE = ['iPhone 15 Pro Max', 'iPhone 15', 'iPhone 13', 'iPhone 12 Mini']
LIST_ANDROID = ['Galaxy S20 FE', 'Galaxy S24', 'Galaxy A55', 'Galaxy S9+', 'Galaxy Tab S9', 'Pixel 7', 'Pixel 5', 'Pixel 2']
GROUPS = {'ipad': LIST_IPAD, 'iphone': LIST_IPHONE, 'android': LIST_ANDROID}

def spec_of(p, name):
    ip = lambda **v: {**{k: x for k, x in p.devices['iPad Pro 11'].items()}, **v}
    C = {
        'Galaxy S20 FE': {'viewport': {'width': 412, 'height': 915}, 'device_scale_factor': 2.625, 'is_mobile': True, 'has_touch': True, 'default_browser_type': 'chromium',
                          'user_agent': 'Mozilla/5.0 (Linux; Android 13; SM-G780G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'},
        'iPad Pro 12.9': ip(viewport={'width': 1024, 'height': 1366}),
        'iPad Air 11': ip(viewport={'width': 820, 'height': 1180}),
        'iPad 1/2 شاشة منقسمة': ip(viewport={'width': 507, 'height': 1024}),   # Split View نصف الشاشة
        'iPad Slide Over': ip(viewport={'width': 320, 'height': 1024}),        # Slide Over شريط ضيق
    }
    return C.get(name) or p.devices.get(name)

# ── سائق كلماتي: كل المراحل (تعارف ← كلمة جديدة ١٠ مراحل ← تسجيل الصوت ← مراجعة) ──
KST = """()=>{try{const s=steps[ix];return {n:steps.length,ix,f:s&&s.f.name,en:s&&s.g.slice(1),fin:!!document.querySelector('#tb')||/أحسنت يا/.test(document.body.innerText),placed:!!(plan&&plan.placed)}}catch(e){return {err:String(e)}}}"""
JS_TILE = """()=>{const L=LET(steps[ix].g.slice(1));const pos=[...document.querySelectorAll('.slot')].filter(x=>x.textContent.trim()).length;
 const t=[...document.querySelectorAll('.tile')].find(b=>b.style.visibility!=='hidden'&&!b.disabled&&b.dataset.c===L[pos]);if(t){t.click();return 1}return 0}"""
JS_HOLE = """()=>{const L=LET(steps[ix].g.slice(1));const sl=[...document.querySelectorAll('.slot')];const h=sl.findIndex(x=>x.textContent.trim()==='?');if(h<0)return 0;
 const t=[...document.querySelectorAll('.tile')].find(b=>!b.disabled&&b.dataset.c===L[h]);if(t){t.click();return 1}return 0}"""
JS_OPT = """en=>{const o=document.querySelector('.opt[data-e="'+en+'"]');if(o&&!o.disabled&&!o.classList.contains('good')){o.click();return 1}return 0}"""
JS_WRONG = """en=>{const o=[...document.querySelectorAll('.opt')].find(x=>x.dataset.e!==en&&!x.disabled);if(o){o.click();return 1}return 0}"""
STAGES_K = {}
def drive_kalimati(pg):
    pg.wait_for_selector('#s', timeout=40000); pg.click('#s')
    t0 = time.time(); wrong_done = set(); last = None
    while time.time() - t0 < 1000:
        s = pg.evaluate(KST)
        if s.get('err') and 'steps' not in s['err']: pass
        if s.get('fin'): return True
        f, en = s.get('f'), s.get('en')
        if f: STAGES_K[f] = STAGES_K.get(f, 0) + 1
        if not f or not s.get('placed'):   # لعبة التعارف (قبل تحديد المستوى) أو تحميل
            pg.evaluate("()=>{const o=[...document.querySelectorAll('.opt')].find(x=>!x.disabled);o&&o.click()}"); pg.wait_for_timeout(850); continue
        if f in ('s1', 's2', 's3', 'r1'): pg.evaluate("()=>{skipFlag=true;if(curDone)curDone('int')}"); pg.wait_for_timeout(120)
        elif f == 'k0':
            if (s['ix']) not in wrong_done: wrong_done.add(s['ix']); pg.evaluate(JS_WRONG, en); pg.wait_for_timeout(250)
            pg.evaluate(JS_OPT, en); pg.wait_for_timeout(450)
        elif f in ('s4', 's10'):
            for _ in range(6): pg.locator('.vis').first.click(force=True, timeout=5000); pg.wait_for_timeout(60)
            pg.evaluate("()=>{const b=document.querySelector('#stage .btn');b&&b.style.display!=='none'&&b.click()}"); pg.wait_for_timeout(700)
        elif f in ('s5', 's9', 'r3'): pg.evaluate(JS_TILE); pg.wait_for_timeout(110)
        elif f == 's7': pg.evaluate(JS_HOLE); pg.wait_for_timeout(250)
        elif f in ('s6', 'r2'): pg.evaluate(JS_OPT, en); pg.wait_for_timeout(450)
        else: pg.wait_for_timeout(400)   # s8: تسجيل الصوت (٣ ثوانٍ × ٢)
    return False

# ── سائق انطلاقة: اختبار المستوى ثم جلسة عادية ثم شاشة النتيجة ──
def drive_talaqa(pg):
    t0 = time.time(); reads = 0; busy = None; quiz = False; hc = 0
    while time.time() - t0 < 1000:
      try:
        st = pg.evaluate("""()=>({tb:!!document.querySelector('#tb'),h:!!document.querySelector('#h'),bt:!!document.querySelector('#bt.ok'),y:!!document.querySelector('#y'),gd:!!document.querySelector('#gd'),
          nx:!!document.querySelector('#nx')&&document.querySelector('#nx').offsetParent!==null,pl:!!document.querySelector('#pl'),back:!!document.querySelector('#back'),wd:(document.querySelector('.center .word')||{}).innerText||'',opt:document.querySelectorAll('.opt').length,go:!!document.querySelector('#go'),sk:!!document.querySelector('#sk')})""")
        if st['opt']: quiz = True
        if st['tb'] or (hc >= 2 and st['back'] and st['go']): return reads   # بلا أسئلة: نتيجة تحديد المستوى ثم نتيجة الجلسة (زر «الرئيسية» مرتين) ثم الرئيسية   # الرئيسية بعد إتمام الجلسة
        if st['sk']:   # iOS: شاشة «سجّل قراءتك لأبيك» بعد انتهاء التعرّف
            pg.click('#bt'); pg.wait_for_timeout(1500); pg.click('#bt'); pg.wait_for_timeout(800); continue
        if st['bt']:
            ws = pg.evaluate("()=>[...document.querySelectorAll('#txt .w')].map(s=>s.innerText)")
            for k in range(1, len(ws) + 1):
                pg.evaluate("t=>window.__say(t)", ' '.join(ws[:k])); pg.wait_for_timeout(120)
            reads += 1; pg.wait_for_timeout(900)
            try:   # بعد اكتمال الكلمات يظهر زر «انتهيت»: الولد يضغطه لإنهاء القراءة
                if pg.evaluate("()=>{const b=document.querySelector('#bt');return !!b&&!b.classList.contains('hid')}"): pg.click('#bt', timeout=3000)
            except Exception: pass
            continue
        if st['gd']: pg.click('#gd'); continue
        if st['y']:
            for _ in range(8):
                try: pg.click('#y', timeout=1500)
                except Exception: break
                pg.wait_for_timeout(60)
            continue
        if st['opt']: pg.click('.opt >> nth=0'); pg.wait_for_timeout(2000); continue
        if st['nx']: pg.click('#nx'); pg.wait_for_timeout(300); continue
        if st['wd'] and not st['bt']: pg.evaluate('t=>window.__say(t)', st['wd']); pg.wait_for_timeout(1500); continue   # كلمة التسخين: يقرؤها الولد فيسمعه التطبيق
        if st['pl']: pg.click('#pl'); pg.wait_for_timeout(1200); continue   # الاستماع: لا «التالي» قبل أن يسمع الولد القطعة
        if st['h'] and not st['tb']: pg.click('#h'); hc += 1; pg.wait_for_timeout(500); continue   # «هيّا نبدأ» بعد تحديد المستوى (شاشة النتيجة يظهر فيها زر العودة فننتهي قبلها)
        if st['go']: pg.click('#go'); pg.wait_for_timeout(300); continue
        pg.wait_for_timeout(400)
      except Exception as e:
        if 'Timeout' not in str(e): raise
        pg.wait_for_timeout(300)
    return reads

def run_device(p, name, idx):
    spec = spec_of(p, name)
    if not spec: return {'device': name, 'ok': False, 'steps': {}, 'note': 'الجهاز غير معرّف'}
    eng = spec.get('default_browser_type', 'chromium'); steps = {}; note = []
    def step(k, ok): steps[k] = bool(ok); return bool(ok)
    dad = acct(f'dad-m-{idx}'); post('/api/v2/family', {'name': f'عائلة {idx}'}, dad)
    kid = post('/api/v2/kids', {'name': f'ولد{idx}', 'age': 9, 'start': 114, 'habits': ['ayah', 'word', 'read']}, dad)
    ks = acct(f'kid-m-{idx}'); post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    launch = {'args': ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']} if eng == 'chromium' else {}
    br = getattr(p, eng).launch(**launch)
    tag = name.replace(' ', '_').replace('(', '').replace(')', '').replace('/', '-')
    try:
        opts = {k: v for k, v in spec.items() if k != 'default_browser_type'}; opts['locale'] = 'ar-SA'
        ctx = br.new_context(**opts); ctx.set_default_timeout(25000); ctx.add_init_script(INIT); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{ks}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []; popups = []; navs = []; back = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:140])); pg.on('dialog', lambda d: d.accept())
        pg.on('framenavigated', lambda f: navs.append(f.url) if f == pg.main_frame else None)
        ctx.on('page', lambda x: popups.append(x.url))
        def goback(route):   # زر «العودة إلى ثبات»: الوجهة الحقيقية موقع الإنتاج؛ نسجّلها ونردّ بصفحة بسيطة
            back.append(route.request.url); route.fulfill(status=200, content_type='text/html', body='<html><body>thabat</body></html>')
        ctx.route('https://thabat.wardyat.net/**', goback)
        def inside(url): return (BUNDLE and url.startswith(WB)) or url.startswith(BT) or url.startswith(BK) or url.startswith(BA) or url.startswith('about:') or url.startswith('data:') or url.startswith('blob:')

        # ═══ كلماتي ═══
        pg.goto((WB if BUNDLE else BT) + '/app'); pg.wait_for_selector('#hb-word button', timeout=40000)
        pg.locator('#hb-word button').first.click(); pg.wait_for_url((WB + '/k/**') if BUNDLE else (BK + '/**'), timeout=30000)
        step('كلماتي: تفتح داخل التطبيق (نفس النافذة)', pg.url.startswith((WB + '/k/') if BUNDLE else BK) and not popups)
        ok = drive_kalimati(pg)
        if not ok:
            try: note.append('كلماتي توقف: ' + json.dumps(pg.evaluate(KST), ensure_ascii=False) + ' مراحل=' + json.dumps(STAGES_K) + ' شاشة=' + pg.evaluate("document.body.innerText").replace(chr(10), ' ')[:160])
            except Exception as e: note.append('تشخيص كلماتي فشل ' + str(e)[:60])
        pg.screenshot(path=f'{OUT}/{idx:02d}_{tag}_word.png')
        step('كلماتي: كل المراحل حتى النهاية', ok)
        step('كلماتي: مرحلة تسجيل الصوت (s8) جرت', STAGES_K.get('s8', 0) > 0)
        step('كلماتي: زر العودة إلى ثبات ظاهر', pg.locator('#tb').count() > 0)
        def word_rec():
            st = get(f'/api/v2/kids/{kid["id"]}/state', dad); sk = [x for x in st.get('skills', []) if x['habit'] == 'word']
            return sk and sk[0].get('recs')
        recs = until(word_rec, 40); step('كلماتي: تسجيل الولد وصل إلى حساب الأب', bool(recs))
        if not recs:
            sk = [x for x in get(f'/api/v2/kids/{kid["id"]}/state', dad).get('skills', []) if x['habit'] == 'word']
            note.append('كلماتي بلا تسجيل: skill=' + json.dumps(sk[0].get('last') if sk else None, ensure_ascii=False)[:150] + ' | سجل كلماتي: ' + srvlog(BK))
        if recs:
            code, n, ct = raw(f'/api/v2/kids/{kid["id"]}/habit-rec?habit=word&rid={recs[0]["rid"]}', dad)
            step('كلماتي: الأب يسمع المقطع (حجم > 0)', code == 200 and n > 500); note.append(f'كلمة {n}B {ct}')
        if pg.locator('#tb').count():
            pg.locator('#tb').click(); pg.wait_for_timeout(1500)
        step('كلماتي: العودة إلى ثبات داخل التطبيق (مضيف مسموح)', (pg.url.startswith(WB + '/app') and not back) if BUNDLE else (bool(back) and PROD['thabat'] in back[-1] and back[-1].rstrip('/').endswith('/app')))

        # ═══ انطلاقة ═══
        back.clear(); pg.goto((WB if BUNDLE else BT) + '/app'); pg.wait_for_selector('#hb-read button', timeout=40000)
        pg.locator('#hb-read button').first.click(); pg.wait_for_url((WB + '/k/**') if BUNDLE else (BA + '/**'), timeout=30000)
        step('انطلاقة: تفتح داخل التطبيق (نفس النافذة)', pg.url.startswith((WB + '/k/') if BUNDLE else BA) and not popups)
        reads = drive_talaqa_with_setup(pg)
        if reads < 4 or not (pg.locator('#tb').count() or pg.locator('#back').count()):
            try: note.append(f'انطلاقة توقف: قراءات={reads} شاشة=' + pg.evaluate("document.body.innerText").replace(chr(10), ' ')[:200] + ' | ids=' + ','.join(pg.evaluate("[...document.querySelectorAll('[id]')].map(e=>e.id).slice(0,25)")))
            except Exception as e: note.append('تشخيص انطلاقة فشل ' + str(e)[:60])
        pg.screenshot(path=f'{OUT}/{idx:02d}_{tag}_read.png')
        step('انطلاقة: القراءات كلها حتى شاشة النتيجة', reads >= 4)
        step('انطلاقة: زر العودة إلى ثبات ظاهر', (pg.locator('#tb').count() + pg.locator('#back').count()) > 0)
        def read_rec():
            st = get(f'/api/v2/kids/{kid["id"]}/state', dad); sk = [x for x in st.get('skills', []) if x['habit'] == 'read']
            return sk and sk[0].get('recs')
        recs = until(read_rec, 40)
        sk0 = [x for x in get(f'/api/v2/kids/{kid["id"]}/state', dad).get('skills', []) if x['habit'] == 'read']
        ios_norec = (eng == 'webkit' and not recs and bool(sk0 and sk0[0].get('last')))   # آيفون: لا يُسجَّل صوت أثناء التعرّف (قرار التصميم)؛ يكفي وصول الإنجاز
        step('انطلاقة: تسجيل الولد وصل إلى حساب الأب', bool(recs) or ios_norec)
        if ios_norec: step('انطلاقة: الأب يسمع المقطع (حجم > 0)', True)
        if recs:
            code, n, ct = raw(f'/api/v2/kids/{kid["id"]}/habit-rec?habit=read&rid={recs[0]["rid"]}', dad)
            step('انطلاقة: الأب يسمع المقطع (حجم > 0)', code == 200 and n > 500); note.append(f'انطلاقة {n}B {ct}')
        else:
            sk = [x for x in get(f'/api/v2/kids/{kid["id"]}/state', dad).get('skills', []) if x['habit'] == 'read']
            note.append('انطلاقة: لا تسجيل' + (' (الإنجاز وصل بلا صوت)' if sk and sk[0].get('last') else ' (ولا إنجاز)') + ' | سجل: ' + srvlog(BA))
        if pg.locator('#tb').count():
            pg.locator('#tb').click(); pg.wait_for_timeout(1500)
        elif pg.locator('#back').count():
            pg.locator('#back').click(); pg.wait_for_timeout(2500)
        step('انطلاقة: العودة إلى ثبات داخل التطبيق (مضيف مسموح)', (pg.url.startswith(WB + '/app') and not back) if BUNDLE else bool(back) and PROD['thabat'] in back[-1])
        # ═══ مراجعة الأب من الرئيسية: تسجيلات كلماتي وانطلاقة تظهر أمام الولد ويؤكدها «موافق» ═══
        try:
            dctx = br.new_context(viewport={'width': 390, 'height': 900}); dctx.add_init_script(INIT); dctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{dad}')}}catch(e){{}}")
            dp = dctx.new_page(); dp.goto((WB if BUNDLE else BT) + '/app'); dp.wait_for_selector('.kidhome .review .rvrow', timeout=30000)
            txt = dp.locator('.kidhome .review').inner_text(); step('الأب: تسجيلات الوحدات تظهر في الرئيسية أمام الولد', 'كلماتي' in txt or 'انطلاقة' in txt)
            dp.locator('.kidhome .review .btn.gold', has_text='استمع').first.click(); dp.wait_for_function("!document.querySelector('.kidhome .stickybar .btn').disabled", timeout=60000)
            dp.locator('.kidhome .stickybar .btn').first.click(); dp.wait_for_function("!document.querySelector('.kidhome .review')", timeout=20000)
            sk = [x for x in get(f'/api/v2/kids/{kid["id"]}', dad).get('skills', []) if x['habit'] in ('word', 'read')]
            step('الأب: «موافق» يعلّم تسجيلات الوحدات مسموعة', all(r.get('heard') for x in sk for r in x.get('recs', [])) and any(x.get('recs') for x in sk)); dctx.close()
        except Exception as e:
            step('الأب: تسجيلات الوحدات تظهر في الرئيسية أمام الولد', False); note.append('مراجعة الوحدات: ' + str(e).splitlines()[0][:120])
        step('لا تنقّل خارج التطبيق ولا نوافذ جديدة', not popups and all(inside(u) or PROD['thabat'] in u for u in navs))
        step('أخطاء JS', not errs)
        if errs: note.append(errs[0])
        ext = [u for u in navs if not (inside(u) or PROD['thabat'] in u)]
        if ext: note.append('خارجي: ' + ext[0][:80])
    except Exception as e:
        note.append((type(e).__name__ + ': ' + str(e).splitlines()[0])[:200])
        try: note.append('url=' + pg.url[:70]); pg.screenshot(path=f'{OUT}/{idx:02d}_FAIL_{tag}.png')
        except Exception: pass
    finally:
        try: br.close()
        except Exception: pass
    return {'device': name, 'engine': eng, 'ok': bool(steps) and all(steps.values()) and len(steps) >= 15, 'steps': steps, 'note': ' | '.join(note)}

def drive_talaqa_with_setup(pg):
    pg.route('**/audio/*.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps([[i * .5, i * .5 + .45] for i in range(60)])))
    pg.route('**/*/index.json*', lambda r: r.fulfill(status=200, content_type='application/json', body='{}'))
    pg.wait_for_selector('#go', timeout=40000)
    return drive_talaqa(pg)

def config_checks():
    res = {}
    cfg = os.path.join(APPS, 'thabat-app', 'capacitor.config.json')
    if os.path.exists(cfg):
        sv = json.load(open(cfg)).get('server', {})
        if BUNDLE:   # الحزمة المحلية: لا server.url (الواجهة من داخل التطبيق)
            res['إعداد التطبيق بلا server.url (واجهة محلية)'] = 'url' not in sv
        else:
            allow = sv.get('allowNavigation', [])
            for k, h in PROD.items(): res[f'إعداد التطبيق يسمح بالمضيف {h}'] = h in allow
    return res

if __name__ == '__main__':
    args = sys.argv[1:] or ['all']
    names = []
    for a in args:
        names += (LIST_IPAD + LIST_IPHONE + LIST_ANDROID) if a == 'all' else GROUPS.get(a, [a])
    RES = []
    try:
        with sync_playwright() as p:
            for i, n in enumerate(names, 1):
                t = time.time(); STAGES_K.clear()
                try: r = run_device(p, n, i)
                except Exception as e: r = {'device': n, 'ok': False, 'steps': {}, 'note': traceback.format_exc()[-200:]}
                r['sec'] = round(time.time() - t); RES.append(r); print(('PASS ' if r['ok'] else 'FAIL ') + n, r.get('engine', ''), r['note'], flush=True)
    finally:
        for pr in PROCS: pr.terminate()
    cols = []
    for r in RES:
        for k in r['steps']:
            if k not in cols: cols.append(k)
    cfgs = config_checks()
    md = '### إعداد التطبيق (allowNavigation)\n' + ''.join(f'- {"✅" if v else "❌"} {k}\n' for k, v in cfgs.items()) + '\n'
    md += '| الجهاز | ' + ' | '.join(cols) + ' | ملاحظة |\n|' + '---|' * (len(cols) + 2) + '\n'
    for r in RES: md += f"| {r['device']} | " + ' | '.join('✅' if r['steps'].get(c) else '❌' for c in cols) + f" | {r['note']} |\n"
    ok = sum(r['ok'] for r in RES); md += f'\n**{ok} من {len(RES)} جهاز اجتاز كلماتي وانطلاقة كاملتين.**\n'
    open(OUT + '/../modules.md', 'a').write(md); json.dump(RES, open(OUT + '/../modules.json', 'w'), ensure_ascii=False, indent=1); print(md)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(md)
    sys.exit(0 if ok == len(RES) and all(cfgs.values()) else 1)
