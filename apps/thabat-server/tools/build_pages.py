#!/usr/bin/env python3
"""يبني بيانات صفحات مصحف المدينة (مجمع الملك فهد، 15 سطراً) للسور المتاحة في التطبيق:
site/data/pages/p<N>.json + site/fonts/p<N>.woff2 + site/data/loc.json (موضع كل آية).
المصدر: Quran Foundation API (word line/page + QCF v1 glyph codes) وخطوط KFGQPC لكل صفحة."""
import json, urllib.request, os, sys, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
Q = 'https://api.quran.com/api/v4'
def get(u):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'curl/8.5'}), timeout=40).read()
        except Exception as e:
            time.sleep(1 + i)
    raise SystemExit('failed ' + u)
mine = list(range(1, 115)) if os.environ.get('ALL') else [s['n'] for s in json.load(open(ROOT + '/site/data/quran.json'))]   # ALL=1: المصحف كاملاً (للتلاوة)
chs = {c['id']: c for c in json.loads(get(Q + '/chapters?language=ar'))['chapters']}
pages = sorted({p for n in mine for p in range(chs[n]['pages'][0], chs[n]['pages'][1] + 1)})
print('pages:', pages)
loc = {}
allv = []   # المرحلة 1: كل الآيات؛ كلمات الآية التي تكمل على صفحة تالية تُوزَّع على صفحتها الحقيقية
for p in pages:
    pg = 1; got = []
    while pg:   # تقسيم صغير: الواجهة تُسقط آيات إن كبر الرد
        d = json.loads(get(f'{Q}/verses/by_page/{p}?words=true&word_fields=code_v1,line_number,page_number&per_page=5&page={pg}&fields=verse_key'))
        got += d['verses']; pg = d['pagination']['next_page']
    assert len({v['verse_key'] for v in got}) == len(got), (p, 'verse repeated')
    allv += got
bypage = {p: {} for p in pages}; starts = {p: [] for p in pages}
for v in allv:
    s_, a_ = v['verse_key'].split(':'); key = '%03d%03d' % (int(s_), int(a_))
    for w in v['words']:
        p = w['page_number']
        if p not in bypage: continue
        L = w['line_number']
        bypage[p].setdefault(L, []).append([v['verse_key'], w['position'], w['code_v1'], 1 if w['char_type_name'] == 'end' else 0])
        if w['position'] == 1 and a_ == '1': starts[p].append((int(s_), L))
        e = loc.setdefault(key, {}).setdefault(p, [99, 0]); e[0] = min(e[0], L); e[1] = max(e[1], L)
# عنوان السورة والبسملة يسبقان الآية الأولى بسطرين؛ وقد يقعان في أسفل الصفحة السابقة (مثل عبس: العنوان في آخر ص 584)
hdr = {p: {'banners': [], 'bism': []} for p in pages}
for p in pages:
    for ch, L in starts[p]:
        slots = [('banners', L - 1)] if ch in (1, 9) else [('banners', L - 2), ('bism', L - 1)]
        for kind, pos in slots:
            tp, tl = (p, pos) if pos >= 1 else (p - 1, 15 + pos)
            if tp not in hdr: continue
            hdr[tp][kind].append({'line': tl, 'ch': ch, 'name': chs[ch]['name_arabic']} if kind == 'banners' else tl)
for p in pages:
    lines = bypage[p]
    banners = hdr[p]['banners']; bism = hdr[p]['bism']
    for n in [b['line'] for b in banners] + bism: assert n not in lines, ('line clash', p, n)
    for L in lines: lines[L].sort(key=lambda w: (int(w[0].split(':')[0]), int(w[0].split(':')[1]), w[1]))
    covered = set(lines) | {b['line'] for b in banners} | set(bism)
    top = max(covered)
    assert covered == set(range(1, top + 1)), ('missing lines', p, sorted(set(range(1, top + 1)) - covered))
    assert top == (8 if p == 1 else 15 if p > 2 else top), ('unexpected line count', p, top)
    json.dump({'p': p, 'last': top, 'lines': {str(k): v for k, v in sorted(lines.items())}, 'banners': banners, 'bism': bism},
              open(f'{ROOT}/site/data/pages/p{p}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    f = f'{ROOT}/site/fonts/p{p}.woff2'
    if not os.path.exists(f): open(f, 'wb').write(get(f'https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p{p}.woff2'))
    print('page', p, 'lines', len(lines), 'top', top, 'banners', [b['ch'] for b in banners])
out = {k: [[p, v[0], v[1]] for p, v in sorted(segs.items())] for k, segs in loc.items()}
json.dump(out, open(ROOT + '/site/data/loc.json', 'w'), separators=(',', ':'))
mine_keys = [k for k in out if int(k[:3]) in mine]
print('ayat located:', len(mine_keys), 'multi-page:', [k for k in mine_keys if len(out[k]) > 1])
