#!/usr/bin/env python3
"""يبني site/data/plan.json: مدة كل تلاوة (بطيئة/سريعة) + تقسيم الآيات الطويلة إلى مقاطع.
المقاطع: حدود الكلمات من توقيت الحصري (Quran Foundation)، وللتلاوة السريعة أقرب سكتة (ffmpeg silencedetect) لتقدير نسبي."""
import json, subprocess, re, urllib.request, os, sys
R = '/root/ayah-youm/site'
q = json.load(open(f'{R}/data/quran.json'))
keys = [l.strip() for l in open('/root/ayah-youm/audio_list.txt') if l.strip()]
def dur(p):   # ملفات CBR: المدة من الحجم (الحصري 128kbps، ماهر 64kbps) — أسرع بكثير من ffprobe على هذا الخادم
    return os.path.getsize(p) * 8 / (128000 if '/audio/' in p else 64000)
def silences(p, d):   # تلاوة ماهر متصلة بلا سكتات: نأخذ أخفض نقطة طاقة (RMS كل 20ms) قرب التقدير
    out = subprocess.run(['ffmpeg','-v','error','-i',p,'-ar','8000','-ac','1','-af','asetnsamples=n=160,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-','-f','null','-'],capture_output=True,text=True).stdout
    pts = re.findall(r'pts_time:([\d.]+)\s+lavfi.astats.Overall.RMS_level=(-?[\d.inf]+)', out)
    return [(float(t), -120.0 if v in ('-inf', 'inf') else float(v)) for t, v in pts]
words = {}
for s in q:
    for i, a in enumerate(s['ayahs'], 1):
        t = a['t'] if isinstance(a, dict) else a
        words[f"{s['n']:03d}{i:03d}"] = t.split(' ')
chap = {}
def seg(ch):
    if ch not in chap:
        d = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.quran.com/api/v4/chapter_recitations/12/{ch}?segments=true', headers={'User-Agent': 'curl/8.5'})))
        chap[ch] = {t['verse_key']: t for t in d['audio_file']['timestamps']}
    return chap[ch]
plan, nch, snapped, bad = {}, 0, 0, []
for k in keys:
    ds, df = dur(f'{R}/audio/{k}.mp3'), dur(f'{R}/audio-fast/{k}.mp3')
    e = {'ds': round(ds, 2), 'df': round(df, 2)}
    W = words[k]; n = len(W)
    if n > 12:
        parts = -(-n // 10)
        cuts = [round(n * i / parts) for i in range(parts + 1)]  # حدود الكلمات
        t = seg(int(k[:3]))[f'{int(k[:3])}:{int(k[3:])}']
        base, segs = t['timestamp_from'], t['segments']
        vdur = (t['timestamp_to'] - base) / 1000
        if abs(vdur - ds) > 1.5: bad.append((k, vdur, ds))
        if len(segs) != n: bad.append((k, 'segs', len(segs), 'words', n))
        starts = {s[0]: max(0, (s[1] - base) / 1000) for s in segs}
        ends = {s[0]: (s[2] - base) / 1000 for s in segs}
        sil = silences(f'{R}/audio-fast/{k}.mp3', df)
        letters = [len(re.sub(r'[^ء-ي]', '', w)) or 1 for w in W]
        tot = sum(letters)
        chunks = []
        for c in range(parts):
            w0, w1 = cuts[c], cuts[c+1]
            s_slow = 0.0 if c == 0 else starts[w0+1] - 0.05
            e_slow = ds if c == parts-1 else ends[w1] + 0.15
            def fastcut(w):
                est = df * sum(letters[:w]) / tot
                near = [(r, t) for t, r in sil if abs(t - est) <= min(1.2, 0.12 * df)]
                if near:
                    global snapped; snapped += 1; return min(near)[1]
                return est
            s_fast = 0.0 if c == 0 else fastcut(w0)
            e_fast = df if c == parts-1 else fastcut(w1)
            chunks.append([w0, w1, round(max(s_slow,0),2), round(min(e_slow,ds),2), round(s_fast,2), round(e_fast,2)])
        e['ch'] = chunks; nch += 1
    plan[k] = e
json.dump(plan, open(f'{R}/data/plan.json', 'w'), separators=(',', ':'))
print('ayat', len(plan), 'chunked', nch, 'snapped cuts', snapped, 'duration mismatches>1.5s', len(bad), bad[:5])
