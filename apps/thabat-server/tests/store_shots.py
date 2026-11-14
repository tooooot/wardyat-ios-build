#!/usr/bin/env python3
"""لقطات إثبات لمراجعة الأب: الرئيسية قبل الاستماع ← أثناءه ← جاهز «موافق» ← بعد التأكيد. تُشغَّل على GitHub، وتُنسخ إلى دساتير.
out/store/*.png"""
import io, json, math, os, socket, struct, subprocess, sys, tempfile, time, urllib.request, wave
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', os.environ.get('SHOT_DIR', 'store')); os.makedirs(OUT, exist_ok=True)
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
STUB = """(()=>{const P=window.Capacitor=window.Capacitor||{};P.isNativePlatform=()=>true;window.__sched=[];
 P.Plugins={LocalNotifications:{requestPermissions:async()=>({display:'granted'}),getPending:async()=>({notifications:(window.__sched||[]).map(n=>({id:n.id}))}),cancel:async o=>{window.__sched=window.__sched.filter(n=>!o.notifications.some(c=>c.id===n.id))},schedule:async o=>{window.__sched.push(...o.notifications)}}};})();"""
dad = post('/api/auth/test', {'ident': 'dad-store'})['session']; post('/api/v2/family', {'name': 'عائلة أبو محمد'}, dad)
kids = []
for i, (name, age, method) in enumerate([('سارة', 9, 'voice'), ('خالد', 7, 'pending')]):
    kid = post('/api/v2/kids', {'name': name, 'age': age, 'start': 114, 'habits': ['ayah', 'word']}, dad)
    ks = post('/api/auth/test', {'ident': f'kid-store-{i}'})['session']; post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    st = get(f'/api/v2/kids/{kid["id"]}/state', ks); rid = upload(ks, kid['id'], wav(3.0))
    post(f'/api/v2/kids/{kid["id"]}/result', {'key': st['next']['key'], 'kind': 'new', 'method': method, 'score': 1 if method == 'voice' else 0, 'rec': rid, 'secs': 120, 'diag': {'sr': method == 'voice'}}, ks)
    kids.append((kid, ks))
W, H = int(os.environ.get('SHOT_W', 430)), int(os.environ.get('SHOT_H', 932)); SC_F = int(os.environ.get('SHOT_SCALE', 3))
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    def ctx(sess, stub=False):
        c = br.new_context(viewport={'width': W, 'height': H}, device_scale_factor=SC_F, locale='ar-SA', is_mobile=True, has_touch=True)
        if stub: c.add_init_script(STUB)
        c.add_init_script(f"try{{localStorage.setItem('ayah_session','{sess}')}}catch(e){{}}"); return c
    # 1) لوحة الأب: كل ولد ببطاقته وأزرار الاستماع والموافقة
    c = ctx(dad); pg = c.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.kidhome .review', timeout=30000); pg.wait_for_timeout(1500); SC = "document.querySelector('.kidhome').scrollIntoView({block:'start'}); window.scrollBy(0,-86)"; pg.evaluate(SC); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/store_1_dad_home.png')
    pg.locator('.kidhome .review .btn.gold', has_text='استمع').first.click(); pg.wait_for_selector('text=الآن', timeout=15000); pg.wait_for_timeout(900); pg.evaluate(SC); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/store_2_listening.png'); c.close()
    # 3) ولد: إنجاز بانتظار الأب (نجوم مؤقتة)
    kid, ks = kids[1]; c = ctx(ks); pg = c.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.hero', timeout=30000); pg.wait_for_timeout(1500); pg.screenshot(path=f'{OUT}/store_3_kid_pending.png')
    pg.evaluate("Fx.celebrate({emoji:'🌟',title:'أحسنت! سجّلتَ التسميع',sub:'سورة الناس 1 · 🔥 3 أيام متواصلة',pts:50,pending:'نجومك تنتظر أباك، وتثبت عندما يسمعك'})"); pg.wait_for_timeout(2300); pg.screenshot(path=f'{OUT}/store_4_celebrate.png'); c.close()
    # 5) الأب يوافق ← الولد يرى «ثبتت نجومك»
    sid = get(f'/api/v2/kids/{kid["id"]}', dad)['pending'][0]['sid']; post(f'/api/v2/kids/{kid["id"]}/confirm', {'sid': sid, 'ok': True}, dad)
    c = ctx(ks); pg = c.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.fxov', timeout=20000); pg.wait_for_timeout(2600); pg.screenshot(path=f'{OUT}/store_5_locked.png'); c.close()
    # 6) منبّه الجولة
    c = ctx(kids[0][1], True); pg = c.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.hero', timeout=30000); pg.evaluate("go('settings')"); pg.wait_for_selector('text=منبّه الجولة بعد الصلاة', timeout=15000)
    pg.locator('button[aria-label="منبّه الجولة"]').click(); pg.wait_for_selector('button[aria-label="العصر"]', timeout=10000); pg.wait_for_timeout(800)
    pg.add_style_tag(content='.tabbar,nav.tabbar{display:none!important}'); pg.screenshot(path=f'{OUT}/store_6_rounds.png'); c.close(); br.close()
srv.terminate(); print('STORE', sorted(os.listdir(OUT)))
