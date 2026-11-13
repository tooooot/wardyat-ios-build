#!/usr/bin/env python3
"""يجهّز صوت كلمات الإحماء لانطلاقة: wav 16k لكل كلمة من المستوى + manifest. الاستعمال: tq_audio.py <site> <level> <out>"""
import json, os, subprocess, sys
site, lvl, out = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
C = json.load(open(f'{site}/content.json')); X = json.load(open(f'{site}/wrd/index.json'))
man = {}
for w in C['words'][lvl]:
    if w in man or w not in X: continue
    f = f'{out}/{len(man)}.wav'
    subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{site}/wrd/{X[w][0]}.mp3', '-ar', '16000', '-ac', '1', '-af', 'apad=pad_dur=0.4', '-c:a', 'pcm_s16le', f])
    man[w] = f
json.dump(man, open(f'{out}/manifest.json', 'w'), ensure_ascii=False); print(len(man), 'كلمة')
