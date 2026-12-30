#!/usr/bin/env python3
"""المختبر الحي على جوال أندرويد حقيقي (BrowserStack): نفتح صفحة الجوالات الخمسة داخل WebView، نشغّل سيناريو المراسلة الخاصة، ونسجّل كل 20 ثانية: رقم الخطوة ونص الشريط ولقطة، لنرى هل يعلق ومتى."""
import json, os, subprocess, time, urllib.request, base64
from appium import webdriver
from appium.options.common import AppiumOptions
U = os.environ['BS_USER']; K = os.environ['BS_KEY']; APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'; URL = os.environ['LAB5_URL']
DEV = json.loads(os.environ.get('DEVICES', '[{"device":"Samsung Galaxy S20","os":"10.0"}]'))[0]
SCN = os.environ.get('SCN', 'dm'); MAXS = int(os.environ.get('MAXS', '780'))
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
AUTH = base64.b64encode(f'{U}:{K}'.encode()).decode()
up = subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{APK}'], capture_output=True, text=True).stdout
try:
    app_url = json.loads(up)['app_url']
except Exception:
    app_url = os.environ.get('APP_URL')
    if not app_url: raise
print('uploaded', app_url)
caps = {'platformName': 'android', 'appium:deviceName': DEV['device'], 'appium:platformVersion': DEV['os'], 'appium:app': app_url, 'appium:autoGrantPermissions': True,
        'appium:automationName': 'UiAutomator2', 'appium:newCommandTimeout': 900,
        'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'lab-live', 'sessionName': 'lab-' + SCN, 'video': True, 'debug': True}}
o = AppiumOptions(); o.load_capabilities(caps)
d = webdriver.Remote('https://hub-cloud.browserstack.com/wd/hub', options=o); sid = d.session_id
res = {'session': sid, 'device': DEV, 'timeline': []}
try:
    t0 = time.time(); ctx = None
    while time.time() - t0 < 90 and not ctx:
        wv = [c for c in d.contexts if str(c) == 'WEBVIEW_' + PKG]
        if wv:
            try:
                d.switch_to.context(wv[-1]); ctx = wv[-1]
            except Exception: pass
        time.sleep(3)
    res['webview'] = str(ctx)
    d.get(URL); time.sleep(10)
    d.get_screenshot_as_file(f'{OUT}/00_loaded.png')
    res['page_ok'] = bool(d.execute_script("return !!document.getElementById('cap')"))
    d.execute_script("window.confirm=function(){return true};run(arguments[0])", SCN)
    t1 = time.time(); last = None; lastchg = time.time(); i = 0
    while time.time() - t1 < MAXS:
        time.sleep(20); i += 1
        try:
            st = d.execute_script("var c=document.getElementById('cap');return JSON.stringify({n:(typeof N!=='undefined'?N:null),cap:c?c.textContent.slice(0,140):null,err:c?c.className:null,mem:(performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null)})")
            st = json.loads(st)
        except Exception as e:
            st = {'error': repr(e)[:200]}
        st['t'] = round(time.time() - t1); res['timeline'].append(st); print(json.dumps(st, ensure_ascii=False))
        key = (st.get('n'), st.get('cap'))
        if key != last: last = key; lastchg = time.time()
        try: d.get_screenshot_as_file(f'{OUT}/t{i:02d}.png')
        except Exception: pass
        c = st.get('cap') or ''
        if 'انتهى السيناريو' in c or 'توقف عند' in c: break
        if time.time() - lastchg > 240: res['frozen_for_s'] = round(time.time() - lastchg); break
finally:
    try:
        d.quit(); time.sleep(4)
        r = urllib.request.Request(f'https://api-cloud.browserstack.com/app-automate/sessions/{sid}.json'); r.add_header('Authorization', 'Basic ' + AUTH); r.add_header('User-Agent', 'curl/8')
        v = json.load(urllib.request.urlopen(r, timeout=30))['automation_session']; res['video'] = v.get('video_url')
        if res['video']: subprocess.run(['curl', '-sL', '-o', f'{OUT}/lab.mp4', res['video']])
    except Exception as e:
        res['video_err'] = repr(e)[:150]
    json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
