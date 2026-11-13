#!/usr/bin/env python3
"""يركّب تسلسلاً زمنياً ثابتاً لإحماء انطلاقة: 8 كلمات (صحيحة، صحيحة، صحيحة، مغلوطة×2، صمت، صحيحة×3) بفواصل ثابتة، ويكتب أزمنة البدء."""
import json, subprocess, sys, wave
d, out, plan_f = sys.argv[1:4]; man = json.load(open(f'{d}/manifest.json')); W = list(man)[:12]
steps = [('ok', W[0]), ('ok', W[1]), ('ok', W[2]), ('wrong', W[3], W[9]), ('wrong', W[3], W[10]), ('silence', W[4]), ('ok', W[5]), ('ok', W[6]), ('ok', W[7])]
GAP = 4.0; parts = []; t = 0.0; plan = []
subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', f'anullsrc=r=16000:cl=mono', '-t', str(GAP), '-c:a', 'pcm_s16le', f'{d}/gap.wav'])
def dur(f): w = wave.open(f); return w.getnframes() / w.getframerate()
for s in steps:
    kind, exp = s[0], s[1]; say = {'ok': exp, 'wrong': s[2] if len(s) > 2 else None, 'silence': None}[kind]
    plan.append({'kind': kind, 'expect': exp, 'said': say, 't0': round(t, 2)})
    if say: parts.append(man[say]); t += dur(man[say])
    parts.append(f'{d}/gap.wav'); t += GAP
open(f'{d}/list.txt', 'w').write(''.join(f"file '{p.split('/')[-1]}'\n" for p in parts))
subprocess.check_call(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{d}/list.txt', '-c:a', 'pcm_s16le', out])
json.dump(plan, open(plan_f, 'w'), ensure_ascii=False); print(plan)
