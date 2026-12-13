#!/usr/bin/env python3
"""معلم: رحلة الدعوة على جهاز أندرويد حقيقي في BrowserStack (Appium + WebView). الجلسة تُحقن من الخارج كما في المحاكي؛ لا كود اختبار في التطبيق."""
import json, os, subprocess, time, urllib.request, base64
from appium import webdriver
from appium.options.common import AppiumOptions

BASE = 'https://moallem.wardyat.net'; S = os.environ['LAB_SECRET']; U = os.environ['BS_USER']; K = os.environ['BS_KEY']
APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'
DEVICES = json.loads(os.environ.get('DEVICES', '[{"device":"Samsung Galaxy S20","os":"10.0"}]'))
KINDS = [k for k in os.environ.get('KINDS', 'owner-sup').split(',') if k]
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
FORBID = ['هل أرسل لك أحد دعوة', 'جاءتني دعوة من معلم', 'تعذّر فتح الرابط', 'انتهت صلاحية', 'الرابط غير صالح']
AUTH = base64.b64encode(f'{U}:{K}'.encode()).decode()

def http(p, m='POST'):
    q = urllib.request.Request(f'{BASE}/lab5/{S}/e2e/{p}', method=m, data=b'' if m == 'POST' else None); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))
def bs(path):
    q = urllib.request.Request('https://api-cloud.browserstack.com/app-automate/' + path); q.add_header('Authorization', 'Basic ' + AUTH); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))

up = subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{APK}'], capture_output=True, text=True).stdout
app_url = json.loads(up)['app_url']; print('uploaded', app_url)

PROBE = """(function(){var seen={},out=[];function add(l){l=(l||'').replace(/\\s+/g,' ').trim().slice(0,80);if(l&&!seen[l]){seen[l]=1;out.push(l)}}
document.querySelectorAll('[aria-label]').forEach(function(e){add(e.getAttribute('aria-label'))});
document.querySelectorAll('flt-semantics').forEach(function(e){add(e.textContent)});
return JSON.stringify({u:location.href.slice(0,120),t:out.slice(0,40),b:(document.body&&document.body.innerText||'').slice(0,200),glass:!!document.querySelector('flt-glass-pane')})})()"""

def to_webview(d, wait=90):
    t0 = time.time()
    while time.time() - t0 < wait:
        wv = [c for c in d.contexts if str(c) == 'WEBVIEW_' + PKG]
        if wv:
            try:
                d.switch_to.context(wv[-1])
                if d.execute_script("return !!document.querySelector('flt-glass-pane')"): return wv[-1], round(time.time() - t0)
            except Exception: pass
        time.sleep(3)
    return None, None

res = []
for dev in DEVICES:
    for kind in KINDS:
        r = {'device': dev['device'], 'os': dev['os'], 'kind': kind}; d = None; iid = None; t0 = time.time(); tag = f"{dev['device'].replace(' ', '_')}_{dev.get('mode', 'pkg')}_{kind}"
        try:
            new = http(f'new?kind={kind}'); iid = new['inviteId']
            caps = {'platformName': 'android', 'appium:deviceName': dev['device'], 'appium:platformVersion': dev['os'], 'appium:app': app_url,
                    'appium:autoGrantPermissions': True, 'appium:automationName': 'UiAutomator2', 'appium:newCommandTimeout': 300,
                    'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'invite-e2e', 'sessionName': tag, 'video': True, 'debug': True}}
            o = AppiumOptions(); o.load_capabilities(caps)
            d = webdriver.Remote('https://hub-cloud.browserstack.com/wd/hub', options=o); r['session'] = d.session_id
            r['device_caps'] = {k: d.capabilities.get(k) for k in ('deviceName', 'platformVersion', 'deviceManufacturer', 'deviceModel')}
            time.sleep(6)
            try: d.terminate_app(PKG)
            except Exception: pass
            # الرابط كما يفتحه النظام (https) مع التطبيق المحدد، ثم بدونه ليرى كيف يقرر النظام
            mode = dev.get('mode', 'pkg'); r['mode'] = mode
            if mode == 'pkg': d.execute_script('mobile: deepLink', {'url': BASE + new['link'], 'package': PKG})
            elif mode in ('chrome', 'sbrowser'):   # المسار الحقيقي: الرابط يُفتح في متصفح الجوال، فتنقل الصفحة (intent) إلى التطبيق
                pk = 'com.android.chrome' if mode == 'chrome' else 'com.sec.android.app.sbrowser'
                d.execute_script('mobile: deepLink', {'url': BASE + new['link'], 'package': pk}); time.sleep(3)
                for _ in range(8):
                    time.sleep(2)
                    try: r['pkg_trail'] = (r.get('pkg_trail') or []) + [d.current_package]
                    except Exception: pass
                d.get_screenshot_as_file(f'{OUT}/{tag}_0_browser.png')
            elif mode == 'storage': pass
            elif mode == 'nopkg': d.execute_script('mobile: deepLink', {'url': BASE + new['link']})
            else: d.get(BASE + new['link'])
            time.sleep(8)
            d.get_screenshot_as_file(f'{OUT}/{tag}_1_link.png')
            r['context_after_link'] = [str(c) for c in d.contexts]
            ctx, ready = to_webview(d); r['webview'] = ctx; r['ready_s'] = ready
            if ctx:
                d.get_screenshot_as_file(f'{OUT}/{tag}_2_ui.png')
                if mode in ('storage',): d.execute_script('localStorage.setItem("flutter.pending_link", arguments[0])', json.dumps('/l/' + new['link'].split('/')[-1]))
                d.execute_script('localStorage.setItem("flutter.token", arguments[0])', json.dumps(new['token']))
                d.execute_script('location.reload()'); time.sleep(5)
                bound = None; probe = {}
                for i in range(30):
                    time.sleep(4)
                    try: probe = json.loads(d.execute_script('return ' + PROBE))
                    except Exception: pass
                    st = http(f'state?id={iid}', 'GET')
                    if st.get('bound'): bound = round(time.time() - t0); break
                time.sleep(5); d.get_screenshot_as_file(f'{OUT}/{tag}_3_final.png')
                try: probe = json.loads(d.execute_script('return ' + PROBE))
                except Exception: pass
                r['bound_s'] = bound; r['probe'] = probe; r['evidence'] = [e.get('k') for e in (st.get('evidence') or []) if isinstance(e, dict)]; r['state'] = {k: st.get(k) for k in ('bound', 'staff', 'partner', 'setupKey')}
                blob = json.dumps(probe, ensure_ascii=False); r['forbidden'] = [f for f in FORBID if f in blob]
        except Exception as e:
            r['error'] = repr(e)[:400]
        try:
            if d:
                sid = d.session_id; d.quit(); time.sleep(4)
                v = bs(f'sessions/{sid}.json')['automation_session']; r['video'] = v.get('video_url'); r['bs_duration'] = v.get('duration')
                if r['video']: subprocess.run(['curl', '-sL', '-o', f'{OUT}/{tag}.mp4', r['video']])
        except Exception as e:
            r['video_err'] = repr(e)[:120]
        try:
            if iid: http(f'clean?id={iid}')
        except Exception: pass
        r['ok'] = bool(r.get('bound_s')) and not r.get('forbidden'); res.append(r); print(json.dumps(r, ensure_ascii=False)[:900])
json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
