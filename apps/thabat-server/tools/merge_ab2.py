#!/usr/bin/env python3
"""يدمج نتائج محاذاة everyayah (GitHub) في الموقع: site/audio-ab2/<key>.mp3 وsite/data/plan_ab2.json ({key:{ab2:1,df,fs}}).
الاستعمال: python3 tools/merge_ab2.py /tmp/ea_out   (فيه ea_shard_*.json وab2/*.mp3)"""
import glob, json, os, shutil, sys
SRC = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DST = f'{ROOT}/site/audio-ab2'; os.makedirs(DST, exist_ok=True)
plan, bad = {}, []
for f in sorted(glob.glob(f'{SRC}/ea_shard_*.json')):
    for k, v in json.load(open(f)).items():
        mp3 = f'{SRC}/ab2/{k}.mp3'
        if v.get('used') != 'w' or not os.path.exists(mp3): bad.append((k, v.get('why'))); continue
        fs = v['fs']; ok = all(fs[i][1] < fs[i][2] and (i == 0 or fs[i][1] >= fs[i - 1][1]) for i in range(len(fs)))
        if not ok: bad.append((k, 'order')); continue
        plan[k] = {'ab2': 1, 'df': v['df'], 'fs': fs}; shutil.copyfile(mp3, f'{DST}/{k}.mp3')
json.dump(plan, open(f'{ROOT}/site/data/plan_ab2.json', 'w'), separators=(',', ':'))
print('ayat', len(plan), 'bad', len(bad), bad[:10], 'mb', round(sum(os.path.getsize(f'{DST}/{x}') for x in os.listdir(DST)) / 1e6))
