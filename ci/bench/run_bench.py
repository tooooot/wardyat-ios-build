#!/usr/bin/env python3
"""بيئة الاختبار: يشغّل كل عنصر في corpus.json عدداً من المرات (الأولى إحماء وتُهمَل)، ويكتب ci/out/bench_<TAG>.json
مقاييس كل تشغيل: green% ، تأخر المؤشر (كلمات) ، أطول فجوة بين أحداث التفريغ (ث) ، إعادات الجلسة، الإتمام.
متغيرات: PKG ACT TAG RUNS(افتراضي 8) ITEMS(قائمة معرّفات مفصولة بفواصل)."""
import subprocess, time, os, re, json, statistics, wave
OUT = 'ci/out'; os.makedirs(OUT, exist_ok=True); A = 'ci/labn_audio'
PKG = os.environ.get('PKG', 'net.wardyat.labn'); ACT = os.environ.get('ACT', 'net.wardyat.labn/.Tilawa')
TAG = os.environ.get('TAG', 'x'); RUNS = int(os.environ.get('RUNS', '8')); ONLY = [s for s in os.environ.get('ITEMS', '').split(',') if s]
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def dur(p):
    w = wave.open(p); return w.getnframes() / w.getframerate()
def one(item, warm):
    wav = f"{A}/{item['wav']}"; total = dur(wav)
    sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', PKG)
    extra = ['--es', 'kid', 'tk1', '--es', 'sess', 'x', '--es', 'origin', 'http://10.0.2.2:4555', '--ei', 'iso', os.environ.get('ISO', '0')] if PKG.endswith('thabat') else []
    sh('adb', 'shell', 'am', 'start', '-n', ACT, '--ei', 'page', str(item['page']), *extra); time.sleep(9)
    t0 = time.time(); p = subprocess.Popen(['python3', 'ci/inject.py', wav, '1'], stdout=subprocess.DEVNULL)
    while time.time() - t0 < total + 12:
        time.sleep(4)
        if 'tilawa done' in sh('adb', 'logcat', '-d', '-s', 'LABN:D'): break
    p.terminate()
    log = sh('adb', 'logcat', '-d', '-v', 'epoch', '-s', 'LABN:D')
    open(f"{OUT}/benchlog_{TAG}_{item['id']}_{'w' if warm else 'r'}{item.get('_i',0)}.txt", 'w').write(log)
    ev = [(float(m[1]) - t0, int(m[2]), int(m[3]), int(m[4])) for m in re.finditer(r'(\d+\.\d+)\s+\d+\s+\d+ D LABN\s*: tilawa cur=(\d+)/(\d+) G(\d+)Y\d+R\d+', log)]
    r = {'item': item['id'], 'warmup': warm, 'events': len(ev), 'done': 'tilawa done' in log, 'stall_restarts': log.count('stall-restart'), 'dur': round(total, 1)}
    if ev:
        gaps = [b[0] - a[0] for a, b in zip(ev, ev[1:])]
        n = ev[-1][2]
        r.update(green=round(100 * ev[-1][3] / max(1, n), 1), cur_end=ev[-1][1], n=n, max_gap=round(max(gaps), 1) if gaps else 0)
    return r
corpus = json.load(open('ci/bench/corpus.json'))['items']
res = []
for it in corpus:
    if ONLY and it['id'] not in ONLY: continue
    if not os.path.exists(f"{A}/{it['wav']}"): print('تخطي (لا ملف):', it['id']); continue
    for i in range(RUNS + 1):
        it['_i'] = i; r = one(it, i == 0); r['run'] = i; res.append(r); print(json.dumps(r, ensure_ascii=False), flush=True)
json.dump(res, open(f'{OUT}/bench_{TAG}.json', 'w'), ensure_ascii=False, indent=1)
