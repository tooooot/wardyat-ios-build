#!/usr/bin/env python3
"""جولة التطبيق الحقيقي على جوال حقيقي (BrowserStack) دوراً دوراً على جوال أندرويد حقيقي (BrowserStack): نفتح صفحة الجوالات الخمسة داخل WebView، نشغّل سيناريو المراسلة الخاصة، ونسجّل كل 20 ثانية: رقم الخطوة ونص الشريط ولقطة، لنرى هل يعلق ومتى."""
import json, os, subprocess, time, urllib.request, base64
from appium import webdriver
from appium.options.common import AppiumOptions
LOCAL = bool(os.environ.get('LOCAL_APPIUM'))   # بروفة GitHub: Appium محلي على المحاكي بدل BrowserStack
U = os.environ.get('BS_USER', 'x'); K = os.environ.get('BS_KEY', 'x'); APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'; URL = os.environ['LAB5_URL']
DEV = json.loads(os.environ.get('DEVICES', '[{"device":"Samsung Galaxy S20","os":"10.0"}]'))[0]
SCN = os.environ.get('SCN', 'dm'); MAXS = int(os.environ.get('MAXS', '780'))
OUT = 'out'; os.makedirs(OUT, exist_ok=True)
AUTH = base64.b64encode(f'{U}:{K}'.encode()).decode()
up = '' if LOCAL else subprocess.run(['curl', '-s', '-u', f'{U}:{K}', '-X', 'POST', 'https://api-cloud.browserstack.com/app-automate/upload', '-F', f'file=@{APK}'], capture_output=True, text=True).stdout
if LOCAL:
    app_url = os.path.abspath(APK)
else:
  try:
    app_url = json.loads(up)['app_url']
  except Exception:
    app_url = os.environ.get('APP_URL')
    if not app_url: raise
print('uploaded', app_url)

ROLES = [('owner', 5, 0), ('shop', 5, 0), ('area', 5, 0), ('worker', 6, 1), ('customer', 4, 1)]
caps = {'platformName': 'android', 'appium:deviceName': DEV['device'], 'appium:platformVersion': DEV['os'], 'appium:app': app_url, 'appium:autoGrantPermissions': True,
        'appium:automationName': 'UiAutomator2', 'appium:newCommandTimeout': 900,
        'bstack:options': {'userName': U, 'accessKey': K, 'projectName': 'dalleni', 'buildName': 'tour-real-device', 'sessionName': 'tour', 'video': True, 'debug': True, **({'local': 'true'} if os.environ.get('BSLOCAL') else {})}}
if LOCAL:
    caps = {'platformName': 'android', 'appium:automationName': 'UiAutomator2', 'appium:app': app_url, 'appium:autoGrantPermissions': True, 'appium:newCommandTimeout': 900,
            'appium:chromedriverAutodownload': True}
o = AppiumOptions(); o.load_capabilities(caps)
d = webdriver.Remote('http://127.0.0.1:4723' if LOCAL else 'https://hub-cloud.browserstack.com/wd/hub', options=o); sid = d.session_id
res = {'session': sid, 'device': DEV, 'steps': []}
n = 0
def shot(tag):
    global n; n += 1
    try: d.get_screenshot_as_file(f'{OUT}/{n:02d}_{tag}.png')
    except Exception as e: res.setdefault('errs', []).append(repr(e)[:100])
def to_web():
    t0 = time.time()
    while time.time() - t0 < 90:
        wv = [c for c in d.contexts if str(c) == 'WEBVIEW_' + PKG]
        if wv:
            try: d.switch_to.context(wv[-1]); return True
            except Exception: pass
        time.sleep(3)
    return False
def tap_css(x, y):
    # نقرة أصلية على إحداثيات CSS داخل WebView: نقرأ موضع الـWebView الفعلي على الشاشة (أشرطة النظام تُزيحه) ونحوّل
    from appium.webdriver.common.appiumby import AppiumBy
    d.switch_to.context('WEBVIEW_' + PKG)
    iw = d.execute_script('return innerWidth'); ih = d.execute_script('return innerHeight')
    d.switch_to.context('NATIVE_APP')
    try:
        r = None
        for _k in range(6):
            try: r = d.find_element(AppiumBy.CLASS_NAME, 'android.webkit.WebView').rect; break
            except Exception: time.sleep(2)
        if r is None:   # احتياط: نحسب موضعه من أشرطة النظام
            win = d.get_window_size(); sb = nb = 0
            try:
                bars = d.execute_script('mobile: getSystemBars'); sb = bars.get('statusBar', {}).get('height', 0); nb = bars.get('navigationBar', {}).get('height', 0)
            except Exception: pass
            r = {'x': 0, 'y': sb, 'width': win['width'], 'height': win['height'] - sb - nb}
            res.setdefault('webview_fallback', 0); res['webview_fallback'] += 1
        sx_ = r['width'] / float(iw); sy_ = r['height'] / float(ih)
        d.execute_script('mobile: clickGesture', {'x': int(r['x'] + x * sx_), 'y': int(r['y'] + y * sy_)})
    finally:
        d.switch_to.context('WEBVIEW_' + PKG)

