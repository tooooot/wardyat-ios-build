#!/usr/bin/env python3
"""إعادة محاذاة توقيت كلمات plan_all.json من الصوت نفسه (Whisper بتوقيت الكلمات) لشريحة SHARD من SHARDS. يعمل على GitHub.
القاعدة لكل آية: إن اتفق Whisper مع Quran Foundation (وسيط الفرق ≤0.35ث) نُبقي الأصل؛ إن لم تكفِ الأدلة نُبقي الأصل؛ وإن انحرف بوضوح نعيد البناء من مراسي Whisper
ونقدّر الكلمات غير المتطابقة بالتناسب مع عدد الحروف بين المراسي."""
import difflib, json, os, re, sys, time, urllib.request
from faster_whisper import WhisperModel
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = os.path.join(ROOT, 'site')
SHARD, SHARDS = int(os.environ.get('SHARD', 0)), int(os.environ.get('SHARDS', 20)); LIM = int(os.environ.get('LIMIT', 0))
W = json.load(open(f'{S}/data/words.json')); PA = json.load(open(f'{S}/data/plan_all.json'))
def norm(s):
    s = re.sub('[ً-ٰٟۖ-ۭـ]', '', s); s = re.sub('[أإآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub('[^ء-غف-ي]', '', s)
keys = [k for k in sorted(PA) if len(PA[k].get('fs', [])) >= 3][SHARD::SHARDS]
if LIM: keys = keys[:LIM]
M = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
out, t0 = {}, time.time()
def get(k):
    for _ in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(f'https://thabat.wardyat.net/audio-ab/{k}.mp3', headers={'User-Agent': 'curl/8.5'}), timeout=90).read()
        except Exception: time.sleep(3)
    return None
for n, k in enumerate(keys):
    try:
        ew = [norm(w) for w in W[f'{int(k[:3])}:{int(k[3:])}']]; fs = PA[k]['fs']; df = PA[k].get('df') or fs[-1][2]
        q = {i: a for i, a, _ in fs}
        if len(ew) != len(fs) or any(i != j for j, (i, _, _) in enumerate(fs)): out[k] = {'used': 'q', 'why': 'count'}; continue
        b = get(k)
        if b is None: out[k] = {'used': 'q', 'why': 'download'}; continue
        f = f'/tmp/a.mp3'; open(f, 'wb').write(b)
        segs, _ = M.transcribe(f, language='ar', word_timestamps=True, beam_size=1, condition_on_previous_text=False, vad_filter=False)
        hw = [(norm(w.word), w.start, w.end) for sg in segs for w in sg.words if norm(w.word)]
        # محاذاة على مستوى الحروف (إملاء المصحف المبسّط يخالف إملاء Whisper: «بايتي» مقابل «بآياتي»)، ثم توقيت الكلمة من توقيت حروفها المتطابقة
        Es = ''.join(ew); Ei = [wi for wi, w in enumerate(ew) for _ in w]; Eo = [j for w in ew for j in range(len(w))]
        Hs = ''.join(h[0] for h in hw); Hj = [hj for hj, h in enumerate(hw) for _ in h[0]]; Ho = [j for h in hw for j in range(len(h[0]))]
        A = {}
        if Hs:
            cr = max(0.03, (hw[-1][2] - hw[0][1]) / max(1, len(Hs)))   # ثانية للحرف
            sm = difflib.SequenceMatcher(None, Es, Hs, autojunk=False); cand = {}
            for a0, b0, ln in sm.get_matching_blocks():
                for j in range(ln):
                    hj = Hj[b0 + j]; h = hw[hj]; t = h[1] + (Ho[b0 + j] / max(1, len(h[0]))) * (h[2] - h[1]); wi = Ei[a0 + j]
                    cand.setdefault(wi, []).append((t - Eo[a0 + j] * cr, 1))
            for wi, c in cand.items():
                if len(c) >= max(1, 0.5 * len(ew[wi])): ts = sorted(x[0] for x in c); A[wi] = max(0, ts[len(ts) // 2])
        d = [A[i] - q[i] for i in A]; ad = sorted(abs(x) for x in d)
        med = ad[len(ad) // 2] if ad else None; big = sum(1 for x in ad if x > 0.6)
        rec = {'heard': ' '.join(h[0] for h in hw)[:90], 'm': len(A), 'n': len(ew), 'med': round(med, 2) if med is not None else None, 'big': big}
        if len(A) < max(2, 0.35 * len(ew)): rec.update(used='q', why='weak'); out[k] = rec; continue
        if med <= 0.35 and big <= max(1, 0.15 * len(A)): rec.update(used='q', why='agree'); out[k] = rec; continue
        # إعادة بناء من مراسي Whisper (ترتيب متزايد: نُسقط ما يخالف الرتابة)
        pts, last = [], -1
        for i in sorted(A):
            if A[i] > last: pts.append((i, A[i])); last = A[i]
        ch = [max(1, len(x)) for x in ew]; cs = [0]
        for c in ch: cs.append(cs[-1] + c)
        st = [None] * len(ew)
        for i, t in pts: st[i] = t
        def interp(lo, hi):   # lo,hi مؤشرا مرساتين (أو None)
            pass
        for (i1, t1), (i2, t2) in zip(pts, pts[1:]):
            for i in range(i1 + 1, i2): st[i] = t1 + (t2 - t1) * (cs[i] - cs[i1]) / (cs[i2] - cs[i1])
        i1, t1 = pts[0]; rate = None
        if len(pts) > 1: rate = (pts[-1][1] - pts[0][1]) / (cs[pts[-1][0]] - cs[pts[0][0]])
        rate = rate or 0.07
        for i in range(0, i1): st[i] = max(0, t1 - (cs[i1] - cs[i]) * rate)
        i2, t2 = pts[-1]
        for i in range(i2 + 1, len(ew)): st[i] = min(df - 0.2, t2 + (cs[i] - cs[i2]) * rate)
        if st[0] is not None and st[0] < 0.45: st[0] = 0
        for i in range(1, len(st)): st[i] = max(st[i], st[i - 1] + 0.05)
        ends = st[1:] + [max(fs[-1][2], st[-1] + 0.3)]
        rec.update(used='w', fs=[[i, round(st[i], 2), round(ends[i], 2)] for i in range(len(ew))]); out[k] = rec
    except Exception as e:
        out[k] = {'used': 'q', 'why': 'err:' + str(e)[:80]}
    if n % 20 == 0: print('PROG', SHARD, n, len(keys), round(time.time() - t0), flush=True)
os.makedirs(f'{ROOT}/out', exist_ok=True); json.dump(out, open(f'{ROOT}/out/align_shard_{SHARD}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
u = {}
for v in out.values(): u[v['used'] + ':' + v.get('why', 'w')] = u.get(v['used'] + ':' + v.get('why', 'w'), 0) + 1
print('DONE', SHARD, len(out), u, flush=True)
