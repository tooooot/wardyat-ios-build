#!/usr/bin/env python3
"""يجهّز صوت قطع انطلاقة (من خادم الإنتاج المفتوح /audio) كـ wav 16k لحقنها كصوت قارئ. الاستعمال: labn_audio.py <out>"""
import json, os, subprocess, sys, urllib.request
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
C = json.load(open('apps/talaqa-server/site/content.json')); man = {}
for t in C['kids'].values():
    for it in t:
        mp3 = f"{out}/{it['id']}.mp3"
        try:
            rq = urllib.request.Request(f"https://talaqa.wardyat.net/audio/{it['id']}.mp3?v=2", headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) labn-test'})
            open(mp3, 'wb').write(urllib.request.urlopen(rq, timeout=30).read())
        except Exception as e: print('skip', it['id'], e); continue
        wav = f"{out}/{it['id']}.wav"
        subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', mp3, '-ar', '16000', '-ac', '1', '-af', 'apad=pad_dur=1.0', '-c:a', 'pcm_s16le', wav]); man[it['id']] = wav
json.dump(man, open(f'{out}/manifest.json', 'w')); print(len(man), 'قطعة')

# قراءة فيها أخطاء: كلمات 7-9 من a07 تُستبدل بصوت قطعة أخرى
try:
    subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{out}/a07.wav', '-i', f'{out}/a08.wav', '-filter_complex',
        '[0]atrim=0:3.97,asetpts=PTS-STARTPTS[a];[1]atrim=0:1.9,asetpts=PTS-STARTPTS[b];[0]atrim=5.83,asetpts=PTS-STARTPTS[c];[a][b][c]concat=n=3:v=0:a=1', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', f'{out}/a07_err.wav'])
    man['a07_err'] = f'{out}/a07_err.wav'; json.dump(man, open(f'{out}/manifest.json', 'w')); print('err ok')
except Exception as e: print('err wav fail', e)

# صفحة 604 (الإخلاص والفلق والناس) بصوت الشيخ آية آية لاختبار التلاوة
try:
    pg = json.load(open('apps/thabat-server/site/data/pages/p604.json')); keys = []
    for L in sorted(pg['lines'], key=int):
        for w in pg['lines'][L]:
            if w[0] not in keys: keys.append(w[0])
    lst = open(f'{out}/t604.txt', 'w')
    for k in keys:
        a, b = k.split(':'); ay = f'{int(a):03d}{int(b):03d}'; mp3 = f'{out}/ab2_{ay}.mp3'
        rq = urllib.request.Request(f'https://thabat.wardyat.net/audio-ab2/{ay}.mp3', headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) labn-test'})
        open(mp3, 'wb').write(urllib.request.urlopen(rq, timeout=30).read())
        wav = f'{out}/ab2_{ay}.wav'; subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', mp3, '-ar', '16000', '-ac', '1', '-af', 'apad=pad_dur=0.5', '-c:a', 'pcm_s16le', wav]); lst.write(f"file 'ab2_{ay}.wav'\n")
    lst.close(); subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{out}/t604.txt', '-c', 'copy', f'{out}/t604.wav']); print('t604 ok', len(keys), 'ayat')
except Exception as e: print('t604 fail', e)

sys.exit(0 if man else 1)
