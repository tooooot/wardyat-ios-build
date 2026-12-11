#!/usr/bin/env python3
# يصنع فيديو السيناريو من لقطات الجوالات الخمسة الحقيقية: الشرح أعلى، الجوال النشط مضيء، وإصبع يتحرك ويضغط ويكتب.
# الاستعمال: python3 render.py <مجلد الإخراج من scenario.py> <مجلد خطوط الواجهة> <ملف mp4>
import json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

D = sys.argv[1]; FONTS = sys.argv[2]; OUTV = sys.argv[3]
W, H, FPS = 1920, 1080, 30
ROLES = ['customer', 'worker', 'shop', 'area', 'owner']
NAME = {'customer': 'العميل', 'worker': 'الفني', 'shop': 'المحل', 'area': 'مشرف الحي', 'owner': 'المالك'}
ev = json.load(open(os.path.join(D, 'events.json')))
PW, PH = 352, 762; BZ = 8; GAP = (W - 5 * (PW + 2 * BZ)) // 6; TOP = 168
POS = {r: (GAP + (4 - i) * (PW + 2 * BZ + GAP) + BZ, TOP + 44) for i, r in enumerate(ROLES)}   # العميل يميناً   # زاوية الشاشة
S = PW / 390.0

# ── النصوص بمتصفح (تشكيل عربي صحيح) بخط التطبيق
CSS = f"""@font-face{{font-family:T;src:url('file://{FONTS}/Tajawal-Bold.ttf')}}@font-face{{font-family:TX;src:url('file://{FONTS}/Tajawal-ExtraBold.ttf')}}
@font-face{{font-family:MI;src:url('file://{FONTS}/MaterialIcons-Regular.otf')}}
body{{margin:0;background:transparent;font-family:T;direction:rtl}}"""
cache = {}
def html_img(key, body, w, h):
    if key in cache: return cache[key]
    p = os.path.join(D, f'_t{len(cache)}.png')
    pg.set_viewport_size({'width': w, 'height': h})
    pg.set_content(f'<html><head><style>{CSS}</style></head><body>{body}</body></html>'); pg.wait_for_timeout(120)
    pg.screenshot(path=p, omit_background=True); im = Image.open(p).convert('RGBA'); cache[key] = im; return im

def caption(i, total, r, text):
    who = f'<span style="background:#FFD13C;color:#13233A;border-radius:14px;padding:4px 16px;margin-left:14px">{NAME[r]}</span>' if r else ''
    return html_img(('cap', i, text), f'''<div style="width:{W}px;height:120px;display:flex;align-items:center;justify-content:center;gap:18px;font-size:46px;color:#fff">
      <span style="font-family:TX;background:#2D6CDF;border-radius:50%;width:72px;height:72px;display:grid;place-items:center;font-size:38px">{i}</span>{who}<span>{text}</span></div>''', W, 120)

def label(r, on):
    return html_img(('lab', r, on), f'<div style="width:{PW+2*BZ}px;text-align:center;font-family:TX;font-size:30px;color:{"#FFD13C" if on else "#9FB0C3"}">{NAME[r]}</div>', PW + 2 * BZ, 44)

def bigtext(t):
    return html_img(('big', t), f'''<div style="width:{W}px;height:300px;display:grid;place-items:center"><div style="background:#13233Aee;border:3px solid #FFD13C;border-radius:36px;padding:28px 60px;color:#fff;font-family:TX;font-size:64px">⏩ {t}</div></div>''', W, 300)

def keyboard():
    rows = ['ض ص ث ق ف غ ع ه خ ح ج', 'ش س ي ب ل ا ت ن م ك ط', 'ئ ء ؤ ر لا ى ة و ز ظ د']
    keys = ''.join(f'<div style="display:flex;justify-content:center;gap:5px;margin:6px 0">' + ''.join(f'<div style="background:#fff;border-radius:7px;width:30px;height:44px;display:grid;place-items:center;font-size:21px;box-shadow:0 1px 0 #8a8f99">{k}</div>' for k in row.split()) + '</div>' for row in rows)
    return html_img('kb', f'<div style="width:390px;height:250px;background:#D1D4DB;padding-top:8px;box-sizing:border-box">{keys}<div style="display:flex;justify-content:center;gap:6px;margin-top:6px"><div style="background:#ADB3BC;border-radius:7px;width:70px;height:44px"></div><div style="background:#fff;border-radius:7px;width:200px;height:44px;display:grid;place-items:center;font-size:18px">مسافة</div><div style="background:#2D6CDF;color:#fff;border-radius:7px;width:70px;height:44px;display:grid;place-items:center">إرسال</div></div></div>', 390, 250)

