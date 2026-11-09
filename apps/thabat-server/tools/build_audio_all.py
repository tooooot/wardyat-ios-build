#!/usr/bin/env python3
"""التلاوة السريعة لباقي المصحف (للتصحيح باللمس): تلاوة عبد الباسط مرتّل تُقصّ آية آية من ملف السورة بتوقيت Quran Foundation.
الاستعمال: CHAPTERS=2,3,5-9 python3 tools/build_audio_all.py  ← out/audio-ab/<key>.mp3 وout/plan_fs_<id>.json  (يعمل على GitHub لا على السيرفر)"""
import json, os, subprocess, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out'); AD = os.path.join(OUT, 'audio-ab'); os.makedirs(AD, exist_ok=True)
RID = int(os.environ.get('RECITER', '2'))
def chapters(spec):
    out = []
    for part in spec.split(','):
        part = part.strip()
        if '-' in part: a, b = part.split('-'); out += list(range(int(a), int(b) + 1))
        elif part: out.append(int(part))
    return out
def get(u, binary=False):
    last = None
    for _ in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'curl/8.5'}), timeout=300) as r: return r.read() if binary else json.loads(r.read())
        except Exception as e: last = e
    raise SystemExit(f'failed {u}: {last}')
plan, bad = {}, []
CH = chapters(os.environ.get('CHAPTERS', ''))
for ch in CH:
    j = get(f'https://api.quran.com/api/v4/chapter_recitations/{RID}/{ch}?segments=true')['audio_file']
    mp3 = f'/tmp/ab_{ch}.mp3'; open(mp3, 'wb').write(get(j['audio_url'], True))
    for t in j['timestamps']:
        i = int(t['verse_key'].split(':')[1]); k = f'{ch:03d}{i:03d}'; segs = [x for x in t['segments'] if len(x) >= 3]   # بعض الآيات فيها عناصر ناقصة [كلمة، زمن]
        if not segs: bad.append((k, 'no segments')); continue
        start = max(0, min(t['timestamp_from'], segs[0][1]) / 1000); end = t['timestamp_to'] / 1000
        out = f'{AD}/{k}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.3f}', '-to', f'{end:.3f}', '-i', mp3, '-ac', '1', '-ar', '24000', '-b:a', '64k', out], check=True)
        fs = [[x[0] - 1, round(max(0, x[1] / 1000 - start), 2), round(x[2] / 1000 - start, 2)] for x in segs]
        last = {x[0]: n for n, x in enumerate(fs)}   # كلمة يكرّرها القارئ: تبقى القراءة الأخيرة
        fs = [x for n, x in enumerate(fs) if last[x[0]] == n]
        plan[k] = {'df': round(os.path.getsize(out) * 8 / 64000, 2), 'fs': fs}
    os.remove(mp3); print('chapter', ch, len(plan), flush=True)
json.dump(plan, open(f"{OUT}/plan_fs_{os.environ.get('GROUP', 'x')}.json", 'w'), separators=(',', ':'))
print('ayat', len(plan), 'bad', bad[:10], 'bytes', sum(os.path.getsize(f'{AD}/{f}') for f in os.listdir(AD)))
