#!/usr/bin/env python3
"""تحليل جلسة اختبار التلاوة: python3 tools/tl_analyze.py <sid>  (الملفات في data/tltest/<sid>.webm و.json)
يفرّغ صوت القارئ بـ Whisper بتوقيت الكلمات، يحاذيه حرفياً مع كلمات الصفحة، ثم يقارن: متى نُطقت كل كلمة فعلاً ومتى بلغها التظليل؟
الناتج: تقرير نصي (تأخر/تقدّم التظليل، التوقفات، القفزات، علامات الخطأ مقابل ما قُرئ فعلاً)."""
import difflib, json, os, re, subprocess, sys, statistics as st
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/data/tltest'
sid = sys.argv[1]; log = json.load(open(f'{D}/{sid}.json'))['log']; src = f'{D}/{sid}.webm'
def norm(s):
    s = re.sub('[ً-ٰٟۖ-ۭـ]', '', s); s = re.sub('[أإآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub('[^ء-غف-ي]', '', s)
meta = next(e for e in log if e['k'] == 'start'); words = meta['words']; vw = meta['vw']; ew = [norm(w) for w in words]
if not os.path.exists(src):   # جلسة بلا صوت: سجلّ المتعرّف والتظليل فقط
    res = [e for e in log if e['k'] == 'res']; ds = [(e['t'] / 1000, e['d'], e['pos']) for e in log if e['k'] == 'd']
    n = sum(1 for v in vw if not v); print(f'جلسة بلا صوت: {len(res)} نتيجة من المتعرّف خلال {log[-1]["t"]/1000:.1f}ث، كلمات الصفحة {n}')
    if not res: print('لم يصل من المتعرّف أي نتيجة: الاستماع نفسه لا يعمل على هذا الجهاز/الوضع'); sys.exit()
    # متى بلغ المؤكَّد كل كلمة، ومتى بلغها التظليل
    conf = {}; 
    for e in res:
        for i in range(e['pos']): conf.setdefault(i, e['t'] / 1000)
    reach = {}
    for t, d, pos in ds:
        for i in range(int(d)): reach.setdefault(i, t)
    diffs = [reach[i] - conf[i] for i in conf if i in reach]
    if diffs: print(f'التظليل مقابل تثبيت المتعرّف للكلمة: وسيط {st.median(diffs):+.2f}ث (سالب = التظليل أسبق)، أبعد تأخر {max(diffs):+.2f}')
    print(f'أقصى موضع بلغه التتبع: {max(e["pos"] for e in res)}/{n}')
    gaps = [(b['t'] - a['t']) / 1000 for a, b in zip(res, res[1:])]; print(f'أطول صمت بين نتيجتين: {max(gaps) if gaps else 0:.1f}ث، متوسط الفاصل {st.mean(gaps) if gaps else 0:.2f}ث')
    # جمود: تزداد كلمات المسموع والموضع لا يتحرك
    stuck = 0; bestrun = 0; run = 0
    for a, b in zip(res, res[1:]):
        if b['n'] > a['n'] + 1 and b['pos'] == a['pos']: run += 1; stuck += 1; bestrun = max(bestrun, run)
        else: run = 0
    print(f'نتائج زادت فيها الكلمات المسموعة والموضع ثابت: {stuck} (أطول سلسلة {bestrun})')
    J = [e for e in log if e['k'] == 'jump']; E = [e for e in log if e['k'] == 'err']
    print(f'قفزات: {len(J)} ' + ''.join(f'[{e["t"]/1000:.1f}ث {e["from"]}→{e["to"]}]' for e in J[:6])); print(f'علامات حمراء: {len(E)} ' + ' '.join(e['w'] for e in E[:15]))
    ev = [(e['t'] / 1000, e['k'], e.get('e', '')) for e in log if e['k'].startswith('sr_')]; print('أحداث المتعرّف:', ev[:20])
    print('آخر ما سمعه المتعرّف:', res[-1]['w'][-300:]); print('كلمات الصفحة لم تُثبَّت:', ' '.join(words[i] for i in range(n) if i not in conf)[:200])
    sys.exit()
wav = f'/tmp/{sid}.wav'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '16000', wav], check=True)
from faster_whisper import WhisperModel
M = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
segs, info = M.transcribe(wav, language='ar', word_timestamps=True, beam_size=5, condition_on_previous_text=False, vad_filter=True)
hw = [(norm(w.word), w.start, w.end) for sg in segs for w in sg.words if norm(w.word)]
print(f'مدة الصوت {info.duration:.1f}ث، كلمات مفرّغة {len(hw)}، كلمات الصفحة {sum(1 for v in vw if not v)}')
# محاذاة حرفية: وقت نطق كل كلمة صفحة (وسيط حروفها المطابقة)
Es = ''.join(ew); Ei = [i for i, w in enumerate(ew) for _ in w]
Hs = ''.join(h[0] for h in hw); Hj = [j for j, h in enumerate(hw) for _ in h[0]]; Ho = [k for h in hw for k in range(len(h[0]))]
cand = {}
for a, b, n in difflib.SequenceMatcher(None, Es, Hs, autojunk=False).get_matching_blocks():
    for j in range(n):
        h = hw[Hj[b + j]]; cand.setdefault(Ei[a + j], []).append(h[1] + Ho[b + j] / max(1, len(h[0])) * (h[2] - h[1]))
