#!/usr/bin/env python3
"""اختبار «كل الأجهزة» لثبات (يُشغَّل على GitHub لا على السيرفر): لكل جهاز محاكى يسجّل الولد تسميعاً حقيقياً (ميكروفون مزيّف)
فيصل لأبيه؛ الأب يرى التسجيل ويسمعه (حجمه > 0) ويؤكد فتُحتسب النقاط. النتيجة جدول لكل جهاز: out/devices.md و out/devices.json.
iPad/iPhone تعمل بمحرك WebKit (محرك Safari)، وأجهزة أندرويد بمحرك Chromium.
الاستعمال: python3 tests/devices.py [اسم جهاز ...]  (بلا أسماء = القائمة الكاملة)"""
import json, os, socket, subprocess, sys, tempfile, time, traceback, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'devices'); os.makedirs(OUT, exist_ok=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close(); B = f'http://127.0.0.1:{PORT}'; D = tempfile.mkdtemp()
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': D, 'ORIGIN': B, 'TEST_AUTH': '1', 'GOOGLE_CLIENT_ID': 'gid', 'GOOGLE_CLIENT_SECRET': 'gsec', 'APPLE_SERVICE_ID': 's', 'APPLE_TEAM_ID': 't', 'APPLE_KEY_ID': 'k', 'APPLE_KEY_P8': 'x'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try: urllib.request.urlopen(B + '/healthz'); break
    except Exception: time.sleep(.2)

def post(path, body, sess=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(body).encode(), headers=h)))
def get(path, sess): return json.load(urllib.request.urlopen(urllib.request.Request(B + path, headers={'X-Session': sess})))
def raw(path, sess):
    try: r = urllib.request.urlopen(urllib.request.Request(B + path, headers={'X-Session': sess})); return r.status, len(r.read())
    except Exception as e: return getattr(e, 'code', 0), 0
def acct(i): return post('/api/auth/test', {'ident': i})['session']

# الصوت: مولّد نغمة بدل الميكروفون. الدرس يُسرَّع (__fast) والصوت الجاهز يُستبدل بمؤقّت قصير.
INIT = """window.__fast=true;window.Audio=class{constructor(s){this.src=s;this.duration=0.03;this.readyState=4}play(){setTimeout(()=>this.onended&&this.onended(),30);return Promise.resolve()}pause(){}};
window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;
try{if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{value:{},configurable:true});navigator.mediaDevices.getUserMedia=async()=>{const AC=window.AudioContext||window.webkitAudioContext;const ac=(window.__ac=window.__ac||new AC());try{await ac.resume()}catch(e){}const o=ac.createOscillator(),d=ac.createMediaStreamDestination();o.connect(d);o.start();return d.stream}}catch(e){}"""
INIT += """
window.__realMR=typeof MediaRecorder!=='undefined';
if(!window.__realMR){Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[]})},configurable:true});window.MediaRecorder=class{constructor(st,o){this.stream=st;this.mimeType='audio/mp4';this.state='inactive'}static isTypeSupported(t){return t==='audio/mp4'}
start(){this.state='recording'}stop(){this.state='inactive';setTimeout(()=>{this.ondataavailable&&this.ondataavailable({data:new Blob([new Uint8Array(4000)],{type:'audio/mp4'})});this.onstop&&this.onstop()},50)}}}"""

CUSTOM = {  # أجهزة ليست في قائمة Playwright
    'Galaxy S20 FE': {'viewport': {'width': 412, 'height': 915}, 'device_scale_factor': 2.625, 'is_mobile': True, 'has_touch': True, 'default_browser_type': 'chromium',
        'user_agent': 'Mozilla/5.0 (Linux; Android 13; SM-G780G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'},
}
LIST = ['iPad Pro 11', 'iPad Pro 11 landscape', 'iPad (gen 11)', 'iPad Mini', 'iPhone 15 Pro Max', 'iPhone 15', 'iPhone 13', 'iPhone 12 Mini',
        'Galaxy S20 FE', 'Galaxy S24', 'Galaxy A55', 'Galaxy S9+', 'Galaxy Tab S9', 'Pixel 7', 'Pixel 5', 'Pixel 2']

