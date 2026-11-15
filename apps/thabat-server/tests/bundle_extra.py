#!/usr/bin/env python3
"""اختبارات إضافية للحزمة المحلية: (١) ذاكرة الصوت المحلية بإضافة Filesystem محاكاة، (٢) بطاقة «اليوم في نظرة» عند الأب.
تُشغَّل على GitHub: python3 tests/bundle_extra.py"""
import json, os, socket, subprocess, sys, tempfile, threading, time, urllib.request, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); APPS = os.path.dirname(ROOT)
KAL = os.environ.get('KALIMATI_DIR') or os.path.join(APPS, 'kalimati-server'); TAL = os.environ.get('TALAQA_DIR') or os.path.join(APPS, 'talaqa-server')
def fp():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p
PT, PW, PS = fp(), fp(), fp(); BT = f'http://127.0.0.1:{PT}'; D = tempfile.mkdtemp(); W = tempfile.mkdtemp() + '/www'
r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools/build_www.py'), W, os.path.join(ROOT, 'site'), os.path.join(KAL, 'site'), os.path.join(TAL, 'site')], capture_output=True, text=True); print(r.stdout.strip()); assert r.returncode == 0
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        q = path.split('?')[0]
        return super().translate_path('/index.html' if not os.path.splitext(q)[1] else q)
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', PW), functools.partial(H, directory=W)).serve_forever, daemon=True).start()
import hashlib
HITS = []; BV = json.load(open(os.path.join(W, 'bver.json'))); LIVEFILE = b'/*live-update*/'
MAN = {'version': 'vtest', 'enabled': True, 'files': {**BV['files'], 'shell.css': hashlib.sha256(LIVEFILE).hexdigest()[:16]}}
class S(http.server.BaseHTTPRequestHandler):   # خادم «صوت» بسيط بترويسة CORS
    def do_GET(self):
        if self.path.startswith('/live/manifest.json'):
            b = json.dumps(MAN).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b); return
        if self.path.startswith('/live/f/'):
            b = LIVEFILE if self.path.split('?')[0] == '/live/f/shell.css' else b''; self.send_response(200 if b else 404); self.send_header('Content-Length', str(len(b))); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b); return
        HITS.append(self.path); b = b'ID3' + bytes(2000)
        self.send_response(200); self.send_header('Content-Type', 'audio/mpeg'); self.send_header('Content-Length', str(len(b))); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', PS), S).serve_forever, daemon=True).start()
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PT), 'DATA_DIR': D, 'ORIGIN': BT, 'TEST_AUTH': '1', 'CORS_LOCALHOST_ANYPORT': '1', 'GOOGLE_CLIENT_ID': 'g', 'GOOGLE_CLIENT_SECRET': 's'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(BT + '/healthz'); break
    except Exception: time.sleep(.2)