def finger():
    svg = ('<svg width="150" height="150" viewBox="0 0 150 150" style="filter:drop-shadow(0 4px 6px rgba(0,0,0,.55))">'
           '<g fill="#F6D1A8" stroke="#3a2a1c" stroke-width="3.5" stroke-linejoin="round">'
           '<rect x="52" y="14" width="26" height="80" rx="13"/>'
           '<rect x="78" y="58" width="22" height="50" rx="11"/><rect x="98" y="64" width="20" height="46" rx="10"/><rect x="114" y="72" width="18" height="40" rx="9"/>'
           '<path d="M52 70 Q30 66 28 86 L44 118 Q54 140 84 140 L112 140 Q132 138 132 110 L132 92 L52 92 Z"/>'
           '<rect x="56" y="18" width="18" height="10" rx="5" fill="#fff" stroke="none" opacity=".5"/></g></svg>')
    return html_img('finger', f'<div style="width:150px;height:150px">{svg}</div>', 150, 150)

shots = {}
def shot(name):
    if name not in shots:
        try: shots[name] = Image.open(os.path.join(D, name)).convert('RGB').resize((PW, PH), Image.LANCZOS)
        except Exception: shots[name] = Image.new('RGB', (PW, PH), '#222')
    return shots[name]

BG = Image.new('RGB', (W, H), '#0F1720')
def scene(st, active, over=None, kb=False):
    im = BG.copy(); dr = ImageDraw.Draw(im)
    for r in ROLES:
        x, y = POS[r]
        if r == active:
            glow = Image.new('RGBA', (PW + 80, PH + 80), (0, 0, 0, 0)); ImageDraw.Draw(glow).rounded_rectangle((20, 20, PW + 60, PH + 60), 44, fill=(255, 209, 60, 200))
            glow = glow.filter(ImageFilter.GaussianBlur(14)); im.paste(glow, (x - 40, y - 40), glow)
        dr.rounded_rectangle((x - BZ, y - BZ, x + PW + BZ, y + PH + BZ), 40, fill='#000', outline='#FFD13C' if r == active else '#333', width=3 if r == active else 2)
        scr = (over or {}).get(r) or shot(st.get(r)) if st.get(r) else Image.new('RGB', (PW, PH), '#222')
        mask = Image.new('L', (PW, PH), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, PW, PH), 32, fill=255)
        im.paste(scr, (x, y), mask)
        if kb and r == active:
            k = keyboard().resize((PW, int(250 * S))); im.paste(k, (x, y + PH - k.height), k)
        lb = label(r, r == active); im.paste(lb, (x - BZ, TOP - 2), lb)
        if r != active and active:
            dim = Image.new('RGBA', (PW, PH), (15, 23, 32, 70)); im.paste(dim, (x, y), Image.composite(dim, Image.new('RGBA', (PW, PH), (0, 0, 0, 0)), mask))
    return im

ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUTV], stdin=subprocess.PIPE)
def emit(im, secs):
    b = im.convert('RGB').tobytes()
    for _ in range(max(1, int(secs * FPS))): ff.stdin.write(b)
def fade(a, b, secs):
    k = max(1, int(secs * FPS))
    for i in range(1, k + 1): ff.stdin.write(Image.blend(a, b, i / k).tobytes())
def put(im, cap, pt=None, scale=1.0, ripple=0):
    im = im.copy(); im.paste(cap, (0, 30), cap)
    if pt:
        x, y = pt
        if ripple:
            ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); rr = int(18 + 46 * ripple)
            ImageDraw.Draw(ov).ellipse((x - rr, y - rr, x + rr, y + rr), outline=(255, 209, 60, int(255 * (1 - ripple))), width=6)
            im.paste(ov, (0, 0), ov)
        f = finger(); f = f.resize((int(150 * scale), int(150 * scale))) if scale != 1 else f
        im.paste(f, (int(x - f.width * 0.43), int(y - f.height * 0.10)), f)
    return im

