#!/usr/bin/env python3
"""جولة داخل تطبيق معلم الحقيقي على محاكي أندرويد، دوراً دوراً (جوال واحد): نفتح باب المختبر داخل WebView التطبيق
بحساب كل دور، ثم: كل تبويب، «الطلبات»، قروب الطلب، صورة شخص، «مراسلة خاصة». لقطات بعد كل خطوة + فيديو للشاشة."""
import json, os, re, subprocess, time, urllib.request
import websocket

LAB = os.environ['LAB5_URL'].rstrip('/'); APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'
OUT = os.environ.get('OUT', 'out'); os.makedirs(OUT, exist_ok=True)
ROLES = [('owner', 5, 0, 'المالك'), ('shop', 5, 0, 'المحل'), ('area', 5, 0, 'المشرف'), ('worker', 6, 1, 'الفني'), ('customer', 4, 1, 'العميل')]

res = {'steps': []}
def sh(*a, t=90):
    return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=t).stdout

def pages():
  try:
    return _pages()
  except Exception:
    return None

def _pages():
    pid = sh('shell', 'pidof', PKG).strip().split(' ')[0]
    socks = re.findall(r'@(webview_devtools_remote_\d+)', sh('shell', 'cat', '/proc/net/unix'))
    pick = [s for s in socks if pid and s.endswith('_' + pid)] or socks
    if not pick: return None
    subprocess.run(['adb', 'forward', 'tcp:9222', 'localabstract:' + pick[-1]], capture_output=True)
    with urllib.request.urlopen('http://localhost:9222/json', timeout=5) as r:
        return [p for p in json.load(r) if p.get('type') == 'page']

def cdp(seq, timeout=20):
    for _try in range(3):
        try: return _cdp(seq, timeout)
        except Exception as e:
            res.setdefault('errs', []).append(str(e)[:120]); time.sleep(4)
    return None

def _cdp(seq, timeout=20):
    ps = pages()
    if not ps: return None
    ws = websocket.create_connection(ps[0]['webSocketDebuggerUrl'], timeout=timeout, suppress_origin=True)
    out = None
    try:
        for i, (m, p) in enumerate(seq, 1):
            ws.send(json.dumps({'id': i, 'method': m, 'params': p}))
            while True:
                r = json.loads(ws.recv())
                if r.get('id') == i: out = r.get('result'); break
    finally:
        ws.close()
    return out

def ev(expr):
    r = cdp([('Runtime.evaluate', {'expression': expr, 'returnByValue': True})])
    return (r or {}).get('result', {}).get('value')

def tap(x, y):
    cdp([('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1}),
         ('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1})])

res = {'steps': []}
def dismiss():
    for _ in range(3):
        sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); d = sh('shell', 'cat', '/sdcard/u.xml')
        m = re.search(r'resource-id="com.android.permissioncontroller:id/permission_deny_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', d)
        if not m: return
        a, b, c, e = map(int, m.groups()); sh('shell', 'input', 'tap', str((a + c) // 2), str((b + e) // 2)); time.sleep(2)

n = 0
def shot(tag):
    dismiss()
    global n; n += 1
    alive = bool(sh('shell', 'pidof', PKG).strip())
    if not alive: res.setdefault('died_at', []).append(tag)
    subprocess.run(f'adb exec-out screencap -p > {OUT}/{n:02d}_{tag}.png', shell=True)

print(sh('install', '-r', '-g', APK)[:120]); sh('shell', 'pm', 'clear', PKG); sh('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS');  sh('shell', 'settings', 'put', 'global', 'window_animation_scale', '0'); sh('shell', 'logcat', '-c'); sh('shell', 'am', 'start', '-n', PKG + '/.MainActivity')
t0 = time.time()
while time.time() - t0 < 120 and not pages(): time.sleep(3)
time.sleep(8)
segs = []; recp = None; recstart = 0
def rec_tick(force=False):
    global recp, recstart
    if recp is None or time.time() - recstart > 165:
        if recp: recp.wait()
        p = f'/sdcard/seg{len(segs)}.mp4'; segs.append(p)
        recp = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '170', '--bit-rate', '2500000', p]); recstart = time.time()
rec_tick()
for role, ntabs, oi, ar in ROLES:
    rec_tick()
    cdp([('Page.navigate', {'url': f'{LAB}/{role}'})]); time.sleep(14)
    W = ev('innerWidth') or 411; H = ev('innerHeight') or 800; sx = W / 390.0
    res['steps'].append({'role': role, 'W': W, 'H': H})
    shot(f'{role}_open')
    for i in range(ntabs):
        rec_tick(); tap(W - (i + 0.5) * W / ntabs, H - 24); time.sleep(4); shot(f'{role}_tab{i}')
    # «الطلبات»: القائمة ثم أول طلب ثم صورة شخص ثم «مراسلة خاصة»
    tap(W - (oi + 0.5) * W / ntabs, H - 24); time.sleep(6); shot(f'{role}_orders')
    tap(195 * sx, 165); time.sleep(5); shot(f'{role}_group')
    tap(300 * sx, 200); time.sleep(4); shot(f'{role}_person')
    tap(104 * sx, 325); time.sleep(5); shot(f'{role}_dm')
rec_tick()
time.sleep(3)
try: recp.wait(timeout=180)
except Exception: pass
for j, p in enumerate(segs): subprocess.run(['adb', 'pull', p, f'{OUT}/seg{j}.mp4'], capture_output=True)
res['alive'] = bool(sh('shell', 'pidof', PKG).strip())
open(f'{OUT}/logcat_crash.txt', 'w').write(sh('shell', 'logcat', '-d', '-b', 'crash', '-t', '300') + '\n=====\n' + sh('shell', 'logcat', '-d', '-t', '4000', '*:W') + '\n=====PKG\n' + sh('shell', 'logcat', '-d', '-t', '20000', '|', 'grep', '-i', 'dalleni\\|chromium\\|AndroidRuntime\\|died\\|Killing\\|lowmem')[-6000:])
json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
print('DONE alive=', res['alive'])