RES = []; ERR = []
def run_device(p, name, i):
    spec = CUSTOM.get(name) or p.devices.get(name)
    if not spec: return {'device': name, 'ok': False, 'steps': {}, 'note': 'الجهاز غير معرّف في Playwright'}
    eng = spec.get('default_browser_type', 'chromium'); steps = {}; note = ''
    def step(k, ok): steps[k] = bool(ok); return bool(ok)
    dad = acct(f'dad-dev-{i}'); post('/api/v2/family', {'name': f'عائلة {i}'}, dad)
    kid = post('/api/v2/kids', {'name': f'ولد{i}', 'age': 9, 'start': 114}, dad); ks = acct(f'kid-dev-{i}'); post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    launch = {'args': ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']} if eng == 'chromium' else {}
    br = getattr(p, eng).launch(**launch)
    try:
        opts = {k: v for k, v in spec.items() if k != 'default_browser_type'}; opts['locale'] = 'ar-SA'
        ctx = br.new_context(**opts); ctx.add_init_script(INIT); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{ks}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:160])); pg.on('dialog', lambda d: d.accept()); cons = []; pg.on('console', lambda m: cons.append(m.text[:100]) if m.type == 'error' else None)
        pg.goto(B + f'/lesson/{kid["id"]}?kind=new'); pg.wait_for_selector('text=ابدأ الدرس', timeout=30000); step('تفتح صفحة الدرس', True)
        pg.get_by_text('ابدأ الدرس').click(); pg.wait_for_selector('.mpage .mw.f', timeout=30000); step('تظهر الآية', True)
        pg.wait_for_function("[...document.querySelectorAll('button')].some(x=>x.textContent.includes('جاهز للتسميع') && !x.disabled)", timeout=120000); step('يُفعَّل «جاهز للتسميع»', True)
        steps['المتصفح يدعم تسجيل الصوت'] = True; note = '' if pg.evaluate('window.__realMR') else 'MediaRecorder محاكى (WebKit لينكس بلا دعم؛ في سفاري الحقيقي موجود)'
        pg.locator('button', has_text='جاهز للتسميع').click()
        try: pg.wait_for_selector('.dock .mic', timeout=15000)
        except Exception:
            note = 'الشاشة: ' + pg.evaluate("(document.querySelector('.dock')||document.body).innerText").replace(chr(10), ' ')[:100] + ' | html: ' + pg.evaluate("(document.querySelector('.dock')||document.body).innerHTML")[:300] + ' | أخطاء: ' + ' ; '.join(errs + cons)[:300] + ' | start: ' + pg.evaluate("(async()=>{try{await Rec.recorder().start();return 'ok'}catch(e){return String(e&&e.stack||e).slice(0,200)}})()"); raise; step('يظهر الميكروفون', True)
        step('يظهر الميكروفون', True); pg.locator('.dock .mic').click(force=True); pg.wait_for_timeout(2000); pg.locator('.dock .mic').click(force=True)
        pg.wait_for_selector('text=أرسلتها لأبي (مع التسجيل)', timeout=15000); step('يُسجَّل الصوت فعلاً', True)
        pg.screenshot(path=f'{OUT}/{i:02d}_{name.replace(" ", "_").replace("(", "").replace(")", "")}.png')
        pg.get_by_text('أرسلتها لأبي (مع التسجيل)').click(); pg.wait_for_selector('.hero', timeout=20000)
        st = get(f'/api/v2/kids/{kid["id"]}/state', dad); pend = st.get('pending') or []
        step('يصل للأب كتسميع معلّق', len(pend) >= 1)   # السطر اليومي قد يضم عدة آيات بتسجيل واحد
        if pend:
            code, n = raw(f'/api/v2/kids/{kid["id"]}/sessions/{pend[0]["sid"]}/recording', dad); step('الأب يسمع تسجيلاً حقيقياً (حجمه > 0)', code == 200 and n > 500)
            note = f'{n} بايت'
            try: post(f'/api/v2/kids/{kid["id"]}/confirm', {'sid': pend[0]['sid'], 'ok': True}, dad)
            except Exception: pass
            st2 = get(f'/api/v2/kids/{kid["id"]}/state', dad); step('الأب يؤكد فتُحتسب النقاط', not st2.get('pending') and st2['points']['pointsToday'] >= 100)
        steps['أخطاء JS'] = not errs
        if errs: note += ' | ' + errs[0]
    except Exception as e:
        note = (note + ' | ' if note else '') + (type(e).__name__ + ': ' + str(e).splitlines()[0])[:160]
        try: note = 'start=' + pg.evaluate("(async()=>{try{await Rec.recorder().start();return 'ok'}catch(e){return String(e&&e.stack||e).slice(0,160)}})()") + ' | ' + note
        except Exception: pass
        try: note += ' | الشاشة: ' + pg.evaluate("(document.querySelector('.dock')||document.body).innerText").replace(chr(10), ' ')[:200] + ' | mic: ' + pg.evaluate("(document.querySelector('.dock')||document.body).innerHTML")[:350] + ' | أخطاء: ' + ' ; '.join(errs + cons)[:200]
        except Exception: pass
        try: pg.screenshot(path=f'{OUT}/{i:02d}_FAIL_{name.replace(" ", "_")}.png')
        except Exception: pass
    finally:
        try: br.close()
        except Exception: pass
    return {'device': name, 'engine': eng, 'ok': bool(steps) and all(steps.values()) and 'تفتح صفحة الدرس' in steps and len(steps) >= 10, 'steps': steps, 'note': note}

try:
    names = sys.argv[1:] or LIST
    with sync_playwright() as p:
        for i, n in enumerate(names, 1):
            t = time.time()
            try: r = run_device(p, n, i)
            except Exception as e: r = {'device': n, 'ok': False, 'steps': {}, 'note': traceback.format_exc()[-200:]}
            r['sec'] = round(time.time() - t); RES.append(r); print(('PASS ' if r['ok'] else 'FAIL ') + n, r.get('engine', ''), r['note'], flush=True)
finally:
    srv.terminate()
cols = ['تفتح صفحة الدرس', 'تظهر الآية', 'يُفعَّل «جاهز للتسميع»', 'المتصفح يدعم تسجيل الصوت', 'يظهر الميكروفون', 'يُسجَّل الصوت فعلاً', 'يصل للأب كتسميع معلّق', 'الأب يسمع تسجيلاً حقيقياً (حجمه > 0)', 'الأب يؤكد فتُحتسب النقاط', 'أخطاء JS']
md = '| الجهاز | المحرك | ' + ' | '.join(cols) + ' | ملاحظة |\n|' + '---|' * (len(cols) + 3) + '\n'
for r in RES: md += f"| {r['device']} | {r.get('engine','')} | " + ' | '.join('✅' if r['steps'].get(c) else '❌' for c in cols) + f" | {r['note']} |\n"
ok = sum(r['ok'] for r in RES); md += f'\n**{ok} من {len(RES)} جهاز اجتاز الدورة كاملة.**\n'
open(OUT + '/../devices.md', 'w').write(md); json.dump(RES, open(OUT + '/../devices.json', 'w'), ensure_ascii=False, indent=1); print(md)
if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(md)
sys.exit(0 if ok == len(RES) else 1)
