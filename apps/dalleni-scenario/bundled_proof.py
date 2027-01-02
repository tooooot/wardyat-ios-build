#!/usr/bin/env python3
# إثبات «الواجهة المضمّنة»: تُشغَّل الواجهة من https://localhost كما في تطبيق المتجر (Capacitor)،
# وأي مسار غير موجود يعيد index.html كما يفعل الغلاف. طلبات الخادم (moallem.wardyat.net) تُحوَّل إلى خادم معزول ببيانات تجربة.
# المالك يفتح: الطلبات ← المالية ← الرسائل ← فريقي ← شجرة فريق، ويُسجَّل فيديو. يفشل إن بقي «جارٍ التحميل» أو ظهرت محادثات النموذج.
# الاستعمال: python3 bundled_proof.py <مجلد الخادم> <مجلد الإخراج>
import json, mimetypes, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

SERVER = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); PUB = os.path.join(SERVER, 'public')
PORT = 8080; SEC = 'a' * 24; DOM = 'lab.test'
os.makedirs(OUT, exist_ok=True)
DB = os.path.join(OUT, '..', 'bp-db'); os.makedirs(DB, exist_ok=True)
json.dump({'users': {}, 'sessions': {}, 'workers': {}, 'shops': {}, 'partners': {}, 'requests': {}, 'referrals': {}, 'otps': {}, 'outbox': [], 'seq': 0,
           'ledger': [], 'invites': {}, 'audit': [], 'staff': {}, 'districts': {'d1': {'id': 'd1', 'name': 'الفيصلية', 'lat': 21.545, 'lng': 39.172}}},
          open(os.path.join(DB, 'db.json'), 'w'), ensure_ascii=False)
open(os.path.join(DB, 'lab5_secret'), 'w').write(SEC)
env = dict(os.environ, DB_FILE=os.path.join(DB, 'db.json'), ADMIN_KEY='scn-key', APP_PREVIEW_KEY='scn-prev', AUTH_SECRET='scn', BASE_URL=f'http://127.0.0.1:{PORT}',
           PORT=str(PORT), DEV_OTP='1', EXPANSION='0', SECRETARY='0', LAB5_ALL='1', LAB5_LOCAL=f'{DOM}:{PORT}')
