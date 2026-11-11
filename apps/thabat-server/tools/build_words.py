#!/usr/bin/env python3
"""نص كلمات المصحف كاملاً (مطبَّعاً للمقارنة) لميزة الاستماع في التلاوة: site/data/words.json
المفتاح 's:a' ← قائمة الكلمات بترتيب position نفسه الذي في data/pages/p<N>.json (w[1]-1). المصدر quran.com (كما build_pages.py)."""
import json, os, re, time, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Q = 'https://api.quran.com/api/v4'
def get(u):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'curl/8.5'}), timeout=40).read()
        except Exception: time.sleep(1 + i)
    raise SystemExit('failed ' + u)
def norm(s):   # كما norm() في common.js
    s = re.sub('[ً-ٰۖ-ۭـ]', '', s)
    s = re.sub('[أإآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub(r'\s+', ' ', re.sub('[^ء-غف-ي\\s]', ' ', s)).strip()
out = {}
for ch in range(1, 115):
    pg = 1
    while pg:
        d = json.loads(get(f'{Q}/verses/by_chapter/{ch}?words=true&word_fields=text_uthmani,position&per_page=50&page={pg}'))
        for v in d['verses']:
            ws = [w for w in v['words'] if w['char_type_name'] == 'word']
            out[v['verse_key']] = [norm(w['text_uthmani']).replace(' ', '') or '_' for w in sorted(ws, key=lambda w: w['position'])]
        pg = d['pagination']['next_page']
    print(ch, len(out), flush=True)
json.dump(out, open(ROOT + '/site/data/words.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('done', len(out))
