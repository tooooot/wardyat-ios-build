#!/usr/bin/env python3
"""معلم: رحلة الدعوة على آيفون حقيقي في BrowserStack. الرابط يُفتح في Safari كما يفعل المستخدم، ثم يُشغَّل التطبيق ويُقرأ الدليل من الخادم."""
import json, os, subprocess, time, urllib.request, base64
from appium import webdriver
from appium.options.common import AppiumOptions
BASE = 'https://moallem.wardyat.net'; S = os.environ['LAB_SECRET']; U = os.environ['BS_USER']; K = os.environ['BS_KEY']
IPA = os.environ['IPA']; BID = 'net.wardyat.dalleni'
DEVICES = json.loads(os.environ.get('DEVICES', '[{"device":"iPhone 15","os":"17"}]'))
KINDS = [k for k in os.environ.get('KINDS', 'owner-sup').split(',') if k]
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
AUTH = base64.b64encode(f'{U}:{K}'.encode()).decode()
def http(p, m='POST'):
    q = urllib.request.Request(f'{BASE}/lab5/{S}/e2e/{p}', method=m, data=b'' if m == 'POST' else None); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))
def bs(path):
    q = urllib.request.Request('https://api-cloud.browserstack.com/app-automate/' + path); q.add_header('Authorization', 'Basic ' + AUTH); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))
up = subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{IPA}'], capture_output=True, text=True).stdout
print('upload:', up[:300]); app_url = json.loads(up)['app_url']

from appium.webdriver.common.appiumby import AppiumBy
def clear_alerts(d, n=6):
    k = 0
    for _ in range(n):
        done = True
        for lab in ('Not Now', 'Allow While Using App', 'Allow Once', 'Allow Paste', 'Allow', 'OK'):
            try:
                d.find_element(AppiumBy.IOS_PREDICATE, f"label == '{lab}' AND type == 'XCUIElementTypeButton'").click(); k += 1; done = False; time.sleep(2); break
            except Exception: pass
        if done: break
    return k
res = []
for dev in DEVICES:
    for kind in KINDS:
        r = {'device': dev['device'], 'os': dev['os'], 'kind': kind}; d = None; iid = None; t0 = time.time(); tag = f"{dev['device'].replace(' ', '_')}_{kind}"
        try:
            new = http(f'new?kind={kind}'); iid = new['inviteId']
            caps = {'platformName': 'ios', 'appium:deviceName': dev['device'], 'appium:platformVersion': dev['os'], 'appium:app': app_url,
                    'appium:automationName': 'XCUITest', 'appium:autoAcceptAlerts': True, 'appium:newCommandTimeout': 300,
                    'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'invite-e2e-ios', 'sessionName': tag, 'video': True, 'debug': True, 'resignApp': dev.get('resign', True)}}
            o = AppiumOptions(); o.load_capabilities(caps)
            d = webdriver.Remote('https://hub-cloud.browserstack.com/wd/hub', options=o); r['session'] = d.session_id
            time.sleep(5); r['alerts0'] = clear_alerts(d)
            try: d.terminate_app(BID)
            except Exception: pass
            url = BASE + new['link']
            try: d.activate_app('com.apple.mobilesafari'); time.sleep(3); clear_alerts(d, 3); d.get(url); r['open'] = 'get'
            except Exception as e:
                r['get_err'] = repr(e)[:150]
                d.activate_app('com.apple.mobilesafari'); time.sleep(3)
                from appium.webdriver.common.appiumby import AppiumBy
                try:
                    bar = d.find_element(AppiumBy.ACCESSIBILITY_ID, 'URL'); bar.click(); time.sleep(1); bar.send_keys(url + '\n'); r['open'] = 'typed'
                except Exception as e2: r['type_err'] = repr(e2)[:150]
            for i in range(6):
                time.sleep(3); d.get_screenshot_as_file(f'{OUT}/{tag}_0_safari_{i}.png')
            r['alerts_safari'] = clear_alerts(d)
            try: d.activate_app(BID)
            except Exception as e: r['activate_err'] = repr(e)[:200]
            time.sleep(15); r['alerts1'] = clear_alerts(d); time.sleep(10); d.get_screenshot_as_file(f'{OUT}/{tag}_1_app.png')
            try: r['contexts'] = [str(c) for c in d.contexts]
            except Exception as e: r['ctx_err'] = repr(e)[:120]
            # مرحلة الدخول: لا يمكن آلياً الضغط على نافذة Apple/Google الأصلية؛ نحقن جلسة المدعو داخل التطبيق كما يفعل الدخول بعد نجاحه
            wv = None; t1 = time.time()
            while time.time() - t1 < 120 and not wv:
                try:
                    cs = [str(c) for c in d.contexts]; r['contexts'] = cs
                    wv = next((c for c in cs if c.startswith('WEBVIEW') and 'Safari' not in c and 'about' not in c), None)
                except Exception as e: r['ctx_err'] = repr(e)[:100]
                if not wv: clear_alerts(d, 2); time.sleep(5)
            r['webview'] = wv
            if wv:
                d.switch_to.context(wv)
                for _ in range(30):
                    try:
                        if d.execute_script("return !!document.querySelector('flt-glass-pane')"): break
                    except Exception: pass
                    time.sleep(2)
                d.execute_script('localStorage.setItem("flutter.pending_link", arguments[0])', json.dumps('/l/' + new['link'].split('/')[-1]))
                d.execute_script('localStorage.setItem("flutter.token", arguments[0])', json.dumps(new['token']))
                d.execute_script('location.reload()'); time.sleep(6)
                try: d.switch_to.context('NATIVE_APP')
                except Exception: pass
                r['injected'] = True
            for _ in range(25):
                time.sleep(4); clear_alerts(d, 2); st = http(f'state?id={iid}', 'GET')
                if st.get('bound'): break
            d.get_screenshot_as_file(f'{OUT}/{tag}_2_final.png')
            try: r['fpdiag'] = http('fp', 'GET')
            except Exception as e: r['fpdiag_err'] = repr(e)[:100]
            r['bound'] = bool(st.get('bound')); r['evidence'] = [e.get('k') for e in (st.get('evidence') or []) if isinstance(e, dict)]; r['t'] = round(time.time() - t0)
        except Exception as e:
            r['error'] = repr(e)[:500]
        try:
            if d:
                sid = d.session_id; d.quit(); time.sleep(4)
                v = bs(f'sessions/{sid}.json')['automation_session']; r['video'] = v.get('video_url')
                if r['video']: subprocess.run(['curl', '-sL', '-o', f'{OUT}/{tag}.mp4', r['video']])
        except Exception as e: r['video_err'] = repr(e)[:120]
        try:
            if iid: http(f'clean?id={iid}')
        except Exception: pass
        res.append(r); print(json.dumps(r, ensure_ascii=False)[:900])
json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
