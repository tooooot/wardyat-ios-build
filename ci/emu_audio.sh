#!/bin/bash
# يجهّز تلاوة الصفحة: يجلب صوت الآيات من السيرفر ويدمجها (عادية + أسرع بـ1.3) بصيغة 16 كيلوهرتز
set -e; mkdir -p ci/out ci/a; P=${1:-56}
# صفحة 56 = آل عمران 46–52 (الصفحة المختبَرة)؛ غيرها يُمرَّر قائمة آيات عبر AYAHS
AY=${AYAHS:-"003046 003047 003048 003049 003050 003051 003052"}
: > ci/a/list.txt
ffmpeg -loglevel error -f lavfi -i anullsrc=r=16000:cl=mono -t 0.3 -c:a pcm_s16le ci/a/gap.wav
for a in $AY; do
  curl -sf -o ci/a/$a.mp3 https://thabat.wardyat.net/audio-ab2/$a.mp3
  ffmpeg -loglevel error -y -i ci/a/$a.mp3 -ar 16000 -ac 1 -c:a pcm_s16le ci/a/$a.wav
  echo "file '$a.wav'" >> ci/a/list.txt; echo "file 'gap.wav'" >> ci/a/list.txt
done
ffmpeg -loglevel error -y -f concat -safe 0 -i ci/a/list.txt -c:a pcm_s16le ci/speech_normal.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=1.3" ci/speech_fast.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=1.6" ci/speech_fast16.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=2.0" ci/speech_fast20.wav
ls -la ci/*.wav

# تلاوة بها أخطاء متعمَّدة: (1) حذف مقطع من الآية 48 (كلمات متروكة) (2) استبدال مقطع في الآية 50 بمقطع من آية أخرى (كلمات مغلوطة)
curl -sf -o ci/a/plan.json https://thabat.wardyat.net/data/plan_ab2.json
python3 - <<'PY'
import json, subprocess
P = json.load(open('ci/a/plan.json'))
def seg(k, i): return [x for x in P[k]['fs'] if x[0] == i][0]
def cut(src, a, b, out): subprocess.check_call(['ffmpeg','-loglevel','error','-y','-i',src,'-ss',str(a),'-to',str(b),'-ar','16000','-ac','1','-c:a','pcm_s16le',out])
ay = "003046 003047 003048 003049 003050 003051 003052".split(); L = []
for k in ay:
    w = f'ci/a/{k}.wav'
    if k == '003048':     # حذف المقطع 2
        s = seg(k, 2); cut(w, 0, s[1], 'ci/a/p1.wav'); cut(w, s[2], P[k]['df'], 'ci/a/p2.wav'); L += ['p1.wav', 'p2.wav']
    elif k == '003050':   # استبدال المقطع 1 بمقطع من الآية 46
        s = seg(k, 1); o = seg('003046', 1); cut(w, 0, s[1], 'ci/a/q1.wav'); cut('ci/a/003046.wav', o[1], o[2], 'ci/a/q2.wav'); cut(w, s[2], P[k]['df'], 'ci/a/q3.wav'); L += ['q1.wav', 'q2.wav', 'q3.wav']
    else: L.append(f'{k}.wav')
    L.append('gap.wav')
open('ci/a/list_err.txt', 'w').write(''.join(f"file '{x}'\n" for x in L))
PY
ffmpeg -loglevel error -y -f concat -safe 0 -i ci/a/list_err.txt -c:a pcm_s16le ci/speech_err.wav
ls -la ci/speech_err.wav
