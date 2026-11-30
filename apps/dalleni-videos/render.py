# يولّد التعليق (صوت مجاني مؤقت) ثم يجمع كل فيديو. يعمل على GitHub. طول المشهد يتبع طول كلامه.
import json, os, subprocess, sys, wave
from gtts import gTTS
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('out', exist_ok=True); os.makedirs('tmp', exist_ok=True)
FADE, LEAD = 0.35, 0.3
PIPER = os.environ.get('PIPER_MODEL')


def run(*a): subprocess.run(a, check=True)
def length(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))


def speak(text, out, engine):
    if engine == 'google':
        gTTS(text, lang='ar').save(out + '.src.mp3'); src, tempo = out + '.src.mp3', 1.12
    else:
        src, tempo = out + '.src.wav', 1.0
        subprocess.run(['piper', '-m', PIPER, '-f', src], input=text.encode(), check=True)
    run('ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'atempo={tempo},loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', out)


def build(v, engine, name):
    d = f'slides/{v}'; says = json.load(open(f'{d}/say.json'))
    clips, secs = [], []
    for i, text in enumerate(says):
        c = f'tmp/{name}_{i:02d}.wav'
        made = f'{d}/{i:02d}.mp3'   # تعليق جاهز (صوت معتمد) إن وُجد، وإلا الصوت المؤقت
        if os.path.exists(made):
            run('ffmpeg', '-v', 'error', '-y', '-i', made, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', c)
        else:
            speak(text, c, engine)
        clips.append(c)
        secs.append(round(max(3.0, length(c) + LEAD + 0.65), 2))
    n = len(says); args, f, starts = [], '', [0.0]
    for i in range(n):
        args += ['-loop', '1', '-framerate', '30', '-t', str(secs[i]), '-i', f'{d}/{i:02d}.png']; f += f'[{i}:v]format=yuv420p,setsar=1[v{i}];'
    prev, off = 'v0', 0.0
    for i in range(1, n):
        off = round(off + secs[i - 1] - FADE, 3); starts.append(off)
        f += f'[{prev}][v{i}]xfade=transition=fade:duration={FADE}:offset={off}[x{i}];'; prev = f'x{i}'
    total = round(starts[-1] + secs[-1], 3)
    for i, c in enumerate(clips):
        args += ['-i', c]; ms = int((starts[i] + LEAD) * 1000); f += f'[{n + i}:a]adelay={ms}:all=1[a{i}];'
    f += ''.join(f'[a{i}]' for i in range(n)) + f'amix=inputs={n}:normalize=0,apad[a]'
    run('ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', f, '-map', f'[{prev}]', '-map', '[a]', '-t', str(total),
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', f'out/{name}.mp4')
    print(name, total)
    return total


ONLY = open('only.txt').read().split() if os.path.exists('only.txt') else None   # لتصيير فيديو بعينه
done = {v: build(v, 'google', v) for v in sorted(os.listdir('slides')) if os.path.isdir(f'slides/{v}') and (not ONLY or v in ONLY)}
if PIPER: build('intro_shop', 'piper', 'sample_piper_intro_shop')
json.dump(done, open('out/durations.json', 'w'))