def scr_pt(r, x, y): px, py = POS[r]; return (px + x * S, py + y * S)
ease = lambda t: t * t * (3 - 2 * t)

with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page()
    total = len([e for e in ev if e['t'] not in ('intro', 'end')]); i = 0; fpos = None; prev = None
    for e in ev:
        r = e.get('r'); kind = e['t']
        if kind not in ('intro', 'end'): i += 1
        cap = caption(i if kind not in ('intro', 'end') else '★', total, r, e['cap'])
        before = scene(e.get('before') or (prev or e['after']), r)
        after = scene(e['after'], r)
        if prev is not None: fade(put(scene(prev, None if kind in ('intro',) else r), cap), put(before, cap), 0.25)
        if kind in ('intro', 'end'):
            emit(put(after, cap), 4.0)
        elif kind == 'tap':
            tgt = scr_pt(r, e['x'], e['y']); start = fpos if fpos and abs(fpos[0] - tgt[0]) < 500 else (tgt[0] + 60, POS[r][1] + PH + 60)
            emit(put(before, cap), 0.3)
            for k in range(int(0.7 * FPS)):
                t = ease((k + 1) / (0.7 * FPS)); ff.stdin.write(put(before, cap, (start[0] + (tgt[0] - start[0]) * t, start[1] + (tgt[1] - start[1]) * t)).convert('RGB').tobytes())
            for k in range(int(0.35 * FPS)):
                t = (k + 1) / (0.35 * FPS); ff.stdin.write(put(before, cap, tgt, 1 - 0.12 * math.sin(math.pi * t), t).convert('RGB').tobytes())
            fade(put(before, cap, tgt), put(after, cap, tgt), 0.35)
            emit(put(after, cap, tgt), 1.8); fpos = tgt
        elif kind == 'type':
            x, y = POS[r]; keys = [(0.2, 0.3), (0.7, 0.55), (0.45, 0.3), (0.85, 0.3), (0.3, 0.55), (0.6, 0.8), (0.15, 0.55)]
            for j, fr in enumerate(e['frames']):
                st = dict(e['before']); st[r] = fr; sc = scene(st, r, kb=True)
                kx, ky = keys[j % len(keys)]; pt = (x + PW * kx, y + PH - 250 * S * (1 - ky * 0.85))
                for k in range(int(0.12 * FPS)): ff.stdin.write(put(sc, cap, pt, 0.9, (k + 1) / (0.12 * FPS)).convert('RGB').tobytes())
                emit(put(sc, cap, pt), 0.3)
            emit(put(scene(e['after'], r, kb=True), cap), 0.8); fpos = None
        elif kind == 'key':
            x, y = POS[r]; pt = (x + PW * 0.85, y + PH - 30)
            sc = scene(e['before'], r, kb=True)
            for k in range(int(0.3 * FPS)): ff.stdin.write(put(sc, cap, pt, 0.9, (k + 1) / (0.3 * FPS)).convert('RGB').tobytes())
            fade(put(sc, cap, pt), put(after, cap), 0.35); emit(put(after, cap), 1.5); fpos = None
        elif kind == 'see':
            emit(put(after, cap), 3.2); fpos = None
        elif kind == 'skip':
            dark = Image.blend(scene(prev or e['after'], r), Image.new('RGB', (W, H), '#000'), 0.45)
            bt = bigtext(e['big']); d2 = dark.copy(); d2.paste(bt, (0, H // 2 - 150), bt)
            fade(put(scene(prev or e['after'], r), cap), put(d2, cap), 0.4); emit(put(d2, cap), 2.6)
            fade(put(d2, cap), put(after, cap), 0.5); emit(put(after, cap), 1.2); fpos = None
        prev = e['after']
    br.close()
ff.stdin.close(); ff.wait()
print('video', OUTV, os.path.getsize(OUTV))
