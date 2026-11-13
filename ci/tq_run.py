#!/usr/bin/env python3
"""يعمل داخل المحاكي: يفتح انطلاقة (الإحماء)، ويحقن صوت كل كلمة تظهر (صحيحة/مغلوطة/صمت حسب الخطة) ويسجّل ما قبله التطبيق."""
import json, subprocess, sys, time, threading, re, random, signal, os
man = json.load(open('ci/tq/manifest.json')); words = list(man)
PLAN = {0: 'ok', 1: 'ok', 2: 'ok', 3: 'wrong', 4: 'silence', 5: 'ok', 6: 'ok', 7: 'ok'}
ev, led = [], []
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def inject(w): subprocess.run(['python3', 'ci/inject.py', man[w], '0'], capture_output=True)
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', 'net.wardyat.thabat'); sh('adb', 'shell', 'am', 'start', '-n', 'net.wardyat.thabat/.MainActivity')
p = subprocess.Popen(['adb', 'logcat', '-v', 'time', 'chromium:I', 'Capacitor/Console:I', '*:S'], stdout=subprocess.PIPE, text=True, errors='ignore')
seen = {}; n = 0; t0 = time.time(); cur = None; advs = 0
def dump():
    json.dump({'events': ev, 'plan': led}, open('ci/out/tq_events.json', 'w'), ensure_ascii=False)
def onalarm(*a):
    dump(); print('TIMEOUT', 'ADV', advs, 'WARMS', n, flush=True); os._exit(0)
signal.signal(signal.SIGALRM, onalarm); signal.alarm(520)
def act(i, w, k):
    kind = PLAN.get(k, 'ok'); time.sleep(2.0)
    if w not in man: led.append({'k': k, 'i': i, 'w': w, 'plan': 'nowav'}); return   # كلمة بلا تسجيل صوتي: لا نحقن شيئاً (لا تُحسب)
    if kind == 'ok': led.append({'k': k, 'i': i, 'w': w, 'plan': 'ok', 't': round(time.time() - t0, 1)}); inject(w)
    elif kind == 'wrong':
        o = random.choice([x for x in words if x != w]); led.append({'k': k, 'i': i, 'w': w, 'plan': 'wrong', 'said': o, 't': round(time.time() - t0, 1)}); inject(o); time.sleep(2.5); inject(random.choice([x for x in words if x not in (w, o)]))
    else: led.append({'k': k, 'i': i, 'w': w, 'plan': 'silence', 't': round(time.time() - t0, 1)})
for line in p.stdout:
    m = re.search(r'TQLOG (\{.*\})', line)
    if m:
        try: e = json.loads(m.group(1))
        except Exception: continue
        e['t'] = round(time.time() - t0, 1); ev.append(e); print(e, flush=True); dump()
        if e['k'] == 'warm':
            if e['i'] not in seen: seen[e['i']] = len(seen)
            threading.Thread(target=act, args=(e['i'], e['w'], seen[e['i']]), daemon=True).start(); n += 1
        if e['k'] == 'adv': advs += 1
    if advs >= 8 or time.time() - t0 > 330: break
time.sleep(3); p.kill()
json.dump({'events': ev, 'plan': led}, open('ci/out/tq_events.json', 'w'), ensure_ascii=False)
print('ADV', advs, 'WARMS', n)
sh('adb', 'exec-out', 'screencap', '-p')
