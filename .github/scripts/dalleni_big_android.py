#!/usr/bin/env python3
"""السيناريو الكبير داخل تطبيق معلم الحقيقي على محاكي أندرويد: نفتح صفحة المختبر (5 جوالات) داخل WebView التطبيق
ونشغّل السيناريو، ونصوّر شاشة المحاكي (فيديو) ولقطات دورية، ونقرأ حالة السيناريو من الصفحة عبر مصحّح WebView."""
import json, os, re, subprocess, sys, time, urllib.request
import websocket

LAB = os.environ['LAB5_URL']; SCN = os.environ.get('SCN', 'bigapp'); MAXS = int(os.environ.get('MAXS', '2400'))
APK = os.environ['APK']; PKG = 'net.wardyat.dalleni'; OUT = os.environ.get('OUT', 'out'); os.makedirs(OUT, exist_ok=True)

def sh(*a, t=90):
    return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=t).stdout

def cdp_pages():
    pid = sh('shell', 'pidof', PKG).strip().split(' ')[0]
    socks = re.findall(r'@(webview_devtools_remote_\d+)', sh('shell', 'cat', '/proc/net/unix'))
    pick = [s for s in socks if pid and s.endswith('_' + pid)] or socks
    if not pick: return None
    subprocess.run(['adb', 'forward', 'tcp:9222', 'localabstract:' + pick[-1]], capture_output=True)
    with urllib.request.urlopen('http://localhost:9222/json', timeout=5) as r:
        return [p for p in json.load(r) if p.get('type') == 'page']

def cdp(method, params=None, timeout=15):
    pages = cdp_pages()
    if not pages: return None
    ws = websocket.create_connection(pages[0]['webSocketDebuggerUrl'], timeout=timeout, suppress_origin=True)
    try:
        ws.send(json.dumps({'id': 1, 'method': method, 'params': params or {}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1: return m.get('result')
    finally:
        ws.close()

def ev(expr):
    r = cdp('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    return (r or {}).get('result', {}).get('value')

res = {'scn': SCN, 'timeline': []}
print(sh('install', '-r', '-g', APK)[:200])
sh('shell', 'pm', 'clear', PKG)
sh('shell', 'am', 'start', '-n', PKG + '/.MainActivity')
t0 = time.time()
while time.time() - t0 < 120 and not cdp_pages(): time.sleep(3)
res['webview_up'] = bool(cdp_pages()); print('webview', res['webview_up'], flush=True)
time.sleep(8)
cdp('Page.navigate', {'url': LAB}); time.sleep(20)
res['page_ok'] = bool(ev("!!document.getElementById('cap')")); print('page_ok', res['page_ok'], flush=True)
segs = []
def start_rec(i):
    p = f'/sdcard/seg{i}.mp4'; segs.append(p)
    return subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '170', '--bit-rate', '2500000', p])
rec = start_rec(0); recstart = time.time(); nseg = 0
ev("window.confirm=function(){return true};run(%s)" % json.dumps(SCN))
t1 = time.time(); last = None; lastchg = time.time(); i = 0
while time.time() - t1 < MAXS:
    time.sleep(20); i += 1
    if time.time() - recstart > 168:
        rec.wait(); nseg += 1; rec = start_rec(nseg); recstart = time.time()
    try:
        st = json.loads(ev("var c=document.getElementById('cap');JSON.stringify({n:(typeof N!=='undefined'?N:null),cap:c?c.textContent.slice(0,140):null})") or '{}')
    except Exception as e:
        st = {'error': repr(e)[:160]}
    st['t'] = round(time.time() - t1); res['timeline'].append(st); print(json.dumps(st, ensure_ascii=False), flush=True)
    key = (st.get('n'), st.get('cap'))
    if key != last: last = key; lastchg = time.time()
    if i % 3 == 0:
        subprocess.run(f'adb exec-out screencap -p > {OUT}/t{i:03d}.png', shell=True)
    c = st.get('cap') or ''
    if 'انتهى السيناريو' in c or 'توقف عند' in c: break
    if time.time() - lastchg > 300: res['frozen_for_s'] = round(time.time() - lastchg); break
subprocess.run(f'adb exec-out screencap -p > {OUT}/final.png', shell=True)
try: rec.wait(timeout=180)
except Exception: pass
for j, p in enumerate(segs):
    subprocess.run(['adb', 'pull', p, f'{OUT}/seg{j}.mp4'], capture_output=True)
res['result'] = 'PASS' if any('انتهى السيناريو' in (s.get('cap') or '') for s in res['timeline']) else 'FAIL'
json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
print('RESULT', res['result'], flush=True)
