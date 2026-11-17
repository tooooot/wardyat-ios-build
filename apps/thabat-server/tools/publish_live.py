#!/usr/bin/env python3
"""ينشر الحزمة الحيّة لتطبيق ثبات: يبني www من المصادر الثلاثة ثم يكتب site/live/manifest.json والملفات في site/live/f/.
التطبيق (bundle.js) يفحص المانيفست ويحمّل الملفات المتغيّرة فقط ويفعّلها عند التشغيل التالي.
الاستعمال: publish_live.py [--enable|--disable]   (الافتراضي: يحتفظ بحالة enabled الحالية، وأول مرة مُطفأ)
قاعدة: انشر دائماً قبل بناء إصدار متجر جديد حتى لا يكون الحيّ أقدم من الحزمة المضمّنة."""
import json, os, shutil, subprocess, sys, tempfile, zipfile, glob
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(os.path.dirname(HERE), 'site'); LIVE = os.path.join(SITE, 'live')
HIST = os.path.join(os.path.dirname(SITE), 'live_history'); os.makedirs(HIST, exist_ok=True)
if '--rollback' in sys.argv:   # التراجع: publish_live.py --rollback <رقم_البناء>  (يستعيد لقطة نُشرت سابقاً دون بناء جديد)
    n = sys.argv[sys.argv.index('--rollback') + 1]; z = os.path.join(HIST, f'{n}.zip'); assert os.path.exists(z), f'لا لقطة للبناء {n}: ' + ', '.join(sorted(os.path.basename(x)[:-4] for x in glob.glob(HIST + '/*.zip')))
    tmpl = LIVE + '.new'; shutil.rmtree(tmpl, ignore_errors=True); zipfile.ZipFile(z).extractall(tmpl)
    old = {}
    try: old = json.load(open(os.path.join(LIVE, 'manifest.json')))
    except Exception: pass
    m = json.load(open(os.path.join(tmpl, 'manifest.json'))); m['enabled'] = old.get('enabled', m.get('enabled', False)); json.dump(m, open(os.path.join(tmpl, 'manifest.json'), 'w'))
    shutil.rmtree(LIVE + '.old', ignore_errors=True)
    if os.path.exists(LIVE): os.rename(LIVE, LIVE + '.old')
    os.rename(tmpl, LIVE); shutil.rmtree(LIVE + '.old', ignore_errors=True); print('تم التراجع إلى البناء', n, m['version']); sys.exit(0)
# رقم الإصدار البسيط: يزداد 1 مع كل نشر، ويظهر في أعلى صفحة التلاوة (site/buildno.js)
_bn = os.path.join(SITE, 'buildno.txt'); BN = int(open(_bn).read().strip() or 0) + 1; open(_bn, 'w').write(str(BN))
open(os.path.join(SITE, 'buildno.js'), 'w').write('window.BUILD_NO=%d;' % BN)
tmp = tempfile.mkdtemp(); out = os.path.join(tmp, 'www')
subprocess.run([sys.executable, os.path.join(HERE, 'build_www.py'), out], check=True)
bver = json.load(open(os.path.join(out, 'bver.json')))
old = {}
try: old = json.load(open(os.path.join(LIVE, 'manifest.json')))
except Exception: pass
enabled = old.get('enabled', False)
if '--enable' in sys.argv: enabled = True
if '--disable' in sys.argv: enabled = False
tmpl = LIVE + '.new'; shutil.rmtree(tmpl, ignore_errors=True); os.makedirs(os.path.join(tmpl, 'f'))
for rel in bver['files']:
    d = os.path.join(tmpl, 'f', rel); os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copy2(os.path.join(out, rel), d)
json.dump({'version': bver['version'], 'enabled': enabled, 'files': bver['files']}, open(os.path.join(tmpl, 'manifest.json'), 'w'))
shutil.rmtree(LIVE + '.old', ignore_errors=True)
if os.path.exists(LIVE): os.rename(LIVE, LIVE + '.old')
os.rename(tmpl, LIVE); shutil.rmtree(LIVE + '.old', ignore_errors=True); shutil.rmtree(tmp, ignore_errors=True)
# لقطة للتراجع (آخر ٤ نشرات)
with zipfile.ZipFile(os.path.join(HIST, f'{BN}.zip'), 'w', zipfile.ZIP_DEFLATED) as zf:
    for r, _, fs in os.walk(LIVE):
        for f in fs: full = os.path.join(r, f); zf.write(full, os.path.relpath(full, LIVE))
for z in sorted(glob.glob(HIST + '/*.zip'), key=lambda x: int(os.path.basename(x)[:-4]))[:-4]: os.remove(z)
print('BUILD_NO', BN); print(json.dumps({'version': bver['version'], 'enabled': enabled, 'files': len(bver['files'])}))
