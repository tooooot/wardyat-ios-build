#!/usr/bin/env python3
"""يفرّغ كل wav/*.wav بكل نموذج مطلوب (عربي، توقيت كلمات) → ci/out/whisper_<model>_<name>.json، ويطبع الزمن."""
import sys, glob, os, json, time
from faster_whisper import WhisperModel
os.makedirs('ci/out', exist_ok=True)
for m in sys.argv[1].split():
    t0 = time.time(); model = WhisperModel(m, device='cpu', compute_type='int8', cpu_threads=4); print('load', m, round(time.time() - t0, 1), flush=True)
    for f in sorted(glob.glob('wav/*.wav')):
        name = os.path.basename(f)[:-4]; t1 = time.time()
        segs, info = model.transcribe(f, language='ar', word_timestamps=True, vad_filter=False, beam_size=5, condition_on_previous_text=False)
        out = [{'start': s.start, 'end': s.end, 'text': s.text, 'words': [{'w': w.word, 's': w.start, 'e': w.end, 'p': w.probability} for w in (s.words or [])]} for s in segs]
        json.dump(out, open(f'ci/out/whisper_{m}_{name}.json', 'w'), ensure_ascii=False)
        print(m, name, 'sec', round(time.time() - t1, 1), 'words', sum(len(s['words']) for s in out), flush=True)
