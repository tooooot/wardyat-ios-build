#!/usr/bin/env python3
"""معلم: نافذة دخول Google الأصلية على جهاز أندرويد حقيقي في BrowserStack بحساب تجربة. لا تُطبع كلمة السر ولا البريد.
كل خطوة تُسجَّل نصوص الشاشة الأصلية ولقطة، فنرى ما يطلبه Google فعلاً."""
import json, os, re, subprocess, time, base64, urllib.request
from appium import webdriver
from appium.options.common import AppiumOptions
from appium.webdriver.common.appiumby import AppiumBy

U = os.environ['BS_USER']; K = os.environ['BS_KEY']; APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'
EM = os.environ['G_EMAIL']; PW = os.environ['G_PASS']
DEV = json.loads(os.environ.get('DEVICES', '[{"device":"Google Pixel 7","os":"13.0"}]'))[0]
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
AUTH = base64.b64encode(f'{U}:{K}'.encode()).decode()
def mask(s): return s.replace(EM, '<email>').replace(PW, '<pass>')
log = []
BASE = 'https://moallem.wardyat.net'; LS = os.environ.get('LAB_SECRET', ''); INV = os.environ.get('INVITE_KIND', '')
def http(p, m='POST'):
    q = urllib.request.Request(f'{BASE}/lab5/{LS}/e2e/{p}', method=m, data=b'' if m == 'POST' else None); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))
def L(*a):
    s = mask(' '.join(str(x) for x in a)); print(s, flush=True); log.append(s)

up = subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{APK}'], capture_output=True, text=True).stdout
app_url = json.loads(up)['app_url']
caps = {'platformName': 'android', 'appium:deviceName': DEV['device'], 'appium:platformVersion': DEV['os'], 'appium:app': app_url, 'appium:autoGrantPermissions': True,
        'appium:automationName': 'UiAutomator2', 'appium:newCommandTimeout': 300,
        'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'google-signin', 'sessionName': 'google-signin', 'video': True, 'debug': True, 'networkLogs': False, 'deviceLogs': True}}
o = AppiumOptions(); o.load_capabilities(caps)
d = webdriver.Remote('https://hub-cloud.browserstack.com/wd/hub', options=o); L('session', d.session_id, d.capabilities.get('deviceModel'))
n = [0]
def shot(tag):
    n[0] += 1; d.get_screenshot_as_file(f'{OUT}/{n[0]:02d}_{tag}.png')
def native_texts():
    src = d.page_source
    t = re.findall(r'(?:text|content-desc)="([^"]{1,60})"', src)
    return [x for x in dict.fromkeys(t) if x.strip()][:25]
def wv():
    for c in d.contexts:
        if str(c) == 'WEBVIEW_' + PKG: return c
time.sleep(8)
t0 = time.time(); ctx = None
while time.time() - t0 < 90 and not ctx:
    ctx = wv(); time.sleep(3)
L('webview', ctx); shot('app_start')
d.switch_to.context(ctx)
for _ in range(20):
    if d.execute_script("return !!document.querySelector('flt-glass-pane')"): break
    time.sleep(2)
time.sleep(4)
JS = """var ph=document.querySelector('flt-semantics-placeholder');if(ph){try{ph.click()}catch(e){}}
var out=[];document.querySelectorAll('flt-semantics').forEach(function(e){var t=(e.getAttribute('aria-label')||e.textContent||'').replace(/\\s+/g,' ').trim();if(t)out.push(t.slice(0,60))});return out.slice(0,40)"""
L('flutter texts', d.execute_script(JS))
CLICK = """var want=arguments[0];var els=[].slice.call(document.querySelectorAll('flt-semantics'));
var e=els.find(function(x){return ((x.getAttribute('aria-label')||x.textContent||'').indexOf(want)>=0)});
if(!e) return 'none';var r=e.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,w:window.innerWidth,h:window.innerHeight})"""
def tap_rel(fx, fy):
    d.switch_to.context('NATIVE_APP'); sz = d.get_window_size()
    d.tap([(int(sz['width'] * fx), int(sz['height'] * fy))], 120); time.sleep(4)
    d.switch_to.context(wv())
def sem():
    d.execute_script("""var ph=document.querySelector('flt-semantics-placeholder');if(ph){var r=ph.getBoundingClientRect();['pointerdown','pointerup','click','focus'].forEach(function(t){try{ph.dispatchEvent(new (t.indexOf('pointer')==0?PointerEvent:Event)(t,{bubbles:true,clientX:r.left+2,clientY:r.top+2}))}catch(e){}})}""")
    time.sleep(2); return d.execute_script(JS)
iid = None
if INV:
    # دعوة حقيقية من المختبر: تُحفظ كرابط معلّق فيظهر الدخول وحده، ثم يُربط الحساب الحقيقي داخل طلب الدخول نفسه
    nw = http(f'new?kind={INV}'); iid = nw['inviteId']
    d.execute_script('localStorage.setItem("flutter.pending_link", arguments[0])', json.dumps('/l/' + nw['link'].split('/')[-1]))
    d.execute_script('location.reload()'); time.sleep(10)
    for _ in range(20):
        try:
            if d.execute_script("return !!document.querySelector('flt-glass-pane')"): break
        except Exception: pass
        time.sleep(2)
    time.sleep(6); shot('invite_login'); L('invite login screen', sem())
else:
    # الصفحة الرئيسية للضيف: أيقونة الحساب أعلى اليمين تفتح شاشة الدخول
    tap_rel(0.90, 0.086); shot('after_profile_tap'); L('after profile', sem())
if INV and os.environ.get('DIAG') == '1':
    # تشخيص مباشر لجسر Google الأصلي: ما الذي يعيده أو يرميه؟
    try:
        d.switch_to.context(wv()); d.set_script_timeout(60)
        res = d.execute_async_script("""var cb=arguments[arguments.length-1];
(async function(){try{var r=await fetch('https://moallem.wardyat.net/api/auth/providers').then(function(x){return x.json()});
var o={googleNative:r.googleNative,hasBridge:!!window.dalleniNative,plat:(window.Capacitor&&Capacitor.getPlatform&&Capacitor.getPlatform()),plugins:Object.keys((window.Capacitor&&Capacitor.Plugins)||{}).join(',')};
var st=await fetch('https://moallem.wardyat.net/api/auth/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider:'google'})}).then(function(x){return x.json()});var q=new URL(st.url).searchParams;o.cid=String(q.get('client_id')||'').slice(0,14);
var P=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.GoogleSignIn;o.hasPlugin=!!P;
if(P){try{var x=await Promise.race([P.signIn({serverClientId:q.get('client_id'),nonce:q.get('nonce')}),new Promise(function(_,j){setTimeout(function(){j(new Error('timeout25'))},25000)})]);o.signIn=JSON.stringify(x).slice(0,120)}catch(e){o.signInErr=String((e&&(e.code||'')+' '+(e.message||e))).slice(0,300)}}
cb(JSON.stringify(o))}catch(e){cb('ERR '+e)}})()""")
        L('google bridge diag', res); shot('bridge_diag')
    except Exception as e: L('bridge diag error', repr(e)[:200])
pos = 'rel'
if True:
    d.switch_to.context('NATIVE_APP')
    sz = d.get_window_size(); x, y = int(sz['width'] * 0.5), 1430
    if INV:
        d.switch_to.context(wv())
        rc = d.execute_script(CLICK, 'Google'); L('google button', rc)
        d.switch_to.context('NATIVE_APP')
        if rc != 'none':
            j = json.loads(rc); x, y = int(sz['width'] * j['x'] / j['w']), int(sz['height'] * j['y'] / j['h'])
        else: x, y = 540, 1330
    L('tap', x, y, 'size', sz); d.tap([(x, y)], 120); time.sleep(5)
    done = set(); FORCE = [False]
    for step in range(30):
        shot(f's{step}')
        try: pk = d.current_package
        except Exception: pk = '?'
        try: txt = native_texts()
        except Exception as e: txt = ['err ' + repr(e)[:80]]
        L('step', step, pk, txt)
        low = ' | '.join(txt).lower()
        def click_text(*ws):
            for w in ws:
                els = d.find_elements(AppiumBy.XPATH, f'//*[contains(translate(@text,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz"),"{w}") or contains(translate(@content-desc,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz"),"{w}")]')
                for e in els:
                    try:
                        e.click(); L('clicked', w); return True
                    except Exception: pass
            return False
        try:
            edits = d.find_elements(AppiumBy.CLASS_NAME, 'android.widget.EditText')
            if edits:
                pwd = 'forgot password' in low or 'enter your password' in low or 'show password' in low
                key = 'pw' if pwd else 'em'
                if pwd and 'enter a password' in low: done.discard('pw'); FORCE[0] = True; L('retry password via shell')
                if key not in done:
                    if pwd:
                        try:
                            time.sleep(3); edits = d.find_elements(AppiumBy.CLASS_NAME, 'android.widget.EditText')
                            edits[0].click(); time.sleep(1.5); edits[0].send_keys(PW); time.sleep(1)
                            try: pwn = len((d.find_elements(AppiumBy.CLASS_NAME, 'android.widget.EditText')[0].text or ''))
                            except Exception: pwn = -1
                            L('pw len after send_keys', pwn, 'want', len(PW))
                            if pwn != len(PW) or FORCE[0]:
                                try:
                                    d.find_elements(AppiumBy.CLASS_NAME, 'android.widget.EditText')[0].click(); time.sleep(1)
                                    try: d.find_elements(AppiumBy.CLASS_NAME, 'android.widget.EditText')[0].clear()
                                    except Exception: pass
                                    SP = {'@':(77,0),'#':(18,0),'*':(17,0),'.':(56,0),',':(55,0),'-':(69,0),'+':(81,0),'=':(70,0),'/':(76,0),';':(74,0),"'":(75,0),'\\':(73,0),'[':(71,0),']':(72,0),'_':(69,1),'!':(8,1),'$':(12,1),'%':(13,1),'&':(14,1),'?':(76,1),':':(74,1),'(':(16,1),')':(7,1)}
                                    for ch in PW:
                                        if ch.isdigit(): kc, mt = 7 + int(ch), 0
                                        elif ch.isalpha(): kc, mt = 29 + ord(ch.lower()) - 97, (1 if ch.isupper() else 0)
                                        else: kc, mt = SP[ch]
                                        d.press_keycode(kc, mt); time.sleep(0.15)
                                    L('typed via keycodes')
                                except Exception as e2:
                                    L('keycode input failed', repr(e2)[:120])
                            try: d.hide_keyboard()
                            except Exception: pass
                            for nb in d.find_elements(AppiumBy.XPATH, '//*[@text="Next" or @content-desc="Next"]'):
                                try: nb.click(); L('clicked Next'); break
                                except Exception: pass
                        except Exception:
                            from selenium.webdriver.common.action_chains import ActionChains
                            ActionChains(d).send_keys(PW).perform()
                    else:
                        edits[0].click(); edits[0].clear(); edits[0].send_keys(EM)
                    done.add(key); L('typed password' if pwd else 'typed email'); time.sleep(1)
                time.sleep(1)
                d.tap([(995, 2150)], 120); L('tapped keyboard go')
            elif click_text('add account', 'إضافة حساب', 'continue', 'متابعة'): pass
            elif click_text('i agree', 'أوافق', 'accept', 'agree', 'got it', 'skip', 'not now', 'لاحقاً', 'تخطي'): pass
        except Exception as e:
            L('step error', repr(e)[:150])
        time.sleep(6)
        if pk == PKG and step > 2:
            L('عاد إلى التطبيق'); break
    shot('after')
    try:
        d.switch_to.context(wv()); time.sleep(5)
        L('token in app', bool(d.execute_script("return !!localStorage.getItem('flutter.token')")), 'texts', d.execute_script(JS))
        d.get_screenshot_as_file(f'{OUT}/99_final.png')
    except Exception as e:
        L('final error', repr(e)[:200])
if iid:
    try:
        st = http(f'state?id={iid}', 'GET'); L('server state', json.dumps(st, ensure_ascii=False)[:400])
        open(f'{OUT}/state.json', 'w').write(json.dumps(st, ensure_ascii=False))
    except Exception as e: L('state error', repr(e)[:150])
sid = d.session_id
try: d.quit()
except Exception: pass
time.sleep(4)
q = urllib.request.Request(f'https://api-cloud.browserstack.com/app-automate/sessions/{sid}.json'); q.add_header('Authorization', 'Basic ' + AUTH); q.add_header('User-Agent', 'curl/8')
v = json.load(urllib.request.urlopen(q, timeout=30))['automation_session'].get('video_url')
if v: subprocess.run(['curl', '-sL', '-o', f'{OUT}/google-signin.mp4', v])
try:
    q2 = urllib.request.Request(f'https://api-cloud.browserstack.com/app-automate/sessions/{sid}/devicelogs'); q2.add_header('Authorization', 'Basic ' + AUTH); q2.add_header('User-Agent', 'curl/8')
    raw = urllib.request.urlopen(q2, timeout=60).read().decode('utf-8', 'ignore')
    keep = [l for l in raw.splitlines() if re.search(r'dalleni|GoogleSignIn|Credential|credential|GetCredential|Capacitor|googleid|NoCredential', l)]
    open(f'{OUT}/devicelogs.txt', 'w').write(mask('\n'.join(keep[-400:])))
except Exception as e: L('devicelogs error', repr(e)[:120])
open(f'{OUT}/log.txt', 'w').write('\n'.join(log))
