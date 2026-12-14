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
def L(*a):
    s = mask(' '.join(str(x) for x in a)); print(s, flush=True); log.append(s)

up = subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{APK}'], capture_output=True, text=True).stdout
app_url = json.loads(up)['app_url']
caps = {'platformName': 'android', 'appium:deviceName': DEV['device'], 'appium:platformVersion': DEV['os'], 'appium:app': app_url, 'appium:autoGrantPermissions': True,
        'appium:automationName': 'UiAutomator2', 'appium:newCommandTimeout': 300,
        'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'google-signin', 'sessionName': 'google-signin', 'video': True, 'debug': False, 'networkLogs': False}}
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
    d.execute_script('mobile: clickGesture', {'x': int(sz['width'] * fx), 'y': int(sz['height'] * fy)}); time.sleep(4)
    d.switch_to.context(wv())
def sem():
    d.execute_script("""var ph=document.querySelector('flt-semantics-placeholder');if(ph){var r=ph.getBoundingClientRect();['pointerdown','pointerup','click','focus'].forEach(function(t){try{ph.dispatchEvent(new (t.indexOf('pointer')==0?PointerEvent:Event)(t,{bubbles:true,clientX:r.left+2,clientY:r.top+2}))}catch(e){}})}""")
    time.sleep(2); return d.execute_script(JS)
# الصفحة الرئيسية للضيف: أيقونة الحساب أعلى اليمين تفتح شاشة الدخول
tap_rel(0.90, 0.086); shot('after_profile_tap'); L('after profile', sem())
for _ in range(3):
    pos = d.execute_script(CLICK, 'Google')
    if pos != 'none': break
    L('retry sem', sem()); time.sleep(2)
L('google button', pos)
if pos == 'none':
    shot('no_google_button'); L('texts', d.execute_script(JS))
else:
    p = json.loads(pos)
    d.switch_to.context('NATIVE_APP')
    sz = d.get_window_size()
    # إحداثيات الشاشة: يُقدَّر ارتفاع شريط العنوان/النظام بالفرق بين ارتفاع النافذة والـWebView
    sx = sz['width'] / p['w']; sy = sx
    # الـWebView يملأ الشاشة غالباً: نحاول y بعد إزاحة شريط الحالة
    off = sz['height'] - p['h'] * sy
    x, y = int(p['x'] * sx), int(p['y'] * sy + max(off, 0))
    L('tap', x, y, 'size', sz); d.execute_script('mobile: clickGesture', {'x': x, 'y': y}); time.sleep(5)
    for step in range(30):
        shot(f's{step}')
        pk = d.current_package; txt = native_texts(); L('step', step, pk, txt)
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
                hint = ' '.join((e.get_attribute('hint') or '') + (e.get_attribute('text') or '') for e in edits).lower()
                pwd = any(e.get_attribute('password') == 'true' for e in edits)
                if pwd:
                    edits[0].send_keys(PW); L('typed password'); click_text('next', 'التالي', 'sign in')
                else:
                    edits[0].send_keys(EM); L('typed email'); click_text('next', 'التالي')
            elif click_text('add account', 'إضافة حساب', 'continue', 'متابعة'): pass
            elif click_text('i agree', 'أوافق', 'accept', 'agree', 'got it', 'skip', 'not now', 'لاحقاً', 'تخطي', 'more', 'المزيد'): pass
        except Exception as e:
            L('step error', repr(e)[:150])
        time.sleep(6)
        if d.current_package == PKG and step > 2:
            L('عاد إلى التطبيق'); break
    shot('after')
    try:
        d.switch_to.context(wv()); time.sleep(5)
        L('token in app', bool(d.execute_script("return !!localStorage.getItem('flutter.token')")), 'texts', d.execute_script(JS))
        d.get_screenshot_as_file(f'{OUT}/99_final.png')
    except Exception as e:
        L('final error', repr(e)[:200])
sid = d.session_id
try: d.quit()
except Exception: pass
time.sleep(4)
q = urllib.request.Request(f'https://api-cloud.browserstack.com/app-automate/sessions/{sid}.json'); q.add_header('Authorization', 'Basic ' + AUTH); q.add_header('User-Agent', 'curl/8')
v = json.load(urllib.request.urlopen(q, timeout=30))['automation_session'].get('video_url')
if v: subprocess.run(['curl', '-sL', '-o', f'{OUT}/google-signin.mp4', v])
open(f'{OUT}/log.txt', 'w').write('\n'.join(log))
