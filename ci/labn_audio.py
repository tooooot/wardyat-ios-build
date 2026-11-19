#!/usr/bin/env python3
"""يجهّز صوت قطع انطلاقة (من خادم الإنتاج المفتوح /audio) كـ wav 16k لحقنها كصوت قارئ. الاستعمال: labn_audio.py <out>"""
import json, os, subprocess, sys, urllib.request
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
C = json.load(open('apps/talaqa-server/site/content.json')); man = {}
for t in C['kids'].values():
    for it in t:
        mp3 = f"{out}/{it['id']}.mp3"
        try: urllib.request.urlretrieve(f"https://talaqa.wardyat.net/audio/{it['id']}.mp3?v=2", mp3)
        except Exception as e: print('skip', it['id'], e); continue
        wav = f"{out}/{it['id']}.wav"
        subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', mp3, '-ar', '16000', '-ac', '1', '-af', 'apad=pad_dur=1.0', '-c:a', 'pcm_s16le', wav]); man[it['id']] = wav
json.dump(man, open(f'{out}/manifest.json', 'w')); print(len(man), 'قطعة')
