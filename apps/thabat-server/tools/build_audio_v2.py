#!/usr/bin/env python3
"""v2: التلاوة السريعة = السديس (مقاطع الآيات تُقصّ من ملف السورة بتوقيت Quran Foundation الدقيق للكلمات)،
والبطيئة = الحصري المعلّم (الملفات الحالية، وتوقيتها من QF مع تكرار المعلّم لبعض الكلمات).
يكتب site/audio-fast/*.mp3 الجديدة وsite/data/plan.json (ds, df, fs: [[كلمة, بداية, نهاية]..], ss: مثله للبطيء, ch: مقاطع الآيات الطويلة)."""
import json, os, subprocess, urllib.request, sys
R = '/root/ayah-youm/site'; CACHE = '/root/ayah-youm/data/_sudais_cache'; NEW = '/root/ayah-youm/data/_audio_fast_new'
os.makedirs(CACHE, exist_ok=True); os.makedirs(NEW, exist_ok=True)
H = {'User-Agent': 'curl/8.5'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=120).read()
q = json.load(open(f'{R}/data/quran.json'))
W = {f"{s['n']:03d}{i:03d}": a['t'].split(' ') for s in q for i, a in enumerate(s['ayahs'], 1)}
plan, bad, nch = {}, [], 0
for s in q:
    ch = s['n']
    sud = json.loads(get(f'https://api.quran.com/api/v4/chapter_recitations/3/{ch}?segments=true'))['audio_file']
    hus = json.loads(get(f'https://api.quran.com/api/v4/chapter_recitations/12/{ch}?segments=true'))['audio_file']
    mp3 = f'{CACHE}/{ch}.mp3'
    if not os.path.exists(mp3): open(mp3, 'wb').write(get(sud['audio_url']))
    H_ = {t['verse_key']: t for t in hus['timestamps']}
    for t in sud['timestamps']:
        i = int(t['verse_key'].split(':')[1]); k = f'{ch:03d}{i:03d}'; n = len(W[k])
        segs = t['segments']; start = min(t['timestamp_from'], segs[0][1]) / 1000; end = t['timestamp_to'] / 1000
        out = f'{NEW}/{k}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.3f}', '-to', f'{end:.3f}', '-i', mp3, '-ac', '1', '-ar', '24000', '-b:a', '64k', out], check=True)
        df = os.path.getsize(out) * 8 / 64000
        fs = [[x[0] - 1, round(max(0, x[1] / 1000 - start), 2), round(x[2] / 1000 - start, 2)] for x in segs]
        if len(segs) != n: bad.append((k, 'fast', len(segs), n))
        ht = H_[t['verse_key']]; hs = ht['segments']; hstart = min(ht['timestamp_from'], hs[0][1]) / 1000
        ss = [[x[0] - 1, round(max(0, x[1] / 1000 - hstart), 2), round(x[2] / 1000 - hstart, 2)] for x in hs]
        e = {'ds': round(os.path.getsize(f'{R}/audio/{k}.mp3') * 8 / 128000, 2), 'df': round(df, 2), 'fs': fs, 'ss': ss}
        if n > 12 and len(segs) == n:
            parts = -(-n // 10); cuts = [round(n * j / parts) for j in range(parts + 1)]
            st = {x[0]: x[1] for x in fs}
            e['ch'] = [[cuts[j], cuts[j + 1], round(max(0, st[cuts[j]] - .03), 2), round(df if j == parts - 1 else st[cuts[j + 1]] + .05, 2)] for j in range(parts)]
            nch += 1
        plan[k] = e
    print('chapter', ch, flush=True)
json.dump(plan, open(f'{R}/data/plan_v2.json', 'w'), separators=(',', ':'))
print('ayat', len(plan), 'chunked', nch, 'segment-count mismatches', len(bad), bad[:10])