def post(path, body, sess=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(BT + path, data=json.dumps(body).encode(), headers=h), timeout=20))
RES = {}
def check_recordings():   # تسجيل التسميع يُحفظ للأب حتى لو تحقق التطبيق بالصوت (14 يوماً)
    dad = post('/api/auth/test', {'ident': 'dad-rec'})['session']; post('/api/v2/family', {'name': 'ع'}, dad)
    kid = post('/api/v2/kids', {'name': 'ريم', 'age': 9, 'start': 114, 'habits': ['ayah']}, dad); ks = post('/api/auth/test', {'ident': 'kid-rec'})['session']
    post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    g = lambda path, sess: urllib.request.urlopen(urllib.request.Request(BT + path, headers={'X-Session': sess}), timeout=20)
    st = json.load(g(f'/api/v2/kids/{kid["id"]}/state', ks))
    rq = urllib.request.Request(BT + f'/api/v2/kids/{kid["id"]}/relay', data=bytes(3000), headers={'Content-Type': 'audio/webm', 'X-Session': ks}); rid = json.load(urllib.request.urlopen(rq, timeout=20))['rid']
    post(f'/api/v2/kids/{kid["id"]}/result', {'key': st['next']['key'], 'kind': 'new', 'method': 'voice', 'score': 1, 'rec': rid, 'secs': 60}, ks)
    v = json.load(g(f'/api/v2/kids/{kid["id"]}', dad)); rs = v.get('recordings', [])
    RES['تسجيلات: الجلسة المقبولة بالصوت تظهر للأب'] = len(rs) == 1 and rs[0]['status'] == 'ok'
    try: r = g(f'/api/v2/kids/{kid["id"]}/sessions/{rs[0]["sid"]}/recording', dad); RES['تسجيلات: الأب يسمعها (حجم>0)'] = r.status == 200 and len(r.read()) == 3000
    except Exception as e: RES['تسجيلات: الأب يسمعها (حجم>0)'] = False
    sid = rs[0]['sid']; post(f'/api/v2/kids/{kid["id"]}/sessions/{sid}/heard', {}, dad)
    v2 = json.load(g(f'/api/v2/kids/{kid["id"]}', dad)); RES['تسجيلات: «سمعته» تحذف نسخة الخادم'] = v2.get('recordings') == []
    try: g(f'/api/v2/kids/{kid["id"]}/sessions/{sid}/recording', dad); RES['تسجيلات: لا تُجلب بعد الحذف'] = False
    except urllib.error.HTTPError as e: RES['تسجيلات: لا تُجلب بعد الحذف'] = e.code == 404
def check_pending_confirm():   # تأكيد التسميع المعلّق يعود بنتيجة ويحذف نسخة الخادم (كان معطّلاً بخطأ تعليق)
    dad = post('/api/auth/test', {'ident': 'dad-pc'})['session']; post('/api/v2/family', {'name': 'ع'}, dad)
    kid = post('/api/v2/kids', {'name': 'خ', 'age': 7, 'start': 114, 'habits': ['ayah']}, dad); ks = post('/api/auth/test', {'ident': 'kid-pc'})['session']
    post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    st = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kid["id"]}/state', headers={'X-Session': ks}), timeout=20))
    rid = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kid["id"]}/relay', data=bytes(3000), headers={'Content-Type': 'audio/webm', 'X-Session': ks}), timeout=20))['rid']
    post(f'/api/v2/kids/{kid["id"]}/result', {'key': st['next']['key'], 'kind': 'new', 'method': 'pending', 'score': 0, 'rec': rid, 'secs': 60, 'diag': {'sr': False, 'err': 'no-speech'}}, ks)
    v = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kid["id"]}', headers={'X-Session': dad}), timeout=20))
    try: r = post(f'/api/v2/kids/{kid["id"]}/confirm', {'sid': v['pending'][0]['sid'], 'ok': True}, dad); RES['تأكيد المعلّق: يعود بنتيجة'] = isinstance(r, dict) and r.get('pending') == []
    except Exception as e: RES['تأكيد المعلّق: يعود بنتيجة'] = False
    v2 = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kid["id"]}', headers={'X-Session': dad}), timeout=20)); RES['تأكيد المعلّق: يحذف نسخة الخادم'] = v2.get('recordings') == []
check_pending_confirm()
check_recordings()
FSSTUB = """(()=>{const files=JSON.parse(localStorage.getItem('__f')||'{}');window.__files=files;
 const P=window.Capacitor=window.Capacitor||{};P.isNativePlatform=()=>true;P.convertFileSrc=u=>'http://localhost:__PW__/_f/'+u.split('/').pop();
 P.Plugins={Filesystem:{mkdir:async()=>{},readdir:async()=>({files:Object.keys(files).map(n=>({name:n}))}),getUri:async o=>({uri:'file:///data/'+o.path}),rmdir:async()=>{},writeFile:async o=>{(window.__wp=window.__wp||[]).push(o.path);files[o.path.split('/').pop()]=o.data.length;localStorage.setItem('__f',JSON.stringify(files))}}};
 window.Capacitor.Plugins.WebView={getServerBasePath:async()=>({path:window.__sbp||''}),setServerBasePath:async o=>{window.__sbp=o.path;(window.__sets=window.__sets||[]).push(o.path)},persistServerBasePath:async()=>{window.__persist=true}};
 window.__ORIGINS_OVERRIDE={ayah:'__BT__',kalimati:'__BT__',talaqa:'__BT__'};})();""".replace('__PW__', str(PW)).replace('__BT__', f'http://127.0.0.1:{PS}')