spoken = {i: sorted(c)[len(c) // 2] for i, c in cand.items() if len(c) >= max(1, 0.5 * len(ew[i]))}
# منحنى التظليل d(t)
ds = [(e['t'] / 1000, e['d']) for e in log if e['k'] == 'd']
def dat(t):
    if not ds: return None
    if t <= ds[0][0]: return ds[0][1]
    for (t0, d0), (t1, d1) in zip(ds, ds[1:]):
        if t0 <= t <= t1: return d0 + (d1 - d0) * (t - t0) / max(1e-6, t1 - t0)
    return ds[-1][1]
# فرق التوقيت: متى بلغ التظليل كلمة i (d>=i) مقابل متى نُطقت
def reach(i):
    for t, d in ds:
        if d >= i + 0.5: return t
    return None
rows = []
for i in sorted(spoken):
    r = reach(i)
    if r is not None: rows.append((i, spoken[i], r - spoken[i]))
print(f'كلمات حوذيت مع الصوت: {len(spoken)}/{len(ew)} ({100 * len(spoken) // max(1, len(ew))}%)')
if rows:
    lead = [x[2] for x in rows]
    print(f'توقيت التظليل بالنسبة للنطق (سالب = التظليل قبل صوتك، موجب = بعده): وسيط {st.median(lead):+.2f}ث، متوسط {st.mean(lead):+.2f}، أسوأ تأخر {max(lead):+.2f}، أسبق {min(lead):+.2f}')
    late = [x for x in rows if x[2] > 0.6]; print(f'كلمات تأخر التظليل عنها أكثر من 0.6ث: {len(late)}/{len(rows)}')
    for i, t, l in sorted(rows, key=lambda x: -x[2])[:8]: print(f'  تأخر {l:+.2f}ث عند «{words[i]}» (#{i}) في {t:.1f}ث')
# توقفات: مدّة لم يتحرك فيها التظليل بينما الصوت مستمر
stall = 0.0; prev = None; worst = (0, 0)
for (t0, d0), (t1, d1) in zip(ds, ds[1:]):
    sp = [i for i, t in spoken.items() if t0 <= t < t1]
    if sp and d1 - d0 < 0.02: stall += t1 - t0
    if sp and d1 - d0 < 0.02 and t1 - t0 > worst[1]: worst = (t0, t1 - t0)
print(f'زمن جمد فيه التظليل والصوت مستمر: {stall:.1f}ث' + (f' (أطول جمود عند {worst[0]:.1f}ث)' if worst[1] else ''))
J = [e for e in log if e['k'] == 'jump']; print(f'قفزات المزامنة: {len(J)}' + ''.join(f' [{e["t"]/1000:.1f}ث: {e["from"]}→{e["to"]}]' for e in J[:6]))
# علامات الخطأ: هل الكلمة فعلاً قُرئت خطأ؟ (لم تتحاذَ مع الصوت)
E = [e for e in log if e['k'] == 'err']; true_err = [e for e in E if e['i'] not in spoken]
print(f'علامات حمراء: {len(E)}، منها فعلاً لم تُنطق مطابقة: {len(true_err)}')
for e in E[:10]: print(f'  «{e["w"]}» #{e["i"]} ' + ('✓ لم تُنطق مطابقة' if e['i'] not in spoken else '✗ نُطقت صحيحة فيما يبدو (علامة زائدة)'))
miss = [i for i in range(len(ew)) if not vw[i] and i not in spoken and not any(e['i'] == i for e in E)]
print(f'كلمات قُرئت خطأً/تُركت بحسب Whisper ولم يعلّمها التطبيق: {len(miss)}' + (' مثل: ' + ' '.join(words[i] for i in miss[:12]) if miss else ''))
print('ما سمعه Whisper:', ' '.join(h[0] for h in hw)[:300])
