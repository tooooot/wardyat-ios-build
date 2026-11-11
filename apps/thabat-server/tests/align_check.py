#!/usr/bin/env python3
"""يقيس دقة توقيت الكلمات في plan (التي يعتمد عليها اللمس) بمحاذاة مستقلة: Whisper بتوقيت الكلمات على ملفات الصوت المنشورة.
يعمل على GitHub. الخرج: جدول لكل آية + قائمة الكلمات المنحرفة."""
import json, os, re, sys, urllib.request, difflib
from faster_whisper import WhisperModel
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = os.path.join(ROOT, 'site')
W = json.load(open(f'{S}/data/words.json')); PL = json.load(open(f'{S}/data/plan.json')); PA = json.load(open(f'{S}/data/plan_all.json'))
def norm(s):
    s = re.sub('[ً-ٰٟۖ-ۭـ]', '', s); s = re.sub('[أإآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub('[^ء-غف-ي]', '', s)
KEYS = os.environ.get('KEYS', '001001,001002,001003,001004,001005,001006,001007,112001,112002,112003,112004,002002,002255,018010,036001,055001,067001,078001,093001,103001,108001,002282,003002').split(',')
M = WhisperModel('small', device='cpu', compute_type='int8')
rows, bad = [], []
for k in KEYS:
    fs = (PL.get(k) or {}).get('fs') or PA[k]['fs']; src = 'plan' if k in PL else 'all'
    f = f'/tmp/{k}.mp3'; open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://thabat.wardyat.net/audio-ab/{k}.mp3', headers={'User-Agent': 'curl/8.5'}), timeout=60).read())
    segs, _ = M.transcribe(f, language='ar', word_timestamps=True, beam_size=5)
    hw = [(norm(w.word), w.start, w.end) for s in segs for w in s.words if norm(w.word)]
    ew = [norm(w) for w in W[f'{int(k[:3])}:{int(k[3:])}']]
    st = {i: a for i, _, a in [(x[0], 0, x[1]) for x in fs]}
    sm = difflib.SequenceMatcher(None, ew, [h[0] for h in hw], autojunk=False); d = []
    for a, b, n in sm.get_matching_blocks():
        for j in range(n):
            if a + j in st: d.append((a + j, round(hw[b + j][1] - st[a + j], 2)))
    # شبه مطابقة: كلمات خُطّئت إملائياً تُطابَق بالموضع النسبي داخل الكتلة غير المتطابقة
    ab = [abs(x) for _, x in d]; off = [(i, x) for i, x in d if abs(x) > .35]
    rows.append((k, src, len(ew), len(d), round(sum(ab) / len(ab), 2) if ab else None, round(sorted(ab)[len(ab) // 2], 2) if ab else None, len(off)))
    if off: bad.append((k, off[:6]))
    print('ROW', k, src, 'words', len(ew), 'matched', len(d), 'mean|d|', rows[-1][4], 'median', rows[-1][5], 'off>0.35s', len(off), flush=True)
for k, o in bad: print('OFF', k, o, flush=True)
allm = [r for r in rows if r[4] is not None]
print('SUMMARY mean of means', round(sum(r[4] for r in allm) / len(allm), 2), 'ayat with offs', sum(1 for r in rows if r[6]), '/', len(rows), flush=True)
