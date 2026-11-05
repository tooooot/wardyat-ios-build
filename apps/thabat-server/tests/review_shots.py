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
dad = post('/api/auth/test', {'ident': 'dad-shots'})['session']; post('/api/v2/family', {'name': 'عائلة أبو محمد'}, dad)
specs = [('سارة', 9, 'voice'), ('خالد', 7, 'pending'), ('ريم', 6, None)]
for i, (name, age, method) in enumerate(specs):
    kid = post('/api/v2/kids', {'name': name, 'age': age, 'start': 114, 'habits': ['ayah', 'word']}, dad)
    if not method: continue
    ks = post('/api/auth/test', {'ident': f'kid-shots-{i}'})['session']; post('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, ks)
    st = get(f'/api/v2/kids/{kid["id"]}/state', ks); rid = upload(ks, kid['id'], wav(3.0))
    post(f'/api/v2/kids/{kid["id"]}/result', {'key': st['next']['key'], 'kind': 'new', 'method': method, 'score': 1 if method == 'voice' else 0, 'rec': rid, 'secs': 120, 'diag': {'sr': method == 'voice', 'err': '' if method == 'voice' else 'no-speech'}}, ks)
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ar-SA'); ctx.add_init_script(f"try{{localStorage.setItem('ayah_session','{dad}')}}catch(e){{}}")
    pg = ctx.new_page(); pg.goto(BT + '/app'); pg.wait_for_selector('.kidhome .review', timeout=30000); pg.wait_for_timeout(1500)
    pg.add_style_tag(content='.tabbar,nav.tabbar{display:none!important}')   # الشريط السفلي العائم يتكرر في اللقطة الكاملة فقط
    def shot(n):   # من أول بطاقة ولد إلى آخرها
        bs = pg.locator('.kidhome').evaluate_all("els=>els.map(e=>{const r=e.getBoundingClientRect();return [r.top+scrollY,r.bottom+scrollY]})")
        pg.screenshot(path=f'{OUT}/{n}.png', full_page=True, clip={'x': 0, 'y': max(0, bs[0][0] - 12), 'width': 390, 'height': bs[-1][1] - bs[0][0] + 24})
    shot('1_before')
    pg.locator('.kidhome .review .btn.gold', has_text='استمع').first.click(); pg.wait_for_selector('text=الآن', timeout=15000); pg.wait_for_timeout(700); shot('2_playing')
    pg.wait_for_function("document.querySelectorAll('.kidhome .stickybar .btn:not([disabled])').length>=1", timeout=30000); pg.wait_for_timeout(500); shot('3_ready')
    for b in pg.locator('.kidhome .review .btn.gold', has_text='استمع').all()[1:]:
        b.click(); pg.wait_for_function("document.querySelectorAll('.kidhome .stickybar .btn:not([disabled])').length>=2", timeout=30000)
    pg.wait_for_timeout(400); shot('4_all_ready')
    for _ in range(4):
        bt = pg.locator('.kidhome .stickybar .btn:not([disabled])')
        if not bt.count(): break
        bt.first.click(); pg.wait_for_timeout(2500)
    pg.wait_for_function("document.querySelectorAll('.kidhome .review').length===0", timeout=20000); pg.wait_for_timeout(800); shot('5_after')
    left = get('/api/v2/family', dad)['kids']; print(json.dumps({k['name']: len(k.get('recordings', [])) for k in left}, ensure_ascii=False))
    br.close()
srv.terminate(); print('SHOTS', sorted(os.listdir(OUT)))