with sync_playwright() as p:
    br = p.chromium.launch(); 
    # ١) ذاكرة الصوت
    ctx = br.new_context(); ctx.add_init_script(FSSTUB); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
    pg.goto(f'http://localhost:{PW}/app'); pg.wait_for_function('window.audioCacheStats && window.audioCacheStats().enabled', timeout=15000)
    first = pg.evaluate("bundleUrl('/audio/001001.mp3?v=1')")
    RES['أول استعمال: من السيرفر'] = first.startswith(f'http://127.0.0.1:{PS}/audio/001001.mp3')
    pg.wait_for_function("window.__files && Object.keys(window.__files).includes('audio__001001.mp3')", timeout=15000); RES['حُفظ الملف بالجهاز'] = True
    pg.wait_for_function("window.audioCacheStats().pending===0", timeout=5000)
    again = pg.evaluate("bundleUrl('/audio/001001.mp3?v=1')")
    RES['ثاني استعمال: من الجهاز'] = '/_f/audio__001001.mp3' in again
    n = len(HITS); pg.evaluate("bundleUrl('/audio/001001.mp3')"); time.sleep(.5); RES['لا طلب شبكة ثانٍ'] = len(HITS) == n
    # إعادة تحميل: القائمة تُقرأ من الجهاز
    pg.goto(f'http://localhost:{PW}/app'); pg.wait_for_function('window.audioCacheStats && window.audioCacheStats().files>=1', timeout=15000); RES['بعد إعادة التشغيل: الملف معروف'] = '/_f/' in pg.evaluate("bundleUrl('/audio/001001.mp3')")
    ctx.close()
    # ٢-ب) التنزيل المسبق في الخلفية لصوت انطلاقة وكلماتي
    ctx = br.new_context(); ctx.add_init_script(FSSTUB); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
    pg.route('**/api/audio-list', lambda r: r.fulfill(status=200, content_type='application/json', body='{"files":["audio/pf1.mp3","syl/pf2.mp3"]}'))
    pg.route('**/audio/pf1.mp3', lambda r: r.fulfill(status=200, content_type='audio/mpeg', body=b'x' * 500))
    pg.route('**/syl/pf2.mp3', lambda r: r.fulfill(status=200, content_type='audio/mpeg', body=b'y' * 500))
    pg.goto(f'http://localhost:{PW}/app'); pg.wait_for_function('window.audioCacheStats && window.audioCacheStats().enabled', timeout=15000)
    pg.evaluate('window.prefetchAudio()')
    try: pg.wait_for_function("window.__files && window.__files['audio__pf1.mp3'] && window.__files['syl__pf2.mp3']", timeout=15000); RES['تنزيل مسبق: الملفان حُفظا بالخلفية'] = True
    except Exception: RES['تنزيل مسبق: الملفان حُفظا بالخلفية'] = False
    pg.wait_for_timeout(1500); RES['تنزيل مسبق: سُجّل الاكتمال (لا يُعاد قبل أسبوع)'] = pg.evaluate("+localStorage.getItem('pf_ok')>0")
    ctx.close()
    # ٣) التحديث الحي
    ctx = br.new_context(); ctx.add_init_script(FSSTUB); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
    pg.goto(f'http://localhost:{PW}/app'); pg.wait_for_function('window.audioCacheStats && window.audioCacheStats().enabled', timeout=15000)
    RES['حيّ: التنزيل جاهز'] = pg.evaluate('liveCheck()') == 'ready:vtest'
    wp = pg.evaluate('window.__wp||[]'); RES['حيّ: كتب كل الملفات'] = len([x for x in wp if x.startswith('live/vtest/')]) == len(MAN['files']) + 1
    RES['حيّ: الملف المتغيّر من السيرفر'] = 'live/vtest/shell.css' in wp
    RES['حيّ: ثاني فحص «حديث»'] = pg.evaluate('liveCheck()') == 'current'
    RES['حيّ: التفعيل يبدّل الجذر'] = pg.evaluate('liveApply()') is True and pg.evaluate('window.__sbp||""').endswith('/live/vtest')
    RES['حيّ: لا حلقة في الجلسة نفسها'] = pg.evaluate('liveApply()') is False
    ctx.close()
    # ٤) المراجعة السريعة: شغّل الكل ← سمعت الكل
    dad3 = post('/api/auth/test', {'ident': 'dad-rv'})['session']; post('/api/v2/family', {'name': 'ر'}, dad3)
    kv = post('/api/v2/kids', {'name': 'نور', 'age': 9, 'start': 114, 'habits': ['ayah']}, dad3); ks3 = post('/api/auth/test', {'ident': 'kid-rv'})['session']
    post('/api/v2/invites/' + kv['invite']['url'].split('/i/')[1] + '/claim', {}, ks3)
    st3 = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kv["id"]}/state', headers={'X-Session': ks3}), timeout=20))
    rid3 = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kv["id"]}/relay', data=bytes(3000), headers={'Content-Type': 'audio/webm', 'X-Session': ks3}), timeout=20))['rid']
    post(f'/api/v2/kids/{kv["id"]}/result', {'key': st3['next']['key'], 'kind': 'new', 'method': 'voice', 'score': 1, 'rec': rid3, 'secs': 60}, ks3)
    ctx = br.new_context(viewport={'width': 390, 'height': 800}); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{dad3}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:120])); pg.goto(BT + '/app'); pg.wait_for_selector('.review .rvrow', timeout=30000)
    RES['مراجعة: صف التسجيل ظاهر'] = pg.locator('.review .rvrow').count() == 1
    RES['مراجعة: «سمعت الكل» معطّل قبل الاستماع'] = pg.locator('.review .stickybar .btn').is_disabled()
    RES['مراجعة: «موافق» داخل بطاقة الولد'] = pg.locator('.kidhome .review .stickybar .btn', has_text='موافق').count() == 1
    pg.locator('.kidhome .review .btn.gold', has_text='استمع').click(); pg.wait_for_function("!document.querySelector('.review .stickybar .btn').disabled", timeout=20000)
    RES['مراجعة: يُفعَّل بعد الاستماع'] = True
    pg.locator('.review .stickybar .btn').click(); pg.wait_for_function("!document.querySelector('.review')", timeout=15000)
    RES['مراجعة: التأكيد يُفرغ البطاقة'] = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kv["id"]}', headers={'X-Session': dad3}), timeout=20)).get('recordings') == []
    # ٤ب) تأكيد ولد لا يمسح استماع الآخر
    dad4 = post('/api/auth/test', {'ident': 'dad-two'})['session']; post('/api/v2/family', {'name': 'ث'}, dad4)
    for j, nm in enumerate(['أ', 'ب']):
        kk = post('/api/v2/kids', {'name': nm, 'age': 9, 'start': 114, 'habits': ['ayah']}, dad4); kt = post('/api/auth/test', {'ident': f'kid-two-{j}'})['session']
        post('/api/v2/invites/' + kk['invite']['url'].split('/i/')[1] + '/claim', {}, kt); stt = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kk["id"]}/state', headers={'X-Session': kt}), timeout=20))
        rr = json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kk["id"]}/relay', data=bytes(3000), headers={'Content-Type': 'audio/webm', 'X-Session': kt}), timeout=20))['rid']
        post(f'/api/v2/kids/{kk["id"]}/result', {'key': stt['next']['key'], 'kind': 'new', 'method': 'voice', 'score': 1, 'rec': rr, 'secs': 60}, kt)
    ctx = br.new_context(viewport={'width': 390, 'height': 900}); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{dad4}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.kidhome .review', timeout=30000)
    for b in pg.locator('.kidhome .review .btn.gold', has_text='استمع').all(): b.click(); pg.wait_for_timeout(400)
    pg.wait_for_function("document.querySelectorAll('.kidhome .stickybar .btn:not([disabled])').length==2", timeout=30000)
    pg.locator('.kidhome .stickybar .btn:not([disabled])').first.click(); pg.wait_for_timeout(1200)
    RES['مراجعة: تأكيد الأول يُبقي الثاني جاهزاً'] = pg.locator('.kidhome .stickybar .btn:not([disabled])').count() == 1
    ctx.close()
    # ٥) حساب الابن لولد واحد
    k2 = post('/api/v2/kids', {'name': 'أخوها', 'age': 8, 'start': 114, 'habits': ['ayah']}, dad3)
    try: post('/api/v2/invites/' + k2['invite']['url'].split('/i/')[1] + '/claim', {}, ks3); RES['حساب الابن: رفض ربطه بولد ثانٍ'] = False
    except urllib.error.HTTPError as e: RES['حساب الابن: رفض ربطه بولد ثانٍ'] = e.code == 409
    ctx.close()
    ctx = br.new_context(viewport={'width': 390, 'height': 800}); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{ks3}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.tabbar, nav, .screen', timeout=30000); pg.wait_for_timeout(1500)
    RES['واجهة الابن: لا زر تبديل'] = pg.get_by_text('تبديل').count() == 0
    ctx.close()
    # ٢) بطاقة النظرة الواحدة
    dad = post('/api/auth/test', {'ident': 'dad-glance'})['session']; post('/api/v2/family', {'name': 'عائلة'}, dad)
    post('/api/v2/kids', {'name': 'سارة', 'age': 9, 'start': 114, 'habits': ['ayah', 'word', 'read']}, dad); post('/api/v2/kids', {'name': 'خالد', 'age': 7, 'start': 114, 'habits': ['ayah']}, dad)
    ctx = br.new_context(viewport={'width': 390, 'height': 800}); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{dad}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
    pg.goto(BT + '/app'); pg.wait_for_selector('.kidhome', timeout=30000)
    RES['صفّان للولدين'] = pg.locator('.kidhome').count() == 2
    RES['شارات العادات (آية+كلمات+قراءة، وآية)'] = pg.locator('.kidhome .glchips .chip.gray').count() == 4
    RES['بطاقة واحدة لكل ولد (لا تكرار)'] = pg.locator('.kidhome').count() == 2 and pg.locator('.glance').count() == 0 and pg.locator('.card.tap').count() == 0
    RES['أمام كل ولد كتلة مراجعة أو «لا تسجيلات»'] = pg.locator('.kidhome .review').count() + pg.locator('.kidhome .glnone').count() == 2
    RES['لم يبدأ للجميع'] = pg.locator('.kidhome.none').count() == 2
    pg.screenshot(path=os.path.join(ROOT, 'out', 'glance.png')) if os.path.isdir(os.path.join(ROOT, 'out')) else None
    ctx.close(); br.close()
RES['لا أخطاء JS'] = not errs
bad = [k for k, v in RES.items() if not v]
print(json.dumps(RES, ensure_ascii=False, indent=1)); print('PASS' if not bad else 'FAIL ' + ','.join(bad), errs[:2])
srv.terminate(); sys.exit(1 if bad else 0)
