#!/usr/bin/env python3
"""قياس بالأرقام: يحقن قراءة معروفة التوقيت (الشيخ آية آية، صفحة 604) ويقارن زمن مرور المؤشر بزمن نطق كل كلمة.
المخرجات: ci/out/truth.txt (تأخر المؤشر بالثواني/بالكلمات، نسبة الخضراء/المشكوك/الأحمر، زمن الإتمام)."""
import subprocess, time, os, re, json, wave, statistics
OUT = 'ci/out'; os.makedirs(OUT, exist_ok=True); A = 'ci/labn_audio'; D = 'apps/thabat-server/site/data'
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
# خط الزمن الحقيقي: بداية كل آية في الملف المدموج + توقيت كلماتها
pg = json.load(open(f'{D}/pages/p604.json')); plan = json.load(open(f'{D}/plan_ab2.json')); words = json.load(open(f'{D}/words.json'))
keys = []
for L in sorted(pg['lines'], key=int):
    for w in pg['lines'][L]:
        if w[0] not in keys: keys.append(w[0])
off = {}; t = 0.0
for k in keys:
    a, b = k.split(':'); ay = f'{int(a):03d}{int(b):03d}'; off[k] = (t, ay)
    w = wave.open(f'{A}/ab2_{ay}.wav'); t += w.getnframes() / w.getframerate()
total = t
tl = []   # لكل كلمة في R: (زمن بدء نطقها، زمن نهايتها)
for L in sorted(pg['lines'], key=int):
    for w in pg['lines'][L]:
        if w[3] == 1: continue
        arr = words.get(w[0]); tok = arr[w[1] - 1] if arr and w[1] - 1 < len(arr) else None
        if tok is None or tok == '_': continue
        o, ay = off[w[0]]; fs = {f[0]: f for f in plan[ay]['fs']}.get(w[1] - 1)
        if fs: tl.append((o + fs[1], o + fs[2]))
        else: tl.append((o, o))
print('كلمات الخط الزمني', len(tl), 'مدة الصوت', round(total, 1), flush=True)
PKG = os.environ.get('PKG', 'net.wardyat.thabat'); ACT = os.environ.get('ACT', 'net.wardyat.thabat/net.wardyat.labn.Tilawa')
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', PKG)
ISO = os.environ.get('ISO', '0'); TAG = os.environ.get('TAG', 'x')
extra = ['--es', 'kid', 'tk1', '--es', 'sess', 'x', '--es', 'origin', 'http://10.0.2.2:4555', '--ei', 'iso', ISO] if PKG.endswith('thabat') else []
sh('adb', 'shell', 'am', 'start', '-n', ACT, '--ei', 'page', '604', *extra); time.sleep(9)
t0 = time.time(); p = subprocess.Popen(['python3', 'ci/inject.py', f'{A}/t604.wav', '1'])
while time.time() - t0 < total + 12:
    time.sleep(5)
    if 'tilawa done' in sh('adb', 'logcat', '-d', '-s', 'LABN:D'): break
t1 = time.time()
log = sh('adb', 'logcat', '-d', '-v', 'epoch', '-s', 'LABN:D')
open(f'{OUT}/truth_log_{TAG}.txt', 'w').write(log)
ev = [(float(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4)), int(m.group(5)), int(m.group(6))) for m in re.finditer(r'(\d+\.\d+)\s+\d+\s+\d+ D LABN\s*: tilawa cur=(\d+)/(\d+) G(\d+)Y(\d+)R(\d+)', log)]
res = []
res.append(f'عدد أحداث التفريغ: {len(ev)}؛ كلمات الصفحة: {len(tl)}؛ مدة الصوت: {total:.1f}ث')
if ev:
    lag_w, lag_s = [], []
    for e in ev:
        te = e[0] - t0; c = e[1]
        spoken = sum(1 for (s0, s1) in tl if s1 <= te)      # كلمات انتهى نطقها حتى هذه اللحظة
        lag_w.append(spoken - c)
    for i in range(len(tl)):
        for e in ev:
            if e[1] > i: lag_s.append((e[0] - t0) - tl[i][1]); break
    res.append(f'تأخر المؤشر عن القارئ (كلمات): وسيط {statistics.median(lag_w):.1f}، أقصى {max(lag_w)}، أدنى {min(lag_w)}')
    if lag_s: res.append(f'تأخر مرور كل كلمة (ثوانٍ): وسيط {statistics.median(lag_s):.2f}، أقصى {max(lag_s):.2f}')
    last = ev[-1]; n = last[2]
    res.append(f'آخر حالة: مؤشر {last[1]}/{n} · أخضر {last[3]} ({100*last[3]//max(1,n)}%) · مشكوك {last[4]} · أحمر {last[5]}')
    res.append('الصحيح كله (قراءة الشيخ) ⇒ كل ما ليس أخضر خطأ تلوين')
    res.append('تقدّم المؤشر مع الزمن (ث:مؤشر): ' + ' '.join(f'{int(e[0]-t0)}:{e[1]}' for e in ev[::max(1, len(ev)//15)]))
res.append('تم الإتمام: ' + ('نعم' if 'tilawa done' in log else 'لا'))
res.append('إعادات جلسة (stall-restart): ' + str(log.count('stall-restart')))
open(f'{OUT}/truth_{TAG}.txt', 'w').write(f'== iso={ISO} ==\n' + '\n'.join(res)); print(f'== iso={ISO} ==\n' + '\n'.join(res))
