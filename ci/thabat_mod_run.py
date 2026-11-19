#!/usr/bin/env python3
"""يقود وحدة انطلاقة الأصلية على المحاكي: يمرّر الدورة كاملة (تحديد مستوى ثم تمرين عادي) ويحقن صوت القطعة في الميكروفون."""
import json, re, subprocess, sys, time, xml.etree.ElementTree as ET, os
OUT = 'ci/out'; os.makedirs(OUT, exist_ok=True)
C = json.load(open('apps/talaqa-server/site/content.json')); ITEMS = [i for t in C['kids'].values() for i in t]
WAV = json.load(open('ci/labn_audio/manifest.json'))
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def dump():
    sh('adb', 'shell', 'uiautomator', 'dump', '/sdcard/u.xml'); x = sh('adb', 'exec-out', 'cat', '/sdcard/u.xml'); global NDUMP; NDUMP = globals().get('NDUMP', 0) + 1
    if NDUMP in (4, 8, 12): open(f'{OUT}/ui{NDUMP}.xml', 'w').write(x)
    try: root = ET.fromstring(x[x.index('<'):])
    except Exception: return []
    out = []
    for n in root.iter('node'):
        t = n.get('text') or ''
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
        if t and m: out.append((t, tuple(map(int, m.groups()))))
    return out
def tap(b): sh('adb', 'shell', 'input', 'tap', str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2))
def shot(name): open(f'{OUT}/{name}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def find(nodes, text): return next((b for t, b in nodes if t.strip() == text), None)
def norm(s): return ' '.join(s.split())
def item_of(nodes):
    for t, b in sorted(nodes, key=lambda n: -len(n[0])):
        w = norm(t).split()
        if len(w) < 4: continue
        for it in ITEMS:
            if norm(it['x']).split()[:5] == w[:5]: return it
    return None
log = []; t0 = time.time()
def ev(k, **kw): e = {'t': round(time.time() - t0, 1), 'k': k, **kw}; log.append(e); print(e, flush=True); json.dump(log, open(f'{OUT}/labn_events.json', 'w'), ensure_ascii=False)
KID = open('ci/kid.txt').read().strip(); BASE = 'http://10.0.2.2:3000'
import hmac, hashlib, base64
def b64u(b): return base64.urlsafe_b64encode(b).decode().rstrip('=')
pl = b64u(json.dumps({'k': 'tk1', 'n': 'اختبار', 'a': 9, 'h': 'read', 'e': int(time.time() * 1000) + 900000, 'lv': 2}, ensure_ascii=False).encode())
TOK = pl + '.' + b64u(hmac.new(b't', pl.encode(), hashlib.sha256).digest())
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', 'net.wardyat.thabat')
print(sh('adb', 'shell', 'am', 'start', '-n', 'net.wardyat.thabat/net.wardyat.labn.Home', '--es', 'tok', BASE + '/?t=' + TOK), flush=True)
time.sleep(4)
injected = {}; reads = 0; results = 0; stage_since = time.time(); last = ''; shots = 0; quizzes = 0
READ_LABELS = ('اقْرَأِ الْقِطْعَةَ بِصَوْتٍ عَالٍ', 'مَرَّةٌ أُخْرَى! حَاوِلْ أَنْ تَكُونَ أَسْرَعَ وَأَدَقّ')
while time.time() - t0 < 900 and results < 2:
    nodes = dump(); texts = [t.strip() for t, _ in nodes]; key = '|'.join(texts)[:120]
    if key != last: last = key; stage_since = time.time(); shots += 1; shot(f's{shots:02d}'); ev('screen', texts=[t[:40] for t in texts[:8]])
    # أي ضغط يحتاجه الشاشة الحالية
    if find(nodes, 'اختبار'): tap(find(nodes, 'اختبار')); ev('tap', what='kid'); time.sleep(2); continue
    if any(t.startswith('اقْرَأِ') or t.startswith('مَرَّةٌ أُخْرَى') or ('مِنْ ثَلَاثٍ' in t) for t in texts) and find(nodes, 'انْتَهَيْت'):
        it = item_of(nodes); key2 = (it['id'] if it else '?', reads_idx := len([1 for e in log if e['k'] == 'readscreen']))
        if not injected.get(('cur', last)):
            injected[('cur', last)] = 1; ev('readscreen', item=it['id'] if it else None)
            if it and it['id'] in WAV:
                use = it['id']
                time.sleep(3); subprocess.Popen(['python3', 'ci/inject.py', WAV[use], '0']); ev('inject', item=use)
                if not injected.get('tapdone'):
                    injected['tapdone'] = 1
                    big = max(nodes, key=lambda n: len(n[0]))[1]
                    time.sleep(7); sh('adb', 'shell', 'input', 'tap', str(big[2] - 90), str(big[1] + 70)); ev('tap', what='first-word'); time.sleep(0.35); shot('sheet-a'); time.sleep(0.25); shot('sheet-b'); time.sleep(2.5); shot('after-tap')
        if time.time() - stage_since > 100: tap(find(nodes, 'انْتَهَيْت')); ev('tap', what='finish-timeout'); time.sleep(2)
        time.sleep(2); continue
    if find(nodes, 'هَيَّا') and any('قِرَاءَتُكَ الْأُولَى' in t for t in texts): shot('flash'); tap(find(nodes, 'هَيَّا')); ev('tap', what='flash-next'); time.sleep(2); continue
    if find(nodes, 'هَيَّا') and any('قِطْعَةٌ أُخْرَى' in t for t in texts): tap(find(nodes, 'هَيَّا')); ev('tap', what='placement-next'); time.sleep(2); continue
    if find(nodes, 'هَيَّا نَبْدَأ'): shot('level'); ev('level', texts=[t for t in texts if 'مُسْتَوَاكَ' in t]); tap(find(nodes, 'هَيَّا نَبْدَأ')); time.sleep(2); continue
    q = [b for t, b in nodes if t.startswith('مَا ') or t.endswith('؟')]
    if q and not find(nodes, 'ابْدَأ'):
        opts = [(t, b) for t, b in nodes if not (t.startswith('مَا ') or t.endswith('؟')) and b[1] > min(x[1][3] for x in nodes if x[0].endswith('؟') or x[0].startswith('مَا '))]
        if opts: quizzes += 1; tap(opts[0][1]); ev('quiz', n=quizzes); time.sleep(2.5); continue
    if find(nodes, 'الْعَوْدَةُ إِلَى ثَبَات'):
        results += 1; time.sleep(1.5); shot(f'result{results}'); ev('result', texts=[t for t in texts][:10]); tap(find(nodes, 'الْعَوْدَةُ إِلَى ثَبَات')); time.sleep(3); top = sh('adb', 'shell', 'dumpsys', 'activity', 'activities'); ev('after-return', top=[l.strip()[:100] for l in top.splitlines() if 'topResumedActivity' in l or 'ResumedActivity' in l][:2]); shot(f'ret{results}'); break
    if find(nodes, 'ابْدَأ') or find(nodes, 'قِطْعَةٌ إِضَافِيَّة'): tap(find(nodes, 'ابْدَأ') or find(nodes, 'قِطْعَةٌ إِضَافِيَّة')); ev('tap', what='start'); time.sleep(2.5); continue
    time.sleep(1.5)
ev('done', results=results)
open(f'{OUT}/logcat.txt', 'w').write(sh('adb', 'logcat', '-d'))
open(f'{OUT}/labn_log.txt', 'w').write(sh('adb', 'logcat', '-d', '-s', 'LABN:D', 'AndroidRuntime:E'))
