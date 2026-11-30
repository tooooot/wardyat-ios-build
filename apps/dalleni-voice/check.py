# يعمل على GitHub: يسمع كل مقطع بنموذجين ويكتب ما سمعه.
# tashkeel: نموذج يكتب الحركات من الصوت نفسه. whisper: رأي ثانٍ مستقل في الحروف.
import glob, json, os, subprocess, sys
import numpy as np
import torch
from faster_whisper import WhisperModel
from transformers import AutoProcessor, CohereAsrForConditionalGeneration

here = os.path.dirname(os.path.abspath(__file__))
os.chdir(here)
files = sorted(glob.glob(os.environ.get('CLIPS') or 'clips/*.mp3'))
if os.environ.get('LIMIT'):
    files = files[:int(os.environ['LIMIT'])]


def load(f):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'])
    return np.frombuffer(raw, dtype=np.float32).copy()


os.makedirs('out', exist_ok=True)
res = {os.path.basename(f)[:-4]: {} for f in files}


def save():
    json.dump(res, open('out/heard.json', 'w'), ensure_ascii=False, indent=1)


w = WhisperModel('large-v3', device='cpu', compute_type='int8')
for f in files:
    seg, _ = w.transcribe(load(f), language='ar', beam_size=5, condition_on_previous_text=False)
    res[os.path.basename(f)[:-4]]['whisper'] = ' '.join(s.text.strip() for s in seg)
save()
print('whisper done', len(files), flush=True)
del w

repo = 'NAMAA-Space/Cohere-Speech-Tashkeel-2B'
proc = AutoProcessor.from_pretrained(repo)
model = CohereAsrForConditionalGeneration.from_pretrained(repo, dtype=torch.bfloat16).eval()
prompt = proc.get_decoder_prompt_ids(language='ar', punctuation=True)
for n, f in enumerate(files):
    feats = proc.feature_extractor([load(f)], sampling_rate=16000, return_tensors='pt', padding='longest', return_attention_mask=True)
    feats.pop('audio_chunk_index', None)
    ids = torch.tensor([prompt], dtype=torch.long)
    with torch.no_grad():
        out = model.generate(input_features=feats['input_features'].to(torch.bfloat16), attention_mask=feats['attention_mask'], decoder_input_ids=ids, max_new_tokens=448)
    res[os.path.basename(f)[:-4]]['tashkeel'] = proc.batch_decode(out, skip_special_tokens=True)[0].strip()
    if n % 10 == 0:
        save()
        print(n, res[os.path.basename(f)[:-4]]['tashkeel'], flush=True)
save()
