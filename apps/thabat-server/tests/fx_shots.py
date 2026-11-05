#!/usr/bin/env python3
"""لقطات إثبات لمراجعة الأب: الرئيسية قبل الاستماع ← أثناءه ← جاهز «موافق» ← بعد التأكيد. تُشغَّل على GitHub، وتُنسخ إلى دساتير.
out/shots/*.png"""
import io, json, math, os, socket, struct, subprocess, sys, tempfile, time, urllib.request, wave
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'shots'); os.makedirs(OUT, exist_ok=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); PT = s.getsockname()[1]; s.close(); BT = f'http://127.0.0.1:{PT}'; D = tempfile.mkdtemp()
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PT), 'DATA_DIR': D, 'ORIGIN': BT, 'TEST_AUTH': '1', 'GOOGLE_CLIENT_ID': 'g', 'GOOGLE_CLIENT_SECRET': 's'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(60):
    try: urllib.request.urlopen(BT + '/healthz'); break
    except Exception: time.sleep(.2)
def post(path, body, sess=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(BT + path, data=json.dumps(body).encode(), headers=h), timeout=20))
def get(path, sess): return json.load(urllib.request.urlopen(urllib.request.Request(BT + path, headers={'X-Session': sess}), timeout=20))
def wav(sec=3.0):
    b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes(b''.join(struct.pack('<h', int(3000 * math.sin(2 * math.pi * 330 * i / 16000))) for i in range(int(16000 * sec)))); w.close(); return b.getvalue()
def upload(ks, kid, data):
    return json.load(urllib.request.urlopen(urllib.request.Request(BT + f'/api/v2/kids/{kid}/relay', data=data, headers={'Content-Type': 'audio/wav', 'X-Session': ks}), timeout=20))['rid']
RES = {}
dad = post('/api/auth/test', {'ident': 'dad-fx'})['session']; post('/api/v2/family', {'name': 'عائلة'}, dad)
kid = post('/api/v2/kids', {'name': 'زياد', 'age': 9, 'start': 114, 'habits': ['ayah', 'word']}, dad)
ks = post('/api/auth/test', {'ident': 'kid-fx'})['session']; post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
st = get(f'/api/v2/kids/{kid["id"]}/state', ks)
post(f'/api/v2/kids/{kid["id"]}/result', {'key': st['next']['key'], 'kind': 'new', 'method': 'pending', 'score': 0, 'secs': 90}, ks)
v = get(f'/api/v2/kids/{kid["id"]}/state', ks)
RES['خادم: الإنجاز مؤقت لا مثبّت'] = v['habitsDone']['ayah'] is False and v['habitsPending']['ayah'] is True and v['points']['pendingToday'] > 0
STUB = """(()=>{const P=window.Capacitor=window.Capacitor||{};P.isNativePlatform=()=>true;window.__sched=[];window.__cancel=[];
 P.Plugins={LocalNotifications:{requestPermissions:async()=>({display:'granted'}),getPending:async()=>({notifications:(window.__sched||[]).map(n=>({id:n.id}))}),cancel:async o=>{window.__cancel.push(...o.notifications.map(n=>n.id));window.__sched=window.__sched.filter(n=>!o.notifications.some(c=>c.id===n.id))},schedule:async o=>{window.__sched.push(...o.notifications)}}};})();"""
