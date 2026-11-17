#!/usr/bin/env python3
"""يجمع مجلد www لتطبيق ثبات (أندرويد/iOS) من واجهات الوحدات الثلاث.
الاستعمال: build_www.py <مجلد_الخرج> [ayah_site kalimati_site talaqa_site]
الأصوات الثقيلة (audio, audio-ab, audio-sud, syl, wrd, wrd_en) لا تُضمَّن؛ bundle.js يجلبها من السيرفر."""
import os, re, shutil, sys, json
out = sys.argv[1]
AY, KA, TA = (sys.argv[2:5] + ['/root/ayah-youm/site', '/root/kalimati/site', '/root/talaqa/site'][len(sys.argv[2:5]):])[:3]
HERE = os.path.dirname(os.path.abspath(__file__))
HEAVY = {'audio', 'audio-ab', 'audio-ab2', 'audio-sud', 'syl', 'wrd', 'wrd_en', 'models'}
SKIP_FILES = re.compile(r'\.(bak|bak-[\w-]+|orig|map)$|\.bak-')

def copy(src, dst, skip_dirs=(), skip_names=()):
    for root, dirs, files in os.walk(src):
        rel = os.path.relpath(root, src)
        dirs[:] = [d for d in dirs if not (rel == '.' and d in skip_dirs)]
        for f in files:
            if SKIP_FILES.search(f) or (rel == '.' and f in skip_names): continue
            d = os.path.normpath(os.path.join(dst, rel)); os.makedirs(d, exist_ok=True)
            shutil.copy2(os.path.join(root, f), os.path.join(d, f))

if os.path.exists(out): shutil.rmtree(out)
os.makedirs(out)
copy(AY, out, HEAVY | {'live'}, {'delete.html', 'privacy.html', 'terms.html', 'manifest.webmanifest'})
# كلماتي: الصور وملف الكلمات الاحتياطي؛ الصفحة تُسمّى kalimati.html
copy(KA, out, HEAVY | {'audio'}, {'index.html', 'audio.html', 'joy.html', 'parent.html'})
shutil.copy2(os.path.join(KA, 'index.html'), os.path.join(out, 'kalimati.html'))
# انطلاقة
copy(TA, out, HEAVY, {'index.html', 'listen.html', 'mic.html', 'parent.html', 'sylt.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'})
shutil.copy2(os.path.join(TA, 'index.html'), os.path.join(out, 'talaqa.html'))
for f in ('kalimati.html', 'talaqa.html'):   # العودة لثبات داخل التطبيق لا إلى الموقع
    p = os.path.join(out, f); s = open(p, encoding='utf-8').read()
    s = s.replace('https://thabat.wardyat.net/app', '/app')
    if f == 'talaqa.html' and 'native.js' not in s: s = s.replace('<head>', '<head>\n<script src="/native.js"></script>', 1)   # التعرّف الأصلي على الصوت: بدونه يستعمل WebView متعرّفه الخاص فيرفض (not-allowed)
    open(p, 'w', encoding='utf-8').write(s)
shutil.copy2(os.path.join(HERE, 'router_index.html'), os.path.join(out, 'index.html'))
shutil.copy2(os.path.join(AY, 'bundle.js'), os.path.join(out, 'bundle.js'))

for f in ('app.html', 'talaqa.html'):   # لا بيان تطبيق ويب داخل التطبيق
    p = os.path.join(out, f); s = open(p, encoding='utf-8').read()
    s = re.sub(r'<link[^>]*manifest[^>]*>', '', s); open(p, 'w', encoding='utf-8').write(s)

# بصمة الحزمة: لكل ملف تجزئة، وإصدار واحد للمجموعة (يُستعمل للتحديث الحي: bver.json)
import hashlib
files = {}
for r, _, fs in os.walk(out):
    for x in fs:
        full = os.path.join(r, x); rel = os.path.relpath(full, out).replace(os.sep, '/')
        if rel == 'bver.json': continue
        files[rel] = hashlib.sha256(open(full, 'rb').read()).hexdigest()[:16]
ver = hashlib.sha256('|'.join(f'{k}:{v}' for k, v in sorted(files.items())).encode()).hexdigest()[:12]
json.dump({'version': ver, 'files': files}, open(os.path.join(out, 'bver.json'), 'w'))

# تحقق: كل مرجع محلي في الصفحات موجود
bad = []
for f in ('app.html', 'kid.html', 'auth-done.html', 'kalimati.html', 'talaqa.html', 'index.html'):
    s = open(os.path.join(out, f), encoding='utf-8').read()
    for m in re.finditer(r'(?:src|href)="(/[^"?#]+)', s):
        u = m.group(1)
        if u.split('/')[1] in HEAVY or u in ('/app',) or '$' in u: continue
        if not os.path.exists(os.path.join(out, u.lstrip('/'))): bad.append((f, u))
tot = sum(os.path.getsize(os.path.join(r, x)) for r, _, fs in os.walk(out) for x in fs)
print(json.dumps({'out': out, 'size_mb': round(tot / 1e6, 1), 'missing_refs': bad}, ensure_ascii=False))
sys.exit(1 if bad else 0)