srv = subprocess.Popen(['node', 'server.js'], cwd=SERVER, env=env, stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(f'http://127.0.0.1:{PORT}/healthz', timeout=3); break
    except Exception: time.sleep(1)
LOG = open(os.path.join(OUT, 'run.log'), 'w')
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()

def lab(path, post=False):
    rq = urllib.request.Request(f'http://127.0.0.1:{PORT}/lab5/{SEC}/{path}', data=b'' if post else None, method='POST' if post else 'GET', headers={'host': f'moallem.{DOM}:{PORT}'})
    return urllib.request.urlopen(rq, timeout=60).read().decode('utf-8', 'ignore')

tok = {}
for role in ('customer', 'worker', 'shop', 'area', 'owner'):
    h = lab(role); m = re.search(r"flutter\.token',\"\\\"([^\\\"]+)\\\"\"", h)
    tok[role] = m.group(1) if m else None
log('حسابات', {k: bool(v) for k, v in tok.items()})
for p in ('crowd', 'seedteam', 'seedsupport'):
    try: log('زرع', p, lab(p, True)[:160])
    except Exception as e: log('زرع', p, 'خطأ', repr(e)[:120])

def api(tk, path, body=None):
    rq = urllib.request.Request(f'http://127.0.0.1:{PORT}{path}', data=json.dumps(body).encode() if body is not None else None, method='POST' if body is not None else 'GET',
                                headers={'authorization': 'Bearer ' + tk, 'content-type': 'application/json', 'host': f'moallem.{DOM}:{PORT}'})
    try: return json.load(urllib.request.urlopen(rq, timeout=30))
    except urllib.error.HTTPError as e: return {'error': e.read().decode('utf-8', 'ignore')[:200], 'status': e.code}
me = api(tok['owner'], '/api/me'); OWN_ID = (me.get('user') or me).get('id'); log('معرّف المالك', bool(OWN_ID))
PEER = None
for role in ('area', 'shop', 'worker'):
    r = api(tok[role], f'/api/me/chat/{OWN_ID}', {'text': 'السلام عليكم يا مالك، رسالة تجربة من الفريق'})
    log('زرع محادثة من', role, str(r)[:160])
    if not r.get('error'): PEER = role; break
def chat():   # ما يراه الخادم فعلاً بين المالك والطرف الآخر
    try: return json.loads(lab(f'chatstate?a=owner&b={PEER}')).get('msgs') or []
    except Exception as e: log('chatstate خطأ', repr(e)[:100]); return []

CORS = {'access-control-allow-origin': 'https://localhost', 'access-control-allow-headers': 'authorization, content-type, x-dl-did',
        'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'vary': 'Origin'}
INDEX = open(os.path.join(PUB, 'index.html'), 'rb').read()
HTML_HITS = []
def local(route):   # الغلاف: ملف من الحزمة، وأي مسار مجهول يعيد index.html
    u = route.request.url.split('://', 1)[1].split('/', 1); p = '/' + (u[1] if len(u) > 1 else '')
    p = p.split('?')[0].split('#')[0]
    f = os.path.join(PUB, p.lstrip('/')) if p != '/' else os.path.join(PUB, 'index.html')
    if os.path.isdir(f): f = os.path.join(f, 'index.html')
    if os.path.isfile(f):
        return route.fulfill(status=200, body=open(f, 'rb').read(), headers={'content-type': mimetypes.guess_type(f)[0] or 'application/octet-stream'})
    if p.startswith('/api/'): HTML_HITS.append(p)
    return route.fulfill(status=200, body=INDEX, headers={'content-type': 'text/html'})
def remote(route):   # الخادم الحقيقي ← الخادم المعزول
    rq = route.request
    if rq.method == 'OPTIONS': return route.fulfill(status=204, headers=CORS)
    if '/api/stream' in rq.url: return route.fulfill(status=204, headers=CORS)
    path = rq.url.split('://', 1)[1]; path = '/' + (path.split('/', 1)[1] if '/' in path else '')
    try:
        r = route.fetch(url=f'http://127.0.0.1:{PORT}{path}', headers={**rq.headers, 'origin': 'https://localhost', 'host': f'moallem.{DOM}:{PORT}'})
        route.fulfill(response=r, headers={**r.headers, **CORS})
    except Exception as e:
        log('تحويل فشل', path, repr(e)[:80]); route.abort()

FLAGS = ['intro_seen', 'tour_customer', 'tour_worker', 'tour_staff', 'lang_asked', 'est_later']
checks = []; ok = False
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
        ctx = b.new_context(viewport={'width': 412, 'height': 880}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ar-SA',
                            record_video_dir=os.path.join(OUT, 'rec'), record_video_size={'width': 412, 'height': 880})
        ctx.route('https://localhost/**', local)
        ctx.route('https://moallem.wardyat.net/**', remote)
        ctx.add_init_script("if(location.origin==='https://localhost'&&!sessionStorage.bp){sessionStorage.bp=1;localStorage.setItem('flutter.token'," + json.dumps(json.dumps(tok['owner'])) + ");" + json.dumps(FLAGS) + ".forEach(function(k){localStorage.setItem('flutter.'+k,'true')})}")
        pg = ctx.new_page()
        pg.on('console', lambda m: LOG.write('console: ' + m.text[:200] + '\n') if m.type == 'error' else None)
        pg.goto('https://localhost/', wait_until='commit', timeout=90000)
        def proto():
            for fr in pg.frames:
                if 'ui/proto/index.html' in fr.url: return fr
            return None
        for _ in range(90):
            if proto(): break
            pg.wait_for_timeout(1000)
        fr = proto(); log('إطار الواجهة', bool(fr))
        def text():
            out = []
            for f in pg.frames:
                try: out.append(f.inner_text('body'))
                except Exception: pass
            return '\n'.join(out)
        def shot(n): pg.screenshot(path=os.path.join(OUT, n + '.png'))
        def tab(name):
            hit = proto().evaluate("""(n)=>{var all=[].slice.call(document.querySelectorAll('#nav *, .tr, .btn, div, span, b'));var el=all.filter(function(e){return (e.textContent||'').replace(/\\s+/g,' ').trim()===n&&e.offsetParent!==null}).pop();if(!el)el=all.filter(function(e){return e.children.length===0&&(e.textContent||'').indexOf(n)>=0&&e.offsetParent!==null}).pop();if(!el){var nv=document.getElementById('nav');el=nv&&[].slice.call(nv.children).filter(function(e){return (e.textContent||'').indexOf(n)>=0})[0]}if(!el)return false;el.click();return true}""", name)
            log('ضغط', name, hit); pg.wait_for_timeout(700)
        def settle(sec=20):
            for _ in range(sec):
                if 'جارٍ التحميل' not in text(): return True
                pg.wait_for_timeout(1000)
            return False
        def steps():
            s = settle()    ; t = text(); shot('1-orders')
            checks.append(('الطلبات تحمّلت', s and ('سباكة' in t or 'لا طلبات بعد' in t), t[:160].replace('\n', ' ')))
            tab('المالية'); s = settle(); t = text(); shot('2-finance')
            checks.append(('المالية تحمّلت', s and 'مستحق على المحلات' in t, t[:160].replace('\n', ' ')))
            tab('الرسائل'); pg.wait_for_timeout(5000); t = text(); shot('3-messages')
            vt = proto().inner_text('body'); checks.append(('الرسائل حقيقية لا نموذج', 'محل النور' not in vt and 'تسريب المطبخ' not in vt and 'عميل تجربة' in vt, t[:160].replace('\n', ' ')))
            tab('فريقي'); pg.wait_for_timeout(1500)
            try: tab('شجرة فريق')
            except Exception as e: log('زر الشجرة', repr(e)[:80])
            s = settle(); t = text(); shot('4-tree')
            checks.append(('شجرة الفريق تحمّلت', s and 'جارٍ التحميل' not in t and ('شجرة فريقي' in t or 'لا أحد في فريقك' in t), t[:160].replace('\n', ' ')))
            # ===== الرسائل: فتح محادثة حقيقية، إرسال نص، إيموجي، مشبك صورة — والتحقق من الخادم =====
            tab('الرسائل'); pg.wait_for_timeout(4000)
            opened = proto().evaluate("""()=>{var el=[].slice.call(document.querySelectorAll('div,span,b')).filter(function(e){return e.children.length===0&&/اريد المساعدة/.test(e.textContent||'')&&e.offsetParent!==null}).pop();if(!el)return false;(el.closest('[onclick]')||el).click();return true}""")
            log('فتح المحادثة', opened); pg.wait_for_timeout(3500); shot('6-chat-open')
            fp = proto()
            checks.append(('المحادثة الحقيقية تُفتح', fp.locator('#dmMs').count() > 0 and 'اريد المساعدة' in fp.inner_text('#dmMs'), (fp.inner_text('#dmMs')[:120] if fp.locator('#dmMs').count() else 'لم تُفتح').replace('\n', ' ')))
            TXT = 'مرحباً، هذه رسالة من المالك ' + str(int(time.time()) % 10000)
            fp.fill('#dmTx', TXT); pg.wait_for_timeout(600); shot('7-typed'); fp.click('#dmSend'); pg.wait_for_timeout(4000); shot('8-sent')
            def reopen():
                try: fp.click('#dmBk')
                except Exception: pass
                pg.wait_for_timeout(1500)
                fp.evaluate("""()=>{var el=[].slice.call(document.querySelectorAll('div,span,b')).filter(function(e){return e.children.length===0&&/اريد المساعدة|مرحباً، هذه رسالة|👍|صورة/.test(e.textContent||'')&&e.offsetParent!==null}).pop();if(el)(el.closest('[onclick]')||el).click()}""")
                pg.wait_for_timeout(3500)
                return fp.inner_text('#dmMs') if fp.locator('#dmMs').count() else ''
            rt = reopen(); shot('8b-reopened'); checks.append(('الرسالة وصلت الخادم (بعد إعادة فتح المحادثة)', TXT in rt, rt[-150:].replace('\n', ' ')))
            checks.append(('الرسالة ظاهرة في المحادثة', TXT in fp.inner_text('#dmMs'), ''))
            fp.click('#dmEm'); pg.wait_for_timeout(900); shot('9-emoji-panel')
            vis = fp.evaluate("getComputedStyle(document.getElementById('dmEmo')).display")
            checks.append(('لوحة الإيموجي تظهر', vis == 'block', vis))
            fp.locator('#dmEmo span', has_text='👍').first.click(); pg.wait_for_timeout(500)
            val = fp.input_value('#dmTx'); checks.append(('الإيموجي دخل الخانة', '👍' in val, val))
            fp.click('#dmSend'); pg.wait_for_timeout(4000); shot('10-emoji-sent')
            rt = reopen(); checks.append(('الإيموجي وصل الخادم (بعد إعادة الفتح)', '👍' in rt, rt[-120:].replace('\n', ' ')))
            IMG = os.path.join(OUT, 'test-photo.png')
            import base64, zlib, struct
            def png(w, h):
                raw = b''.join(b'\x00' + b''.join(bytes([(x * 9) % 256, (y * 9) % 256, 200]) for x in range(w)) for y in range(h))
                c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
                return b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(raw)) + c(b'IEND', b'')
            open(IMG, 'wb').write(png(240, 180))
            n0 = fp.locator('#dmMs img').count()
            try:
                with pg.expect_file_chooser(timeout=10000) as fc: fp.click('#dmClip')
                fc.value.set_files(IMG); chose = True
            except Exception as e: chose = False; log('المشبك', repr(e)[:120])
            checks.append(('المشبك يفتح اختيار ملف', chose, ''))
            pg.wait_for_timeout(6000); shot('11-photo-sent')
            reopen(); n1 = fp.locator('#dmMs img').count(); shot('11b-photo-reopened'); checks.append(('الصورة وصلت الخادم (بعد إعادة الفتح)', n1 > n0, f'{n0}→{n1}'))
            checks.append(('الصورة ظاهرة في المحادثة', fp.locator('#dmMs img').count() > 0, str(fp.locator('#dmMs img').count())))
            fp.click('#dmBk'); pg.wait_for_timeout(1500)
            tab('الطلبات'); pg.wait_for_timeout(3000); shot('12-orders-again')
        pg.wait_for_timeout(4000)
        try:
            steps()
        except Exception as e:
            checks.append(('استثناء', False, repr(e)[:200]))
        video = pg.video; ctx.close()
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', video.path(), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', os.path.join(OUT, 'full.mp4')], timeout=600)
        b.close()
    ok = bool(checks) and all(c[1] for c in checks)
except Exception as e:
    checks.append(('استثناء', False, repr(e)[:200]))
for c in checks: log('✔' if c[1] else '✘', c[0], '|', c[2])
log('طلبات خادم ذهبت للجوال بدل الخادم (ترجع صفحة):', len(HTML_HITS), sorted(set(HTML_HITS))[:10])
open(os.path.join(OUT, 'RESULT'), 'w').write(('PASS' if ok else 'FAIL ' + '; '.join(c[0] for c in checks if not c[1])) + '\n')
srv.terminate()
