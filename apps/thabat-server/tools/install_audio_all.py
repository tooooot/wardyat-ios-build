#!/usr/bin/env python3
"""يضع نتائج قصّ الصوت (من /tmp/audio_all/audio-g*/) في الموقع: site/audio-ab/<key>.mp3 (بالنقل لا النسخ) وsite/data/plan_all.json (توقيت السريع فقط).
لا يمسّ الآيات الأصلية (601) ولا plan.json."""
import glob, json, os, shutil
R = '/root/ayah-youm/site'; AB = f'{R}/audio-ab'
orig = set(json.load(open(f'{R}/data/plan.json')))
plan = {}
try: plan = json.load(open(f'{R}/data/plan_all.json'))
except Exception: pass
moved = 0
for g in sorted(glob.glob('/tmp/audio_all/audio-g*')):
    for f in glob.glob(f'{g}/plan_fs_*.json'): plan.update(json.load(open(f)))
    for mp3 in glob.glob(f'{g}/audio-ab/*.mp3'):
        k = os.path.basename(mp3)[:-4]
        if k in orig: os.remove(mp3); continue
        shutil.move(mp3, f'{AB}/{k}.mp3'); moved += 1
    shutil.rmtree(g, ignore_errors=True)
plan = {k: v for k, v in plan.items() if k not in orig}
json.dump(plan, open(f'{R}/data/plan_all.json', 'w'), separators=(',', ':'))
print('moved', moved, 'plan_all', len(plan), 'ab files', len(os.listdir(AB)))