with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ar-SA'); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{ks}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:150])); pg.goto(BT + '/app'); pg.wait_for_selector('.hero', timeout=30000); pg.wait_for_timeout(1500)
    RES['ولد: لا احتفال مثبّت قبل موافقة الأب'] = pg.locator('.fxov').count() == 0
    RES['ولد: ملاحظة «بانتظار أبيك» ظاهرة'] = pg.locator('.pendnote').count() == 1
    pg.screenshot(path=f'{OUT}/fx_1_pending_today.png')
    # احتفال لحظة الإنجاز (نفس الاستدعاء الذي تُجريه شاشة الإنجاز)
    pg.evaluate("Fx.celebrate({emoji:'🌟',title:'أحسنت! سجّلتَ التسميع',sub:'الناس 1 · 🔥 3 أيام متواصلة',pts:50,pending:'نجومك تنتظر أباك، وتثبت عندما يسمعك'})"); pg.wait_for_timeout(2200)
    RES['احتفال: طبقة القصاصات والنجوم ظاهرة'] = pg.locator('.fxov canvas').count() == 1 and pg.locator('.fxpend').count() == 1
    pg.screenshot(path=f'{OUT}/fx_2_instant_celebration.png'); pg.locator('.fxbtn').click(); pg.wait_for_timeout(300)
    RES['احتفال: يُغلق بالزر'] = pg.locator('.fxov').count() == 0
    # الأب يوافق ← الولد يرى خبر التثبيت
    sid = get(f'/api/v2/kids/{kid["id"]}', dad)['pending'][0]['sid']; post(f'/api/v2/kids/{kid["id"]}/confirm', {'sid': sid, 'ok': True}, dad)
    pg.reload(); pg.wait_for_selector('.fxov', timeout=20000); pg.wait_for_timeout(2500)
    RES['ولد: احتفال «ثبتت نجومك» بعد موافقة الأب'] = 'أبوك سمعك' in pg.locator('.fxov').inner_text() and 'ثبتت' in pg.locator('.fxov').inner_text()
    pg.screenshot(path=f'{OUT}/fx_3_locked_news.png'); pg.locator('.fxbtn').click(); pg.wait_for_timeout(800)
    RES['خادم: الخبر أُقرّ ولا يتكرر'] = get(f'/api/v2/kids/{kid["id"]}/state', ks)['news'] == []
    pg.reload(); pg.wait_for_selector('.hero', timeout=20000); pg.wait_for_timeout(1500); RES['ولد: لا احتفال مكرر بعد التحديث'] = pg.locator('.fxov').count() == 0
    RES['ولد: لا نقطة مؤقتة بعد التثبيت'] = pg.locator('.pendnote').count() == 0
    pg.screenshot(path=f'{OUT}/fx_4_after_lock.png')
    ctx.close()
    # منبّه الجولة بعد الصلاة
    ctx = br.new_context(viewport={'width': 390, 'height': 900}, device_scale_factor=2, locale='ar-SA'); ctx.add_init_script(STUB); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{ks}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:150])); pg.goto(BT + '/app'); pg.wait_for_selector('.hero', timeout=30000); pg.evaluate("go('settings')"); pg.wait_for_selector('text=منبّه الجولة بعد الصلاة', timeout=15000)
    RES['منبّه الجولة: ظاهر في الإعدادات'] = True
    pg.locator('button[aria-label="منبّه الجولة"]').click(); pg.wait_for_selector('button[aria-label="العصر"]', timeout=10000); pg.wait_for_timeout(600)
    on = pg.evaluate("Rounds.get().prayers"); RES['منبّه الجولة: الافتراضي عصر ومغرب وعشاء'] = sorted(on) == ['asr', 'isha', 'maghrib']
    sc = pg.evaluate("window.__sched"); RES['منبّه الجولة: جدول إشعارات لأيام قادمة'] = len(sc) >= 15 and all(200 <= n['id'] < 300 for n in sc)
    RES['منبّه الجولة: نص الإشعار يسمّي الصلاة والعادات'] = 'بعد صلاة' in sc[0]['body'] and 'آية اليوم' in sc[0]['body']
    pg.screenshot(path=f'{OUT}/fx_5_rounds_settings.png', full_page=True)
    pg.locator('button[aria-label="الظهر"]').click(); pg.wait_for_timeout(600); n2 = len(pg.evaluate("window.__sched"))
    RES['منبّه الجولة: إضافة صلاة تزيد الإشعارات'] = n2 > len(sc)
    pg.locator('button[aria-label="منبّه الجولة"]').click(); pg.wait_for_timeout(600); RES['منبّه الجولة: الإيقاف يلغي الكل'] = len(pg.evaluate("window.__sched")) == 0
    ctx.close(); br.close()
RES['بلا أخطاء JS'] = not errs
for k, ok in RES.items(): print(('PASS ' if ok else 'FAIL ') + k, flush=True)
if errs: print('ERRS', errs[:3])
srv.terminate(); sys.exit(0 if all(RES.values()) else 1)