FIND_JS = r"""
var want = arguments[0], mode = arguments[1];
function docs(d, ox, oy, out) { out.push({ d: d, ox: ox, oy: oy }); Array.prototype.forEach.call(d.querySelectorAll('iframe'), function (f) { try { var r = f.getBoundingClientRect(); docs(f.contentDocument, ox + r.x, oy + r.y, out); } catch (e) {} }); return out; }
var best = null;
docs(document, 0, 0, []).forEach(function (D) {
  var w = D.d.defaultView;
  Array.prototype.forEach.call(D.d.querySelectorAll('*'), function (e) {
    var r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return;
    var x = D.ox + r.x + r.width / 2, y = D.oy + r.y + r.height / 2; if (x < 0 || x > innerWidth || y < 60 || y > innerHeight - 70) return;
    var t = (e.innerText || '').replace(/\s+/g, ' ').trim();
    if (mode === 'text') { if (t && t.length < 40 && t.indexOf(want) >= 0 && (!best || t.length < best.l)) best = { x: x, y: y, l: t.length }; }
    else { var cs = w.getComputedStyle(e); if (r.width >= 24 && r.width <= 52 && Math.abs(r.width - r.height) < 3 && parseFloat(cs.borderRadius) >= r.width / 2 - 1 && t.length >= 1 && t.length <= 2 && (!best || y < best.y)) best = { x: x, y: y, l: 0 }; }
  });
});
return best;
"""
def tap_found(want, mode, fx, fy):
    """يبحث عن العنصر داخل الصفحة (النص أو دائرة الشخص) وينقره؛ وإن لم يجده ينقر الإحداثيات الاحتياطية"""
    d.switch_to.context('WEBVIEW_' + PKG)
    try: f = d.execute_script(FIND_JS, want, mode)
    except Exception as e: f = None
    res.setdefault('found', []).append({'w': want, 'f': bool(f)})
    tap_css(f['x'] if f else fx, f['y'] if f else fy)
import hashlib
def hsh(tag):
    fs = sorted(f for f in os.listdir(OUT) if f.endswith(f'_{tag}.png'))
    return hashlib.md5(open(f'{OUT}/{fs[-1]}', 'rb').read()).hexdigest() if fs else None
try:
    res['webview'] = to_web()
    for role, ntabs, oi in ROLES:
        d.get(f'{URL.rstrip("/")}/{role}'); time.sleep(14)
        W = d.execute_script('return innerWidth') or 411; H = d.execute_script('return innerHeight') or 800; sx = W / 390.0
        res['steps'].append({'role': role, 'W': W, 'H': H}); shot(f'{role}_open')
        for i in range(ntabs):
            tap_css(W - (i + 0.5) * W / ntabs, H - 24); time.sleep(4); shot(f'{role}_tab{i}')
        tap_css(W - (oi + 0.5) * W / ntabs, H - 24); time.sleep(6); shot(f'{role}_orders')
        tap_css(195 * sx, 165); time.sleep(5); shot(f'{role}_group')
        tap_found('', 'avatar', 300 * sx, 200); time.sleep(4); shot(f'{role}_person')
        tap_found('مراسلة', 'text', 104 * sx, 325); time.sleep(5); shot(f'{role}_dm')
        moved = len({hsh(f'{role}_{k}') for k in ('open', 'orders', 'group', 'person', 'dm')}) >= 3; res['steps'][-1]['moved'] = moved
        if not moved: res.setdefault('notmoved', []).append(role)
    res['ok'] = not res.get('notmoved')
except Exception as e:
    res['error'] = repr(e)[:400]
finally:
    try:
        d.quit(); time.sleep(4)
        if LOCAL: raise SystemExit
        r = urllib.request.Request(f'https://api-cloud.browserstack.com/app-automate/sessions/{sid}.json'); r.add_header('Authorization', 'Basic ' + AUTH); r.add_header('User-Agent', 'curl/8')
        v = json.load(urllib.request.urlopen(r, timeout=30))['automation_session']; res['video'] = v.get('video_url')
        if res['video']: subprocess.run(['curl', '-sL', '-o', f'{OUT}/tour.mp4', res['video']])
    except BaseException as e:
        res['video_err'] = repr(e)[:150]
    json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
